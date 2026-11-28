// 通用计分板：类型定义、模板预设、规则引擎、本地持久化
import Taro from '@tarojs/taro'
import {scoreboardStorageKey} from '@/client/bangji'

// ============ 类型 ============
export type TemplateKey = 'pingpong' | 'badminton' | 'volleyball' | 'basketball' | 'billiards' | 'custom'

export interface ScoreConfig {
  target: number // 单局目标分（0 表示不限）
  leadByTwo: boolean // 领先2分获胜
  capScore: number | null // 封顶分（null 表示无封顶）
  bestOf: number // 局制：1单局 / 3三局两胜 / 5五局三胜 / 0 抢N局
  raceTo: number // 抢N局的 N（bestOf=0 时生效）
  step: number // 加分步长
  serveRotate: boolean // 发球权轮换提示
  deciderTarget: number | null // 决胜局独立目标分（null 表示沿用 target）
}

export interface ScoreTeam {
  name: string
  color: string
  score: number
  games: number
}

export interface GameScore {
  a: number
  b: number
}

export type UndoType = 'add' | 'sub' | 'game'

export interface UndoEntry {
  type: UndoType
  teamIndex: number
  prevScore: number
  prevGames: number
  gameScore?: GameScore
}

export interface ScoreboardSession {
  recordId: string
  template: TemplateKey
  config: ScoreConfig
  teams: ScoreTeam[]
  gameHistory: GameScore[]
  undoStack: UndoEntry[]
  matchOver: boolean
  updatedAt: number
}

// 队伍颜色（深色底白字，球场强光下可读）
export const TEAM_COLORS: {key: string; label: string; bg: string; text: string}[] = [
  {key: 'red', label: '红', bg: '#E5484D', text: '#FFFFFF'},
  {key: 'blue', label: '蓝', bg: '#3B82F6', text: '#FFFFFF'},
  {key: 'green', label: '绿', bg: '#22C55E', text: '#FFFFFF'},
  {key: 'purple', label: '紫', bg: '#A855F7', text: '#FFFFFF'},
  {key: 'orange', label: '橙', bg: '#F97316', text: '#FFFFFF'},
  {key: 'cyan', label: '青', bg: '#06B6D4', text: '#FFFFFF'},
  {key: 'pink', label: '粉', bg: '#EC4899', text: '#FFFFFF'},
  {key: 'amber', label: '黄', bg: '#F59E0B', text: '#1A1A1A'}
]

export function colorOf(key: string) {
  return TEAM_COLORS.find((c) => c.key === key) || TEAM_COLORS[0]
}

// ============ 模板预设 ============
export const TEMPLATES: {key: TemplateKey; name: string; summary: string; config: ScoreConfig}[] = [
  {
    key: 'pingpong',
    name: '乒乓球',
    summary: '11分制 · 领先2分 · 五局三胜',
    config: {target: 11, leadByTwo: true, capScore: null, bestOf: 5, raceTo: 5, step: 1, serveRotate: true, deciderTarget: null}
  },
  {
    key: 'badminton',
    name: '羽毛球',
    summary: '21分制 · 领先2分 · 29平先到30 · 三局两胜',
    config: {target: 21, leadByTwo: true, capScore: 30, bestOf: 3, raceTo: 3, step: 1, serveRotate: true, deciderTarget: null}
  },
  {
    key: 'volleyball',
    name: '排球',
    summary: '25分制 · 领先2分 · 五局三胜 · 决胜局15分',
    config: {target: 25, leadByTwo: true, capScore: null, bestOf: 5, raceTo: 5, step: 1, serveRotate: false, deciderTarget: 15}
  },
  {
    key: 'basketball',
    name: '篮球',
    summary: '不限分 · 单场 · +1/+2/+3',
    config: {target: 0, leadByTwo: false, capScore: null, bestOf: 1, raceTo: 1, step: 1, serveRotate: false, deciderTarget: null}
  },
  {
    key: 'billiards',
    name: '台球',
    summary: '局数制 · 抢5局 · 每局只记胜方',
    config: {target: 0, leadByTwo: false, capScore: null, bestOf: 0, raceTo: 5, step: 1, serveRotate: false, deciderTarget: null}
  },
  {
    key: 'custom',
    name: '自定义',
    summary: '目标分/领先/局制/步长 全自由',
    config: {target: 15, leadByTwo: true, capScore: null, bestOf: 3, raceTo: 3, step: 1, serveRotate: false, deciderTarget: null}
  }
]

export function templateOf(key: TemplateKey) {
  return TEMPLATES.find((t) => t.key === key) || TEMPLATES[5]
}

// ============ 规则引擎 ============

// 当前局的目标分（考虑决胜局独立目标分）
export function currentTarget(config: ScoreConfig, gameIndex: number): number {
  if (config.target === 0) return 0 // 不限分
  const isDecider = isDecidingGame(config, gameIndex)
  if (isDecider && config.deciderTarget != null) return config.deciderTarget
  return config.target
}

// 是否为决胜局
export function isDecidingGame(config: ScoreConfig, gameIndex: number): boolean {
  const needed = gamesNeeded(config)
  if (needed <= 1) return false
  // 决胜局 = 双方各赢 needed-1 局后的下一局
  // gameIndex 从 0 开始；当 gameIndex === 2*(needed-1) 时为决胜局
  return gameIndex === 2 * (needed - 1)
}

