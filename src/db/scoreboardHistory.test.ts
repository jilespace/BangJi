import assert from 'node:assert/strict'
import {createRequire, Module} from 'node:module'
import test, {beforeEach} from 'node:test'

const require = createRequire(import.meta.url)
const taroPath = require.resolve('@tarojs/taro')
const taro = new Module(taroPath)
const sessionKey = 'bangji.session.v1'
const storage = new Map<string, unknown>()
const remote = new Map<string, StoredRecord>()
const posts: {token: string; body: SavePayload}[] = []
let appShow: (() => void) | null
let appHide: (() => void) | null
let networkChange: ((info: {isConnected: boolean}) => void) | null
let network: 'offline' | 'loseResponse' | 'online' | 'reject'
let loginAccount: string
let getResponseGate: Promise<void> | undefined
let returnOfflineResponse: (() => Promise<void>) | undefined
let failStorage: boolean

interface SavePayload {
  clientRecordId: string
  template: string
  config: Record<string, unknown>
  teams: unknown[]
  gameHistory: unknown[]
}

interface StoredRecord extends SavePayload {
  id: number
  createdAt: string
}

function ok(data: unknown) {
  return {statusCode: 200, data: {code: 200, data}}
}

function profile(accountId: string) {
  return {userId: Number(accountId), nickname: '测试账号', avatarUrl: null, configured: true}
}

taro.exports = {
  ENV_TYPE: {WEAPP: 'WEAPP'},
  getEnv: () => 'WEAPP',
  login: async () => ({code: 'wx-login'}),
  getStorageSync: (key: string) => storage.get(key),
  setStorageSync: (key: string, value: unknown) => {
    if (failStorage) throw new Error('storage is full')
    storage.set(key, structuredClone(value))
  },
  removeStorageSync: (key: string) => { storage.delete(key) },
  getNetworkType: async () => ({networkType: network === 'offline' ? 'none' : 'wifi'}),
  onAppShow: (listener: () => void) => { appShow = listener },
  offAppShow: (listener: () => void) => {
    if (appShow === listener) appShow = null
  },
  onAppHide: (listener: () => void) => { appHide = listener },
  offAppHide: (listener: () => void) => {
    if (appHide === listener) appHide = null
  },
  onNetworkStatusChange: (listener: NonNullable<typeof networkChange>) => { networkChange = listener },
  offNetworkStatusChange: (listener: NonNullable<typeof networkChange>) => {
    if (networkChange === listener) networkChange = null
  },
  async request({url, method, data, header}: {
    url: string; method: string; data: SavePayload; header: {Authorization?: string}
  }) {
    const path = new URL(url).pathname
    if (path === '/api/bangji/auth/wx-login') return ok({token: 'token-' + loginAccount, profile: profile(loginAccount)})
    const token = header.Authorization?.replace('Bearer ', '') ?? ''
    const account = token.replace('token-', '')
    if (token === 'expired') return {statusCode: 401, data: {code: 401, msg: '会话失效'}}
    if (path === '/api/bangji/profile') return ok(profile(account))

    assert.equal(path, '/api/bangji/scoreboard/records')
    if (method === 'POST') {
      const key = account + ':' + data.clientRecordId
      const local = getLocalScoreboardRecords(account).find((record) => record.clientRecordId === data.clientRecordId)
      assert.ok(local?.pending, '提交之前先持久化待同步记录')
      posts.push({token, body: structuredClone(data)})
      if (network === 'offline') {
        await returnOfflineResponse?.()
        throw new Error('network unavailable')
      }
      if (network === 'reject') {
        return {statusCode: 409, data: {code: 409, errorCode: 'IDEMPOTENCY_KEY_REUSED', msg: '战绩标识冲突'}}
      }
      const stored = remote.get(key) ?? {...data, id: remote.size + 1, createdAt: '2026-11-28T12:00:00'}
      remote.set(key, stored)
      if (network === 'loseResponse') throw new Error('response lost after cloud commit')
      return ok(stored)
    }
    if (network === 'offline') throw new Error('network unavailable')
    await getResponseGate
    const items = [...remote].filter(([key]) => key.startsWith(account + ':')).map(([, record]) => record)
    return ok({items, page: 1, pageSize: 24, total: items.length})
  }
}
taro.loaded = true
require.cache[taroPath] = taro

