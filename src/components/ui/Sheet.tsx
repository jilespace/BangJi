import type {ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {Icon} from './Icon'
import {Pressable} from './Pressable'

export interface SheetProps {
  visible: boolean
  title?: ReactNode
  subtitle?: ReactNode
  onClose?: () => void
  children?: ReactNode
  /** 底部操作区（主按钮 + 次按钮） */
  footer?: ReactNode
  /** 是否允许点遮罩关闭；危险操作显式关掉 */
  maskClosable?: boolean
  /** 标题右侧的附加内容（如「房主身份」微标签） */
  headerRight?: ReactNode
  showClose?: boolean
}

/**
 * 底部 Sheet 骨架（S16–S22 全部照抄这一个）
 * ---------------------------------------------------------------------------
 * 抓手 14 + 标题 21 + 内容 gap 14 + 底部 21 安全区；最多占屏高 80%，超出内部滚动。
 * 背景弱化用一层 rgba(7,8,11,.74) 遮罩：设计稿写的是"页面降到 26% 且不模糊"，
 * 在近黑画布上这层遮罩与原方案的最终观感一致，且不会因为滤镜掉帧。
 */
export function Sheet({
  visible,
  title,
  subtitle,
  onClose,
  children,
  footer,
  maskClosable = true,
  headerRight,
  showClose = true
}: SheetProps) {
  if (!visible) return null

  return (
    <div>
      <div
        className="scrim"
        onClick={() => {
          if (maskClosable) onClose?.()
        }}
      />
      <div className="sheet">
        <div className="sheet__grip" />
        {title ? (
          <div className="sheet__head">
            <div className="flex flex-col min-w-0">
              <p className="sheet__title">{title}</p>
              {subtitle ? <p className="sheet__sub">{subtitle}</p> : null}
            </div>
            <div className="flex items-center gap-[8px] shrink-0">
              {headerRight}
              {showClose && onClose ? (
                <Pressable
                  className="icon-btn icon-btn--30 bg-raised2"
                  hover="none"
                  stop
                  onClick={onClose}>
                  <Icon name="close" size={16} />
                </Pressable>
              ) : null}
            </div>
          </div>
        ) : null}
        <div className="sheet__body">{children}</div>
        {footer ? <div className="sheet__foot">{footer}</div> : null}
      </div>
    </div>
  )
}

/**
 * 全屏面板（S6 结算面板用：不是 sheet，是整屏）
 * 与 Sheet 的区别：铺满视口、不透明、无遮罩、无下滑关闭。
 */
export function FullPanel({
  visible,
  children,
  className
}: {
  visible: boolean
  children?: ReactNode
  className?: string
}) {
  if (!visible) return null
  return (
    <div
      className={cx(
        'fixed inset-0 z-50 flex flex-col bg-canvas an-fade',
        className
      )}>
      {children}
    </div>
  )
}
