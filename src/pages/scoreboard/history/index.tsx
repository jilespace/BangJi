// @title 计分历史
import {useCallback, useEffect, useRef, useState} from 'react'
import Taro, {useDidShow} from '@tarojs/taro'

import {getScoreboardRecords} from '@/db/api'
import {errorMessage, scoreboardAccountId} from '@/client/bangji'
import {useAuth, useScoreboardAccount} from '@/contexts/AuthContext'
import type {Page} from '@/db/roomData'
import {getLocalScoreboardRecords, mergeScoreboardHistory, subscribeToScoreboardHistory} from '@/db/scoreboardHistory'
import type {ScoreboardRecord} from '@/db/types'
import {formatDate, formatTime} from '@/utils/format'
import {type TemplateKey, matchResult, templateOf} from '@/utils/scoreboard'

import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {EmptyState} from '@/components/ui/EmptyState'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'

/** 页头「最近一次」用：今天 / 昨天 / 具体日期，避免跨年回放时看不出先后 */
function recentLabel(iso: string): string {
  const target = new Date(iso)
  const now = new Date()
  const sameDay =
    target.getFullYear() === now.getFullYear() &&
    target.getMonth() === now.getMonth() &&
    target.getDate() === now.getDate()
  if (sameDay) return `今天 ${formatTime(iso).split(' ')[1] ?? ''}`
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000)
  const isYesterday =
    target.getFullYear() === yesterday.getFullYear() &&
    target.getMonth() === yesterday.getMonth() &&
    target.getDate() === yesterday.getDate()
  if (isYesterday) return `昨天 ${formatTime(iso).split(' ')[1] ?? ''}`
  return formatDate(iso)
}

/** 每局比分串：11:8 / 9:11 / 11:6（超过 4 局截断，交给 ellipsis 收尾） */
function gameSequence(games: ScoreboardRecord['game_history']): string {
  return games
    .slice(0, 4)
    .map((game) => `${game.a}:${game.b}`)
    .join(' / ')
    .concat(games.length > 4 ? ' …' : '')
}

export default function ScoreboardHistory() {
  const accountId = useScoreboardAccount()
  const {loading, refreshProfile} = useAuth()
  if (accountId) return <ScoreboardHistoryView key={accountId} accountId={accountId} />
  return (
    <Screen>
      <PageHeader title="计分历史" onBack={() => Taro.navigateBack()} />
      {loading ? <Loading tip="正在确认登录账号" /> : (
        <EmptyState
          variant="centered"
          icon="empty-score"
          title="请登录后查看计分历史"
          action={<AppButton onClick={() => void refreshProfile()}>登录</AppButton>}
        />
      )}
    </Screen>
  )
}

function ScoreboardHistoryView({accountId}: {accountId: string}) {
  const [history, setHistory] = useState<Page<ScoreboardRecord> | null>(null)
  const [local, setLocal] = useState(() => getLocalScoreboardRecords(accountId))
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const requestPending = useRef(false)

  const load = useCallback(async (page = 1) => {
    if (requestPending.current) return
    requestPending.current = true
    setLoading(page === 1)
    setLoadingMore(page > 1)
    setLoadError(null)
    try {
      const result = await getScoreboardRecords(accountId, page)
      setHistory((previous) => {
        if (page === 1 || !previous) return result
        const seen = new Set(previous.items.map((record) => record.id))
        return {...result, items: [...previous.items, ...result.items.filter((record) => !seen.has(record.id))]}
      })
    } catch (error) {
      if (scoreboardAccountId() !== accountId) return
      const message = errorMessage(error)
      if (page === 1) setLoadError(message)
      else Taro.showToast({title: message, icon: 'none'})
    } finally {
      requestPending.current = false
      setLoading(false)
      setLoadingMore(false)
    }
  }, [accountId])

  useEffect(() => {
    const read = () => setLocal(getLocalScoreboardRecords(accountId))
    const unsubscribe = subscribeToScoreboardHistory(accountId, read)
    read()
    void load()
    return unsubscribe
  }, [accountId, load])

  useDidShow(() => {
    void load()
  })

  const records = mergeScoreboardHistory(history?.items ?? [], local)
  const latest = records[0]
  const hasMore = !!history && history.page * history.pageSize < history.total
  const count = hasMore
    ? `已显示 ${records.length} 场 · 云端共 ${history.total} 场`
    : history ? `共 ${records.length} 场` : `本机 ${records.length} 场`
  const meta = latest ? `${count} · 最近一次 ${recentLabel(latest.created_at)}` : undefined

  return (
    <Screen>
      <PageHeader title="计分历史" meta={meta} onBack={() => Taro.navigateBack()} />

      {loading && records.length === 0 ? (
        <Loading tip="正在读取计分历史" />
      ) : loadError !== null && records.length === 0 ? (
        <EmptyState
          variant="centered"
          icon="empty-score"
          title="计分历史加载失败"
          desc={loadError}
          action={<AppButton variant="primary" onClick={() => void load()}>重试</AppButton>}
        />
      ) : records.length === 0 ? (
        // S25：空态垂直居中 + 底部留 80 光学重心（EmptyState 内置）
        <EmptyState
          variant="centered"
          icon="empty-score"
          title="还没有计分记录"
          desc="计分板保存战绩后会出现在这里，支持 6 种运动模板"
          action={
            <AppButton variant="primary" onClick={() => Taro.navigateTo({url: '/pages/scoreboard/select/index'})}>
              开一场计分
            </AppButton>
          }
        />
      ) : (
        <div className="flex flex-col gap-[10px]">
          {loadError !== null && (
            <AppButton variant="secondary" onClick={() => void load()}>云端记录加载失败，重试</AppButton>
          )}
          {records.map((record) => {
            const tpl = templateOf(record.template as TemplateKey)
            const teams = record.teams || []
            const teamA = teams[0]
            const teamB = teams[1]
            const games = record.game_history ?? []
            const sequence = gameSequence(games)
            const {a, b} = matchResult(teams, games)
            return (
              <Card key={record.id} className="flex items-center gap-[12px] p-[14px]">
                <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                  <p className="text-[14px] font-bold leading-[1.2] text-t1">{tpl.name}</p>
                  <p className="ellipsis text-[10px] leading-[1.4] text-t3">
                    {teamA?.name || '主队'} 对 {teamB?.name || '客队'}{sequence ? ' · ' + sequence : ''}
                  </p>
                  {record.pending && <p className="text-[10px] leading-[1.4] text-t3">待同步</p>}
                </div>
                {/* 右侧大分：比分主色 20，日期压到 9 不抢主数字 */}
                <div className="flex shrink-0 flex-col items-end gap-[4px]">
                  <p className="num text-[20px] font-black leading-none text-brand">
                    {a} : {b}
                  </p>
                  <p className="num text-[9px] leading-none text-t5">{formatDate(record.created_at)}</p>
                </div>
              </Card>
            )
          })}
          {history && hasMore && (
            <AppButton variant="secondary" loading={loadingMore} onClick={() => void load(history.page + 1)}>
              加载更多
            </AppButton>
          )}
        </div>
      )}
    </Screen>
  )
}
