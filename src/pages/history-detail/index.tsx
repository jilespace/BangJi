// @title 房间回放
import {useCallback, useEffect, useMemo, useState} from 'react'
import Taro from '@tarojs/taro'

import {getRoomReplay} from '@/db/roomData'
import {errorMessage} from '@/client/bangji'
import type {Bet, Game, Match, Profile, Room, RoomMember, Round, Transfer} from '@/db/types'
import {cx} from '@/utils/cx'
import {formatRoomCode, formatScore, formatThousands, formatTime, scoreTone} from '@/utils/format'

import {FinalSettlement, type RankedMember, type TeaStats} from '@/components/FinalSettlement'
import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {EmptyState} from '@/components/ui/EmptyState'
import {Icon} from '@/components/ui/Icon'
import {Pill} from '@/components/ui/Labels'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import type {NumTone} from '@/components/ui/Typography'
import {SectionTitle} from '@/components/ui/Typography'

/** 净额 / 数值语义色（03-pages §0.3） */
const TONE_TEXT: Record<NumTone, string> = {
  plain: 'text-t1',
  gold: 'text-gold',
  pos: 'text-win',
  neg: 'text-loss',
  zero: 'text-zero',
  brand: 'text-brand'
}

/** 感谢金规则快照的可读文案（固定 / 比例 + 封顶） */
function ruleText(snapshot: Record<string, unknown> | null): string {
  if (!snapshot) return ''
  const mode = snapshot.mode === 'fixed' ? '固定' : '比例'
  const value = snapshot.mode === 'fixed' ? snapshot.fixed : `${snapshot.ratio}%`
  return `${mode} ${value}${snapshot.mode === 'ratio' ? ` · 封顶 ${snapshot.cap}` : ''}`
}

interface SummaryCellProps {
  label: string
  name: string
  value: string
  valueClassName: string
}

/** 最终战绩三栏：标签 9 / 名字 13 / 值 17（03-pages §S11） */
function SummaryCell({label, name, value, valueClassName}: SummaryCellProps) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
      <p className="text-[9px] leading-none text-t4">{label}</p>
      <p className="ellipsis text-[13px] font-bold leading-[1.2] text-t1">{name}</p>
      <p className={cx('num text-[17px] font-black leading-none', valueClassName)}>{value}</p>
    </div>
  )
}

