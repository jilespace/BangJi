// @title 计分历史
import {useCallback, useState} from 'react'
import Taro, {useDidShow} from '@tarojs/taro'

import {getScoreboardRecords} from '@/db/api'
import {errorMessage} from '@/client/bangji'
import type {ScoreboardRecord} from '@/db/types'
import {formatDate, formatTime} from '@/utils/format'
import {type TemplateKey, templateOf} from '@/utils/scoreboard'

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
function gameSequence(record: ScoreboardRecord): string {
  const games = record.game_history || []
  if (games.length === 0) return '未记录逐局比分'
  return games
    .slice(0, 4)
    .map((game) => `${game.a}:${game.b}`)
    .join(' / ')
    .concat(games.length > 4 ? ' …' : '')
}

export default function ScoreboardHistory() {
  const [records, setRecords] = useState<ScoreboardRecord[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setRecords(await getScoreboardRecords())
    } catch (error) {
      Taro.showToast({title: errorMessage(error), icon: 'none'})
    } finally {
      setLoading(false)
    }
  }, [])

  useDidShow(() => {
    load()
  })

  const latest = records[0]
  const meta =
    records.length === 0
      ? '还没有保存过的战绩'
      : `共 ${records.length} 场 · 最近一次 ${latest ? recentLabel(latest.created_at) : ''}`

  return (
    <Screen>
      <PageHeader title="计分历史" meta={meta} onBack={() => Taro.navigateBack()} />

      {loading ? (
        <Loading tip="正在读取计分历史" />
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
          {records.map((record) => {
            const tpl = templateOf(record.template as TemplateKey)
            const teams = record.teams || []
            const teamA = teams[0]
            const teamB = teams[1]
            return (
              <Card key={record.id} className="flex items-center gap-[12px] p-[14px]">
                <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
                  <p className="text-[14px] font-bold leading-[1.2] text-t1">{tpl.name}</p>
                  <p className="ellipsis text-[10px] leading-[1.4] text-t3">
                    {teamA?.name || '主队'} 对 {teamB?.name || '客队'} · {gameSequence(record)}
                  </p>
                </div>
                {/* 右侧大分：局分主色 20，日期压到 9 不抢主数字 */}
                <div className="flex shrink-0 flex-col items-end gap-[4px]">
                  <p className="num text-[20px] font-black leading-none text-brand">
                    {teamA?.games ?? 0} : {teamB?.games ?? 0}
                  </p>
                  <p className="num text-[9px] leading-none text-t5">{formatDate(record.created_at)}</p>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </Screen>
  )
}
