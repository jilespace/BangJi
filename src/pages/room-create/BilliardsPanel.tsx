// S7 · 中式八球专属配置（牌面分值 / 局分 / 余球折算 / 弹性让尾）
// ---------------------------------------------------------------------------
// 业务字段与原实现完全一致（BilliardsConfig），只是把「数字输入框」换成步进器：
// 这两个值都是有明确上下界的整数，步进器可以少一次键盘弹出，也不会出现空输入。
import type {BilliardsConfig} from '@/db/api'
import {Card} from '@/components/ui/Card'
import {Segmented, Stepper, SwitchRow, type SegmentedOption} from '@/components/ui/Form'
import {SectionTitle} from '@/components/ui/Typography'

const SURPLUS_OPTIONS: Array<SegmentedOption<'0.5' | '1'>> = [
  {value: '0.5', label: '1 颗 = 0.5 张'},
  {value: '1', label: '1 颗 = 1 张'}
]

const CAP_OPTIONS: Array<SegmentedOption<'1' | '2' | '3'>> = [
  {value: '1', label: '封顶 1 尾'},
  {value: '2', label: '封顶 2 尾'},
  {value: '3', label: '封顶 3 尾'}
]

export interface BilliardsPanelProps {
  value: BilliardsConfig
  onChange: (next: BilliardsConfig) => void
}

export function BilliardsPanel({value, onChange}: BilliardsPanelProps) {
  const patch = (next: Partial<BilliardsConfig>) => onChange({...value, ...next})

  // Segmented 的值是字符串枚举，这里显式收窄，避免把 number 塞进字符串型选项
  const surplusValue: '0.5' | '1' = value.surplusRatio === 1 ? '1' : '0.5'
  const capValue: '1' | '2' | '3' =
    value.handicapCap === 1 ? '1' : value.handicapCap === 2 ? '2' : '3'

  return (
    <div className="flex flex-col gap-[14px]">
      <div className="flex flex-col gap-[10px]">
        <SectionTitle label="TABLE · 牌面与局分" />
        <Card variant="inset" className="flex flex-col gap-[14px]">
          <ValueStepper
            label="牌面分值"
            desc="1 张牌 = X 分（1-100）"
            value={value.cardFaceValue}
            min={1}
            max={100}
            onChange={(cardFaceValue) => patch({cardFaceValue})}
          />
          <ValueStepper
            label="局分"
            desc="每局赢方记的牌数（1-10）"
            value={value.gamePoints}
            min={1}
            max={10}
            onChange={(gamePoints) => patch({gamePoints})}
          />
        </Card>
      </div>

      <div className="flex flex-col gap-[10px]">
        <SectionTitle label="HANDICAP · 让尾" />
        <SwitchRow
          title="余球（小分）"
          desc="输方台面剩余己方球颗数"
          checked={value.surplusEnabled}
          onChange={(surplusEnabled) => patch({surplusEnabled})}
        />
        {value.surplusEnabled ? (
          <Segmented
            options={SURPLUS_OPTIONS}
            value={surplusValue}
            onChange={(next) => patch({surplusRatio: next === '0.5' ? 0.5 : 1})}
          />
        ) : null}
        <SwitchRow
          title="弹性让尾"
          desc="按局分差自动提示让尾数"
          checked={value.elasticEnabled}
          onChange={(elasticEnabled) => patch({elasticEnabled})}
        />
        {value.elasticEnabled ? (
          <Segmented options={CAP_OPTIONS} value={capValue} onChange={(next) => patch({handicapCap: Number(next)})} />
        ) : null}
      </div>
    </div>
  )
}

interface ValueStepperProps {
  label: string
  desc: string
  value: number
  min: number
  max: number
  onChange: (value: number) => void
}

/** 左标签 / 右步进器的一行（行高由步进器 44 决定，不再单独定高） */
function ValueStepper({label, desc, value, min, max, onChange}: ValueStepperProps) {
  return (
    <div className="flex items-center justify-between gap-[12px]">
      <div className="flex flex-col gap-[4px] min-w-0">
        <p className="text-[12px] font-bold text-t1 leading-none">{label}</p>
        <p className="text-[10px] text-t4 leading-[1.3]">{desc}</p>
      </div>
      <Stepper value={value} min={min} max={max} onChange={onChange} />
    </div>
  )
}
