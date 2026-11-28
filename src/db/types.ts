export interface Profile {
  id: string
  nickname: string
  avatar: string
  configured?: boolean
}

export interface Room {
  room_id: string
  room_code: string
  name: string
  game_type: string
  owner_openid: string
  denominations: number[]
  proxy_mode: boolean
  round_no: number
  played_count: number
  status: 'active' | 'dormant' | 'archived'
  tea_enabled: boolean
  tea_mode: 'ratio' | 'fixed'
  tea_ratio: number
  tea_fixed: number
  tea_cap: number
  tea_owner_openid: string | null
  tea_rule_version: number
  card_face_value: number
  game_points: number
  surplus_enabled: boolean
  surplus_ratio: number
  elastic_handicap_enabled: boolean
  handicap_cap: number
  team_scoring_mode: string
  quick_amounts: number[]
  card_tea_pct: number
  card_tea_cap: number
  card_tea_fund: number
  card_tea_rule_version: number
  agent_mode: boolean
  created_at: string
  archived_at: string | null
}

export interface Transfer {
  transfer_id: string
  room_id: string
  payer_openid: string
  payee_openid: string
  amount: number
  fee: number
  payee_received: number
  tea_rule_snapshot: {pct: number; cap: number; version: number}
  operator_openid: string
  status: 'active' | 'revoked'
  created_at: string
  revoked_at: string | null
  revoked_by: string | null
}

export interface TeaLog {
  log_id: string
  room_id: string
  type: 'deduct' | 'rule_change' | 'treat' | 'transfer_out'
  amount: number
  actor_openid: string
  detail: Record<string, unknown>
  created_at: string
}

export interface Match {
  room_id: string
  match_no: number
  mode: '1v1' | '2v2'
  side_a: string[]
  side_b: string[]
  static_handicap: string
  static_handicap_value: number
  breaker: string | null
  score_a: number
  score_b: number
  status: 'playing' | 'finished' | 'aborted'
  finished_at: string | null
  created_at: string
}

export interface Game {
  room_id: string
  match_no: number
  game_no: number
  winner_side: 'a' | 'b'
  surplus_balls: number
  cards: number
  net: number
  handicap_snapshot: Record<string, unknown> | null
  winners: string[]
  score_delta: Record<string, number>
  tea_amount: number
  tea_to_openid: string | null
  tea_rule_snapshot: Record<string, unknown> | null
  tea_actual: number
  status: 'settled' | 'void'
  settled_by: string | null
  settled_at: string | null
  revision: number
  created_at: string
}

export interface RoomMember {
  room_id: string
  openid: string
  role: 'owner' | 'player'
  total_score: number
  win_rounds: number
  lose_rounds: number
  round_bet: number
  bet_count: number
  tea_total: number
  today_received_count: number
  today_paid_count: number
  joined_at: string
  left_at: string | null
}

export interface Round {
  room_id: string
  round_no: number
  status: 'betting' | 'settled' | 'void'
  winner_openid: string | null
  pot: number
  net: number
  tea_amount: number
  tea_to_openid: string | null
  tea_rule_snapshot: Record<string, unknown> | null
  tea_actual: number
  settled_by: string | null
  settled_at: string | null
  revision: number
  created_at: string
}

export interface Bet {
  bet_id: string
  room_id: string
  round_no: number
  operator_openid: string
  target_openid: string
  amount: number
  status: 'active' | 'deleted'
  created_at: string
}

export interface Adjustment {
  id: string
  room_id: string
  round_no: number
  type: string
  applicant: string | null
  approver: string | null
  before: unknown
  after: unknown
  created_at: string
}

export type ActionResult<T> =
  | {ok: true; data: T; error?: undefined; code?: undefined; roomId?: undefined; existingRoomId?: undefined}
  | {ok: false; data?: undefined; error: string; code?: string; roomId?: string; existingRoomId?: string}

export interface ScoreboardRecord {
  id: string
  clientRecordId: string
  template: string
  config: Record<string, unknown>
  teams: {name: string; color: string; score: number; games: number}[]
  game_history: {a: number; b: number}[]
  created_at: string
}
