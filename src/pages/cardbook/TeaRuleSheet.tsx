// S3 · 茶饭抽成规则（房主，从「更多 → 茶/饭设置」进入；语义同 S20 设置 sheet）
import {useEffect, useState} from 'react'

import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {Stepper} from '@/components/ui/Form'
import {Sheet} from '@/components/ui/Sheet'

export interface TeaRuleSheetProps {
  visible: boolean
  /** 当前抽成比例（%，0 = 关闭） */
  pct: number
  /** 单笔上限（分） */
  cap: number
  onClose: () => void
  /** 由页面负责调 updateCardbookTeaRule 并刷新；返回是否保存成功 */
  onSave: (pct: number, cap: number) => Promise<boolean>
}

/**
 * 茶饭抽成规则
 * ---------------------------------------------------------------------------
 * 原实现是一条自绘滑杆（0–30%），v2 的规则是「数值用步进器」（02-components §2.5），
 * 这里换成 Stepper：长按连加由组件自己处理，交互面积也更稳。
 * 规则变更只对之后的记账生效（后端 card_tea_rule_version 机制），文案必须写出来。
 */
export function TeaRuleSheet({visible, pct, cap, onClose, onSave}: TeaRuleSheetProps) {
  const [nextPct, setNextPct] = useState(pct)
  const [nextCap, setNextCap] = useState(cap)
  const [saving, setSaving] = useState(false)

  // 每次打开都以服务端最新规则为准，避免上次未保存的改动残留
  useEffect(() => {
    if (!visible) return
    setNextPct(pct)
    setNextCap(cap)
    setSaving(false)
  }, [visible, pct, cap])

  const fee = nextPct > 0 ? Math.min(Math.floor((100 * nextPct) / 100), nextCap) : 0

  const save = async () => {
    if (saving) return
    setSaving(true)
    const ok = await onSave(nextPct, nextCap)
    setSaving(false)
    if (ok) onClose()
  }

  return (
    <Sheet
      visible={visible}
      title="茶饭设置"
      subtitle="从每笔记账里抽成进基金，变更对之后的记账生效"
      onClose={onClose}
      footer={
        <AppButton variant="primary" className="h-[50px]" loading={saving} onClick={save}>
          保存（下一笔生效）
        </AppButton>
      }>
      <div className="flex items-center justify-between gap-[12px] h-[52px]">
        <div className="min-w-0">
          <p className="text-[13px] leading-[1.2] font-bold text-t1">抽成比例</p>
          <p className="text-[10px] leading-[1.4] text-t4 mt-[2px]">0% 即关闭抽成</p>
        </div>
        <Stepper value={nextPct} onChange={setNextPct} min={0} max={30} suffix="%" className="w-[132px] shrink-0" />
      </div>

      <div className="flex items-center justify-between gap-[12px] h-[52px]">
        <div className="min-w-0">
          <p className="text-[13px] leading-[1.2] font-bold text-t1">单笔上限</p>
          <p className="text-[10px] leading-[1.4] text-t4 mt-[2px]">超出部分不抽</p>
        </div>
        <Stepper value={nextCap} onChange={setNextCap} min={1} max={500} suffix=" 分" className="w-[132px] shrink-0" />
      </div>

      <Card variant="inset" className="p-[12px]">
        <div className="flex items-center justify-between gap-[10px]">
          <p className="text-[11px] leading-none text-t2">按一笔 100 分试算</p>
          <p className="text-[11px] leading-none text-gold">
            抽 {fee} · 到账 {100 - fee}
          </p>
        </div>
      </Card>
    </Sheet>
  )
}
