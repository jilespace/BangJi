import {assetUrl, BangjiApiError, errorMessage, request, requestForScoreboardAccount, requestKey} from '@/client/bangji'
import {roomPath, utc, type BilliardsDetail, type Page, type RoomInfo, type SettlementDetail, type TransferDetail} from './roomData'
import type {ActionResult, ScoreboardRecord} from './types'

export interface TeaConfig {
  enabled: boolean
  mode: 'ratio' | 'fixed'
  ratio: number
  fixed: number
  cap: number
  owner: string
}

export interface BilliardsConfig {
  cardFaceValue: number
  gamePoints: number
  surplusEnabled: boolean
  surplusRatio: number
  elasticEnabled: boolean
  handicapCap: number
}

export interface CardbookConfig {
  quickAmounts: number[]
  teaPct: number
  teaCap: number
  agentMode: boolean
}

interface RoomRef {
  id: number
  roomCode: string
}

interface ActiveRoom {
  room: RoomInfo | null
  pot: number
  myScore: number
  memberCount: number
}

export interface HistoryRoom {
  id: number
  roomCode: string
  name: string
  gameType: string
  status: RoomInfo['status']
  playedCount: number | null
  myScore: number | null
  leftAt?: string | null
}

interface ProfileStats {
  roomCount: number
  activeRoomCount: number
  wins: number
  losses: number
  totalScore: number
}

function teaBody({owner, ...tea}: TeaConfig) {
  return {...tea, recipientId: owner ? Number(owner) : undefined}
}

function billiardsBody({elasticEnabled, ...rules}: BilliardsConfig) {
  return {...rules, elasticHandicap: elasticEnabled}
}

async function action<T>(call: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return {ok: true, data: await call()}
  } catch (error) {
    const details = error instanceof BangjiApiError ? error.details as {roomId?: number; existingRoomId?: number} | undefined : undefined
    return {
      ok: false, error: errorMessage(error),
      code: error instanceof BangjiApiError ? error.code : undefined,
      roomId: details?.roomId == null ? undefined : String(details.roomId),
      existingRoomId: details?.existingRoomId == null ? undefined : String(details.existingRoomId)
    }
  }
}

export function getActiveRoom() {
  return request<ActiveRoom>('/rooms/active')
}

export function getHistoryRooms(gameType?: string, page = 1) {
  const filter = gameType ? '&gameType=' + encodeURIComponent(gameType) : ''
  return request<Page<HistoryRoom>>('/rooms/history?pageSize=24&page=' + page + filter)
}

export function getProfileStats() {
  return request<ProfileStats>('/profile/stats')
}

export function createRoom(
  name: string, gameType: string, denominations: number[], proxyMode: boolean,
  tea?: TeaConfig, billiards?: BilliardsConfig, ledger?: CardbookConfig
) {
  return action(() => request<RoomRef>('/rooms', 'POST', {
    name, gameType, proxyMode,
    denominations: gameType === 'zjh' ? denominations : undefined,
    tea: tea && teaBody(tea), billiards: billiards && billiardsBody(billiards), ledger
  }))
}

export function joinRoom(roomCode: string) {
  return action(() => request<RoomRef>('/rooms/join', 'POST', {roomCode}))
}

export function switchRoom(roomCode: string, fromRoomId: string) {
  return action(() => request<RoomRef>('/rooms/switch', 'POST', {roomCode, fromRoomId: Number(fromRoomId)}))
}

export function leaveRoom(roomId: string) {
  return action(() => request(roomPath(roomId) + '/leave', 'POST'))
}

export function transferOwner(roomId: string, newOwner: string, moveTeaRecipient = false) {
  return action(() => request(roomPath(roomId) + '/owner', 'PUT', {userId: Number(newOwner), moveTeaRecipient}))
}

export function kickMember(roomId: string, target: string) {
  return action(() => request(roomPath(roomId) + '/members/' + encodeURIComponent(target), 'DELETE'))
}

export function archiveRoom(roomId: string) {
  return action(() => request(roomPath(roomId) + '/archive', 'POST'))
}

export function updateTeaRule(roomId: string, tea: TeaConfig) {
  return action(() => request(roomPath(roomId) + '/tea', 'PUT', teaBody(tea)))
}

export interface Invite {url: string; inviteCode: string; expiresAt: string}

export function getRoomInvite(roomId: string, regenerate = false) {
  return action(async () => {
    const invite = await request<Invite>(roomPath(roomId) + '/invite?regenerate=' + regenerate, 'POST')
    return {...invite, url: assetUrl(invite.url), expiresAt: utc(invite.expiresAt)}
  })
}

export function placeBet(roomId: string, roundNo: number, amount: number, target?: string) {
  return action(() => request(roomPath(roomId) + '/zjh/bets', 'POST', {
    roundNo, amount, targetId: target ? Number(target) : undefined
  }, requestKey()))
}

export function deleteBet(roomId: string, roundNo: number, betId: string) {
  return action(() => request(roomPath(roomId) + '/zjh/rounds/' + roundNo + '/bets/' + encodeURIComponent(betId), 'DELETE'))
}

