import {BangjiApiError, request} from '@/client/bangji'
import type {Bet, Game, Match, Profile, Room, RoomMember, Round, TeaLog, Transfer} from './types'

type NullableId = number | null

export interface RoomInfo {
  id: number
  roomCode: string
  name: string
  gameType: string
  ownerId: number
  status: Room['status']
  roundNo: number
  playedCount: number
  revision: number
  teaFund: number
  createdAt: string
  archivedAt: string | null
}

interface Member {
  userId: number
  nickname: string
  avatarUrl: string | null
  role: RoomMember['role']
  totalScore: number
  wins: number
  losses: number
  teaTotal: number
  roundBet: number
  betCount: number
  paidCount: number
  todayReceivedCount: number
  todayPaidCount: number
  joinedAt: string
  leftAt: string | null
}

interface TeaRule extends Record<string, unknown> {
  enabled: boolean
  mode: Room['tea_mode']
  ratio: number
  fixed: number
  cap: number
  recipientId: NullableId
  version: number
}

interface Rules {
  denominations: number[]
  proxyMode: boolean
  tea: TeaRule
  billiards: {
    cardFaceValue: number
    gamePoints: number
    surplusEnabled: boolean
    surplusRatio: number
    elasticHandicap: boolean
    handicapCap: number
    teamScoringMode: string
  }
  ledger: {quickAmounts: number[]; teaPct: number; teaCap: number; agentMode: boolean; version: number}
}

interface EventBase {
  id: number
  actorId: number
  groupNo: number | null
  sequenceNo: number | null
  createdAt: string
  revokedAt: string | null
  revokedBy: NullableId
}

interface MatchState {
  matchNo: number
  mode: Match['mode']
  sideA: number[]
  sideB: number[]
  staticHandicap: string
  staticValue: number
  breakerId: NullableId
  scoreA: number
  scoreB: number
  status: Match['status']
}

export interface SettlementDetail {
  winnerId: number
  pot: number
  ownBet: number
  net: number
  teaAmount: number
  teaRecipientId: NullableId
  rule: TeaRule
  chips: Record<string, number>
  originallySettledAt: string
}

export interface BilliardsDetail {
  winnerSide: Game['winner_side']
  surplusBalls: number
  cards: number
  net: number
  scoreDelta: Record<string, number>
  winners: number[]
  teaAmount: number
  teaRecipientId: NullableId
  teaRule: TeaRule
  elasticHandicap: number
}

export interface TransferDetail {
  payerId: number
  payeeId: number
  amount: number
  fee: number
  received: number
  teaPct: number
  teaCap: number
  ruleVersion: number
}

type BetEvent = EventBase & {kind: 'bet'; detail: {targetId: number; amount: number}}
type SettlementEvent = EventBase & {kind: 'settlement'; detail: SettlementDetail}
type MatchEvent = EventBase & {kind: 'match_started' | 'match_ended' | 'match_replacement'; detail: MatchState}
type GameEvent = EventBase & {kind: 'game'; detail: BilliardsDetail}
type TransferEvent = EventBase & {kind: 'transfer'; detail: TransferDetail}
type FundEvent = EventBase & {kind: 'fund_treat' | 'fund_transfer'; detail: {amount: number; targetId: NullableId}}
type VoidEvent = EventBase & {kind: 'round_void'}
type RuleEvent = EventBase & {kind: 'ledger_rule'; detail: Rules['ledger']}
export type RoomEvent = BetEvent | SettlementEvent | MatchEvent | GameEvent | TransferEvent | FundEvent | VoidEvent | RuleEvent

interface Snapshot {
  room: RoomInfo
  rules: Rules
  roundTea: TeaRule
  me: Member
  members: Member[]
  pot: number
  currentBets: BetEvent[]
  lastSettlement: SettlementEvent | null
  match: MatchState | null
  recentEvents: RoomEvent[]
  currentMatchGames?: GameEvent[] | null
  totalSettledPot: number
  teaCollectedRounds: number
  recentTransfers: TransferEvent[]
  partialReplay?: false
}

