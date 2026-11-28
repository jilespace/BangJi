// @title 房间
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import Taro, {useDidShow, useShareAppMessage, useShareTimeline} from '@tarojs/taro'

import {useAuth} from '@/contexts/AuthContext'
import {
  archiveRoom,
  changeWinner,
  deleteBet,
  kickMember,
  leaveRoom,
  placeBet,
  previewRound,
  settleRound,
  transferOwner,
  undoLastRound,
  type TeaConfig
} from '@/db/api'
import type {Bet, RoomMember} from '@/db/types'
import {profileMapOf, type SettlementDetail} from '@/db/roomData'
import {useRoomView} from '@/hooks/useRoomView'
import {useProfileOnboard} from '@/hooks/useProfileOnboard'
import {cx} from '@/utils/cx'
import {formatRoomCode, formatThousands} from '@/utils/format'

import {ChipRail, MiniChipStack, pickMiniDenoms, type ChipCompositionItem} from '@/components/chip'
import {CustomBetModal} from '@/components/CustomBetModal'
import {Disclaimer} from '@/components/Disclaimer'
import {FinalSettlement, type RankedMember, type RoundSettlement, type TeaStats} from '@/components/FinalSettlement'
import {InviteModal} from '@/components/InviteModal'
import {Screen} from '@/components/layout/Screen'
import {MemberPicker, type MemberWithProfile} from '@/components/MemberPicker'
import {MoreMenu} from '@/components/MoreMenu'
import {ProfileEditModal} from '@/components/ProfileEditModal'
import {RollingNumber} from '@/components/RollingNumber'
import {SettleConfirm} from '@/components/SettleConfirm'
import {TeaSettingsModal} from '@/components/TeaSettingsModal'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {EmptyState} from '@/components/ui/EmptyState'
import {Icon} from '@/components/ui/Icon'
import {TagGold} from '@/components/ui/Labels'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import {Metric, SectionTitle} from '@/components/ui/Typography'
import {FlowRow, MemberRow, type MemberRowData} from './parts'

type PickerMode = 'bet' | 'currentWinner' | 'winner' | 'transfer' | 'kick' | null

/** 结算飘字（.an-float）时长为 1.2s：飘完再升结算面板，让「钱进兜里」这一步被看见 */
const FLOAT_MS = 1200

function pad2(value: number): string {
  return String(Math.max(1, Math.trunc(value))).padStart(2, '0')
}

/** 本局下注按面额聚合：注池迷你堆、构成文案、结算筹码堆都从这一份数据派生 */
function compositionOf(list: Bet[]): ChipCompositionItem[] {
  const counts = new Map<number, number>()
  list.forEach((bet) => counts.set(bet.amount, (counts.get(bet.amount) ?? 0) + 1))
  return [...counts.entries()].map(([denom, count]) => ({denom, count}))
}

/** 注池构成文案：`100×2 · 50×1`（与迷你筹码堆同样只取最大的三种面额） */
function compositionText(items: ChipCompositionItem[], limit = 3): string {
  return [...items]
    .filter((item) => item.count > 0)
    .sort((a, b) => b.denom - a.denom)
    .slice(0, limit)
    .map((item) => `${item.denom}×${item.count}`)
    .join(' · ')
}

