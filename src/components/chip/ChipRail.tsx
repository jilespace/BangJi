import {useEffect, useRef} from 'react'

import {cx} from '@/utils/cx'
import {Chip, ChipCustom} from './Chip'
import {CHIP_DENOMS, CHIP_SIZE, isChipDenom} from './chipLayout'

export interface ChipRailProps {
  /** 房间已开启的面额；传空数组时退化为六档全开 */
  enabled?: number[]
  /** 本局各面额已投枚数（显示在选中枚右下角） */
  counts?: Partial<Record<number, number>>
  /** 当前选中的面额（最后一次点的那个） */
  activeDenom?: number | null
  onBet: (denom: number) => void
  /** 自定义面额入口 */
  onCustom?: () => void
  disabled?: boolean
  className?: string
}

/** 长按连加的节奏（03-pages §0.5：400ms 后 150ms/次） */
const REPEAT_DELAY = 400
const REPEAT_INTERVAL = 150

/**
 * 下注轨（S2 七枚一行：1/5/10/20/50/100 + 自定义，gap 6）
 * ---------------------------------------------------------------------------
 * 交互：单击 = 下注 1 枚；长按 = 连加，松手即停。
 * 微信里长按后仍可能补一个 tap，用 suppress 窗口挡掉，避免多记一次注。
 */
export function ChipRail({
  enabled,
  counts = {},
  activeDenom = null,
  onBet,
  onCustom,
  disabled = false,
  className
}: ChipRailProps) {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const suppressTapUntil = useRef(0)

  const stopRepeat = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }

  // 卸载时必须停掉计时器，否则会继续给已卸载页面 setData
  useEffect(() => stopRepeat, [])

  const denoms = (enabled && enabled.length > 0 ? enabled : [...CHIP_DENOMS]).filter(isChipDenom)

  return (
    <div className={cx('flex items-center gap-[6px]', className)}>
      {denoms.map((denom) => (
        <Chip
          key={denom}
          denom={denom}
          size={CHIP_SIZE.rail}
          disabled={disabled}
          selected={activeDenom === denom}
          count={counts[denom] ?? 0}
          onClick={() => {
            if (Date.now() < suppressTapUntil.current) return
            onBet(denom)
          }}
          onLongPress={() => {
            suppressTapUntil.current = Date.now() + REPEAT_DELAY + REPEAT_INTERVAL
            stopRepeat()
            onBet(denom)
            intervalRef.current = setInterval(() => onBet(denom), REPEAT_INTERVAL)
          }}
          onPressEnd={stopRepeat}
        />
      ))}
      {onCustom ? <ChipCustom size={CHIP_SIZE.rail} onClick={onCustom} /> : null}
    </div>
  )
}