type ReplayRoomInfo = Omit<RoomInfo, 'ownerId' | 'roundNo' | 'playedCount' | 'revision' | 'teaFund'> & {
  ownerId: number | null
  roundNo: number | null
  playedCount: number | null
  revision: number | null
  teaFund: number | null
}

interface PartialReplaySnapshot {
  partialReplay: true
  room: ReplayRoomInfo
  rules: Rules | null
  me: Pick<Member, 'leftAt'>
  members: []
  match: null
}

export interface Page<T> {items: T[]; page: number; pageSize: number; total: number}

export function roomPath(roomId: string): string {
  return '/rooms/' + encodeURIComponent(roomId)
}

export function utc(value: string): string
export function utc(value: string | null): string | null
export function utc(value: string | null): string | null {
  return value && (/[Zz]|[+-]\d{2}:\d{2}$/.test(value) ? value : value.replace(' ', 'T') + 'Z')
}

export function apiId(value: NullableId): string | null {
  return value == null ? null : String(value)
}

function toRoom(info: ReplayRoomInfo, rules: Rules | null): Room {
  const tea = rules?.tea
  const billiards = rules?.billiards
  const ledger = rules?.ledger
  return {
    room_id: String(info.id), room_code: info.roomCode, name: info.name, game_type: info.gameType,
    owner_openid: info.ownerId == null ? '' : String(info.ownerId), round_no: info.roundNo ?? 0,
    played_count: info.playedCount ?? 0, status: info.status,
    denominations: rules?.denominations ?? [], proxy_mode: rules?.proxyMode ?? false,
    tea_enabled: tea?.enabled ?? false, tea_mode: tea?.mode ?? 'ratio', tea_ratio: tea?.ratio ?? 0,
    tea_fixed: tea?.fixed ?? 0, tea_cap: tea?.cap ?? 0, tea_owner_openid: apiId(tea?.recipientId ?? null),
    tea_rule_version: tea?.version ?? 0, card_face_value: billiards?.cardFaceValue ?? 0,
    game_points: billiards?.gamePoints ?? 0, surplus_enabled: billiards?.surplusEnabled ?? false,
    surplus_ratio: billiards?.surplusRatio ?? 0, elastic_handicap_enabled: billiards?.elasticHandicap ?? false,
    handicap_cap: billiards?.handicapCap ?? 0, team_scoring_mode: billiards?.teamScoringMode ?? '',
    quick_amounts: ledger?.quickAmounts ?? [], card_tea_pct: ledger?.teaPct ?? 0, card_tea_cap: ledger?.teaCap ?? 0,
    card_tea_fund: info.teaFund ?? 0, card_tea_rule_version: ledger?.version ?? 0, agent_mode: ledger?.agentMode ?? false,
    created_at: utc(info.createdAt), archived_at: utc(info.archivedAt)
  }
}

function toMember(roomId: string, member: Member): RoomMember {
  return {
    room_id: roomId, openid: String(member.userId), role: member.role,
    total_score: member.totalScore, win_rounds: member.wins, lose_rounds: member.losses,
    round_bet: member.roundBet, bet_count: member.betCount, tea_total: member.teaTotal,
    today_received_count: member.todayReceivedCount, today_paid_count: member.todayPaidCount,
    joined_at: utc(member.joinedAt), left_at: utc(member.leftAt)
  }
}

function toBet(roomId: string, event: BetEvent): Bet {
  return {
    bet_id: String(event.id), room_id: roomId, round_no: event.groupNo!,
    operator_openid: String(event.actorId), target_openid: String(event.detail.targetId), amount: event.detail.amount,
    status: event.revokedAt ? 'deleted' : 'active', created_at: utc(event.createdAt)
  }
}

function toRound(roomId: string, event: SettlementEvent): Round {
  const d = event.detail
  return {
    room_id: roomId, round_no: event.groupNo!, status: event.revokedAt ? 'void' : 'settled',
    winner_openid: String(d.winnerId), pot: d.pot, tea_amount: d.teaAmount, tea_to_openid: apiId(d.teaRecipientId),
    tea_rule_snapshot: d.rule, tea_actual: d.teaAmount, net: d.net, settled_by: String(event.actorId),
    settled_at: utc(d.originallySettledAt), revision: event.id, created_at: utc(event.createdAt)
  }
}