export default function RoomPage() {
  const {user} = useAuth()
  const {showOnboard, setShowOnboard, triggerCheck, handleSkip} = useProfileOnboard()
  const roomId = useMemo(() => Taro.getCurrentInstance().router?.params?.id || '', [])
  const autoInvite = useMemo(() => Taro.getCurrentInstance().router?.params?.invite === '1', [])

  const {view, loading, loadError, refresh: loadAll} = useRoomView(roomId)
  const room = view?.room ?? null
  const members = useMemo(() => view?.members ?? [], [view])
  const bets = useMemo(() => view?.bets ?? [], [view])
  const profileMap = useMemo(() => profileMapOf(view?.profiles ?? []), [view])

  const [showInvite, setShowInvite] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const [showCustom, setShowCustom] = useState(false)
  const [quote, setQuote] = useState<{roundNo: number; winnerId?: string; detail?: SettlementDetail} | null>(null)
  const [showProfileEdit, setShowProfileEdit] = useState(false)
  const [showFinal, setShowFinal] = useState(false)
  const [showTea, setShowTea] = useState(false)

  const [pickerMode, setPickerMode] = useState<PickerMode>(null)
  const [proxyTarget, setProxyTarget] = useState<string | null>(null)
  /** 下注轨当前选中的面额（最后一次点的那个，选中环形变随它走） */
  const [lastDenom, setLastDenom] = useState<number | null>(null)
  /** 结算飘字金额；1.2s 后清空并升起 S6 结算面板 */
  const [winFloat, setWinFloat] = useState<number | null>(null)
  const [settledRound, setSettledRound] = useState<RoundSettlement | null>(null)

  const floatTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const displayMembers: (RoomMember & {nickname: string; avatar: string})[] = useMemo(() => {
    return members.map((member) => {
      const profile = profileMap[member.openid]
      return {...member, nickname: profile?.nickname || '微信用户', avatar: profile?.avatar || ''}
    })
  }, [members, profileMap])

  const memberProfiles: MemberWithProfile[] = useMemo(
    () => displayMembers.map((member) => ({openid: member.openid, nickname: member.nickname, avatar: member.avatar})),
    [displayMembers]
  )

  const rankedForFinal: RankedMember[] = useMemo(
    () =>
      displayMembers.map((member) => ({
        openid: member.openid,
        nickname: member.nickname,
        avatar: member.avatar,
        total_score: member.total_score,
        win_rounds: member.win_rounds,
        lose_rounds: member.lose_rounds,
        bet_count: member.bet_count
      })),
    [displayMembers]
  )

  const myBetCounts = useMemo(() => {
    const map: Record<number, number> = {}
    const target = proxyTarget || user?.id || ''
    bets.filter((bet) => bet.target_openid === target).forEach((bet) => {
      map[bet.amount] = (map[bet.amount] || 0) + 1
    })
    return map
  }, [bets, proxyTarget, user])

  const pot = view?.pot ?? 0
  const isOwner = !!members.find((member) => member.openid === user?.id && member.role === 'owner')
  const proxyMode = room?.proxy_mode || false

  const myLastBet = bets.find((bet) => bet.operator_openid === user?.id) ?? null
  const canUndoBet = !!myLastBet && room?.status === 'active'

  // 感谢金配置与归属人信息
  const teaConfig: TeaConfig = useMemo(
    () => ({
      enabled: room?.tea_enabled || false,
      mode: (room?.tea_mode as 'ratio' | 'fixed') || 'ratio',
      ratio: room?.tea_ratio ?? 10,
      fixed: room?.tea_fixed ?? 10,
      cap: room?.tea_cap ?? 100,
      owner: room?.tea_owner_openid || ''
    }),
    [room]
  )
  const currentRoundHasBets = bets.length > 0
  const bettingLocked = room?.status !== 'active'

  /** 本局注池构成（迷你筹码堆 / 构成文案 / S6 筹码堆共用） */
  const composition = useMemo(() => compositionOf(bets), [bets])
  const miniDenoms = useMemo(() => pickMiniDenoms(composition, 3), [composition])
  const miniText = useMemo(() => compositionText(composition), [composition])
  const settledRoundCount = room?.played_count ?? 0

  const loadQuote = useCallback(async (roundNo: number, winnerId?: string) => {
    const result = await previewRound(roomId, roundNo, winnerId)
    if (result.ok) {
      setQuote({roundNo, winnerId, detail: result.data})
    } else if (result.code === 'WINNER_HAS_NO_BETS' && isOwner && !winnerId) {
      setQuote({roundNo})
      setPickerMode('currentWinner')
    } else {
      Taro.showToast({title: result.error, icon: 'none'})
    }
  }, [roomId, isOwner])

  // 成员行：按累计净额降序（自己那行始终带信号条高亮）
  const memberRows: MemberRowData[] = useMemo(
    () =>
      displayMembers
        .map((member) => ({
          openid: member.openid,
          nickname: member.nickname,
          avatar: member.avatar,
          role: member.role,
          isMe: member.openid === user?.id,
          isTeaOwner: teaConfig.enabled && member.openid === room?.tea_owner_openid,
          winRounds: member.win_rounds,
          loseRounds: member.lose_rounds,
          roundBet: member.round_bet,
          teaTotal: member.tea_total,
          // 口径沿用旧实现：累计净额不含本局已投进注池的部分
          score: member.total_score - member.round_bet
        }))
        .sort((a, b) => b.score - a.score),
    [displayMembers, user, teaConfig, room]
  )

  // 本局流水：按成员聚合（一注一行会让 24 注把整屏顶穿）
  const flowRows = useMemo(() => {
    const grouped = new Map<string, {nickname: string; count: number; amount: number}>()
    bets.forEach((bet) => {
      const row = grouped.get(bet.target_openid) ?? {
        nickname: profileMap[bet.target_openid]?.nickname || '玩家',
        count: 0,
        amount: 0
      }
      row.count += 1
      row.amount += bet.amount
      grouped.set(bet.target_openid, row)
    })
    return [...grouped.entries()].map(([openid, row]) => ({openid, ...row})).sort((a, b) => b.amount - a.amount)
  }, [bets, profileMap])

  // 最终结算面板的感谢金统计
  const teaStats: TeaStats | null = useMemo(() => {
    if (!room?.tea_enabled) return null
    const ownerId = room.tea_owner_openid || ''
    const ownerMember = members.find((member) => member.openid === ownerId)
    return {
      enabled: true,
      ownerName: profileMap[ownerId]?.nickname || '房主',
      ownerAvatar: profileMap[ownerId]?.avatar || '',
      teaTotal: ownerMember?.tea_total || 0,
      collectedRounds: view?.teaCollectedRounds ?? 0,
      totalRounds: room.played_count,
      potFlow: view?.totalSettledPot ?? 0
    }
  }, [room, members, view, profileMap])

  const finalShown = useRef(false)
  useEffect(() => {
    if (!room) return
    if (room.game_type === 'billiards8' || room.game_type === 'cardbook') {
      const page = room.game_type === 'billiards8' ? 'billiards' : 'cardbook'
      Taro.redirectTo({url: '/pages/' + page + '/index?id=' + roomId + (autoInvite ? '&invite=1' : '')})
    } else if (room.status === 'archived' && !finalShown.current) {
      finalShown.current = true
      setShowFinal(true)
    }
  }, [room, roomId, autoInvite])

  useEffect(() => {
    if (autoInvite) setShowInvite(true)
  }, [autoInvite])

  useDidShow(() => Taro.showShareMenu({withShareTicket: false}))

  useEffect(() => {
    if (!loading) triggerCheck()
  }, [loading, triggerCheck])

  useEffect(() => {
    return () => {
      if (floatTimer.current) clearTimeout(floatTimer.current)
    }
  }, [])

  useShareAppMessage(() => ({
    title: `我在${room?.name || '帮记'}等你，一起来记分`,
    path: `/pages/join/index?r=${room?.room_code || ''}`
  }))
  useShareTimeline(() => ({
    title: `我在${room?.name || '帮记'}等你，一起来记分`
  }))

  const handleBack = useCallback(() => {
    if (Taro.getCurrentPages().length > 1) Taro.navigateBack()
    else Taro.reLaunch({url: '/pages/home/index'})
  }, [])

  const handleChip = useCallback(
    async (amount: number) => {
      if (!roomId || !room || !user) return
      if (proxyMode && !proxyTarget) {
        setPickerMode('bet')
        return
      }
      setLastDenom(amount)
      const target = proxyMode ? proxyTarget || undefined : undefined
      const res = await placeBet(roomId, room.round_no, amount, target)
      if (res.error) {
        Taro.showToast({title: res.error, icon: 'none'})
      }
      loadAll()
    },
    [roomId, room, user, proxyMode, proxyTarget, loadAll]
  )

  const handleCustomConfirm = useCallback(
    async (amount: number) => {
      setShowCustom(false)
      handleChip(amount)
    },
    [handleChip]
  )

  // 记分撤回：撤销当前下注对象在本局的最近一次下注
  const handleUndoBet = useCallback(async () => {
    if (!myLastBet) return
    const res = await deleteBet(roomId, myLastBet.round_no, myLastBet.bet_id)
    if (res.error) {
      Taro.showToast({title: res.error, icon: 'none'})
    } else {
      Taro.showToast({title: '已撤回', icon: 'success'})
    }
    loadAll()
  }, [roomId, myLastBet, loadAll])

  /** 结算成功后的两段式反馈：先飘 +N，1.2s 后再升 S6 结算面板 */
  const celebrateRound = useCallback((payload: RoundSettlement, net: number) => {
    setWinFloat(net)
    if (floatTimer.current) clearTimeout(floatTimer.current)
    floatTimer.current = setTimeout(() => {
      setWinFloat(null)
      setSettledRound(payload)
    }, FLOAT_MS)
  }, [])

  const submitSettlement = useCallback(async (roundNo: number, winnerId?: string) => {
    setQuote(null)
    const result = await settleRound(roomId, roundNo, winnerId)
    if (!result.ok) {
      Taro.showToast({title: result.error, icon: 'none'})
    } else {
      const detail = result.data
      const winner = String(detail.winnerId)
      const recipient = detail.teaRecipientId == null ? '' : String(detail.teaRecipientId)
      celebrateRound({
        roundNo, pot: detail.pot, teaEnabled: detail.rule.enabled,
        winner: {
          openid: winner, nickname: profileMap[winner]?.nickname || '玩家',
          avatar: profileMap[winner]?.avatar || '', net: detail.net, tea: detail.teaAmount
        },
        teaOwnerName: profileMap[recipient]?.nickname || '',
        composition: Object.entries(detail.chips).map(([denom, count]) => ({denom: Number(denom), count}))
      }, detail.net)
    }
    await loadAll()
  }, [roomId, profileMap, celebrateRound, loadAll])

  const handleRejectWinner = useCallback(() => setPickerMode('currentWinner'), [])

  /** S6 的「修正本局（房主）」：同样复用 change_winner 的选人流程 */
  const handleFixWinner = useCallback(() => {
    setSettledRound(null)
    setShowFinal(false)
    setPickerMode('winner')
  }, [])

  const handleMoreAction = useCallback(
    (key: string) => {
      setShowMore(false)
      if (key === 'flow') {
        Taro.navigateTo({url: `/pages/history-detail/index?id=${roomId}`})
      } else if (key === 'tea') {
        setShowTea(true)
      } else if (key === 'undo') {
        Taro.showModal({
          title: '撤销上一局',
          content: '将回滚上一局的所有结算，确定吗？',
          confirmText: '撤销',
          cancelText: '取消',
          success: async (r) => {
            if (r.confirm) {
              const roundNo = view?.lastSettlement?.round_no
              if (roundNo == null) {
                Taro.showToast({title: '没有可撤销的结算', icon: 'none'})
                return
              }
              const res = await undoLastRound(roomId, roundNo)
              if (res.error) Taro.showToast({title: res.error, icon: 'none'})
              else Taro.showToast({title: '已撤销', icon: 'success'})
              loadAll()
            }
          }
        })
      } else if (key === 'change_winner') {
        setPickerMode('winner')
      } else if (key === 'leave') {
        handleLeave()
      } else if (key === 'transfer') {
        setPickerMode('transfer')
      } else if (key === 'kick') {
        setPickerMode('kick')
      } else if (key === 'archive') {
        Taro.showModal({
          title: '解散房间',
          content: '解散后本房间不可再加入、不可继续记分，确定解散？',
          confirmText: '解散',
          cancelText: '取消',
          // 原生 showModal 只能传色值：设计稿 §0.5 规定危险确认键用红色 #D6482B
          confirmColor: '#D6482B',
          success: async (r) => {
            if (r.confirm) {
              const res = await archiveRoom(roomId)
              if (res.error) Taro.showToast({title: res.error, icon: 'none'})
              else {
                Taro.showToast({title: '已解散', icon: 'success'})
                loadAll()
              }
            }
          }
        })
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [roomId, view?.lastSettlement?.round_no, loadAll]
  )

  const handleLeave = useCallback(async () => {
    if (!roomId) return
    const res = await leaveRoom(roomId)
    if (res.code === 'OWNER_MUST_TRANSFER') {
      Taro.showToast({title: '请先转让房主', icon: 'none'})
      setPickerMode('transfer')
      return
    }
    if (res.error) {
      Taro.showToast({title: res.error, icon: 'none'})
      return
    }
    Taro.showToast({title: '已退出房间', icon: 'success'})
    setTimeout(() => Taro.reLaunch({url: '/pages/home/index'}), 600)
  }, [roomId])

  const handlePickerSelect = useCallback(
    async (openid: string) => {
      const mode = pickerMode
      setPickerMode(null)
      if (mode === 'bet') {
        setProxyTarget(openid)
      } else if (mode === 'currentWinner' && quote) {
        setQuote(null)
        await loadQuote(quote.roundNo, openid)
      } else if (mode === 'winner') {
        const roundNo = view?.lastSettlement?.round_no
        if (roundNo == null) {
          Taro.showToast({title: '没有可修正的结算', icon: 'none'})
          return
        }
        const res = await changeWinner(roomId, roundNo, openid)
        if (res.error) Taro.showToast({title: res.error, icon: 'none'})
        else Taro.showToast({title: '已修改赢家', icon: 'success'})
        loadAll()
      } else if (mode === 'transfer') {
        const res = await transferOwner(roomId, openid)
        if (res.error) Taro.showToast({title: res.error, icon: 'none'})
        else Taro.showToast({title: '已转让房主', icon: 'success'})
        loadAll()
      } else if (mode === 'kick') {
        const res = await kickMember(roomId, openid)
        if (res.error) Taro.showToast({title: res.error, icon: 'none'})
        else Taro.showToast({title: '已移出', icon: 'success'})
        loadAll()
      }
    },
    [pickerMode, roomId, loadAll, quote, loadQuote, view?.lastSettlement?.round_no]
  )

  /** 点成员行：自己 → 改头像昵称；代记模式 → 选中下注对象；否则提示用筹码下注 */
  const handleMemberClick = useCallback(
    (member: MemberRowData) => {
      if (member.isMe) {
        setShowProfileEdit(true)
        return
      }
      if (proxyMode) {
        setProxyTarget(member.openid)
        return
      }
      Taro.showToast({title: '点自己的筹码下注', icon: 'none'})
    },
    [proxyMode]
  )

  const pickerTitle = useMemo(() => {
    if (pickerMode === 'currentWinner') return '选择本局赢家'
    if (pickerMode === 'winner') return '选择新的赢家'
    if (pickerMode === 'transfer') return '选择新的房主'
    if (pickerMode === 'kick') return '选择要移出的成员'
    return '为谁下注？'
  }, [pickerMode])

  const kickCandidates = useMemo(() => {
    return memberProfiles.filter((profile) => {
      const member = members.find((item) => item.openid === profile.openid)
      return member && !member.left_at && member.openid !== room?.owner_openid && member.round_bet === 0
    })
  }, [memberProfiles, members, room?.owner_openid])

  if (loading) {
    return (
      <Screen>
        <Loading tip="正在进入房间" />
      </Screen>
    )
  }

  if (!room) {
    return (
      <Screen>
        <EmptyState
          variant="centered"
          icon="empty-room"
          title="房间不存在或已解散"
          desc={loadError || '可能已被房主解散，或你没有加入这个房间'}
          action={
            <AppButton variant="primary" onClick={() => Taro.reLaunch({url: '/pages/home/index'})}>
              返回首页
            </AppButton>
          }
        />
      </Screen>
    )
  }

  const denoms: number[] = Array.isArray(room.denominations) ? room.denominations : []
  // 撤回行的三态：有可撤的注 / 本局已结算 / 这个下注对象本局还没下注
  const undoHint = canUndoBet
    ? `撤回我上次的注 · ${myLastBet?.amount ?? 0}`
    : bettingLocked
      ? '本局已结算，不可撤回'
      : '本局我还没有下注'

  return (
    <Screen
      footer={
        <div className="footbar">
          {/* 撤回行：设计稿 13 图标 + 11 文案；可点区域撑到 44 保证好点 */}
          <Pressable
            className="flex items-center justify-center gap-[6px] h-[44px]"
            hover={canUndoBet ? 'press' : 'none'}
            disabled={!canUndoBet}
            onClick={handleUndoBet}>
            <Icon name="backspace" size={14} className={canUndoBet ? 'text-t2' : 'text-t5'} />
            <p className={cx('text-[11px] leading-none', canUndoBet ? 'text-t2' : 'text-t5')}>{undoHint}</p>
          </Pressable>
          <div className="footbar__row">
            <div className="w-[104px] shrink-0">
              <AppButton
                variant="secondary"
                icon="more-dots"
                iconSize={18}
                className="h-[52px] rounded-[16px]"
                onClick={() => setShowMore(true)}>
                更多
              </AppButton>
            </div>
            <div className="flex-1">
              <AppButton variant="primary" disabled={!currentRoundHasBets || bettingLocked} onClick={() => loadQuote(room.round_no)}>
                结算本局
              </AppButton>
            </div>
          </div>
        </div>
      }>
      <PageHeader
        small
        title={room.name}
        meta={`NO. ${formatRoomCode(room.room_code)} · 第 ${pad2(room.round_no)} 局`}
        onBack={handleBack}
        right={
          <Pressable
            className="flex items-center gap-[5px] h-[32px] px-[12px] rounded-[16px] bg-raised"
            onClick={() => setShowInvite(true)}>
            <Icon name="share" size={14} className="text-t2" />
            <p className="text-[11px] text-t1 leading-none">邀请</p>
          </Pressable>
        }
      />

      <div className="flex flex-col gap-[16px] pb-[12px]">
        {/* 1 · 注池卡：全屏唯一发光元素，注池数字是这一屏的视觉焦点 */}
        <Card variant="pot" className="relative">
          <div className="flex items-start justify-between gap-[10px]">
            <Metric
              label="POT · 本局注池"
              size="metric"
              tone="gold"
              value={<RollingNumber value={pot} height={56} className="" />}
              className="min-w-0"
            />
            {room.tea_enabled ? (
              <TagGold>感谢金 {room.tea_mode === 'ratio' ? `${room.tea_ratio}%` : room.tea_fixed}</TagGold>
            ) : null}
          </div>

          <div className="flex items-center gap-[8px] mt-[14px]">
            <div className="w-[5px] h-[5px] rounded-full bg-brand shrink-0" />
            <p className="text-[11px] text-t4 leading-none ellipsis">
              {memberRows.length} 人 · 已结算 {settledRoundCount} 局 · {bets.length} 注在池
            </p>
          </div>

          <div className="flex items-center gap-[10px] mt-[10px]">
            {miniDenoms.length > 0 ? <MiniChipStack denoms={miniDenoms} /> : null}
            <p className="text-[10px] text-t5 leading-none ellipsis">
              {miniDenoms.length > 0 ? `构成 ${miniText}` : '本局还没有筹码进池'}
            </p>
          </div>

          {/* 结算飘字：+N 上浮淡出，1.2s 后由 celebrateRound 切到 S6 面板 */}
          {winFloat !== null ? (
            <p
              className={cx(
                'an-float num absolute right-[18px] top-[52px] text-[28px] font-bold leading-none',
                winFloat >= 0 ? 'text-win' : 'text-loss'
              )}>
              {winFloat >= 0 ? '+' : ''}
              {formatThousands(winFloat)}
            </p>
          ) : null}
        </Card>

        {/* 2 · 成员区：按累计净额降序，自己那行带信号条 */}
        <section className="flex flex-col gap-[8px]">
          <SectionTitle label="PLAYERS · 累计净额" aside={`${memberRows.length} 人`} />
          <div className="flex flex-col gap-[2px]">
            {memberRows.map((member) => (
              <MemberRow key={member.openid} member={member} onClick={() => handleMemberClick(member)} />
            ))}
          </div>
        </section>

        {/* 3 · 下注区：44px 七枚一轨，长按连加由 ChipRail 内部计时 */}
        <section className="flex flex-col gap-[10px]">
          <SectionTitle label="BET · 本局下注" aside="长按连加" />
          {/* 代记模式：先选代记对象，否则点筹码只会拉起选择器（设计稿没画这个业务态，用青色提示条补） */}
          {proxyMode ? (
            <Pressable
              className="flex items-center gap-[8px] h-[44px] px-[12px] rounded-[12px] bg-brand-soft border border-self-line"
              onClick={() => setPickerMode('bet')}>
              <Icon name="user-swap" size={16} className="text-brand" />
              <p className="flex-1 min-w-0 text-[12px] font-medium text-brand leading-none ellipsis">
                代记模式 · {proxyTarget ? `为 ${profileMap[proxyTarget]?.nickname || '玩家'} 下注` : '点选下注对象'}
              </p>
              <Icon name="chevron-right" size={14} className="text-t4" />
            </Pressable>
          ) : null}
          <ChipRail
            enabled={denoms}
            counts={myBetCounts}
            activeDenom={lastDenom}
            disabled={bettingLocked}
            onBet={handleChip}
            onCustom={() => setShowCustom(true)}
          />
        </section>

        {/* 4 · 本局流水：按成员聚合，36 行高形成节奏，不加分隔线 */}
        <section className="flex flex-col gap-[2px]">
          <SectionTitle label="BETS · 本局流水" aside={`${bets.length} 注在池`} />
          {flowRows.length === 0 ? (
            <p className="text-[11px] text-t5 leading-[1.6] py-[6px]">还没有人下注，点上面的筹码记第一笔</p>
          ) : (
            flowRows.map((row) => (
              <FlowRow key={row.openid} label={`${row.nickname} · ${row.count} 注`} amount={row.amount} />
            ))
          )}
        </section>
      </div>

      <div className="spacer" />
      <Disclaimer />

      {/* 弹层：全部走统一 Sheet / FullPanel 骨架，页面主体照常渲染在下面 */}
      <InviteModal
        visible={showInvite}
        onClose={() => setShowInvite(false)}
        room={room}
        memberCount={members.length}
        roundNo={room.round_no}
      />
      <SettleConfirm
        visible={!!quote?.detail && pickerMode !== 'currentWinner'}
        pot={quote?.detail?.pot ?? 0}
        myBet={quote?.detail?.ownBet ?? 0}
        winnerName={quote?.winnerId && quote.winnerId !== user?.id ? profileMap[quote.winnerId]?.nickname || '玩家' : undefined}
        netWin={quote?.detail?.net}
        teaNote={quote?.detail?.rule.enabled ? `感谢金 ${quote.detail.teaAmount} 分` : undefined}
        onClose={() => setQuote(null)}
        onConfirm={() => {if (quote?.detail) void submitSettlement(quote.roundNo, quote.winnerId)}}
        onReject={isOwner ? handleRejectWinner : undefined}
      />
      <CustomBetModal visible={showCustom} onClose={() => setShowCustom(false)} onConfirm={handleCustomConfirm} />
      <ProfileEditModal visible={showProfileEdit} onClose={() => setShowProfileEdit(false)} onSaved={loadAll} />
      <ProfileEditModal
        variant="onboard"
        visible={showOnboard}
        onClose={() => setShowOnboard(false)}
        onSkip={handleSkip}
        onSaved={loadAll}
      />
      <MoreMenu
        visible={showMore}
        isOwner={isOwner}
        onClose={() => setShowMore(false)}
        onAction={handleMoreAction}
        teaLabel={
          room.tea_enabled
            ? room.tea_mode === 'ratio'
              ? `已开启 ${room.tea_ratio}%`
              : `已开启 ${room.tea_fixed}`
            : '未开启'
        }
        memberCount={members.length}
      />
      <MemberPicker
        visible={pickerMode !== null}
        members={pickerMode === 'kick' ? kickCandidates : pickerMode === 'currentWinner'
          ? memberProfiles.filter((profile) => bets.some((bet) => bet.target_openid === profile.openid))
          : memberProfiles}
        selected={pickerMode === 'bet' ? proxyTarget : null}
        title={pickerTitle}
        onClose={() => {
          if (pickerMode === 'currentWinner' && !quote?.detail) setQuote(null)
          setPickerMode(null)
        }}
        onSelect={handlePickerSelect}
      />
      <FinalSettlement
        visible={showFinal || !!settledRound}
        room={room}
        members={rankedForFinal}
        teaStats={teaStats}
        round={settledRound}
        isOwner={isOwner}
        onFix={handleFixWinner}
        onClose={() => {
          setSettledRound(null)
          setShowFinal(false)
        }}
        onHome={() => Taro.reLaunch({url: '/pages/home/index'})}
      />
      <TeaSettingsModal
        visible={showTea}
        roomId={roomId}
        initial={teaConfig}
        members={memberProfiles.map((profile) => ({
          openid: profile.openid,
          nickname: profile.nickname,
          avatar: profile.avatar
        }))}
        onClose={() => setShowTea(false)}
        onSaved={loadAll}
      />
    </Screen>
  )
}
