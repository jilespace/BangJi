import {useEffect, useState} from 'react'
import Taro from '@tarojs/taro'

import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {Field, Segmented, Toggle} from '@/components/ui/Form'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {SectionTitle} from '@/components/ui/Typography'
import {updateBilliardsConfig, type BilliardsConfig} from '@/db/api'

/**
 * 台球规则配置（Sheet）
 * ---------------------------------------------------------------------------
 * 只重做视觉与结构：props、回调、校验与 updateBilliardsConfig 的入参全部保持原样。
 * 规则变更「下一局生效」是既有业务约束（tea_rule_version 同款机制），在副标题里写明。
 */
interface Props {
  visible: boolean
  roomId: string
  initial: BilliardsConfig
  onClose: () => void
  onSaved: () => void
}

const RATIO_OPTIONS: Array<{value: '0.5' | '1'; label: string}> = [
  {value: '0.5', label: '1 颗 = 0.5 张'},
  {value: '1', label: '1 颗 = 1 张'}
]

const CAP_OPTIONS: Array<{value: '1' | '2' | '3'; label: string}> = [
  {value: '1', label: '1 尾'},
  {value: '2', label: '2 尾'},
  {value: '3', label: '3 尾'}
]

export function BilliardsConfigModal({visible, roomId, initial, onClose, onSaved}: Props) {
  const [cfg, setCfg] = useState<BilliardsConfig>(initial)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (visible) setCfg(initial)
  }, [visible, initial])

  if (!visible) return null

  const handleSave = async () => {
    if (cfg.cardFaceValue < 1 || cfg.cardFaceValue > 100) {
      Taro.showToast({title: '牌面分值范围 1-100', icon: 'none'})
      return
    }
    if (cfg.gamePoints < 1 || cfg.gamePoints > 10) {
      Taro.showToast({title: '局分范围 1-10', icon: 'none'})
      return
    }
    setSaving(true)
    const res = await updateBilliardsConfig(roomId, cfg)
    setSaving(false)
    if (res.error) {
      Taro.showToast({title: res.error, icon: 'none'})
      return
    }
    Taro.showToast({title: '已保存，下一局生效', icon: 'none'})
    onSaved()
    onClose()
  }

  return (
    <Sheet
      visible={visible}
      title="台球规则"
      subtitle="改动只对下一局生效"
      onClose={onClose}
      footer={
        <AppButton variant="primary" loading={saving} onClick={handleSave}>
          保存配置
        </AppButton>
      }>
      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="SCORE · 计分" />
        <Card variant="inset" className="flex flex-col gap-[14px] px-[14px] py-[14px] rounded-[14px]">
          <NumberRow
            title="牌面分值"
            desc="1 张牌 = X 分（1-100）"
            unit="分"
            value={cfg.cardFaceValue}
            onChange={(next) => setCfg((prev) => ({...prev, cardFaceValue: next}))}
          />
          <NumberRow
            title="局分"
            desc="每局赢方记的牌数（1-10）"
            unit="张"
            value={cfg.gamePoints}
            onChange={(next) => setCfg((prev) => ({...prev, gamePoints: next}))}
          />
        </Card>
      </section>

      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="REMAIN · 余球（小分）" />
        <SwitchLine
          title="启用余球"
          desc="输方台面剩余己方球颗数折算成张数"
          checked={cfg.surplusEnabled}
          onChange={(next) => setCfg((prev) => ({...prev, surplusEnabled: next}))}
        />
        {cfg.surplusEnabled ? (
          <div className="flex flex-col gap-[6px]">
            <p className="text-[12px] leading-none text-t2">余球折算</p>
            <Segmented<'0.5' | '1'>
              options={RATIO_OPTIONS}
              value={cfg.surplusRatio === 1 ? '1' : '0.5'}
              onChange={(next) => setCfg((prev) => ({...prev, surplusRatio: next === '1' ? 1 : 0.5}))}
            />
          </div>
        ) : null}
      </section>

      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="HANDICAP · 弹性让尾" />
        <SwitchLine
          title="启用弹性让尾"
          desc="按局分差自动提示让尾数"
          checked={cfg.elasticEnabled}
          onChange={(next) => setCfg((prev) => ({...prev, elasticEnabled: next}))}
        />
        {cfg.elasticEnabled ? (
          <div className="flex flex-col gap-[6px]">
            <p className="text-[12px] leading-none text-t2">让尾封顶</p>
            <Segmented<'1' | '2' | '3'>
              options={CAP_OPTIONS}
              value={cfg.handicapCap === 2 ? '2' : cfg.handicapCap === 3 ? '3' : '1'}
              onChange={(next) => setCfg((prev) => ({...prev, handicapCap: Number(next)}))}
            />
          </div>
        ) : null}
      </section>
    </Sheet>
  )
}

interface SwitchLineProps {
  title: string
  desc: string
  checked: boolean
  onChange: (next: boolean) => void
}

/**
 * 开关行（整行可点，行高 ≥ 48）。
 * 为什么不用 ui 的 SwitchRow：它当前的圆角写成 `rounded-r-lg`（左边两角是方角），
 * 放进 sheet 会留下一个直角，和上下 14 圆角的输入行对不齐；
 * `components/ui` 不在本任务可改范围，所以这里用同款结构 + Toggle 基元自己拼。
 */
function SwitchLine({title, desc, checked, onChange}: SwitchLineProps) {
  return (
    <Pressable
      className="flex items-center justify-between gap-[12px] min-h-[56px] px-[14px] rounded-[14px] bg-surface2 border border-line-weak"
      hover="none"
      onClick={() => onChange(!checked)}>
      <div className="flex flex-col gap-[4px] min-w-[0px]">
        <p className="text-[14px] leading-[1.2] text-t1 font-bold">{title}</p>
        <p className="text-[10px] leading-[1.4] text-t4">{desc}</p>
      </div>
      <Toggle checked={checked} onChange={onChange} />
    </Pressable>
  )
}

interface NumberRowProps {
  title: string
  desc: string
  /** 输入框内的单位提示（分 / 张） */
  unit: string
  value: number
  onChange: (next: number) => void
}

/** 数字行：左侧标题+说明，右侧 88 宽数字输入。范围校验沿用保存时校验，不在这里截断 */
function NumberRow({title, desc, unit, value, onChange}: NumberRowProps) {
  return (
    <div className="flex items-center justify-between gap-[12px]">
      <div className="flex flex-col gap-[4px] min-w-[0px]">
        <p className="text-[14px] leading-[1.2] text-t1 font-bold">{title}</p>
        <p className="text-[10px] leading-[1.4] text-t4">{desc}</p>
      </div>
      <Field
        className="w-[88px] h-[44px] shrink-0"
        value={String(value)}
        onChange={(raw) => {
          const parsed = parseInt(raw, 10)
          onChange(isNaN(parsed) ? 0 : parsed)
        }}
        type="number"
        maxLength={3}
        suffix={<p className="text-[10px] leading-none text-t5">{unit}</p>}
      />
    </div>
  )
}
