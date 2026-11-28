// @title 台球对局
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import Taro, {useDidShow, useShareAppMessage, useShareTimeline} from '@tarojs/taro'

import {BilliardsConfigModal} from '@/components/BilliardsConfigModal'
import {Disclaimer} from '@/components/Disclaimer'
import {EndGameModal} from '@/components/EndGameModal'
import {FinalSettlement, type RankedMember, type TeaStats} from '@/components/FinalSettlement'
import {InviteModal} from '@/components/InviteModal'
import {MatchSetupModal} from '@/components/MatchSetupModal'
import {MoreMenu} from '@/components/MoreMenu'
import {ProfileEditModal} from '@/components/ProfileEditModal'
import {TeaSettingsModal} from '@/components/TeaSettingsModal'
import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {EmptyState} from '@/components/ui/EmptyState'
import {Icon} from '@/components/ui/Icon'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {useAuth} from '@/contexts/AuthContext'
import type {BilliardsConfig} from '@/db/api'
import {
  archiveRoom,
  createBilliardsMatch,
  finishBilliardsMatch,
  kickMember,
  leaveRoom,
  settleBilliardsGame,
  transferOwner,
  undoLastBilliardsGame
} from '@/db/api'
import type {Game, Match} from '@/db/types'
import {errorMessage} from '@/client/bangji'
import {getRoomReplay, profileMapOf} from '@/db/roomData'
import {useRoomView} from '@/hooks/useRoomView'
import {useProfileOnboard} from '@/hooks/useProfileOnboard'
import {cx} from '@/utils/cx'
import {formatRoomCode} from '@/utils/format'

import {MatchBoard} from './MatchBoard'
import {CardsSection, GamesSection} from './MatchRecord'
import {SIDE_TEXT, formatCardValue, formatRatio, type Side} from './hud'

