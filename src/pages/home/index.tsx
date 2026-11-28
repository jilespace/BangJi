// @title 帮记
import {useCallback, useEffect, useState} from 'react'
import Taro, {useDidShow} from '@tarojs/taro'

import {useAuth, useScoreboardAccount} from '@/contexts/AuthContext'
import {getActiveRoom} from '@/db/api'
import {errorMessage} from '@/client/bangji'
import {parseRoomCode} from '@/utils/roomCode'
import {loadSession} from '@/utils/scoreboard'
import {formatRoomCode, formatThousands, scoreTone} from '@/utils/format'

import {Disclaimer} from '@/components/Disclaimer'
import {AppTabBar} from '@/components/layout/AppTabBar'
import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {EmptyState} from '@/components/ui/EmptyState'
import {Field} from '@/components/ui/Form'
import {Icon} from '@/components/ui/Icon'
import {StatusPill} from '@/components/ui/Labels'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import {Metric} from '@/components/ui/Typography'

/** 首页需要的是「聚合快照」：房间 + 我的成员行 + 当前局注池（03-pages §S1 数据位） */
interface ActiveRoomInfo {
  id: string
  name: string
  code: string
  roundNo: number
  pot: number
  myScore: number
  memberCount: number
  playedCount: number
  gameType: string
}

const GAME_TYPE_LABEL: Record<string, string> = {
  zjh: '炸金花',
  billiards8: '中式八球',
  cardbook: '打牌记账',
  chase: '追分'
}

