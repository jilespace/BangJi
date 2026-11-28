import type {ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {Icon} from './Icon'
import {Pressable} from './Pressable'

export interface PageHeaderProps {
  /** 主标题 */
  title?: ReactNode
  /** 标题上方的装饰性微标签（`PARTY LEDGER` / `LIFETIME`），必须与中文标题并列出现 */
  eyebrow?: ReactNode
  /** 标题下方的元信息（`NO. 482 913 · 第 04 局`） */
  meta?: ReactNode
  onBack?: () => void
  right?: ReactNode
  /** 房间页用 15px 小标题 */
  small?: boolean
  /** 覆盖标题排版（S1 品牌字 26 Black、S9 30 Black 等） */
  titleClassName?: string
  className?: string
}

/**
 * 沉浸式页头
 * ---------------------------------------------------------------------------
 * app.config.ts 已设置 navigationStyle: 'custom'，返回键、标题、右侧操作都由本组件绘制。
 * 返回按钮视觉 32×32，外层补 padding 撑到 44×44 的最小可点区域。
 */
export function PageHeader({
  title,
  eyebrow,
  meta,
  onBack,
  right,
  small = false,
  titleClassName,
  className
}: PageHeaderProps) {
  return (
    <div className={cx('head', className)}>
      <div className="head__left">
        {onBack ? (
          <Pressable className="icon-btn -ml-[6px]" hover="none" onClick={onBack}>
            <Icon name="back" size={20} className="text-t2" />
          </Pressable>
        ) : null}
        <div className="head__main">
          {eyebrow ? <p className="sec__label">{eyebrow}</p> : null}
          {title ? (
            <p className={cx('head__title', small && 'head__title--sm', titleClassName)}>{title}</p>
          ) : null}
          {meta ? <p className="head__meta">{meta}</p> : null}
        </div>
      </div>
      {right ? <div className="head__right">{right}</div> : null}
    </div>
  )
}
