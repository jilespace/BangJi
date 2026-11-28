import {useMemo} from 'react'
import Taro from '@tarojs/taro'

export interface SafeAreaMetrics {
  /** 系统状态栏高度（真实 px） */
  statusBarHeight: number
  /** 页面内容起点（真实 px），微信端避开右上角胶囊 */
  topInset: number
  /** 底部安全区（真实 px），有 Home Indicator 的机型约 34 */
  safeBottom: number
}

/** getWindowInfo / getSystemInfoSync 在各端字段不完全一致，统一在这里收口 */
interface WindowMetrics {
  statusBarHeight?: number
  screenHeight?: number
  safeArea?: {bottom?: number}
}

type SystemSafeArea = Pick<SafeAreaMetrics, 'statusBarHeight' | 'safeBottom'>

const FALLBACK: SystemSafeArea = {statusBarHeight: 20, safeBottom: 0}
const CAPSULE_SPACING = 4
const CAPSULE_ROW_FALLBACK = 44

function readSystemInfo(): SystemSafeArea {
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
      statusBarHeight: Number.isFinite(statusBarHeight) && statusBarHeight > 0
        ? statusBarHeight
        : FALLBACK.statusBarHeight,
      safeBottom
    }
  } catch {
    return FALLBACK
  }
}

function readTopInset(statusBarHeight: number): number {
  if (Taro.getEnv() !== Taro.ENV_TYPE.WEAPP) return statusBarHeight

  try {
    const capsule = Taro.getMenuButtonBoundingClientRect?.()
    if (capsule && capsule.width > 0 && capsule.height > 0 && Number.isFinite(capsule.bottom)
      && capsule.bottom > statusBarHeight) {
      return Math.ceil(capsule.bottom + CAPSULE_SPACING)
    }
  } catch {
    // 胶囊坐标暂时不可用时，按常规导航栏高度留白。
  }

  return statusBarHeight + CAPSULE_ROW_FALLBACK + CAPSULE_SPACING
}

export function getSafeArea(): SafeAreaMetrics {
  const metrics = readSystemInfo()
  return {...metrics, topInset: readTopInset(metrics.statusBarHeight)}
}

export function useSafeArea(): SafeAreaMetrics {
  return useMemo(getSafeArea, [])
}

/** 把真实 px 转成内联样式用的字符串（内联 px 不走 rpx 换算，正是安全区需要的） */
export function px(value: number): string {
  return `${Math.round(value)}px`
}
