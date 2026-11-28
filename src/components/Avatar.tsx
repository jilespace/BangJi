import {useState} from 'react'
import {Image} from '@tarojs/components'

import {cx} from '@/utils/cx'
import {Icon} from './ui/Icon'
import type {IconSize} from './ui/Icon'

/** 头像方块的边长档位（设计稿实际只用 36 / 56，其余留给后续页面） */
export type AvatarPx = 24 | 28 | 32 | 36 | 40 | 44 | 48 | 56 | 64 | 72

/** 兼容旧调用方（房间成员行等）的字符串档位：尺寸仍由外部 className 控制 */
export type AvatarSize = 'sm' | 'md' | 'lg'

/** 圆角档位（设计稿只用 12 / 14 / 18） */
export type AvatarRadius = 10 | 12 | 14 | 16 | 18 | 20

export interface AvatarProps {
  src?: string
  /** 昵称：无头像时取首字占位（比通用人形图标更容易认出「这是谁」） */
  name?: string
  /** 数字 = 自带尺寸；字符串档位 = 沿用旧调用方的 className 尺寸 */
  size?: AvatarSize | AvatarPx
  /** 圆角：设计稿统一圆角方形（28/36 → 12，40 → 14，56 → 18），**不要正圆** */
  radius?: AvatarRadius
  /**
   * 青柠强调：用于「自己 / 还没设置头像」的位置。
   * 设计稿 S12 资料卡的空头像就是「品牌色底 + 品牌色内容」，比灰底更醒目地提示「去设置」。
   */
  brand?: boolean
  className?: string
}

/**
 * 尺寸不能用模板字符串拼 class（Tailwind 在编译期扫不到），所以按档位静态给出。
 * 首字字号 ≈ 边长 × 0.42（视觉重心接近图标而不是「大号文字」）。
 */
const SIZE_CLASS: Record<AvatarPx, string> = {
  24: 'w-[24px] h-[24px]',
  28: 'w-[28px] h-[28px]',
  32: 'w-[32px] h-[32px]',
  36: 'w-[36px] h-[36px]',
  40: 'w-[40px] h-[40px]',
  44: 'w-[44px] h-[44px]',
  48: 'w-[48px] h-[48px]',
  56: 'w-[56px] h-[56px]',
  64: 'w-[64px] h-[64px]',
  72: 'w-[72px] h-[72px]'
}

const RADIUS_CLASS: Record<AvatarRadius, string> = {
  10: 'rounded-[10px]',
  12: 'rounded-[12px]',
  14: 'rounded-[14px]',
  16: 'rounded-[16px]',
  18: 'rounded-[18px]',
  20: 'rounded-[20px]'
}

const INITIAL_CLASS: Record<AvatarPx, string> = {
  24: 'text-[10px]',
  28: 'text-[12px]',
  32: 'text-[13px]',
  36: 'text-[15px]',
  40: 'text-[17px]',
  44: 'text-[18px]',
  48: 'text-[20px]',
  56: 'text-[24px]',
  64: 'text-[27px]',
  72: 'text-[30px]'
}

const ICON_SIZE: Record<AvatarPx, IconSize> = {
  24: 14,
  28: 14,
  32: 16,
  36: 16,
  40: 20,
  44: 20,
  48: 20,
  56: 24,
  64: 24,
  72: 24
}

/** 旧字符串档位对应的图标/字号（尺寸由调用方 className 给） */
const LEGACY_ICON: Record<AvatarSize, IconSize> = {sm: 16, md: 20, lg: 24}
const LEGACY_INITIAL: Record<AvatarSize, string> = {
  sm: 'text-[15px]',
  md: 'text-[20px]',
  lg: 'text-[24px]'
}

/**
 * 统一头像
 * ---------------------------------------------------------------------------
 * v2 把头像从「正圆」改成「圆角方形」（02-components §4.3/§4.4）：
 * 方块在暗色 HUD 里更像一块面板，和卡片/按钮的圆角语言一致，正圆会显得软。
 * 图片用 aspectFill 铺满，失败或无图时降级为占位，避免 imageOnError 被全局捕获上报。
 */
export function Avatar({src, name, size = 'md', radius = 12, brand = false, className}: AvatarProps) {
  const [failedSrc, setFailedSrc] = useState<string>()
  const showImage = !!src && src !== failedSrc
  const numeric = typeof size === 'number'
  const boxSize = numeric ? (size as AvatarPx) : null
  const initial = (name || '').trim().slice(0, 1).toUpperCase()

  return (
    <div
      className={cx(
        'flex items-center justify-center overflow-hidden shrink-0',
        boxSize ? SIZE_CLASS[boxSize] : null,
        RADIUS_CLASS[radius],
        brand ? 'bg-brand-soft' : 'bg-raised2',
        className
      )}>
      {showImage ? (
        <Image src={src} mode="aspectFill" className="w-full h-full" onError={() => setFailedSrc(src)} />
      ) : initial ? (
        // 昵称首字占位：比通用人形图标更容易认出「这是谁」；青柠档用于自己/未设置
        <p
          className={cx(
            'font-bold leading-none',
            brand ? 'text-brand' : 'text-t2',
            boxSize ? INITIAL_CLASS[boxSize] : LEGACY_INITIAL[size as AvatarSize]
          )}>
          {initial}
        </p>
      ) : (
        <Icon
          name="user"
          size={boxSize ? ICON_SIZE[boxSize] : LEGACY_ICON[size as AvatarSize]}
          className={brand ? 'text-brand' : 'text-t2'}
        />
      )}
    </div>
  )
}
