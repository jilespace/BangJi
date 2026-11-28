import type {ReactNode} from 'react'

import {cx} from '@/utils/cx'

/**
 * 区块标题：`PLAYERS · 累计净额`
 * 英文只作装饰、必须与中文并列；不允许出现只有英文的字段标签（03-pages §0.2）。
 */
export interface SectionTitleProps {
  /** 完整文案，例：`PLAYERS · 累计净额` / `BET · 本局下注` */
  label: string
  /** 右侧弱提示，例：`4 人` / `长按连加` */
  aside?: ReactNode
  className?: string
}

export function SectionTitle({label, aside, className}: SectionTitleProps) {
  return (
    <div className={cx('sec', className)}>
      <p className="sec__label">{label}</p>
      {aside ? <p className="sec__aside">{aside}</p> : null}
    </div>
  )
}

/** 数字语义色：正=红（涨）、负=绿（跌）、零=灰、金=钱、青柠=强调 */
export type NumTone = 'plain' | 'gold' | 'pos' | 'neg' | 'zero' | 'brand'

/** 字阶档位，对应 tailwind.config.js 的 fontSize token */
export type NumSize = 'display' | 'metric' | 'xl' | 'l' | 'stat28' | 'm' | 'sm' | 'xs'

const TONE_CLASS: Record<NumTone, string> = {
  plain: 'text-t1',
  gold: 'text-gold',
  pos: 'text-win',
  neg: 'text-loss',
  zero: 'text-zero',
  brand: 'text-brand'
}

const SIZE_CLASS: Record<NumSize, string> = {
  display: 'text-display',
  metric: 'text-metric',
  xl: 'text-stat-xl',
  l: 'text-stat-l',
  stat28: 'text-stat-sm',
  m: 'text-stat-m',
  sm: 'text-num-m',
  xs: 'text-num-s'
}

export interface MetricProps {
  /** 中文微标签（功能性文案必须中文） */
  label: string
  /** 值，已格式化好的字符串 */
  value: ReactNode
  size?: NumSize
  tone?: NumTone
  /** 值后的小单位，如 `分` */
  unit?: string
  align?: 'left' | 'center' | 'right'
  className?: string
  valueClassName?: string
}

/** 微标签 + 值（标签在上、值在下，间距 4） */
export function Metric({
  label,
  value,
  size = 'm',
  tone = 'plain',
  unit,
  align = 'left',
  className,
  valueClassName
}: MetricProps) {
  const alignItems = align === 'center' ? 'items-center' : align === 'right' ? 'items-end' : 'items-start'

  return (
    <div className={cx('metric', alignItems, className)}>
      <p className="metric__label">{label}</p>
      <div className="flex items-baseline gap-[2px]">
        <p className={cx('metric__value', SIZE_CLASS[size], TONE_CLASS[tone], valueClassName)}>{value}</p>
        {unit ? <p className={cx('text-[12px] leading-none', TONE_CLASS[tone])}>{unit}</p> : null}
      </div>
    </div>
  )
}

/** 说明性小字（10–12px，非关键信息用 text-t3 及以上） */
export function Note({
  children,
  className,
  tone = 't3'
}: {
  children: ReactNode
  className?: string
  tone?: 't2' | 't3' | 't4' | 't5' | 't6'
}) {
  return <p className={cx('text-[11px] leading-[1.6]', `text-${tone}`, className)}>{children}</p>
}

/** 分隔线（仅在必须表达"断开"时使用，卡片内不要滥用） */
export function Divider({className}: {className?: string}) {
  return <div className={cx('h-[1px] w-full bg-line-weak', className)} />
}
