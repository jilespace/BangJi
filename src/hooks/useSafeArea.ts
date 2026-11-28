import {useMemo} from 'react'
import Taro from '@tarojs/taro'

export interface SafeAreaMetrics {
  /** 系统状态栏高度（真实 px），沉浸式页面用它撑开顶部安全区 */
  statusBarHeight: number
  /** 底部安全区（真实 px），有 Home Indicator 的机型约 34 */
  safeBottom: number
}

/** getWindowInfo / getSystemInfoSync 在各端字段不完全一致，统一在这里收口 */
interface WindowMetrics {
  statusBarHeight?: number
  screenHeight?: number
  safeArea?: {bottom?: number}
}

const FALLBACK: SafeAreaMetrics = {statusBarHeight: 20, safeBottom: 0}

let cached: SafeAreaMetrics | null = null

function readSystemInfo(): SafeAreaMetrics {
  try {
    const info =
      typeof Taro.getWindowInfo === 'function'
        ? (Taro.getWindowInfo() as unknown as WindowMetrics)
        : (Taro.getSystemInfoSync() as unknown as WindowMetrics)

    const statusBarHeight = Number(info?.statusBarHeight ?? FALLBACK.statusBarHeight)
    const screenHeight = Number(info?.screenHeight ?? 0)
    const safeBottom = info?.safeArea?.bottom != null && screenHeight > 0
      ? Math.max(0, screenHeight - Number(info.safeArea.bottom))
      : 0

    return {
      statusBarHeight: statusBarHeight > 0 ? statusBarHeight : FALLBACK.statusBarHeight,
      safeBottom
    }
  } catch {
    return FALLBACK
  }
}

/**
 * 顶层无导航栏的沉浸式布局需要自己处理安全区。
 * 结果做一次模块级缓存：系统信息在同一生命周期内不会变化，避免每帧查询。
 */
export function getSafeArea(): SafeAreaMetrics {
  if (!cached) cached = readSystemInfo()
  return cached
}

export function useSafeArea(): SafeAreaMetrics {
  return useMemo(getSafeArea, [])
}

/** 把真实 px 转成内联样式用的字符串（内联 px 不走 rpx 换算，正是安全区需要的） */
export function px(value: number): string {
  return `${Math.round(value)}px`
}