const {assetUrl, loadProfile, scoreboardAccountId}: typeof import('../client/bangji') = require('../client/bangji')
const {getScoreboardRecords}: typeof import('./api') = require('./api')
const {createRematch, createSession, defaultTeams, templateOf}: typeof import('../utils/scoreboard') = require('../utils/scoreboard')
const {
  flushScoreboardHistory, getLocalScoreboardRecords, mergeScoreboardHistory, startScoreboardSync, storeCompletedScoreboard
}: typeof import('./scoreboardHistory') = require('./scoreboardHistory')
const origin = assetUrl('/').slice(0, -1)

function setAccount(accountId: string, token = 'token-' + accountId) {
  storage.set(sessionKey, {token, userId: accountId, origin})
}

function match() {
  const session = createSession('basketball', templateOf('basketball').config, defaultTeams(['甲队', '乙队']))
  session.teams[0].score = 12
  session.matchOver = true
  return session
}

beforeEach(() => {
  storage.clear()
  remote.clear()
  posts.length = 0
  network = 'online'
  appShow = null
  appHide = null
  networkChange = null
  loginAccount = '2'
  getResponseGate = undefined
  returnOfflineResponse = undefined
  failStorage = false
  setAccount('1')
})

test('断网先持久化，本机历史可读，应用回前台后自动同步并保留本机副本', async (t) => {
  const session = match()
  network = 'offline'
  t.after(startScoreboardSync())
  storeCompletedScoreboard('1', session)
  await flushScoreboardHistory()
  assert.equal(getLocalScoreboardRecords('1')[0].pending, true)
  const savedAt = getLocalScoreboardRecords('1')[0].created_at
  assert.deepEqual(mergeScoreboardHistory([], getLocalScoreboardRecords('1')).map((item) => item.clientRecordId), [session.recordId])

  network = 'online'
  assert.ok(appShow)
  appShow()
  await flushScoreboardHistory()
  network = 'offline'
  assert.equal(getLocalScoreboardRecords('1')[0].pending, false)
  assert.equal(getLocalScoreboardRecords('1')[0].clientRecordId, session.recordId)
  assert.equal(getLocalScoreboardRecords('1')[0].created_at, savedAt)
  assert.equal(remote.size, 1)
})

test('云端收到但回包丢失时按编号去重，联网上传仍用同一编号且新比赛独立', async (t) => {
  t.after(startScoreboardSync())
  const first = match()
  network = 'loseResponse'
  storeCompletedScoreboard('1', first)
  await flushScoreboardHistory()
  assert.equal(remote.size, 1)
  assert.equal(getLocalScoreboardRecords('1')[0].pending, true)
  const savedAt = getLocalScoreboardRecords('1')[0].created_at
  const cloud = (await getScoreboardRecords('1')).items
  const merged = mergeScoreboardHistory(cloud, getLocalScoreboardRecords('1'))
  assert.equal(merged.length, 1)
  assert.equal(merged[0].pending, false)
  assert.equal(merged[0].created_at, savedAt)

  network = 'online'
  assert.ok(networkChange)
  networkChange({isConnected: true})
  await flushScoreboardHistory()
  assert.deepEqual(posts[1].body, posts[0].body)
  assert.equal(getLocalScoreboardRecords('1')[0].pending, false)
  assert.equal(getLocalScoreboardRecords('1')[0].created_at, savedAt)
  assert.equal(remote.size, 1)

  const second = createRematch(first)
  second.matchOver = true
  storeCompletedScoreboard('1', second)
  await flushScoreboardHistory()
  assert.notEqual(posts[2].body.clientRecordId, posts[1].body.clientRecordId)
  assert.equal(remote.size, 2)
})

