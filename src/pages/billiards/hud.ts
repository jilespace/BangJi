/**
 * S8 台球对局共用的「队伍信号」与定点数格式化。
 * ---------------------------------------------------------------------------
 * 为什么集中一份而不是各组件各写一遍：
 * 1. A/B 两队会同时出现在对阵卡、局分点条、逐局右值、张牌区里，颜色映射写散了一定漂移；
 *    设计稿在台球屏把红蓝当「队」用（A = win / B = teamB），与「输赢」语义色不冲突。
 * 2. 台球张数是 cards = 局分 + 余球 × 折算比例，比例是 0.5 这类小数，
 *    直接浮点算会出 5.8999…，所以统一换成「十分位整数」再转字符串。
 *    这里只影响「看得见的字」，提交给后端的数值逻辑保持原样。
 */

export type Side = 'a' | 'b'

/** 队名前 10px 圆点 / 顶部 3px 信号条 / 局分点条的实心色 */
export const SIDE_BG: Record<Side, string> = {a: 'bg-win', b: 'bg-teamB'}

/** 队伍区块底色（三层信号之一：A 红底 / B 蓝底，同一明度不同色相) */
export const SIDE_BG_SOFT: Record<Side, string> = {a: 'bg-win-soft', b: 'bg-teamB-soft'}

/** 数字/队名的队伍色（三层信号之三：比分本身用队伍色） */
export const SIDE_TEXT: Record<Side, string> = {a: 'text-win', b: 'text-teamB'}

export const SIDE_LABEL: Record<Side, string> = {a: 'A 方', b: 'B 方'}

/** 逐局右值的紧凑写法：`A +2 张` */
export const SIDE_SHORT: Record<Side, string> = {a: 'A', b: 'B'}

/** 十分位整数 → 展示串：25 → 2.5 / 20 → 2（整数不带 .0） */
export function formatTenths(tenths: number): string {
  const safe = Math.round(tenths)
  if (safe % 10 === 0) return String(safe / 10)
  return (safe / 10).toFixed(1)
}

/** 台球张数（可能是 2.5）→ 展示串，先收敛到 0.1 精度避免浮点尾巴 */
export function formatCardValue(value: number): string {
  return formatTenths(Math.round(value * 10))
}

/** 折算比例展示：0.5 → 0.5，1 → 1（不写 1.0） */
export function formatRatio(ratio: number): string {
  return Number.isInteger(ratio) ? String(ratio) : ratio.toFixed(1)
}
