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
  /** 默认避开微信胶囊，旋转布局可只保留状态栏高度 */
  safeTop?: boolean | 'status-bar'
}

/**
 * 屏幕骨架（沉浸式）
 * ---------------------------------------------------------------------------
 * 自定义导航栏保留微信原生胶囊。顶部安全区用实际 px 撑开，
 * 内联样式的高度不受设计稿 rpx 换算影响。
 */
export function Screen({children, footer, bodyClassName, className, safeTop = true}: ScreenProps) {
  const {statusBarHeight, topInset} = useSafeArea()
  const spacerHeight = safeTop === 'status-bar' ? statusBarHeight : topInset

  return (
    <div className={cx('screen', className)}>
      {safeTop ? <div className="screen__safe" style={{height: px(spacerHeight)}} /> : null}
      <div className={cx('screen__body', bodyClassName)}>{children}</div>
      {footer}
    </div>
  )
}
