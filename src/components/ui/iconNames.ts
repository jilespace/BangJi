// 图标 / 玩法瓦片清单（自动生成，请勿手改）
// 重新生成：node scripts/build-design-assets.mjs

/** 24×24 线性图标（mask + currentColor，颜色由使用处的 text-* 决定） */
export const ICON_NAMES = [
  'arrow-right',
  'back',
  'backspace',
  'check',
  'chevron-left',
  'chevron-right',
  'clock',
  'close',
  'copy',
  'empty-history',
  'empty-room',
  'empty-score',
  'history',
  'info',
  'minus',
  'more-dots',
  'percent',
  'plus',
  'scan',
  'scoreboard',
  'settings',
  'share',
  'user',
  'user-minus',
  'user-swap',
  'warning-triangle',
] as const

export type IconName = (typeof ICON_NAMES)[number]

/** 36×36 玩法瓦片（底色已烘进 SVG，必须整块使用） */
export const GAME_TILE_NAMES = [
  'billiards8',
  'cardbook',
  'chase',
  'zjh',
] as const

export type GameTileName = (typeof GAME_TILE_NAMES)[number]
