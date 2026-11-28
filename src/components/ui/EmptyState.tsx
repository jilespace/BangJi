import type {ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {Icon} from './Icon'
import type {IconName} from './iconNames'

export interface EmptyStateProps {
  /** 虚线框内的图标，默认青柠加号 */
  icon?: IconName
  title: string
  /** 必须回答两件事：这里以后会有什么 + 现在能做什么 */
  desc?: string
  action?: ReactNode
  /** card = 卡片形态（S23 首页空态）；centered = 整屏垂直居中（S24 / S25） */
  variant?: 'card' | 'centered'
  className?: string
}

/**
 * 空态
 * 虚线框 + 青柠图标是设计稿的固定语言（assets/icons 的单色资产 + 颜色分层还原双色效果）。
 * 居中形态时底部留 80 做光学重心（02-components §9）。
 */
export function EmptyState({icon = 'plus', title, desc, action, variant = 'card', className}: EmptyStateProps) {
  const centered = variant === 'centered'

  return (
    <div
      className={cx(
        centered ? 'flex flex-1 flex-col items-center justify-center gap-[14px] pb-[80px]' : 'empty',
        className
      )}>
      <div className="empty__icon">
        <Icon name={icon} size={24} className="text-brand" />
      </div>
      <p className="empty__title">{title}</p>
      {desc ? <p className="empty__desc">{desc}</p> : null}
      {action ? <div className="mt-[4px] w-full max-w-[220px]">{action}</div> : null}
    </div>
  )
}