function toMatch(roomId: string, detail: MatchState, startedAt: string, finishedAt: string | null): Match {
  return {
    room_id: roomId, match_no: detail.matchNo, mode: detail.mode,
    side_a: detail.sideA.map(String), side_b: detail.sideB.map(String),
    static_handicap: detail.staticHandicap, static_handicap_value: detail.staticValue, breaker: apiId(detail.breakerId),
    score_a: detail.scoreA, score_b: detail.scoreB, status: detail.status, finished_at: utc(finishedAt), created_at: utc(startedAt)
  }
}

function toGame(roomId: string, event: GameEvent): Game {
  const d = event.detail
  return {
    room_id: roomId, match_no: event.groupNo!, game_no: event.sequenceNo!, winner_side: d.winnerSide,
    surplus_balls: d.surplusBalls, cards: d.cards, net: d.net, handicap_snapshot: {elastic: d.elasticHandicap},
    winners: d.winners.map(String), score_delta: d.scoreDelta, tea_amount: d.teaAmount, tea_to_openid: apiId(d.teaRecipientId), tea_rule_snapshot: d.teaRule,
    tea_actual: d.teaAmount, status: event.revokedAt ? 'void' : 'settled', settled_by: String(event.actorId),
    settled_at: utc(event.createdAt), revision: event.id, created_at: utc(event.createdAt)
  }
}

function toTransfer(roomId: string, event: TransferEvent): Transfer {
  const d = event.detail
  return {
    transfer_id: String(event.id), room_id: roomId, payer_openid: String(d.payerId), payee_openid: String(d.payeeId),
    amount: d.amount, fee: d.fee, payee_received: d.received, tea_rule_snapshot: {pct: d.teaPct, cap: d.teaCap, version: d.ruleVersion},
    operator_openid: String(event.actorId), status: event.revokedAt ? 'revoked' : 'active',
    created_at: utc(event.createdAt), revoked_at: utc(event.revokedAt), revoked_by: apiId(event.revokedBy)
  }
}

function ledgerEvents(roomId: string, rows: RoomEvent[]) {
  const transfers: Transfer[] = []
  const teaLogs: TeaLog[] = []
  for (const event of rows) {
    const base = {log_id: String(event.id), room_id: roomId, actor_openid: String(event.actorId), created_at: utc(event.createdAt)}
    if (event.kind === 'transfer') {
      transfers.push(toTransfer(roomId, event))
      if (event.detail.fee > 0 && !event.revokedAt) {
        teaLogs.push({...base, type: 'deduct', amount: event.detail.fee, detail: {payer: String(event.detail.payerId)}})
      }
    } else if (event.kind === 'ledger_rule') {
      teaLogs.push({...base, type: 'rule_change', amount: 0, detail: event.detail})
    } else if (event.kind === 'fund_treat' || event.kind === 'fund_transfer') {
      teaLogs.push({...base, type: event.kind === 'fund_treat' ? 'treat' : 'transfer_out',
        amount: event.detail.amount, detail: {target: apiId(event.detail.targetId)}})
    }
  }
  return {transfers, teaLogs}
}

async function readSnapshot(roomId: string): Promise<Snapshot | PartialReplaySnapshot | null> {
  try {
    return await request(roomPath(roomId))
  } catch (error) {
    if (error instanceof BangjiApiError && [403, 404].includes(error.status)) return null
    throw error
  }
}

async function events(roomId: string, filter: Record<string, number | string> = {}): Promise<RoomEvent[]> {
  const items: RoomEvent[] = []
  let before: number | null = null
  do {
    const suffix = Object.entries(filter).map(([key, value]) => '&' + key + '=' + encodeURIComponent(value)).join('')
    const page: {items: RoomEvent[]; nextBeforeId: number | null} =
      await request(roomPath(roomId) + '/events?limit=100' + suffix + (before == null ? '' : '&beforeId=' + before))
    items.push(...page.items)
    before = page.nextBeforeId ?? null
  } while (before != null)
  return items
}

