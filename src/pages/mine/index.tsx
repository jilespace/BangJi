// @title 我的
import {useCallback, useEffect, useRef, useState} from 'react'
import Taro, {useDidShow} from '@tarojs/taro'

import {useAuth} from '@/contexts/AuthContext'
import {getProfileStats} from '@/db/api'
import {errorMessage} from '@/client/bangji'
import {cx} from '@/utils/cx'
import {formatThousands, scoreTone} from '@/utils/format'

import {Disclaimer} from '@/components/Disclaimer'
import {ProfileCard} from '@/components/ProfileCard'
import {ProfileEditModal} from '@/components/ProfileEditModal'
import {AppTabBar} from '@/components/layout/AppTabBar'
import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {EmptyState} from '@/components/ui/EmptyState'
import {Icon} from '@/components/ui/Icon'
import type {IconName} from '@/components/ui/iconNames'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import {SectionTitle} from '@/components/ui/Typography'
import type {NumTone} from '@/components/ui/Typography'

/** 我的战绩汇总 */
interface MyStats {
  rooms: number
  wins: number
  loses: number
  net: number
}

interface MenuItem {
  key: string
  label: string
  icon: IconName
  url: string
}

const MENUS: MenuItem[] = [
  {key: 'history', label: '历史房间', icon: 'history', url: '/pages/history/index'},
  {key: 'scoreboard', label: '计分历史', icon: 'scoreboard', url: '/pages/scoreboard/history/index'},
  {key: 'about', label: '关于与免责声明', icon: 'info', url: '/pages/about/index'}
]

/** 净额语义色：正=红（涨）/ 负=绿（跌）/ 零=灰（03-pages §0.3，红绿只用于分数） */
const TONE_TEXT: Record<NumTone, string> = {
  plain: 'text-t1',
  gold: 'text-gold',
  pos: 'text-win',
  neg: 'text-loss',
  zero: 'text-zero',
  brand: 'text-brand'
}

export default function Mine() {
  const {user, loading, authError, refreshProfile} = useAuth()
  const userId = user?.id
  /** null = 还没拿到数据 → 渲染骨架；拿到后即使是 0 也照常显示 0 */
  const [stats, setStats] = useState<MyStats | null>(null)
  const [editing, setEditing] = useState(false)
  /** useDidShow 是否已经跑过首屏（避免挂载时和 useEffect 各请求一次） */
  const statsLoadedRef = useRef(false)

  const loadStats = useCallback(async () => {
    if (!userId) return
    try {
      const stats = await getProfileStats()
      setStats({rooms: stats.roomCount, wins: stats.wins, loses: stats.losses, net: stats.totalScore})
    } catch (error) {
      Taro.showToast({title: errorMessage(error), icon: 'none'})
    }
  }, [userId])

  // auth 是异步的：user 到位后必须再取一次，否则首屏 didShow 早于登录完成会一直停在骨架
  useEffect(() => {
    loadStats()
  }, [loadStats])

  // 从其它页面回来时刷新（此时首屏请求已发出，用 ref 避免挂载时重复请求一次）
  useDidShow(() => {
    if (statsLoadedRef.current) loadStats()
    else statsLoadedRef.current = true
  })

  const tabBar = <AppTabBar active="mine" />

  if (loading) {
    return (
      <Screen footer={tabBar}>
        <Loading tip="正在读取你的资料与战绩" />
      </Screen>
    )
  }

  if (!user) {
    return (
      <Screen footer={tabBar}>
        <PageHeader title="我的" titleClassName="text-[22px] leading-[28px] font-black" />
        <EmptyState
          variant="centered"
          icon="user"
          title="登录状态未就绪"
          desc={authError || '请重试微信登录'}
          action={
            <AppButton variant="secondary" onClick={refreshProfile}>
              重试登录
            </AppButton>
          }
        />
      </Screen>
    )
  }

  const games = stats ? stats.wins + stats.loses : 0
  const netTone: NumTone = stats ? scoreTone(stats.net) : 'zero'
  const netText = stats ? (stats.net > 0 ? `+${formatThousands(stats.net)}` : formatThousands(stats.net)) : ''

  const statItems = [
    {key: 'rooms', label: '参与房间', value: stats?.rooms, tone: 'text-t1'},
    {key: 'wins', label: '累计赢局', value: stats?.wins, tone: 'text-win'},
    {key: 'loses', label: '累计输局', value: stats?.loses, tone: 'text-loss'}
  ]

  return (
    <Screen footer={tabBar}>
      <PageHeader
        title="我的"
        titleClassName="text-[22px] leading-[28px] font-black"
        right={
          // 页头设置（视觉 36 r12）：复用同一个资料弹层，避免出现第二个空的设置页
          <Pressable className="icon-btn icon-btn--36 icon-btn--raised rounded-[12px]" hover="none" onClick={() => setEditing(true)}>
            <Icon name="settings" size={18} className="text-t2" />
          </Pressable>
        }
      />

      <ProfileCard variant="mine" onSaved={loadStats} onEdit={() => setEditing(true)} />

      {/* 累计净额区（设计稿 node 2:1317：直接落在画布上，不套卡片） */}
      <div className="flex flex-col gap-[6px] pt-[20px]">
        <SectionTitle label="LIFETIME · 累计净额" />
        {stats ? (
          <p className={cx('num text-stat-xl font-black leading-[1.18]', TONE_TEXT[netTone])}>{netText}</p>
        ) : (
          <div className="w-[168px] h-[52px] rounded-[10px] bg-raised2 animate-pulse" />
        )}
        {stats ? (
          <p className="text-[10px] text-t3 leading-[1.4]">
            参与 {stats.rooms} 个房间 · {games} 场
          </p>
        ) : (
          <div className="w-[120px] h-[14px] rounded-[4px] bg-raised2 animate-pulse" />
        )}
      </div>

      {/* 统计区（设计稿 node 2:1321：三列 110×70，p12 r14，值 22 / 标签 9） */}
      <div className="flex gap-[10px] pt-[18px]">
        {statItems.map((item) => (
          <Card key={item.key} className="flex-1 flex flex-col gap-[6px] p-[12px] rounded-[14px]">
            {item.value === undefined ? (
              <div className="w-[48px] h-[27px] rounded-[6px] bg-raised2 animate-pulse" />
            ) : (
              <p className={cx('num text-[22px] font-black leading-[1.2]', item.tone)}>{item.value}</p>
            )}
            <p className="text-[9px] text-t4 leading-[1.2]">{item.label}</p>
          </Card>
        ))}
      </div>

      {/* 菜单区（设计稿 node 2:1331：3 行 × 52 裸行，无卡片无分隔线） */}
      <div className="flex flex-col pt-[18px]">
        {MENUS.map((item) => (
          <Pressable
            key={item.key}
            className="flex items-center gap-[12px] h-[52px]"
            hover="press"
            onClick={() => Taro.navigateTo({url: item.url})}>
            <Icon name={item.icon} size={18} className="text-t2" />
            <p className="flex-1 min-w-0 text-[14px] font-medium text-t1 leading-[1.2]">{item.label}</p>
            <Icon name="chevron-right" size={16} className="text-t5" />
          </Pressable>
        ))}
      </div>

      <div className="spacer" />
      <Disclaimer />

      <ProfileEditModal
        visible={editing}
        onClose={() => setEditing(false)}
        onSaved={loadStats}
      />
    </Screen>
  )
}
