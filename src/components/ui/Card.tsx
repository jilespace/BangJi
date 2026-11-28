import type {CSSProperties, ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {Pressable} from './Pressable'

export type CardVariant = 'default' | 'inset' | 'pot' | 'fund' | 'room'

export interface CardProps {
  children?: ReactNode
  /**
   * default 主卡（surface + 1px 常规描边）
   * inset   次级卡（surface-2 + 弱描边），用于内嵌对账区 / 试算条 / 帮助卡
   * pot     注池卡（唯二允许发光的场景之一）
   * fund    茶饭基金卡（唯二允许发光的场景之二）
   * room    房间大卡（22/18 内边距，S1）
   */
  variant?: CardVariant
  className?: string
  style?: CSSProperties
  onClick?: () => void
}

const VARIANT_CLASS: Record<CardVariant, string> = {
  default: '',
  inset: 'card--inset',
  pot: 'card--pot',
  fund: 'card--fund',
  room: 'card--room'
}

/**
 * 卡片基型
 * 层级只靠「底色明度 + 1px 描边」，除 pot / fund 外不加任何阴影（02-components §3）。
 */
export function Card({children, variant = 'default', className, style, onClick}: CardProps) {
  const cls = cx('card', VARIANT_CLASS[variant], className)

  if (onClick) {
    return (
      <Pressable className={cls} style={style} onClick={onClick}>
        {children}
      </Pressable>
    )
  }

  return (
    <div className={cls} style={style}>
      {children}
    </div>
  )
}