export function previewRound(roomId: string, roundNo: number, winnerId?: string) {
  return action(() => request<SettlementDetail>(roomPath(roomId) + '/zjh/settlement-preview', 'POST', {
    roundNo, winnerId: winnerId ? Number(winnerId) : undefined
  }))
}

export function settleRound(roomId: string, roundNo: number, winnerId?: string) {
  return action(async () => (await request<{detail: SettlementDetail}>(roomPath(roomId) + '/zjh/settlements', 'POST', {
    roundNo, winnerId: winnerId ? Number(winnerId) : undefined
  }, requestKey())).detail)
}

export function undoLastRound(roomId: string, roundNo: number) {
  return action(() => request(roomPath(roomId) + '/zjh/settlements/' + roundNo, 'DELETE'))
}

export function changeWinner(roomId: string, roundNo: number, winnerId: string) {
  return action(() => request(roomPath(roomId) + '/zjh/settlements/winner', 'PUT', {roundNo, winnerId: Number(winnerId)}))
}

export function createBilliardsMatch(
  roomId: string, mode: '1v1' | '2v2', sideA: string[], sideB: string[],
  staticHandicap: string, staticValue: number, breaker: string
) {
  return action(() => request(roomPath(roomId) + '/billiards/matches', 'POST', {
    mode, sideA: sideA.map(Number), sideB: sideB.map(Number), staticHandicap, staticValue,
    breakerId: breaker ? Number(breaker) : undefined
  }))
}

function matchPath(roomId: string, matchNo: number) {
  return roomPath(roomId) + '/billiards/matches/' + matchNo
}

export function settleBilliardsGame(roomId: string, matchNo: number, gameNo: number, winnerSide: 'a' | 'b', surplusBalls: number) {
  return action(async () => (await request<{detail: BilliardsDetail}>(matchPath(roomId, matchNo) + '/games', 'POST', {
    gameNo, winnerSide, surplusBalls
  }, requestKey())).detail)
}

export function undoLastBilliardsGame(roomId: string, matchNo: number, gameNo: number) {
  return action(() => request(matchPath(roomId, matchNo) + '/games/' + gameNo, 'DELETE'))
}

export function finishBilliardsMatch(roomId: string, matchNo: number) {
  return action(() => request(matchPath(roomId, matchNo) + '/finish', 'POST'))
}

export function updateBilliardsConfig(roomId: string, rules: BilliardsConfig) {
  return action(() => request(roomPath(roomId) + '/billiards/rules', 'PUT', billiardsBody(rules)))
}

export function replaceBilliardsPlayer(roomId: string, matchNo: number, current: string, replacement: string) {
  return action(() => request(matchPath(roomId, matchNo) + '/players', 'PUT', {
    currentUserId: Number(current), replacementUserId: Number(replacement)
  }))
}

export function createTransfer(roomId: string, payer: string, payee: string, amount: number, key: string) {
  return action(async () => (await request<{detail: TransferDetail}>(roomPath(roomId) + '/ledger/transfers', 'POST', {
    payerId: Number(payer), payeeId: Number(payee), amount
  }, key)).detail)
}

export function revokeTransfer(roomId: string, transferId: string) {
  return action(() => request(roomPath(roomId) + '/ledger/transfers/' + encodeURIComponent(transferId), 'DELETE'))
}

export function teaTreat(roomId: string) {
  return action(() => request(roomPath(roomId) + '/ledger/fund/treat', 'POST'))
}

export function teaTransferOut(roomId: string, target: string) {
  return action(() => request(roomPath(roomId) + '/ledger/fund/transfer', 'POST', {userId: Number(target)}))
}

export function updateCardbookTeaRule(roomId: string, ledger: CardbookConfig) {
  return action(() => request(roomPath(roomId) + '/ledger/rules', 'PUT', ledger))
}

type ScoreboardEntry = Omit<ScoreboardRecord, 'id' | 'created_at' | 'game_history'> & {
  id: number
  createdAt: string
  gameHistory: ScoreboardRecord['game_history']
}

function scoreboardRecord({id, createdAt, gameHistory, ...record}: ScoreboardEntry): ScoreboardRecord {
  return {...record, id: String(id), created_at: utc(createdAt), game_history: gameHistory}
}

export async function saveScoreboardRecord(accountId: string, record: ScoreboardRecord): Promise<ScoreboardRecord> {
  const {clientRecordId, template, config, teams, game_history: gameHistory} = record
  const saved = await requestForScoreboardAccount<ScoreboardEntry>(
    accountId, '/scoreboard/records', 'POST', {clientRecordId, template, config, teams, gameHistory}
  )
  if (saved?.clientRecordId !== clientRecordId || !Number.isSafeInteger(saved.id) || saved.id <= 0) {
    throw new Error('战绩同步结果无效，请重试')
  }
  return scoreboardRecord(saved)
}

export async function getScoreboardRecords(accountId: string, page = 1): Promise<Page<ScoreboardRecord>> {
  const result = await requestForScoreboardAccount<Page<ScoreboardEntry>>(accountId, '/scoreboard/records?pageSize=24&page=' + page)
  return {...result, items: result.items.map(scoreboardRecord)}
}
