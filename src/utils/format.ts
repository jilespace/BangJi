/**
 * 展示层格式化工具
 * 语义色约定（03-pages §0.3）：正 = 红（涨）、负 = 绿（跌）、零 = 灰
 */
import type {NumTone} from '@/components/ui/Typography'

/** 带符号的分数：+12 / -8 / 0 */
export function formatScore(score: number): string {
  if (score > 0) return `+${score}`
  return `${score}`
}

/** 旧接口：返回颜色类名（v2 语义色） */
export function scoreTextClass(score: number): string {
  if (score > 0) return 'text-win'
  if (score < 0) return 'text-loss'
  return 'text-zero'
}

/** v2 接口：返回 <Metric tone> 需要的语义档位 */
export function scoreTone(score: number): NumTone {
  if (score > 0) return 'pos'
  if (score < 0) return 'neg'
  return 'zero'
}

/** 千分位：1280 → 1,280 */
export function formatThousands(value: number): string {
  const negative = value < 0
  const digits = Math.abs(Math.trunc(value)).toString()
  const withSep = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return negative ? `-${withSep}` : withSep
}

/** 房间码分段：482913 → 482 913（等宽下更好念） */
export function formatRoomCode(code: string): string {
  const digits = (code || '').replace(/\D/g, '')
  if (digits.length !== 6) return code || ''
  return `${digits.slice(0, 3)} ${digits.slice(3)}`
}

function pad(n: number): string {
  return n.toString().padStart(2, '0')
}

export function formatTime(iso: string): string {
  const d = new Date(iso)
  return `${d.getMonth() + 1}月${d.getDate()}日 ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function formatDate(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function formatDuration(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime()
  const end = new Date(endIso).getTime()
  const diff = Math.max(0, end - start)
  const totalMin = Math.floor(diff / 60000)
  const h = Math.floor(totalMin / 60)
  const m = totalMin % 60
  if (h > 0) return `${h}小时${m}分钟`
  return `${m}分钟`
}

export function winRate(win: number, lose: number): string {
  const total = win + lose
  if (total === 0) return '—'
  return `${Math.round((win / total) * 100)}%`
}
