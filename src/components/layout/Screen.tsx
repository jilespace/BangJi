import type {ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {px, useSafeArea} from '@/hooks/useSafeArea'

export interface ScreenProps {
  children?: ReactNode
  /** 底部区域（胶囊导航 / 底部操作条），不受 20px 左右边距约束 */
  footer?: ReactNode
  /** 覆盖内容区样式（例如弹层类页面用 `px-0`） */
  bodyClassName?: string
  className?: string
  /** 顶部是否留系统状态栏高度；默认留 */
  safeTop?: boolean
}

/**
 * 屏幕骨架（沉浸式）
 * ---------------------------------------------------------------------------
 * app.config.ts 已把 window.navigationStyle 设为 custom，系统不画导航栏，
 * 因此这里用真实 statusBarHeight 撑开顶部安全区 —— 内联 px 不走 rpx 换算，
 * 在任何机型上都等于系统状态栏高度（设计稿里的 62 是它的占位值）。
 */
export function Screen({children, footer, bodyClassName, className, safeTop = true}: ScreenProps) {
  const {statusBarHeight} = useSafeArea()

  return (
    <div className={cx('screen', className)}>
      {safeTop ? <div className="screen__safe" style={{height: px(statusBarHeight)}} /> : null}
      <div className={cx('screen__body', bodyClassName)}>{children}</div>
      {footer}
    </div>
  )
}