function profilesOf(members: Member[]): Profile[] {
  return members.map((member) => ({id: String(member.userId), nickname: member.nickname, avatar: member.avatarUrl || ''}))
}

export function profileMapOf(profiles: Profile[]) {
  return Object.fromEntries(profiles.map((profile) => [profile.id, {nickname: profile.nickname, avatar: profile.avatar}]))
}

export async function getRoomView(roomId: string) {
  const snapshot = await readSnapshot(roomId)
  if (!snapshot || snapshot.partialReplay || (snapshot.room.status === 'active' && snapshot.me.leftAt)) return null
  const {room, rules, match, recentEvents} = snapshot
  const members = snapshot.members.map((member) => toMember(roomId, member))
  const matchGames = match
    ? snapshot.currentMatchGames ?? recentEvents.filter((event): event is GameEvent =>
        event.kind === 'game' && event.groupNo === match.matchNo && !event.revokedAt)
    : []
  const games = match && matchGames.length < match.scoreA + match.scoreB
    ? (await events(roomId, {kind: 'game', groupNo: match.matchNo}))
        .filter((event): event is GameEvent => event.kind === 'game' && !event.revokedAt)
    : matchGames
  const transfers = snapshot.recentTransfers.map((event) => toTransfer(roomId, event))
  return {
    room: toRoom(room, rules), revision: room.revision, members, profiles: profilesOf(snapshot.members),
    roundTea: snapshot.roundTea, pot: snapshot.pot, bets: snapshot.currentBets.map((event) => toBet(roomId, event)),
    lastSettlement: snapshot.lastSettlement ? toRound(roomId, snapshot.lastSettlement) : null,
    totalSettledPot: snapshot.totalSettledPot, teaCollectedRounds: snapshot.teaCollectedRounds,
    match: match ? toMatch(roomId, match, room.createdAt, null) : null,
    games: games.map((game) => toGame(roomId, game)), transfers,
    transferCount: snapshot.members.reduce((sum, member) => sum + member.paidCount, 0)
  }
}

export async function getPersonalTransfers(roomId: string, userId: string): Promise<Transfer[]> {
  return ledgerEvents(roomId, await events(roomId, {kind: 'transfer', userId})).transfers
}

export async function getLedgerLogs(roomId: string): Promise<TeaLog[]> {
  return ledgerEvents(roomId, await events(roomId)).teaLogs
}

export async function getRoomReplay(roomId: string) {
  const snapshot = await readSnapshot(roomId)
  if (!snapshot) return null
  const rows = await events(roomId)
  const rounds: Round[] = []
  const bets: Bet[] = []
  const games: Game[] = []
  const matches = new Map<number, Match>()
  for (const event of [...rows].reverse()) {
    if (event.revokedAt) continue
    switch (event.kind) {
      case 'bet': bets.push(toBet(roomId, event)); break
      case 'settlement': rounds.push(toRound(roomId, event)); break
      case 'game': {
        const game = toGame(roomId, event)
        games.push(game)
        const current = matches.get(game.match_no)
        if (current) {
          if (game.winner_side === 'a') current.score_a += 1
          else current.score_b += 1
        }
        break
      }
      case 'match_started':
      case 'match_ended':
      case 'match_replacement': {
        const current = matches.get(event.detail.matchNo)
        const startedAt = current?.created_at ?? event.createdAt
        matches.set(event.detail.matchNo, toMatch(roomId, event.detail, startedAt, event.kind === 'match_ended' ? event.createdAt : null))
        break
      }
    }
  }
  if (snapshot.match) {
    const detail = snapshot.match
    const current = matches.get(detail.matchNo)
    matches.set(detail.matchNo, toMatch(roomId, detail, current?.created_at ?? snapshot.room.createdAt, current?.finished_at ?? null))
  }
  return {
    room: toRoom(snapshot.room, snapshot.partialReplay ? null : snapshot.rules),
    members: snapshot.members.map((member) => toMember(roomId, member)),
    profiles: profilesOf(snapshot.members), rounds, bets, matches: [...matches.values()], games,
    leftAt: utc(snapshot.me.leftAt),
    partialReplay: snapshot.partialReplay === true,
    ...ledgerEvents(roomId, rows)
  }
}
