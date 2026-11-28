import type {CSSProperties} from 'react'

import {cx} from '@/utils/cx'
import type {IconName} from './iconNames'

export type IconSize = 14 | 16 | 18 | 20 | 24

export interface IconProps {
  /** 图标名，来自 assets/icons（见 iconNames.ts，编译期校验） */
  name: IconName
  /** 设计稿尺寸档：14 微标 / 16 按钮内 / 18 列表 / 20 顶部工具 / 24 大图标 */
  size?: IconSize
  /** 颜色跟随文字色：传 text-t1 / text-t2 / text-brand / text-win … */
  className?: string
  style?: CSSProperties
}

/**
 * 线性图标（24×24，mask + currentColor）
 * ---------------------------------------------------------------------------
 * 小程序不支持内联 <svg> / <use>，这里用 CSS mask 把 SVG 当"形状"，
 * 颜色由 currentColor 决定 —— 一个图标只需一份资产，颜色任意，不带位图。
 */
export function Icon({name, size = 18, className, style}: IconProps) {
  return <div className={cx('ic', `ic--${name}`, `ic--${size}`, className)} style={style} />
}

export interface GameTileProps {
  /** 玩法瓦片：zjh 炸金花 / billiards8 中式八球 / cardbook 打牌记账 / chase 追分 */
  name: 'zjh' | 'billiards8' | 'cardbook' | 'chase'
  /** 瓦片是 36×36 设计尺寸，需要更大时传数字（px） */
  size?: number
  /** 未开放的玩法整块降透明度（设计稿：追分 0.6） */
  dim?: boolean
  className?: string
}

/**
 * 玩法瓦片（36×36 r12）
 * 注意：底色与「8」「账单折线」的负形都已烘进 SVG，必须整块使用，不能拆开。
 */
export function GameTile({name, size = 36, dim = false, className}: GameTileProps) {
  return (
    <div
      className={cx('tile', `tile--${name}`, className)}
      style={{width: `${size}px`, height: `${size}px`, opacity: dim ? 0.6 : 1}}
    />
  )
}
