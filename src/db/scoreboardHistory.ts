import Taro from '@tarojs/taro'

import {BangjiApiError, loadProfile, scoreboardAccountId, scoreboardStorageKey, subscribeToSession} from '@/client/bangji'
import type {ScoreboardSession} from '@/utils/scoreboard'
import {saveScoreboardRecord} from './api'
import type {ScoreboardRecord} from './types'

export interface LocalScoreboardRecord extends ScoreboardRecord {
  pending: boolean
}

const listeners = new Set<(accountId: string) => void>()
const inFlight = new Map<string, Promise<void>>()
const retryRequested = new Set<string>()
const retryDelays = [2000, 5000, 15000]
let reportSyncResult: ((accountId: string, retry: boolean) => void) | undefined

function storageKey(accountId: string) {
  return scoreboardStorageKey('bangji.scoreboard.history.v1', accountId)
}

function readRecords(accountId: string): LocalScoreboardRecord[] {
  const records = Taro.getStorageSync<LocalScoreboardRecord[]>(storageKey(accountId))
  return Array.isArray(records) ? records : []
}

function writeRecords(accountId: string, records: LocalScoreboardRecord[]) {
  Taro.setStorageSync(storageKey(accountId), records)
  listeners.forEach((listener) => listener(accountId))
}

export function getLocalScoreboardRecords(accountId: string): LocalScoreboardRecord[] {
  if (scoreboardAccountId() !== accountId) return []
  try {
    return readRecords(accountId)
  } catch {
    return []
  }
}

export function subscribeToScoreboardHistory(accountId: string, listener: () => void) {
  const onChange = (updatedAccount: string) => {
    if (updatedAccount === accountId) listener()
  }
  listeners.add(onChange)
  return () => { listeners.delete(onChange) }
}

export function storeCompletedScoreboard(accountId: string, session: ScoreboardSession) {
  if (scoreboardAccountId() !== accountId) throw new Error('登录账号已切换，请重试')
  if (!session.matchOver) throw new Error('比赛尚未结束')
  const records = readRecords(accountId)
  if (!records.some((record) => record.clientRecordId === session.recordId)) {
    writeRecords(accountId, [{
      id: 'local:' + session.recordId,
      clientRecordId: session.recordId,
      template: session.template,
      config: {...session.config},
      teams: session.teams,
      game_history: session.gameHistory,
      created_at: new Date().toISOString(),
      pending: true
    }, ...records])
  }
  scheduleScoreboardSync(accountId)
}

async function sync(accountId: string): Promise<boolean> {
  const attempted = new Set<string>()
  while (scoreboardAccountId() === accountId) {
    const pending = readRecords(accountId).find((record) => record.pending && !attempted.has(record.clientRecordId))
    if (!pending) return false
    attempted.add(pending.clientRecordId)
    try {
      const saved = await saveScoreboardRecord(accountId, pending)
      if (scoreboardAccountId() !== accountId) return false
      writeRecords(accountId, readRecords(accountId).map((record) =>
        record.clientRecordId === saved.clientRecordId ? {...saved, created_at: record.created_at, pending: false} : record
      ))
    } catch (error) {
      // 单条记录被拒绝时保留待同步标记，继续处理其他战绩。
      if (!(error instanceof BangjiApiError)) return true
      if (error.code === 'ACCOUNT_CHANGED') return false
      if (error.status === 400 || error.status === 409) continue
      return error.status === 408 || error.status === 429 || error.status >= 500
    }
  }
  return false
}

export function flushScoreboardHistory(accountId = scoreboardAccountId()): Promise<void> {
  if (!accountId || scoreboardAccountId() !== accountId) return Promise.resolve()
  const existing = inFlight.get(accountId)
  if (existing) return existing
  const request = Promise.resolve().then(async () => {
    let retry: boolean
    do {
      retryRequested.delete(accountId)
      retry = await sync(accountId)
    } while (retryRequested.has(accountId) && scoreboardAccountId() === accountId)
    reportSyncResult?.(accountId, retry)
  }).catch(() => {
    // 本地存储暂不可用时，稍后再试。
  }).finally(() => {
    inFlight.delete(accountId)
    retryRequested.delete(accountId)
  })
  inFlight.set(accountId, request)
  return request
}

function scheduleScoreboardSync(accountId = scoreboardAccountId()) {
  if (!accountId) return
  if (inFlight.has(accountId)) retryRequested.add(accountId)
  else void flushScoreboardHistory(accountId)
}

export function startScoreboardSync() {
  let foreground = true
  let online: boolean | undefined
  let retryCount = 0
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let stopped = false
  const resetRetry = () => {
    if (retryTimer !== undefined) clearTimeout(retryTimer)
    retryTimer = undefined
    retryCount = 0
  }
  const onSyncResult = (accountId: string, retry: boolean) => {
    if (scoreboardAccountId() !== accountId) return
    if (!retry) {
      resetRetry()
      return
    }
    if (!foreground || online === false || retryTimer !== undefined || retryCount >= retryDelays.length) return
    retryTimer = setTimeout(() => {
      retryTimer = undefined
      if (foreground && online !== false && scoreboardAccountId() === accountId) scheduleScoreboardSync(accountId)
    }, retryDelays[retryCount++])
  }
  reportSyncResult = onSyncResult
  const flush = () => { scheduleScoreboardSync() }
  const reconnect = () => {
    resetRetry()
    if (!foreground || online === false) return
    if (scoreboardAccountId()) flush()
    else void loadProfile().then(flush).catch(() => {})
  }
  const readConnectivity = () => {
    void Taro.getNetworkType?.().then(({networkType}) => {
      if (!stopped && online === undefined && networkType !== 'unknown') {
        online = networkType !== 'none'
        if (!online) resetRetry()
      }
    }).catch(() => {})
  }
  const appShown = () => {
    foreground = true
    online = undefined
    reconnect()
    readConnectivity()
  }
  const appHidden = () => {
    foreground = false
    resetRetry()
  }
  const networkChanged = ({isConnected}: {isConnected: boolean}) => {
    online = isConnected
    if (isConnected) reconnect()
    else resetRetry()
  }
  const unsubscribe = subscribeToSession(() => {
    resetRetry()
    if (foreground && online !== false) flush()
  })
  Taro.onAppShow?.(appShown)
  Taro.onAppHide?.(appHidden)
  Taro.onNetworkStatusChange?.(networkChanged)
  readConnectivity()
  flush()
  return () => {
    stopped = true
    resetRetry()
    if (reportSyncResult === onSyncResult) reportSyncResult = undefined
    unsubscribe()
    Taro.offAppShow?.(appShown)
    Taro.offAppHide?.(appHidden)
    Taro.offNetworkStatusChange?.(networkChanged)
  }
}

export function mergeScoreboardHistory(cloud: ScoreboardRecord[], local: LocalScoreboardRecord[]) {
  const byClientId = new Map<string, LocalScoreboardRecord>()
  for (const record of local) byClientId.set(record.clientRecordId || record.id, record)
  for (const record of cloud) {
    const key = record.clientRecordId || record.id
    const saved = byClientId.get(key)
    byClientId.set(key, {...record, created_at: saved?.created_at ?? record.created_at, pending: false})
  }
  return [...byClientId.values()].sort((left, right) =>
    new Date(right.created_at).getTime() - new Date(left.created_at).getTime()
  )
}
