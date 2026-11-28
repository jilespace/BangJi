/**
 * 筹码系统 · 布局常量
 * ---------------------------------------------------------------------------
 * 视觉与几何来源：docs/design/v2-hud/assets/（Ardot S5 筹码系统）
 * 盘面图形由 scripts/build-design-assets.mjs 生成到 src/styles/generated/_chips.scss。
 */

/** 六档面额（S5） */
export const CHIP_DENOMS = [1, 5, 10, 20, 50, 100] as const

export type ChipDenom = (typeof CHIP_DENOMS)[number]

/** 界面上的三档尺寸（其余 56/72/160 只用于文档与物料） */
export const CHIP_SIZE = {
  /** 注池堆叠 / 流水标记（无数字） */
  mini: 16,
  /** 列表 / 面额开关 */
  list: 40,
  /** 下注轨主尺寸 */
  rail: 44
} as const

export type ChipSize = (typeof CHIP_SIZE)[keyof typeof CHIP_SIZE]

export function isChipDenom(value: number): value is ChipDenom {
  return (CHIP_DENOMS as readonly number[]).includes(value)
}

/**
 * 结算筹码堆的静态布局（S6）
 * ---------------------------------------------------------------------------
 * 4 / 4 / 3 / 2 四层堆叠，圆心距 34–36（略小于直径 44）形成压叠；
 * 单枚旋转 ±11°、位置 ±3px 抖动，角度全部写死 —— 运行时随机会每渲染一次闪一下。
 * 坐标是「圆心」位置。
 *
 * 关于容器高度：设计稿写的是 200×140，但 13 枚 × 44 直径按 34 圆心距排 4 行需要
 * 3×34 + 44 = 146，140 会让行间压得过狠、后排数字被吃掉。这里取 150 并保持
 * 横向 200 —— 视觉上仍是设计稿那堆"一把抓"的筹码，可读性优先。
 */
export const PILE_SLOTS: ReadonlyArray<{cx: number; cy: number; rot: number}> = [
  {cx: 48, cy: 27, rot: -9},
  {cx: 84, cy: 25, rot: 6},
  {cx: 120, cy: 28, rot: -4},
  {cx: 156, cy: 26, rot: 10},
  {cx: 44, cy: 61, rot: 8},
  {cx: 80, cy: 63, rot: -7},
  {cx: 116, cy: 60, rot: 3},
  {cx: 152, cy: 62, rot: -11},
  {cx: 62, cy: 95, rot: -6},
  {cx: 98, cy: 97, rot: 9},
  {cx: 134, cy: 95, rot: -2},
  {cx: 80, cy: 127, rot: 7},
  {cx: 116, cy: 129, rot: -8}
]

/** 筹码堆容器尺寸（设计稿 200×140，按 4 行 34 圆心距实算需 150，见上） */
export const PILE_BOX = {width: 200, height: 150} as const

/** 筹码堆最多渲染 13 枚，超出用「+N 枚」文案兜底 */
export const PILE_LIMIT = PILE_SLOTS.length

export interface ChipCompositionItem {
  denom: number
  count: number
}

/**
 * 把「面额构成」展开成筹码堆要渲染的面额序列。
 * 大面额排在后面（视觉上被压在下面），符合"一把抓"的观感。
 */
export function expandComposition(
  composition: ChipCompositionItem[],
  limit = PILE_LIMIT
): {chips: ChipDenom[]; overflow: number; total: number} {
  const ordered = [...composition].filter((item) => item.count > 0).sort((a, b) => b.denom - a.denom)
  const list: ChipDenom[] = []
  for (const item of ordered) {
    for (let i = 0; i < item.count; i += 1) {
      if (isChipDenom(item.denom)) list.push(item.denom)
    }
  }
  return {
    chips: list.slice(0, limit),
    overflow: Math.max(0, list.length - limit),
    total: list.length
  }
}

/** 注池里的迷你筹码堆：最多 3 枚，取面额最大的三种（S2 筹码堆行） */
export function pickMiniDenoms(composition: ChipCompositionItem[], limit = 3): ChipDenom[] {
  return [...composition]
    .filter((item) => item.count > 0 && isChipDenom(item.denom))
    .sort((a, b) => b.denom - a.denom)
    .slice(0, limit)
    .map((item) => item.denom as ChipDenom)
}