// 赢下比赛需要的局数
export function gamesNeeded(config: ScoreConfig): number {
  if (config.bestOf === 0) return config.raceTo // 抢N局
  if (config.bestOf === 1) return 1
  return Math.ceil(config.bestOf / 2) // 三局两胜=2, 五局三胜=3
}

// 判定本局是否结束，返回胜方索引（0/1）或 null
export function checkGameWin(config: ScoreConfig, scoreA: number, scoreB: number, gameIndex: number): number | null {
  const target = currentTarget(config, gameIndex)
  // 不限分（篮球）：本局不自动结束
  if (target === 0) return null

  const a = Math.max(scoreA, scoreB)
  const b = Math.min(scoreA, scoreB)

  // 封顶分：先到封顶即胜
  if (config.capScore != null && a >= config.capScore) {
    return scoreA >= scoreB ? 0 : 1
  }

  if (config.leadByTwo) {
    // 领先2分获胜
    if (a >= target && a - b >= 2) return scoreA >= scoreB ? 0 : 1
    return null
  }
  // 普通先到目标分
  if (a >= target) return scoreA >= scoreB ? 0 : 1
  return null
}

// 判定比赛是否结束
export function checkMatchOver(config: ScoreConfig, gamesA: number, gamesB: number): boolean {
  const needed = gamesNeeded(config)
  return gamesA >= needed || gamesB >= needed
}

// 与战绩服务一致：有逐局记录用胜局数，否则用当前比分。
export function matchResult(teams: ScoreTeam[], gameHistory: GameScore[]) {
  const field = gameHistory.length > 0 ? 'games' : 'score'
  const a = teams[0]?.[field] ?? 0
  const b = teams[1]?.[field] ?? 0
  return {a, b, winner: a === b ? null : a > b ? 0 : 1, unit: field === 'games' ? '局' : '分'}
}

// 发球权提示文本
export function serveHint(config: ScoreConfig, template: TemplateKey, scoreA: number, scoreB: number): string {
  if (!config.serveRotate) return ''
  const total = scoreA + scoreB
  if (template === 'pingpong') {
    // 10平后每1分换发，之前每2分换发
    if (scoreA >= 10 && scoreB >= 10) {
      return total % 2 === 0 ? 'A 方发球' : 'B 方发球'
    }
    return Math.floor(total / 2) % 2 === 0 ? 'A 方发球' : 'B 方发球'
  }
  if (template === 'badminton') {
    // 得分方发球
    return scoreA >= scoreB && scoreA > 0 ? 'A 方发球' : scoreB > 0 ? 'B 方发球' : ''
  }
  return ''
}

// ============ 本地持久化 ============
export function saveSession(accountId: string | null, session: ScoreboardSession) {
  const data = {...session, updatedAt: Date.now()}
  try {
    Taro.setStorageSync(scoreboardStorageKey('scoreboard_session', accountId), data)
  } catch (e) {
    console.error('saveSession error', e)
  }
}

export function loadSession(accountId: string | null): ScoreboardSession | null {
  try {
    const data = Taro.getStorageSync(scoreboardStorageKey('scoreboard_session', accountId))
    if (data?.template) {
      const session = data as ScoreboardSession
      return session.recordId ? session : {...session, recordId: 'legacy-' + String(session.updatedAt)}
    }
    return null
  } catch (e) {
    console.error('loadSession error', e)
    return null
  }
}

export function clearSession(accountId: string | null) {
  try {
    Taro.removeStorageSync(scoreboardStorageKey('scoreboard_session', accountId))
  } catch (e) {
    console.error('clearSession error', e)
  }
}

// 队伍名本地记忆
export function saveTeamNames(accountId: string | null, names: string[]) {
  try {
    Taro.setStorageSync(scoreboardStorageKey('scoreboard_team_names', accountId), names)
  } catch (e) {
    console.error('saveTeamNames error', e)
  }
}
export function loadTeamNames(accountId: string | null): string[] {
  try {
    const data = Taro.getStorageSync(scoreboardStorageKey('scoreboard_team_names', accountId))
    if (Array.isArray(data) && data.length) return data as string[]
    return ['主队', '客队']
  } catch (e) {
    return ['主队', '客队']
  }
}

// 震动反馈
export function vibrate(enabled: boolean) {
  if (!enabled) return
  try {
    Taro.vibrateShort({type: 'light'})
  } catch (e) {
    // ignore
  }
}

// 默认队伍
export function defaultTeams(names: string[]): ScoreTeam[] {
  return names.map((name, i) => ({name, color: i === 0 ? 'red' : 'blue', score: 0, games: 0}))
}

// 创建新会话
export function createSession(template: TemplateKey, config: ScoreConfig, teams: ScoreTeam[]): ScoreboardSession {
  return {
    recordId: Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
    template,
    config,
    teams,
    gameHistory: [],
    undoStack: [],
    matchOver: false,
    updatedAt: Date.now()
  }
}

export function createRematch(session: ScoreboardSession): ScoreboardSession {
  const teams = session.teams.map((team) => ({...team, score: 0, games: 0}))
  return createSession(session.template, session.config, teams)
}
