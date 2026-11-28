// S22 自定义面额（自绘 3×4 键盘）
// ---------------------------------------------------------------------------
// 为什么用自绘键盘而不是 <input type="number">：系统键盘弹起会把整个 sheet 顶上去，
// 在小程序里还会盖住弹层头部；自绘键盘高度固定，输入过程完全可控（也方便做「00」这类快捷键）。
// 说明：该组件同时服务两个入口 ——
//   · pages/room 的自定义下注（mode='bet'，默认，保持原有 onConfirm→下注流程）；
//   · S7 创建房间新增一档面额（mode='denom'，按钮文案「添加为第 N 档面额」）。
import {useCallback, useEffect, useState} from 'react'
import Taro from '@tarojs/taro'

import {AppButton} from '@/components/ui/AppButton'
import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {cx} from '@/utils/cx'

/** 键盘按键顺序：1–9 / 00 / 0 / 退格，正好 3 列 × 4 行 */
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '00', '0', 'back'] as const
type KeyName = (typeof KEYS)[number]

const MAX_AMOUNT = 10000
/** 金额最多 5 位：10000 正好 5 位，第 6 位无处可放 */
const MAX_DIGITS = 5

export interface CustomBetModalProps {
  visible: boolean
  onClose: () => void
  onConfirm: (amount: number) => void
  /** bet = 房间内自定义下注（默认）；denom = 创建房间新增一档面额 */
  mode?: 'bet' | 'denom'
  /** denom 模式：已存在面额（含六档固定），用于重复校验 */
  existing?: number[]
  /** denom 模式：这一档的序号，用于按钮文案 */
  tier?: number
  /** denom 模式：自定义档已满 */
  full?: boolean
  /** 覆盖默认范围提示 */
  hint?: string
  /** full 时的提示文案 */
  fullHint?: string
}

/** 还原成干净的数字串：去掉无意义前导 0（"05" → "5"），并截断到 5 位 */
function normalizeDigits(next: string): string {
  const trimmed = next.replace(/^0+(?=\d)/, '')
  return trimmed.slice(0, MAX_DIGITS)
}

export function CustomBetModal({
  visible,
  onClose,
  onConfirm,
  mode = 'bet',
  existing = [],
  tier,
  full = false,
  hint,
  fullHint
}: CustomBetModalProps) {
  const [value, setValue] = useState('')

  // 每次打开都从空开始：上一次没确认的数字不应该残留到下一个入口
  useEffect(() => {
    if (visible) setValue('')
  }, [visible])

  const press = useCallback((key: KeyName) => {
    if (key === 'back') {
      setValue((prev) => prev.slice(0, -1))
      return
    }
    setValue((prev) => {
      if (prev.length >= MAX_DIGITS) return prev
      // 「00」在首位没有意义，直接忽略（设计稿 S22 明确要求）
      if (key === '00' && prev.length === 0) return prev
      return normalizeDigits(`${prev}${key}`)
    })
  }, [])

  const amount = value === '' ? 0 : Number(value)
  const inRange = amount >= 1 && amount <= MAX_AMOUNT
  const duplicated = mode === 'denom' && existing.includes(amount)
  const fullBlocked = mode === 'denom' && full

  const errorText =
    value !== '' && !inRange
      ? `面额需在 1–${MAX_AMOUNT} 之间`
      : duplicated
        ? '该面额已存在，换一个'
        : fullBlocked
          ? fullHint || '自定义面额已满'
          : ''

  const canSubmit = inRange && !duplicated && !fullBlocked
  const rangeHint =
    hint || (mode === 'denom' ? `面额 1–${MAX_AMOUNT} 的正整数 · 最多 6 档` : `面额 1–${MAX_AMOUNT} 的正整数`)
  const submitLabel = mode === 'denom' ? `添加为第 ${tier ?? existing.length + 1} 档面额` : '确认投入'

  const handleSubmit = useCallback(() => {
    if (!canSubmit) return
    // 房间内下注是不可撤销的写操作，保留原来的二次确认；新增面额只改本地草稿，不需要确认
    if (mode === 'bet') {
      Taro.showModal({
        title: '二次确认',
        content: `确认投入 ${amount} ？`,
        confirmText: '确认',
        cancelText: '取消',
        success: (r) => {
          if (!r.confirm) return
          onConfirm(amount)
          setValue('')
        }
      })
      return
    }
    onConfirm(amount)
    setValue('')
  }, [canSubmit, mode, amount, onConfirm])

  return (
    <Sheet
      visible={visible}
      title="自定义面额"
      onClose={onClose}
      footer={
        <AppButton variant="primary" className="h-[50px]" disabled={!canSubmit} onClick={handleSubmit}>
          {submitLabel}
        </AppButton>
      }>
      <div className="flex flex-col items-center gap-[6px]">
        {/* 颜色挂在容器上：tailwind.config.js 里 `text-brand` 同时是「26px 字阶」的类名，
            直接写在数字上会被那条字阶规则的 font-size 覆盖（主题字阶排在任意值之后），56px 会被吃掉 */}
        <div className="flex items-baseline gap-[4px] text-brand">
          <p className={cx('num-tight text-[56px] font-bold leading-[56px]', value ? '' : 'text-t5')}>{value || '0'}</p>
          <p className="text-[14px] text-t2 leading-none">分</p>
        </div>
        <p className={cx('text-[10px] leading-[1.4]', errorText ? 'text-win' : 'text-t4')}>{errorText || rangeHint}</p>
      </div>

      <div className="grid grid-cols-3 gap-[8px]">
        {KEYS.map((key) =>
          key === 'back' ? (
            <Pressable
              key={key}
              className="flex items-center justify-center h-[52px] rounded-[12px] bg-raised2 border border-line-weak"
              hover="press"
              stop
              onClick={() => press(key)}>
              <Icon name="backspace" size={18} className="text-t2" />
            </Pressable>
          ) : (
            <Pressable
              key={key}
              className="flex items-center justify-center h-[52px] rounded-[12px] bg-surface2 border border-line-weak"
              hover="press"
              stop
              onClick={() => press(key)}>
              <p className="num text-[18px] font-medium text-t1 leading-none">{key}</p>
            </Pressable>
          )
        )}
      </div>
    </Sheet>
  )
}