test('正在等待断网请求失败时收到联网事件，本次同步结束后继续补传', async (t) => {
  t.after(startScoreboardSync())
  network = 'offline'
  let releaseResponse: () => void = () => {}
  const offlineResponse = new Promise<void>((resolve) => { releaseResponse = resolve })
  const offlineRequestStarted = new Promise<void>((resolve) => {
    returnOfflineResponse = () => {
      resolve()
      return offlineResponse
    }
  })
  storeCompletedScoreboard('1', match())
  const flushing = flushScoreboardHistory()
  await offlineRequestStarted
  network = 'online'
  assert.ok(networkChange)
  networkChange({isConnected: true})
  releaseResponse()
  await flushing
  assert.equal(getLocalScoreboardRecords('1')[0].pending, false)
  assert.equal(posts.length, 2)
  assert.deepEqual(posts[1].body, posts[0].body)
})

test('前台联网时回包丢失会自动有限重试，恢复后仍使用同一战绩标识', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']})
  t.after(startScoreboardSync())
  network = 'loseResponse'
  storeCompletedScoreboard('1', match())
  await flushScoreboardHistory()
  assert.equal(posts.length, 1)
  for (const [index, delay] of [2000, 5000, 15000].entries()) {
    t.mock.timers.tick(delay)
    await flushScoreboardHistory()
    assert.equal(posts.length, index + 2)
    assert.deepEqual(posts.at(-1)?.body, posts[0].body)
  }
  t.mock.timers.tick(120_000)
  assert.equal(posts.length, 4)
  assert.equal(remote.size, 1)
  assert.equal(getLocalScoreboardRecords('1')[0].pending, true)

  network = 'online'
  assert.ok(appShow)
  appShow()
  await flushScoreboardHistory()
  assert.equal(posts.length, 5)
  assert.equal(getLocalScoreboardRecords('1')[0].pending, false)
})

test('退到后台会取消待重试计时，服务器拒绝的战绩在前台也不密集重试', async (t) => {
  t.mock.timers.enable({apis: ['setTimeout']})
  t.after(startScoreboardSync())
  network = 'loseResponse'
  storeCompletedScoreboard('1', match())
  await flushScoreboardHistory()
  assert.ok(appHide)
  appHide()
  t.mock.timers.tick(120_000)
  assert.equal(posts.length, 1)

  network = 'reject'
  assert.ok(appShow)
  appShow()
  await flushScoreboardHistory()
  assert.equal(posts.length, 2)
  t.mock.timers.tick(120_000)
  assert.equal(posts.length, 2)
  assert.equal(getLocalScoreboardRecords('1')[0].pending, true)
})

test('旧字符串会话须由服务端确认，换号重登不会上传或读取旧账号的待同步战绩', async () => {
  storage.set(sessionKey, 'token-1')
  assert.equal(scoreboardAccountId(), null)
  assert.throws(() => storeCompletedScoreboard('1', match()), /账号已切换/)
  await loadProfile()
  assert.equal(scoreboardAccountId(), '1')

  const first = match()
  setAccount('1', 'expired')
  storeCompletedScoreboard('1', first)
  await flushScoreboardHistory('1')
  assert.equal(scoreboardAccountId(), '2')
  assert.equal(posts.length, 0)
  assert.deepEqual(getLocalScoreboardRecords('1'), [])
  assert.deepEqual(getLocalScoreboardRecords('2'), [])
  await assert.rejects(getScoreboardRecords('1'), {message: '登录账号已切换，请重试'})

  setAccount('1')
  assert.equal(getLocalScoreboardRecords('1')[0].pending, true)
  await flushScoreboardHistory()
  assert.deepEqual(posts.map((post) => post.token), ['token-1'])
  assert.equal(getLocalScoreboardRecords('1')[0].pending, false)
})

test('云端历史回包期间切换账号会丢弃旧响应，本机写入失败时不发送战绩', async () => {
  let releaseResponse: () => void = () => {}
  getResponseGate = new Promise<void>((resolve) => { releaseResponse = resolve })
  const request = getScoreboardRecords('1')
  setAccount('2')
  releaseResponse()
  await assert.rejects(request, {message: '登录账号已切换，请重试'})

  failStorage = true
  assert.throws(() => storeCompletedScoreboard('2', match()), /storage is full/)
  await flushScoreboardHistory()
  assert.deepEqual(posts, [])
})