export default function BilliardsPage() {
  const {user} = useAuth()
  const {showOnboard, setShowOnboard, triggerCheck, handleSkip} = useProfileOnboard()
  const roomId = useMemo(() => Taro.getCurrentInstance().router?.params?.id || '', [])
  const autoInvite = useMemo(() => Taro.getCurrentInstance().router?.params?.invite === '1', [])

  const {view, loading, loadError, refresh: loadAll} = useRoomView(roomId)
  const room = view?.room ?? null
  const members = useMemo(() => (view?.members ?? []).filter((member) => room?.status === 'archived' || !member.left_at), [view, room?.status])
  const profileMap = useMemo(() => profileMapOf(view?.profiles ?? []), [view])
  const match = view?.match ?? null
  const games = useMemo(() => view?.games ?? [], [view])
  const [archiveGames, setArchiveGames] = useState<Game[] | null>(null)

  const [showInvite, setShowInvite] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const [showMatchSetup, setShowMatchSetup] = useState(false)
  const [endGame, setEndGame] = useState<{matchNo: number; gameNo: number} | null>(null)
  const [showConfig, setShowConfig] = useState(false)
  const [showTea, setShowTea] = useState(false)
  const [showFinal, setShowFinal] = useState(false)
  const [pickerMode, setPickerMode] = useState<'transfer' | 'kick' | null>(null)
  const [winnerAnim, setWinnerAnim] = useState<{side: 'a' | 'b'; label: string; cards: number; tea: number; teaOwnerName: string; note: string} | null>(null)

  const animTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const profileOf = useCallback(
    (openid: string) => profileMap[openid] || {nickname: '玩家', avatar: ''},
    [profileMap]
  )
  const nameOf = useCallback((openid: string) => profileOf(openid).nickname, [profileOf])

  useEffect(() => {
    if (autoInvite) setShowInvite(true)
  }, [autoInvite])

  useEffect(() => {
    if (room?.status !== 'archived') return
    let current = true
    setShowFinal(true)
    getRoomReplay(roomId).then((result) => {
      if (current && result) setArchiveGames(result.games)
    }).catch((error) => {
      if (current) Taro.showToast({title: errorMessage(error), icon: 'none'})
    })
    return () => {current = false}
  }, [roomId, room?.status])

  useDidShow(() => Taro.showShareMenu({withShareTicket: false}))

  useEffect(() => {
    if (!loading) triggerCheck()
  }, [loading, triggerCheck])

  useEffect(() => {
    return () => {
      if (animTimer.current) clearTimeout(animTimer.current)
    }
  }, [])

  useShareAppMessage(() => ({
    title: `我在${room?.name || '台球房间'}等你，一起来记分`,
    path: `/pages/join/index?r=${room?.room_code || ''}`
  }))
  useShareTimeline(() => ({title: `我在${room?.name || '台球房间'}等你，一起来记分`}))

  const isOwner = !!room && !!user && room.owner_openid === user.id
  const isArchived = room?.status === 'archived'
  const canManageRoom = isOwner && !isArchived
  const currentMatch = !isArchived && match?.status === 'playing' ? match : null
  // 已结束的最近一场：用来区分「未开场」与「本场已结束」，两者都给重新选阵入口
  const finishedMatch = !currentMatch ? match : null

  const sideNames = useCallback(
    (side: string[]) => side.map(nameOf).join('、'),
    [nameOf]
  )

  const nextGame = currentMatch ? currentMatch.score_a + currentMatch.score_b + 1 : 1

  /**
   * 弹性让尾：按局分差提示「需让几尾」，封顶取 room.handicap_cap（规则来自 BilliardsConfigModal）。
   * null = 未开启该规则（对阵卡规则行直接省略这一段），0 = 平打。
   */
  const elasticHandicap = useMemo(() => {
    if (!room?.elastic_handicap_enabled || !currentMatch) return null
    const diff = Math.abs(currentMatch.score_a - currentMatch.score_b)
    return Math.min(diff, room.handicap_cap)
  }, [room, currentMatch])

  // 转让 / 移出 的候选成员（都排除房主本人，与旧逻辑一致）
  const pickerCandidates = useMemo(() => {
    if (!pickerMode || !room) return []
    return members.filter((m) => m.openid !== room.owner_openid)
  }, [pickerMode, members, room])

  // 触发结算动效
  const triggerAnim = useCallback(
    (payload: {side: 'a' | 'b'; label: string; cards: number; tea: number; teaOwnerName: string; note: string}) => {
      setWinnerAnim(payload)
      if (animTimer.current) clearTimeout(animTimer.current)
      animTimer.current = setTimeout(() => setWinnerAnim(null), 2000)
    },
    []
  )

  const handleCreateMatch = useCallback(
    async (data: {mode: '1v1' | '2v2'; sideA: string[]; sideB: string[]; staticHandicap: string; staticValue: number; breaker: string}) => {
      if (!user) return
      const res = await createBilliardsMatch(roomId, data.mode, data.sideA, data.sideB, data.staticHandicap, data.staticValue, data.breaker)
      if (res.error) {
        Taro.showToast({title: res.error, icon: 'none'})
        return
      }
      setShowMatchSetup(false)
      await loadAll()
    },
    [roomId, user, loadAll]
  )

  const handleEndGame = useCallback(
    async (winnerSide: 'a' | 'b', surplusBalls: number) => {
      if (!user || !endGame) return
      setEndGame(null)
      const res = await settleBilliardsGame(roomId, endGame.matchNo, endGame.gameNo, winnerSide, surplusBalls)
      if (!res.ok) {
        Taro.showToast({title: res.error, icon: 'none'})
        await loadAll()
        return
      }
      const label = winnerSide === 'a' ? 'A方' : 'B方'
      const teaOwnerName = res.data.teaRecipientId == null ? '' : nameOf(String(res.data.teaRecipientId))
      triggerAnim({
        side: winnerSide,
        label,
        cards: res.data.cards,
        tea: res.data.teaAmount,
        teaOwnerName,
        note: res.data.elasticHandicap ? `让尾 ${res.data.elasticHandicap}` : ''
      })
      await loadAll()
    },
    [roomId, user, endGame, nameOf, triggerAnim, loadAll]
  )

  const handleUndo = useCallback(async () => {
    if (!match) return
    const gameNo = match.score_a + match.score_b
    if (!gameNo) return
    const res = await undoLastBilliardsGame(roomId, match.match_no, gameNo)
    if (res.error) {
      Taro.showToast({title: res.error, icon: 'none'})
      return
    }
    Taro.showToast({title: '已撤销上一局', icon: 'none'})
    await loadAll()
  }, [roomId, match, loadAll])

  const handleFinishMatch = useCallback(async () => {
    if (!isOwner || !currentMatch) return
    Taro.showModal({
      title: '结束本场',
      content: '结束本场后将归档当前对阵，确定结束？',
      confirmText: '结束本场',
      cancelText: '取消',
      success: async (r) => {
        if (!r.confirm) return
        const res = await finishBilliardsMatch(roomId, currentMatch.match_no)
        if (res.error) {
          Taro.showToast({title: res.error, icon: 'none'})
          return
        }
        await loadAll()
        setShowMatchSetup(true)
      }
    })
  }, [roomId, currentMatch, isOwner, loadAll])

  const handleLeave = useCallback(async () => {
    if (!user) return
    if (isOwner) {
      Taro.showToast({title: '房主请先转让或解散', icon: 'none'})
      return
    }
    Taro.showModal({
      title: '退出房间',
      content: '你的累计战绩将保留在房间中，退出后无法继续记分',
      confirmText: '退出',
      cancelText: '取消',
      success: async (r) => {
        if (!r.confirm) return
        const res = await leaveRoom(roomId)
        if (res.error) {
          Taro.showToast({title: res.error, icon: 'none'})
          return
        }
        Taro.reLaunch({url: '/pages/home/index'})
      }
    })
  }, [roomId, user, isOwner])

  const handleArchive = useCallback(async () => {
    Taro.showModal({
      title: '解散房间',
      content: '解散后本房间不可再加入、不可继续记分，确定解散？',
      confirmText: '解散',
      cancelText: '取消',
      success: async (r) => {
        if (!r.confirm) return
        const res = await archiveRoom(roomId)
        if (res.error) {
          Taro.showToast({title: res.error, icon: 'none'})
          return
        }
        await loadAll()
      }
    })
  }, [roomId, loadAll])

  const handleMoreAction = useCallback(
    (key: string) => {
      setShowMore(false)
      if (key === 'flow') {
        Taro.navigateTo({url: `/pages/history-detail/index?id=${roomId}`})
      } else if (key === 'undo') {
        handleUndo()
      } else if (key === 'leave') {
        handleLeave()
      } else if (key === 'billiards_config') {
        setShowConfig(true)
      } else if (key === 'tea') {
        setShowTea(true)
      } else if (key === 'transfer') {
        setPickerMode('transfer')
      } else if (key === 'kick') {
        setPickerMode('kick')
      } else if (key === 'archive') {
        handleArchive()
      }
    },
    [roomId, handleUndo, handleLeave, handleArchive]
  )

  const handleTransfer = useCallback(
    async (target: string) => {
      const res = await transferOwner(roomId, target, false)
      if (res.error) {
        Taro.showToast({title: res.error, icon: 'none'})
        return
      }
      Taro.showToast({title: '已转让房主', icon: 'none'})
      setPickerMode(null)
      await loadAll()
    },
    [roomId, loadAll]
  )

  const handleKick = useCallback(
    async (target: string) => {
      const res = await kickMember(roomId, target)
      if (res.error) {
        Taro.showToast({title: res.error, icon: 'none'})
        return
      }
      Taro.showToast({title: '已移出成员', icon: 'none'})
      setPickerMode(null)
      await loadAll()
    },
    [roomId, loadAll]
  )

  // 未开场 / 已结束 时的选阵入口：至少 2 名成员才能开一场（与旧逻辑一致）
  const openMatchSetup = useCallback(() => {
    if (members.length < 2) {
      Taro.showToast({title: '至少需要 2 名成员', icon: 'none'})
      return
    }
    setShowMatchSetup(true)
  }, [members.length])

  // 排名（个人）
  const ranked: RankedMember[] = useMemo(() => {
    return members
      .map((m) => ({
        openid: m.openid,
        nickname: nameOf(m.openid),
        avatar: profileOf(m.openid).avatar,
        total_score: m.total_score,
        win_rounds: m.win_rounds,
        lose_rounds: m.lose_rounds,
        bet_count: 0
      }))
      .sort((a, b) => b.total_score - a.total_score)
  }, [members, nameOf, profileOf])

  const teaStats: TeaStats | null = useMemo(() => {
    if (!room?.tea_enabled) return null
    const ownerOid = room.tea_owner_openid || ''
    const ownerMember = members.find((m) => m.openid === ownerOid)
    const settledGames = (archiveGames ?? games).filter((g) => g.status === 'settled')
    const collectedGames = settledGames.filter((g) => (g.tea_amount || 0) > 0).length
    return {
      enabled: true,
      ownerName: profileOf(ownerOid).nickname,
      ownerAvatar: profileOf(ownerOid).avatar,
      teaTotal: ownerMember?.tea_total || 0,
      collectedRounds: collectedGames,
      totalRounds: settledGames.length,
      potFlow: 0
    }
  }, [room, members, archiveGames, games, profileOf])

  const billiardsCfg: BilliardsConfig | null = useMemo(
    () =>
      room
        ? {
            cardFaceValue: room.card_face_value,
            gamePoints: room.game_points,
            surplusEnabled: room.surplus_enabled,
            surplusRatio: room.surplus_ratio,
            elasticEnabled: room.elastic_handicap_enabled,
            handicapCap: room.handicap_cap
          }
        : null,
    [room]
  )

  if (loading) {
    return (
      <Screen>
        <Loading tip="正在载入对局" />
      </Screen>
    )
  }

  if (!room) {
    return (
      <Screen>
        <PageHeader small title="台球对局" onBack={() => Taro.reLaunch({url: '/pages/home/index'})} />
        <EmptyState
          variant="centered"
          icon="empty-room"
          title="房间不存在或已解散"
          desc={loadError || '该房间可能已被解散，回到首页可以查看别的对局'}
          action={
            <AppButton variant="primary" onClick={() => Taro.reLaunch({url: '/pages/home/index'})}>
              返回首页
            </AppButton>
          }
        />
      </Screen>
    )
  }

  const codeText = formatRoomCode(room.room_code)
  const headMeta = [
    codeText ? `NO. ${codeText}` : null,
    isArchived ? '已归档' : currentMatch ? `MATCH ${pad2(currentMatch.match_no)}` : finishedMatch ? '本场已结束' : '未开场'
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <Screen
      footer={
        <div className="footbar">
          <div className="flex items-center gap-[10px]">
            {isArchived ? (
              <>
                <AppButton
                  variant="secondary"
                  className="flex-1"
                  onClick={() => Taro.navigateTo({url: `/pages/history-detail/index?id=${roomId}`})}>
                  查看流水
                </AppButton>
                <AppButton variant="primary" className="flex-1" onClick={() => setShowFinal(true)}>
                  最终结算
                </AppButton>
              </>
            ) : (
              <>
                <Pressable
                  className="icon-btn icon-btn--raised w-[52px] h-[52px] rounded-[16px] shrink-0"
                  hover="press"
                  onClick={() => setShowMore(true)}>
                  <Icon name="more-dots" size={20} className="text-t2" />
                </Pressable>
                {currentMatch && isOwner ? (
                  <AppButton variant="secondary" className="w-[76px] h-[52px] px-[0px] shrink-0" onClick={handleFinishMatch}>
                    换阵
                  </AppButton>
                ) : null}
                {currentMatch ? (
                  <AppButton variant="primary" className="flex-1 min-w-[0px] h-[52px]" onClick={() => setEndGame({matchNo: currentMatch.match_no, gameNo: nextGame})}>
                    本局结束
                  </AppButton>
                ) : (
                  <AppButton variant="primary" className="flex-1 min-w-[0px] h-[52px]" onClick={openMatchSetup}>
                    {finishedMatch ? '开新场' : '选择对阵'}
                  </AppButton>
                )}
              </>
            )}
          </div>
        </div>
      }>
      <PageHeader
        small
        title={room.name}
        meta={headMeta}
        onBack={() => Taro.navigateBack()}
        right={isArchived ? undefined : (
          // 视觉 32，外层 6px 内边距把可点区域撑到 44（02-components §1.4）
          <Pressable className="p-[6px] -mr-[6px]" hover="none" onClick={() => setShowInvite(true)}>
            <div className="icon-btn icon-btn--raised">
              <Icon name="share" size={16} className="text-t2" />
            </div>
          </Pressable>
        )}
      />

      {currentMatch ? (
        <MatchPanel
          match={currentMatch}
          games={games}
          surplusEnabled={room.surplus_enabled}
          surplusRatio={room.surplus_ratio}
          elasticHandicap={elasticHandicap}
          sideAName={sideNames(currentMatch.side_a)}
          sideBName={sideNames(currentMatch.side_b)}
        />
      ) : isArchived ? (
        <EmptyState
          icon="empty-room"
          title="房间已归档"
          desc={finishedMatch ? `上一场 ${finishedMatch.score_a} : ${finishedMatch.score_b}` : '本房间没有开场记录'}
        />
      ) : (
        <EmptyState
          icon="empty-room"
          title={finishedMatch ? '本场已结束' : '选择对阵'}
          desc={
            finishedMatch
              ? `上一场 ${finishedMatch.score_a} : ${finishedMatch.score_b} · 重新选阵开新场`
              : '选好双方阵容即可开场，规则在「更多」里调整'
          }
        />
      )}

      <div className="spacer" />
      <Disclaimer />

      {/* 本局结算动效：只在值变化时挂载 1.2s 飘字，不遮挡交互（pointer-events-none） */}
      {winnerAnim ? (
        <div className="fixed left-[0px] right-[0px] top-[110px] z-[60] flex justify-center pointer-events-none">
          <div className="an-float card flex items-center gap-[10px] px-[16px] py-[12px] rounded-[16px]">
            <Icon name="check" size={18} className="text-brand" />
            <div className="flex flex-col gap-[4px]">
              <p className="text-[13px] leading-none text-t1 font-bold">{winnerAnim.label} 胜本局</p>
              <p className={cx('num text-[11px] leading-none', SIDE_TEXT[winnerAnim.side])}>
                +{formatCardValue(winnerAnim.cards)} 张
                {room.tea_enabled && winnerAnim.tea > 0 ? ` · 感谢金 ${winnerAnim.tea} · 归 ${winnerAnim.teaOwnerName}` : ''}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modals */}
      <InviteModal visible={!isArchived && showInvite} room={room} memberCount={members.length} roundNo={nextGame} onClose={() => setShowInvite(false)} />
      <MoreMenu visible={!isArchived && showMore} isOwner={isOwner} variant="billiards" onClose={() => setShowMore(false)} onAction={handleMoreAction} />
      <ProfileEditModal
        variant="onboard"
        visible={showOnboard}
        onClose={() => setShowOnboard(false)}
        onSkip={handleSkip}
        onSaved={loadAll}
      />
      <MatchSetupModal
        visible={!isArchived && showMatchSetup}
        options={members.map((m) => ({openid: m.openid, nickname: profileOf(m.openid).nickname}))}
        onClose={() => setShowMatchSetup(false)}
        onConfirm={handleCreateMatch}
      />
      {currentMatch ? (
        <EndGameModal
          visible={endGame?.matchNo === currentMatch.match_no}
          gameNo={endGame?.gameNo ?? nextGame}
          sideA={{label: 'A方', names: sideNames(currentMatch.side_a)}}
          sideB={{label: 'B方', names: sideNames(currentMatch.side_b)}}
          surplusEnabled={room.surplus_enabled}
          faceValue={room.card_face_value}
          gamePoints={room.game_points}
          surplusRatio={room.surplus_ratio}
          onClose={() => setEndGame(null)}
          onConfirm={handleEndGame}
        />
      ) : null}
      {billiardsCfg ? (
        <BilliardsConfigModal visible={canManageRoom && showConfig} roomId={roomId} initial={billiardsCfg} onClose={() => setShowConfig(false)} onSaved={loadAll} />
      ) : null}
      <TeaSettingsModal
        visible={canManageRoom && showTea}
        roomId={roomId}
        initial={{
          enabled: room.tea_enabled,
          mode: room.tea_mode,
          ratio: room.tea_ratio,
          fixed: room.tea_fixed,
          cap: room.tea_cap,
          owner: room.tea_owner_openid || ''
        }}
        members={members.map((m) => ({openid: m.openid, nickname: profileOf(m.openid).nickname, avatar: profileOf(m.openid).avatar}))}
        onClose={() => setShowTea(false)}
        onSaved={loadAll}
      />
      <FinalSettlement visible={showFinal} room={room} members={ranked} teaStats={teaStats} onClose={() => setShowFinal(false)} onHome={() => Taro.reLaunch({url: '/pages/home/index'})} />

      {/* 转让房主 / 移出成员：二选一 picker，视觉统一到 Sheet 骨架 */}
      <Sheet
        visible={canManageRoom && !!pickerMode}
        title={pickerMode === 'transfer' ? '转让房主给' : '移出成员'}
        subtitle={pickerMode === 'transfer' ? '选择一位成员接手房主' : '选择要移出房间的成员'}
        onClose={() => setPickerMode(null)}>
        {pickerCandidates.length === 0 ? (
          <p className="text-[11px] leading-[1.4] text-t5">没有可操作的成员</p>
        ) : (
          <div className="flex flex-col">
            {pickerCandidates.map((m) => (
              <Pressable
                key={m.openid}
                className="flex items-center justify-between gap-[10px] h-[52px]"
                onClick={() => (pickerMode === 'transfer' ? handleTransfer(m.openid) : handleKick(m.openid))}>
                <p className="text-[14px] leading-none text-t1 truncate">{profileOf(m.openid).nickname}</p>
                <Icon name="chevron-right" size={16} className="text-t5" />
              </Pressable>
            ))}
          </div>
        )}
      </Sheet>
    </Screen>
  )
}

/** 两位数的场次号：MATCH 02 */
function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

/**
 * 本场张牌累计：只统计当前场次已结算的局，按赢方归到 A/B。
 * 为什么不用 room_members.total_score —— 那是整房累计（含往期场次），
 * 「本场」必须按 match_no 过滤，否则换阵后会带着上一场的量。
 */
function summarizeMatchCards(list: Game[], matchNo: number): Record<Side, number> {
  const acc: Record<Side, number> = {a: 0, b: 0}
  list.forEach((game) => {
    if (game.match_no !== matchNo || game.status !== 'settled') return
    acc[game.winner_side] += game.cards || 0
  })
  return acc
}

interface MatchPanelProps {
  match: Match
  games: Game[]
  surplusEnabled: boolean
  surplusRatio: number
  /** 当前应让的尾数（弹性让尾）；null = 未开启该规则，0 = 平打 */
  elasticHandicap: number | null
  sideAName: string
  sideBName: string
}

/**
 * 进行中：对阵卡 + 逐局 + 张牌（S8 第 3–5 块）
 * 拆成独立函数组件只是为了让 page 里 currentMatch 的非空判断收在一处，
 * 不复用任何 hooks，也没有独立状态。
 */
function MatchPanel({match, games, surplusEnabled, surplusRatio, elasticHandicap, sideAName, sideBName}: MatchPanelProps) {
  const settled = games
    .filter((game) => game.match_no === match.match_no && game.status === 'settled')
    .sort((a, b) => a.game_no - b.game_no)
  const cards = summarizeMatchCards(games, match.match_no)
  const net = cards.a - cards.b

  // 规则行：模式 · 下一局局号 · 静态让尾 · 弹性让尾（没开启的分段直接省略）
  const staticText = match.static_handicap_value > 0 && match.static_handicap ? match.static_handicap : '静态让尾 无'
  const elasticText = elasticHandicap === null ? null : `弹性让尾 ${elasticHandicap > 0 ? `让 ${elasticHandicap}` : '平打'}`
  const ruleText = [match.mode, `第 ${settled.length + 1} 局`, staticText, elasticText].filter(Boolean).join(' · ')

  const netText = net === 0 ? '本场持平' : `本场净胜 ${net > 0 ? 'A' : 'B'} ${formatCardValue(Math.abs(net))} 张`
  const metaText = `${netText} · ${surplusEnabled ? `余球折算 ${formatRatio(surplusRatio)}` : '余球未启用'}`

  return (
    <div className="flex flex-col gap-[14px]">
      <MatchBoard
        sideAName={sideAName}
        sideBName={sideBName}
        scoreA={match.score_a}
        scoreB={match.score_b}
        winnerSides={settled.map((game) => game.winner_side)}
        ruleText={ruleText}
        metaText={metaText}
      />
      <GamesSection
        games={settled.map((game) => ({no: game.game_no, side: game.winner_side, surplus: game.surplus_balls, cards: game.cards}))}
        surplusEnabled={surplusEnabled}
      />
      <CardsSection
        teams={[
          {side: 'a', name: sideAName, cards: cards.a},
          {side: 'b', name: sideBName, cards: cards.b}
        ]}
      />
    </div>
  )
}
