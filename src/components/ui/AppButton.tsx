import type {ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {Icon, type IconSize} from './Icon'
import type {IconName} from './iconNames'
import {Pressable} from './Pressable'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'solid'
export type ButtonSize = 'lg' | 'md' | 'sm'

export interface AppButtonProps {
  children: ReactNode
  /** 主按钮每屏最多一个（设计稿硬性要求） */
  variant?: ButtonVariant
  /** lg = 52（主按钮）/ md = 48 / sm = 44 */
  size?: ButtonSize
  /** 前置图标 */
  icon?: IconName
  iconSize?: IconSize
  /** 尾部图标（如主按钮内的右箭头） */
  trailingIcon?: IconName
  loading?: boolean
  disabled?: boolean
  onClick?: () => void
  className?: string
}

const SIZE_CLASS: Record<ButtonSize, string> = {lg: '', md: '', sm: 'btn--sm'}

/**
 * 按钮
 * ---------------------------------------------------------------------------
 * 变体与尺寸严格对应 docs/design/v2-hud/02-components.md §1：
 *   primary  = 青柠实心 52 r16（每屏唯一）
 *   secondary= 透明 + 强描边 48 r14
 *   ghost    = 弱描边 48 r14
 *   danger   = 只描边不铺红（解散房间等不可逆操作）
 *   solid    = 近黑底 + 描边（近黑背景上比透明描边更可辨，如 S9 扫码进入）
 */
export function AppButton({
  children,
  variant = 'primary',
  size = 'lg',
  icon,
  iconSize = 16,
  trailingIcon,
  loading = false,
  disabled = false,
  onClick,
  className
}: AppButtonProps) {
  const off = disabled || loading

  return (
    <Pressable
      className={cx(
        'btn',
        `btn--${variant}`,
        variant !== 'primary' ? SIZE_CLASS[size] : size === 'sm' ? 'btn--sm' : '',
        loading && 'btn--loading',
        off && 'btn--off',
        className
      )}
      disabled={off}
      hover={off ? 'none' : 'press'}
      onClick={onClick}>
      {icon ? <Icon name={icon} size={iconSize} /> : null}
      <p className="leading-none">{children}</p>
      {trailingIcon ? <Icon name={trailingIcon} size={iconSize} /> : null}
    </Pressable>
  )
}
