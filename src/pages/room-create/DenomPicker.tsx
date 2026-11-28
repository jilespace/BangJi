// S7 · 面额开关行（40px 筹码：六档固定 + 自定义档 + 自定义入口）
// ---------------------------------------------------------------------------
// 为什么不用 <Chip disabled> 表达「未开启」：Chip 的 disabled 会落到 `.is-disabled`
// （opacity .35 + pointer-events:none），筹码就再也点不回来了 —— 而这一区恰恰要求点按切换。
// 所以未开启态只用 35% 透明度表达，点击能力保留。
import {CHIP_DENOMS, CHIP_SIZE, Chip, ChipCustom} from '@/components/chip'
import {Pressable} from '@/components/ui/Pressable'
import {cx} from '@/utils/cx'

/** 六档固定面额（1/5/10/20/50/100），与筹码盘面资产一一对应 */
const FIXED = CHIP_DENOMS
/** 是否六档固定面额之一（CHIP_DENOMS 是字面量元组，比较时先放宽成 number[]） */
const isFixedDenom = (value: number): boolean => (FIXED as readonly number[]).includes(value)

export interface DenomPickerProps {
  /** 已开启的面额（含自定义档） */
  values: number[]
  /** 自定义档上限（炸金花 6 / 记账 8） */
  maxCustom: number
  /** 点「+」打开自定义面额键盘 */
  onOpenCustom: () => void
  onChange: (next: number[]) => void
}

export function DenomPicker({values, maxCustom, onOpenCustom, onChange}: DenomPickerProps) {
  const custom = values.filter((value) => !isFixedDenom(value))

  const toggle = (denom: number) => {
    onChange(
      values.includes(denom) ? values.filter((value) => value !== denom) : [...values, denom].sort((a, b) => a - b)
    )
  }

  return (
    <div className="flex flex-col gap-[10px]">
      <div className="flex flex-wrap items-center gap-[8px]">
        {FIXED.map((denom) => (
          <Chip
            key={denom}
            denom={denom}
            size={CHIP_SIZE.list}
            className={cx(!values.includes(denom) && 'opacity-[0.35]')}
            onClick={() => toggle(denom)}
          />
        ))}
        {custom.map((value) => (
          <CustomDenomChip key={value} value={value} onRemove={() => onChange(values.filter((v) => v !== value))} />
        ))}
        {custom.length < maxCustom ? <ChipCustom size={CHIP_SIZE.list} onClick={onOpenCustom} /> : null}
      </div>
      <p className="text-[10px] text-t4 leading-[1.5]">点按筹码开关面额；自定义档长按可移除</p>
    </div>
  )
}

/**
 * 自定义面额筹码：任意数值没有对应盘面资产，用虚线圆盘承载数字。
 * 移除手势用长按而不是点按 —— 点按在本区表示「开关」，用来删除会误操作。
 */
function CustomDenomChip({value, onRemove}: {value: number; onRemove: () => void}) {
  return (
    <Pressable
      className="relative flex items-center justify-center w-[40px] h-[40px] rounded-full bg-raised2 border border-dashed border-line-strong"
      hover="press"
      stop
      onLongPress={onRemove}>
      <p className="num text-[11px] font-bold text-t1 leading-none">{value}</p>
      {/* 已启用的自定义档：套用筹码选中环，与固定档「原色盘 + 青柠环」的语义保持一致 */}
      <div className="chip__ring" />
    </Pressable>
  )
}
