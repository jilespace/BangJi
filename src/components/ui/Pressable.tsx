import type {CSSProperties, ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {taroAttrs} from '@/utils/taroDom'

export interface PressableProps {
  children?: ReactNode
  className?: string
  style?: CSSProperties
  onClick?: () => void
  /** 视觉禁用：不再触发点击（可点区域仍保留，避免布局跳动） */
  disabled?: boolean
  /** 按下反馈强度：设计稿规定 0.96–0.98，不做形变以外的效果 */
  hover?: 'press' | 'strong' | 'none'
  /** 阻止事件冒泡（卡片里的按钮/筹码等嵌套可点区域必须开） */
  stop?: boolean
  /** 是否吃掉长按（避免父级长按连加被触发） */
  catchLongPress?: boolean
  /** 长按（400ms）——用于「长按连加」类交互 */
  onLongPress?: () => void
  /** 按下 / 抬起，用于自己做长按连加计时（小程序没有 pointerdown） */
  onPressStart?: () => void
  onPressEnd?: () => void
}

/**
 * 可点区域基元
 * ---------------------------------------------------------------------------
 * - 统一卡片/行的按下反馈（Taro 的 hoverClass 走 WXSS 类，避免 setState 抖动）
 * - 统一最小可点尺寸由调用方用 padding / 固定尺寸保证（设计稿要求 ≥ 44×44）
 */
export function Pressable({
  children,
  className,
  style,
  onClick,
  disabled = false,
  hover = 'press',
  stop = false,
  catchLongPress = false,
  onLongPress,
  onPressStart,
  onPressEnd
}: PressableProps) {
  const hoverClass = hover === 'none' ? 'none' : hover === 'strong' ? 'is-press-strong' : 'is-press'

  return (
    <div
      className={cx(className)}
      style={style}
      onClick={(event) => {
        if (stop) event.stopPropagation()
        if (disabled) return
        onClick?.()
      }}
      {...taroAttrs({
        hoverClass,
        hoverStayTime: 80,
        ...(catchLongPress ? {catchLongpress: true} : {}),
        ...(onLongPress
          ? {
              onLongPress: () => {
                if (!disabled) onLongPress()
              }
            }
          : {}),
        ...(onPressStart ? {onTouchStart: () => !disabled && onPressStart()} : {}),
        ...(onPressEnd ? {onTouchEnd: () => onPressEnd(), onTouchCancel: () => onPressEnd()} : {})
      })}>
      {children}
    </div>
  )
}
