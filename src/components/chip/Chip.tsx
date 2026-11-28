import type {CSSProperties} from 'react'

import {cx} from '@/utils/cx'
import {Pressable} from '@/components/ui/Pressable'
import {CHIP_SIZE, type ChipDenom, type ChipSize} from './chipLayout'

export interface ChipProps {
  /** 面额（六档之一） */
  denom: ChipDenom
  /** 16 迷你 / 40 列表 / 44 下注轨主尺寸 */
  size?: ChipSize
  /** 选中：青柠外环（选中可以发生在任一档面额上，因此环由组件层叠加而非烘进 SVG） */
  selected?: boolean
  /** 已投枚数徽标；<=0 不显示 */
  count?: number
  /** 未开启的面额整块 35% 透明 */
  disabled?: boolean
  onClick?: () => void
  /** 长按连加用（下注轨）：长按开始 → 反复下注；抬起 → 停 */
  onLongPress?: () => void
  onPressEnd?: () => void
  className?: string
  style?: CSSProperties
}

/**
 * 筹码（v2 夜场 HUD 的签名元素）
 * ---------------------------------------------------------------------------
 * 盘面：SVG data URI 背景（8 弧形窗 + 内圈虚线环），见 _chips.scss
 * 数字：文本层叠加，不用 SVG <text>
 *   ① 数字走真实字体栈，缺字体时不会整体偏位
 *   ② flex 居中 + line-height:1 → 数字墨迹中心与圆心偏差 < 0.2px
 *      （推导：line box 半行距修正后 ink center = 直径/2 − 0.006·字号）
 *   ③ 同一份盘面可复用于 40 / 44 两档（设计稿两档几何按 0.905 等比）
 */
export function Chip({
  denom,
  size = CHIP_SIZE.rail,
  selected = false,
  count = 0,
  disabled = false,
  onClick,
  onLongPress,
  onPressEnd,
  className,
  style
}: ChipProps) {
  const mini = size === CHIP_SIZE.mini
  const three = String(denom).length >= 3

  return (
    <Pressable
      className={cx(
        'chip',
        mini ? 'chip--mini' : `chip--${size}`,
        `chip--v${denom}`,
        three && 'chip--three',
        disabled && 'is-disabled',
        className
      )}
      style={{width: `${size}px`, height: `${size}px`, ...style}}
      hover={onClick ? 'strong' : 'none'}
      disabled={disabled}
      stop
      onClick={onClick}
      onLongPress={onLongPress}
      onPressEnd={onPressEnd}>
      {mini ? null : <p className="chip__label">{denom}</p>}
      {selected ? <div className="chip__ring" /> : null}
      {count > 0 ? <div className="chip__badge">{count}</div> : null}
    </Pressable>
  )
}

/** 自定义面额入口（虚线盘 + 加号），与 44 档同高，并进下注轨第 7 位 */
export function ChipCustom({
  size = CHIP_SIZE.rail,
  onClick,
  className
}: {
  size?: ChipSize
  onClick?: () => void
  className?: string
}) {
  return (
    <Pressable
      className={cx('chip', 'chip--custom', `chip--${size}`, className)}
      style={{width: `${size}px`, height: `${size}px`}}
      hover="strong"
      stop
      onClick={onClick}
    />
  )
}

export interface MiniChipStackProps {
  /** 要展示的面额（最多 3 枚，面额由大到小） */
  denoms: ChipDenom[]
  className?: string
}

/**
 * 注池里的迷你筹码堆（S2 筹码堆行）
 * 中心距 20（16 直径 + 4 间距）—— 16px 档**不能重叠**，重叠会出现月牙裁切。
 */
export function MiniChipStack({denoms, className}: MiniChipStackProps) {
  return (
    <div className={cx('flex items-center gap-[4px]', className)}>
      {denoms.map((denom, index) => (
        <Chip key={`${denom}-${index}`} denom={denom} size={CHIP_SIZE.mini} />
      ))}
    </div>
  )
}