export default function Home() {
  const {user, profile, loading, authError, refreshProfile} = useAuth()
  const scoreboardAccount = useScoreboardAccount()
  const userId = user?.id
  const [code, setCode] = useState('')
  const [activeRoom, setActiveRoom] = useState<ActiveRoomInfo | null>(null)
  const [hasScoreboard, setHasScoreboard] = useState(false)

  const loadActive = useCallback(async () => {
    if (!userId) return
    try {
      const {room, pot, myScore, memberCount} = await getActiveRoom()
      setActiveRoom(room ? {
        id: String(room.id), name: room.name, code: room.roomCode, roundNo: room.roundNo,
        pot, myScore, memberCount, playedCount: room.playedCount, gameType: room.gameType
      } : null)
    } catch (error) {
      Taro.showToast({title: errorMessage(error), icon: 'none'})
    }
  }, [userId])

  useEffect(() => {
    void loadActive()
  }, [loadActive])

  useEffect(() => {
    setHasScoreboard(!!loadSession(scoreboardAccount))
  }, [scoreboardAccount])

  useDidShow(() => {
    loadActive()
    setHasScoreboard(!!loadSession(scoreboardAccount))
  })

  const goCreate = useCallback(() => {
    if (userId) Taro.navigateTo({url: '/pages/room-create/index'})
    else void refreshProfile()
  }, [userId, refreshProfile])

  const handleJoin = useCallback((input?: string) => {
    const roomCode = parseRoomCode(input ?? code)
    if (!roomCode) {
      Taro.showToast({title: '请输入 6 位房间码', icon: 'none'})
      return
    }
    Taro.navigateTo({url: '/pages/join/index?r=' + roomCode})
  }, [code])

  const handleScan = useCallback(async () => {
    try {
      const scanned = await Taro.scanCode({onlyFromCamera: false})
      const roomCode = parseRoomCode(scanned.path) || parseRoomCode(scanned.result)
      if (roomCode) handleJoin(roomCode)
      else Taro.showToast({title: '没识别到房间码', icon: 'none'})
    } catch {
      // 用户取消扫码时留在当前页面。
    }
  }, [handleJoin])

  const needProfile = !!profile && !profile.configured

  if (loading) {
    return (
      <Screen footer={<AppTabBar active="home" />}>
        <Loading tip="正在准备你的记分本" />
      </Screen>
    )
  }

  return (
    <Screen footer={<AppTabBar active="home" />}>
      <PageHeader
        eyebrow="PARTY LEDGER · 聚会记分"
        title="帮记"
        titleClassName="text-[26px] leading-[32px] font-black tracking-[1.2px]"
        right={
          <Pressable className="icon-btn icon-btn--40 icon-btn--raised" hover="none" onClick={handleScan}>
            <Icon name="scan" size={20} className="text-t2" />
          </Pressable>
        }
      />

      <div className="flex flex-col gap-[14px]">
        {authError && !userId ? (
          <Pressable className="card card--inset p-[14px]" onClick={refreshProfile}>
            <p className="text-[12px] text-t2">{authError} · 点击重试</p>
          </Pressable>
        ) : null}
        {needProfile ? (
          <Pressable
            className="flex items-center gap-[10px] px-[14px] h-[56px] rounded-[14px] bg-surface border border-line"
            onClick={() => Taro.navigateTo({url: '/pages/mine/index'})}>
            <Icon name="user" size={18} className="text-brand" />
            <div className="flex-1 min-w-0">
              <p className="text-[13px] text-t1 font-bold leading-[1.2]">完善头像与昵称</p>
              <p className="text-[10px] text-t4 leading-[1.4] mt-[2px]">好友在房间里才认得出你</p>
            </div>
            <Icon name="chevron-right" size={16} className="text-t5" />
          </Pressable>
        ) : null}

        {activeRoom ? (
          <Card variant="room" onClick={() => Taro.navigateTo({url: `/pages/room/index?id=${activeRoom.id}`})}>
            <div className="flex items-center justify-between gap-[10px]">
              <StatusPill>进行中</StatusPill>
              <p className="num text-[11px] text-t4 tracking-[0.8px]">
                {GAME_TYPE_LABEL[activeRoom.gameType] ?? '对局'} · 房间码 {formatRoomCode(activeRoom.code)}
              </p>
            </div>

            <p className="text-[19px] font-bold text-t1 leading-[1.3] mt-[14px] ellipsis">{activeRoom.name}</p>

            <div className="flex items-start gap-[14px] mt-[16px]">
              <div className="flex-1 min-w-0">
                <Metric label={activeRoom.gameType === 'zjh' ? '当前局数' : activeRoom.gameType === 'cardbook' ? '已记笔数' : '已结算局数'} value={activeRoom.gameType === 'zjh' ? activeRoom.roundNo : activeRoom.playedCount} size="stat28" />
              </div>
              <div className="flex-1 min-w-0">
                <Metric label={activeRoom.gameType === 'zjh' ? '本局注池' : '房间人数'} value={formatThousands(activeRoom.gameType === 'zjh' ? activeRoom.pot : activeRoom.memberCount)} size="stat28" tone="gold" />
              </div>
              <div className="flex-1 min-w-0">
                <Metric
                  label="我的净额"
                  value={activeRoom.myScore > 0 ? `+${formatThousands(activeRoom.myScore)}` : formatThousands(activeRoom.myScore)}
                  size="stat28"
                  tone={scoreTone(activeRoom.myScore)}
                />
              </div>
            </div>

            <div className="mt-[16px]">
              <AppButton
                variant="primary"
                trailingIcon="arrow-right"
                className="h-[48px] rounded-[14px]"
                onClick={() => Taro.navigateTo({url: `/pages/room/index?id=${activeRoom.id}`})}>
                继续记分
              </AppButton>
            </div>
          </Card>
        ) : (
          <EmptyState
            icon="empty-room"
            title="还没有进行中的房间"
            desc="创建一局，或用好友的 6 位房间码进入"
            action={
              <AppButton variant="primary" onClick={goCreate}>
                创建房间
              </AppButton>
            }
          />
        )}

        {activeRoom ? (
          <Card
            className="flex items-center gap-[12px] h-[64px] p-[16px]"
            onClick={goCreate}>
            <div className="flex items-center justify-center w-[36px] h-[36px] rounded-[10px] bg-brand-soft shrink-0">
              <Icon name="plus" size={18} className="text-brand" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-bold text-t1 leading-[1.2]">创建房间</p>
              <p className="text-[11px] text-t4 leading-[1.4] mt-[2px]">新建一局，生成 6 位房间码</p>
            </div>
            <Icon name="chevron-right" size={16} className="text-t5" />
          </Card>
        ) : null}

        <Card className="p-[16px]">
          <p className="text-[10px] text-t4 leading-none mb-[12px]">输入房间码加入</p>
          <div className="flex items-center gap-[10px]">
            <Field
              value={code}
              onChange={setCode}
              placeholder="6 位数字"
              code
              type="number"
              maxLength={6}
              className="flex-1 h-[46px]"
            />
            <AppButton
              variant="secondary"
              className="w-[88px] h-[46px] shrink-0"
              onClick={() => handleJoin()}>
              加入
            </AppButton>
          </div>
        </Card>

        <div className="flex gap-[10px]">
          <QuickEntry
            icon="scoreboard"
            title="计分板"
            desc="6 种运动模板"
            onClick={() =>
              Taro.navigateTo({
                url: hasScoreboard ? '/pages/scoreboard/board/index?restored=1' : '/pages/scoreboard/select/index'
              })
            }
          />
          <QuickEntry
            icon="history"
            title="历史房间"
            desc="全部对局回放"
            onClick={() => Taro.navigateTo({url: '/pages/history/index'})}
          />
        </div>
      </div>

      <div className="spacer" />
      <Disclaimer />
    </Screen>
  )
}

interface QuickEntryProps {
  icon: 'scoreboard' | 'history'
  title: string
  desc: string
  onClick: () => void
}

/** 快捷入口（S1 3.4：两列，图标 20 + 标题 13 + 副标 10） */
function QuickEntry({icon, title, desc, onClick}: QuickEntryProps) {
  return (
    <Card className="flex-1 flex flex-col gap-[8px] p-[14px]" onClick={onClick}>
      <Icon name={icon} size={20} className="text-t2" />
      <p className="text-[13px] font-bold text-t1 leading-[1.2]">{title}</p>
      <p className="text-[10px] text-t4 leading-[1.3]">{desc}</p>
    </Card>
  )
}