export default function HistoryDetail() {
  const roomId = useMemo(() => Taro.getCurrentInstance().router?.params?.id || '', [])
  const [room, setRoom] = useState<Room | null>(null)
  const [members, setMembers] = useState<RoomMember[]>([])
  const [rounds, setRounds] = useState<Round[]>([])
  const [bets, setBets] = useState<Bet[]>([])
  const [matches, setMatches] = useState<Match[]>([])
  const [games, setGames] = useState<Game[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [transfers, setTransfers] = useState<Transfer[]>([])
  const [leftAt, setLeftAt] = useState<string | null>(null)
  const [partialReplay, setPartialReplay] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [loading, setLoading] = useState(true)
  const [showFinal, setShowFinal] = useState(false)
  const [tab, setTab] = useState<'all' | 'tea'>('all')
  // 逐局流水支持展开：点某局看这一局谁下了几注（03-pages §S11 交互）
  const [expandedRound, setExpandedRound] = useState<number | null>(null)

  useEffect(() => {
    if (!roomId) {
      setLoading(false)
      return
    }
    let current = true
    getRoomReplay(roomId).then((result) => {
      if (!current || !result) return
      setRoom(result.room)
      setMembers(result.members)
      setProfiles(result.profiles)
      setRounds(result.rounds)
      setBets(result.bets)
      setMatches(result.matches)
      setGames(result.games)
      setTransfers(result.transfers)
      setLeftAt(result.leftAt)
      setPartialReplay(result.partialReplay)
    }).catch((error) => {
      if (current) setLoadError(errorMessage(error))
    }).finally(() => {
      if (current) setLoading(false)
    })
    return () => {current = false}
  }, [roomId])

  const isBilliards = room?.game_type === 'billiards8'
  const isCardbook = room?.game_type === 'cardbook'

  const profileMap = useMemo(() => {
    const map: Record<string, Profile> = {}
    profiles.forEach((p) => {
      map[p.id] = p
    })
    return map
  }, [profiles])

  const nameOf = useCallback(
    (id: string) => profileMap[id]?.nickname || (partialReplay && id ? `玩家 #${id}` : '玩家'),
    [partialReplay, profileMap]
  )

  const ranked: RankedMember[] = useMemo(
    () =>
      members.map((m) => ({
        openid: m.openid,
        nickname: profileMap[m.openid]?.nickname || '微信用户',
        avatar: profileMap[m.openid]?.avatar || '',
        total_score: m.total_score,
        win_rounds: m.win_rounds,
        lose_rounds: m.lose_rounds,
        bet_count: m.bet_count
      })),
    [members, profileMap]
  )

  const settledRounds = useMemo(() => rounds.filter((r) => r.status === 'settled'), [rounds])
  const settledGames = useMemo(() => games.filter((g) => g.status === 'settled'), [games])

  /** 总注池：炸金花取各局注池之和；台球没有注池概念，改用总张牌 */
  const potFlow = useMemo(() => settledRounds.reduce((sum, r) => sum + (r.pot || 0), 0), [settledRounds])
  const cardsTotal = useMemo(() => settledGames.reduce((sum, g) => sum + (g.cards || 0), 0), [settledGames])

  /** 与局号关联的下注，用于展开某局看明细 */
  const betsByRound = useMemo(() => {
    const map: Record<number, Bet[]> = {}
    bets.forEach((bet) => {
      if (!map[bet.round_no]) map[bet.round_no] = []
      map[bet.round_no].push(bet)
    })
    return map
  }, [bets])

  // 炸金花感谢金流水
  const teaFlow = useMemo(
    () =>
      settledRounds
        .filter((r) => (r.tea_amount || 0) > 0)
        .map((r) => ({
          roundNo: r.round_no,
          winnerName: r.winner_openid ? nameOf(r.winner_openid) : '空局',
          net: r.net,
          tea: r.tea_amount || 0,
          ownerName: r.tea_to_openid ? nameOf(r.tea_to_openid) : '',
          rule: ruleText(r.tea_rule_snapshot)
        }))
        .sort((a, b) => b.roundNo - a.roundNo),
    [settledRounds, nameOf]
  )

  // 台球场次流水
  const billiardsFlow = useMemo(() => {
    return matches.map((mt) => ({
      matchNo: mt.match_no,
      mode: mt.mode,
      sideA: mt.side_a.map(nameOf).join('、'),
      sideB: mt.side_b.map(nameOf).join('、'),
      scoreA: mt.score_a,
      scoreB: mt.score_b,
      games: games
        .filter((g) => g.match_no === mt.match_no && g.status === 'settled')
        .map((g) => ({
          gameNo: g.game_no,
          winnerSide: g.winner_side,
          surplus: g.surplus_balls,
          cards: g.cards,
          tea: g.tea_amount,
          ownerName: g.tea_to_openid ? nameOf(g.tea_to_openid) : ''
        }))
    }))
  }, [matches, games, nameOf])

  // 台球感谢金流水
  const billiardsTeaFlow = useMemo(() => {
    return settledGames
      .filter((g) => (g.tea_amount || 0) > 0)
      .map((g) => {
        const side = g.winners
        return {
          matchNo: g.match_no,
          gameNo: g.game_no,
          winnerName: side.length ? side.map(nameOf).join('、') : '玩家',
          net: g.net,
          tea: g.tea_amount,
          ownerName: g.tea_to_openid ? nameOf(g.tea_to_openid) : '',
          rule: ruleText(g.tea_rule_snapshot)
        }
      })
      .sort((a, b) => (a.matchNo === b.matchNo ? b.gameNo - a.gameNo : b.matchNo - a.matchNo))
  }, [settledGames, nameOf])

  const teaEnabled = !!room?.tea_enabled || teaFlow.length > 0

  const teaStats = useMemo(() => {
    if (!room?.tea_enabled) return null
    const ownerOid = room.tea_owner_openid || ''
    const ownerMember = members.find((m) => m.openid === ownerOid)
    if (isBilliards) {
      const collectedRounds = settledGames.filter((g) => (g.tea_amount || 0) > 0).length
      return {
        enabled: true,
        ownerName: profileMap[ownerOid]?.nickname || '房主',
        ownerAvatar: profileMap[ownerOid]?.avatar || '',
        teaTotal: ownerMember?.tea_total || 0,
        collectedRounds,
        totalRounds: settledGames.length,
        potFlow: 0
      }
    }
    const collectedRounds = settledRounds.filter((r) => (r.tea_amount || 0) > 0).length
    return {
      enabled: true,
      ownerName: profileMap[ownerOid]?.nickname || '房主',
      ownerAvatar: profileMap[ownerOid]?.avatar || '',
      teaTotal: ownerMember?.tea_total || 0,
      collectedRounds,
      totalRounds: settledRounds.length,
      potFlow
    }
  }, [room, members, settledRounds, settledGames, profileMap, isBilliards, potFlow])

  if (loading) {
    return (
      <Screen>
        <Loading tip="正在读取房间回放" />
      </Screen>
    )
  }

  if (!room) {
    return (
      <Screen>
        <PageHeader title="房间回放" onBack={() => Taro.navigateBack()} />
        <EmptyState
          variant="centered"
          icon="empty-room"
          title="房间不存在"
          desc={loadError || '房间可能已被删除，或链接已失效'}
          action={
            <AppButton variant="primary" onClick={() => Taro.reLaunch({url: '/pages/home/index'})}>
              回到首页
            </AppButton>
          }
        />
      </Screen>
    )
  }

  const archived = room.status === 'archived'
  const activeTransfers = transfers.filter((item) => item.status === 'active')
  const roundCount = isBilliards ? matches.length : partialReplay
    ? (isCardbook ? activeTransfers.length : settledRounds.length)
    : room.played_count
  const unit = isCardbook ? '笔' : isBilliards ? '场' : '局'
  const totalTransferred = activeTransfers.reduce((sum, item) => sum + item.amount, 0)
  const status = leftAt ? `离房回放 · 截至 ${formatTime(leftAt)}` : archived ? '已归档' : '进行中'
  const headerMeta = `NO. ${formatRoomCode(room.room_code)} · ${status} · ${roundCount} ${unit}`

  const sortedRanked = [...ranked].sort((a, b) => b.total_score - a.total_score)
  const bigWinner = sortedRanked[0]
  const bigLoser = sortedRanked.length > 1 ? sortedRanked[sortedRanked.length - 1] : undefined

  return (
    <>
      <Screen
        footer={
          <div className="footbar">
            {!partialReplay ? (
              <AppButton
                variant="secondary"
                size="md"
                icon="share"
                className="h-[48px] rounded-[14px]"
                onClick={() => setShowFinal(true)}>
                分享战绩
              </AppButton>
            ) : null}
            <AppButton
              variant="primary"
              size="md"
              className="h-[48px] rounded-[14px]"
              onClick={() => Taro.reLaunch({url: '/pages/home/index'})}>
              回到首页
            </AppButton>
          </div>
        }>
        <PageHeader
          title={room.name}
          small
          meta={headerMeta}
          onBack={() => Taro.navigateBack()}
        />

        <div className="flex flex-col gap-[14px]">
          {partialReplay ? (
            <p className="text-[11px] text-t4">这次离房没有保存战绩汇总，可查看离房前的流水。</p>
          ) : (
          <Card className="flex flex-col gap-[12px] p-[16px]">
            <SectionTitle label={leftAt ? '离房时战绩' : archived ? 'FINAL · 最终战绩' : 'LIVE · 当前战绩'} />
            <div className="flex items-stretch gap-[10px]">
              <SummaryCell
                label="大赢家"
                name={bigWinner?.nickname ?? '还没人上分'}
                value={bigWinner ? formatScore(bigWinner.total_score) : '0'}
                valueClassName={bigWinner ? TONE_TEXT[scoreTone(bigWinner.total_score)] : 'text-zero'}
              />
              <SummaryCell
                label="大冤种"
                name={bigLoser?.nickname ?? '暂未分出'}
                value={bigLoser ? formatScore(bigLoser.total_score) : '0'}
                valueClassName={bigLoser ? TONE_TEXT[scoreTone(bigLoser.total_score)] : 'text-zero'}
              />
              <SummaryCell
                label={isCardbook ? '记账合计' : isBilliards ? '总张牌' : '总注池'}
                name={`${roundCount} ${unit}`}
                value={formatThousands(isCardbook ? totalTransferred : isBilliards ? cardsTotal : potFlow)}
                valueClassName="text-gold"
              />
            </div>
          </Card>
          )}

          {/* 逐局流水 */}
          <Card className="flex flex-col gap-[4px] px-[14px] py-[14px]">
            <div className="flex items-center justify-between gap-[10px]">
              <SectionTitle label={isCardbook ? 'FLOW · 记账流水' : isBilliards ? 'MATCHES · 场次记录' : 'ROUNDS · 逐局流水'} />
              {teaEnabled ? (
                <div className="flex shrink-0 items-center gap-[6px]">
                  <Pill active={tab === 'all'} onClick={() => setTab('all')}>
                    全部
                  </Pill>
                  <Pill active={tab === 'tea'} onClick={() => setTab('tea')}>
                    感谢金
                  </Pill>
                </div>
              ) : null}
            </div>

            {isCardbook ? (
              transfers.length === 0 ? <p className="py-[14px] text-[12px] text-t4">暂无记账流水</p> : transfers.map((item) => (
                <div key={item.transfer_id} className="py-[10px] flex items-center justify-between gap-[8px]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-[4px] min-w-0">
                      <p className="text-[12px] text-t1 ellipsis">{nameOf(item.payer_openid)}</p>
                      {/* 转账流向：箭头必须是图标，不能用 Unicode 符号（02-components §10） */}
                      <Icon name="arrow-right" size={14} className="text-t5 shrink-0" />
                      <p className="text-[12px] text-t1 ellipsis">{nameOf(item.payee_openid)}</p>
                    </div>
                    <p className="text-[10px] text-t4">{formatTime(item.created_at)}{item.status === 'revoked' ? ' · 已撤销' : item.fee ? ` · 茶饭 ${item.fee} 分` : ''}</p>
                  </div>
                  <p className="num text-[14px] text-gold">{formatThousands(item.amount)} 分</p>
                </div>
              ))
            ) : isBilliards ? (
              tab === 'all' ? (
                billiardsFlow.length === 0 ? (
                  <p className="py-[28px] text-center text-[11px] text-t5">暂无对局记录</p>
                ) : (
                  billiardsFlow.map((mt) => (
                    <div key={mt.matchNo} className="flex flex-col gap-[6px] py-[10px]">
                      <div className="flex items-center justify-between gap-[10px]">
                        <p className="text-[12px] text-t2">
                          第 {mt.matchNo} 场 · {mt.mode}
                        </p>
                        <p className="num text-[14px] font-bold text-brand">
                          {mt.scoreA} : {mt.scoreB}
                        </p>
                      </div>
                      <p className="ellipsis text-[10px] text-t4">
                        A 方 {mt.sideA} · B 方 {mt.sideB}
                      </p>
                      {mt.games.length > 0 ? (
                        <div className="flex flex-wrap gap-[6px]">
                          {mt.games.map((g) => (
                            <div
                              key={g.gameNo}
                              className="flex h-[26px] items-center gap-[5px] rounded-[8px] bg-surface2 px-[8px]">
                              <p className="num text-[10px] text-t4">{g.gameNo}</p>
                              <p
                                className={cx(
                                  'text-[10px] font-bold',
                                  g.winnerSide === 'a' ? 'text-brand' : 'text-teamB'
                                )}>
                                {g.winnerSide === 'a' ? 'A' : 'B'}
                              </p>
                              {room.surplus_enabled ? (
                                <p className="num text-[10px] text-t4">余 {g.surplus}</p>
                              ) : null}
                              <p className="num text-[10px] text-t4">{g.cards} 张</p>
                              {g.tea > 0 ? <p className="num text-[10px] text-gold">金 {g.tea}</p> : null}
                            </div>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ))
                )
              ) : billiardsTeaFlow.length === 0 ? (
                <p className="py-[28px] text-center text-[11px] text-t5">暂无感谢金记录</p>
              ) : (
                billiardsTeaFlow.map((t) => (
                  <div key={`${t.matchNo}-${t.gameNo}`} className="flex flex-col gap-[4px] py-[10px]">
                    <div className="flex items-center justify-between gap-[10px]">
                      <p className="text-[12px] text-t1">
                        第 {t.matchNo} 场 · 第 {t.gameNo} 局
                      </p>
                      <p className="num text-[14px] font-bold text-gold">感谢金 {t.tea}</p>
                    </div>
                    <p className="text-[10px] text-t4">
                      {t.winnerName} 净赢 {t.net} · 归属 {t.ownerName}
                    </p>
                    {t.rule ? <p className="text-[10px] text-t5">规则：{t.rule}</p> : null}
                  </div>
                ))
              )
            ) : tab === 'all' ? (
              settledRounds.length === 0 ? (
                <p className="py-[28px] text-center text-[11px] text-t5">暂无对局记录</p>
              ) : (
                [...settledRounds].reverse().map((round) => {
                  const roundBets = betsByRound[round.round_no] || []
                  const expanded = expandedRound === round.round_no
                  return (
                    <div key={round.round_no} className="flex flex-col">
                      <Pressable
                        className="flex h-[40px] items-center justify-between gap-[10px]"
                        hover="none"
                        onClick={() => setExpandedRound(expanded ? null : round.round_no)}>
                        <p className="ellipsis text-[12px] text-t2">
                          第 {round.round_no} 局 ·{' '}
                          {round.winner_openid ? `${nameOf(round.winner_openid)} 赢` : '空局'} · {round.pot} 注
                        </p>
                        <p className="num shrink-0 text-[14px] font-bold text-gold">
                          {formatThousands(round.pot || 0)}
                        </p>
                      </Pressable>
                      {expanded ? (
                        <div className="flex flex-col gap-[3px] rounded-[10px] bg-surface2 px-[10px] py-[8px]">
                          {roundBets.length === 0 ? (
                            <p className="text-[10px] text-t4">本局没有下注记录</p>
                          ) : (
                            roundBets.map((bet) => (
                              <p key={bet.bet_id} className="text-[10px] text-t4">
                                {nameOf(bet.target_openid)} 投入 {bet.amount}
                                {bet.operator_openid !== bet.target_openid
                                  ? ` · ${nameOf(bet.operator_openid)} 代记`
                                  : ''}
                              </p>
                            ))
                          )}
                          {(round.tea_amount || 0) > 0 ? (
                            <p className="text-[10px] text-gold">
                              感谢金 {round.tea_amount}
                              {round.tea_to_openid ? ` · 归 ${nameOf(round.tea_to_openid)}` : ''}
                              {round.tea_rule_snapshot ? ` · ${ruleText(round.tea_rule_snapshot)}` : ''}
                            </p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  )
                })
              )
            ) : teaFlow.length === 0 ? (
              <p className="py-[28px] text-center text-[11px] text-t5">暂无感谢金记录</p>
            ) : (
              teaFlow.map((t) => (
                <div key={t.roundNo} className="flex flex-col gap-[4px] py-[10px]">
                  <div className="flex items-center justify-between gap-[10px]">
                    <p className="text-[12px] text-t1">第 {t.roundNo} 局</p>
                    <p className="num text-[14px] font-bold text-gold">感谢金 {t.tea}</p>
                  </div>
                  <p className="text-[10px] text-t4">
                    {t.winnerName} 净赢 {t.net} · 归属 {t.ownerName}
                  </p>
                  {t.rule ? <p className="text-[10px] text-t5">规则：{t.rule}</p> : null}
                </div>
              ))
            )}
          </Card>
        </div>

        <div className="spacer" />
      </Screen>

      {/* 分享战绩：复用既有海报 panel（canvas 保存到相册） */}
      <FinalSettlement
        visible={showFinal}
        room={room}
        members={ranked}
        teaStats={teaStats as TeaStats | null}
        onClose={() => setShowFinal(false)}
        onHome={() => Taro.reLaunch({url: '/pages/home/index'})}
      />
    </>
  )
}
