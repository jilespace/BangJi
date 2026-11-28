import type {ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {taroAttrs} from '@/utils/taroDom'
import {Icon} from './Icon'
import {Pressable} from './Pressable'

/** Taro 的 input 事件在不同平台字段不一致：小程序走 detail.value，H5 走 target.value */
interface InputLikeEvent {
  detail?: {value?: string}
  target?: {value?: string}
}

export function readInputValue(event: InputLikeEvent): string {
  return event?.detail?.value ?? event?.target?.value ?? ''
}

export interface FieldProps {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  /** 房间码用等宽 + 字距呈现，避免念错 */
  code?: boolean
  type?: 'text' | 'number' | 'digit'
  maxLength?: number
  focus?: boolean
  className?: string
  /** 输入框右侧的附加内容（如「加入」按钮） */
  suffix?: ReactNode
}

/** 文本 / 房间码输入框（高 48 r12，底色比卡片更深一档） */
export function Field({
  value,
  onChange,
  placeholder,
  code = false,
  type = 'text',
  maxLength,
  focus = false,
  className,
  suffix
}: FieldProps) {
  return (
    <div className={cx('field', code && 'field--code', focus && 'field--focus', className)}>
      <input
        className="field__input"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        onInput={(event) => onChange(readInputValue(event as unknown as InputLikeEvent))}
        {...taroAttrs({focus, type})}
      />
      {suffix}
    </div>
  )
}

export interface ToggleProps {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}

/** 开关（轨道 48×28，开启青柠；整行可点由 SwitchRow 负责） */
export function Toggle({checked, onChange, disabled = false}: ToggleProps) {
  return (
    <Pressable
      className={cx('toggle', checked && 'toggle--on', disabled && 'is-disabled')}
      disabled={disabled}
      hover="none"
      stop
      onClick={() => onChange(!checked)}>
      <div className="toggle__knob" />
    </Pressable>
  )
}

export interface SwitchRowProps {
  title: ReactNode
  desc?: ReactNode
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
  className?: string
}

/** 开关行：整行可点，行高 ≥ 48（02-components §2.4） */
export function SwitchRow({title, desc, checked, onChange, disabled = false, className}: SwitchRowProps) {
  return (
    <Pressable
      className={cx('flex items-center justify-between gap-[12px] min-h-[56px] px-[14px] rounded-[14px] bg-surface2 border border-line-weak', disabled && 'is-disabled', className)}
      disabled={disabled}
      hover="none"
      onClick={() => onChange(!checked)}>
      <div className="flex flex-col gap-[4px] min-w-0">
        <p className="text-[14px] text-t1 font-bold leading-[1.2]">{title}</p>
        {desc ? <p className="text-[10px] text-t4 leading-[1.4]">{desc}</p> : null}
      </div>
      <Toggle checked={checked} onChange={onChange} disabled={disabled} />
    </Pressable>
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedProps<T extends string> {
  options: Array<SegmentedOption<T>>
  value: T
  onChange: (value: T) => void
  className?: string
}

/** 分段控制（S20 按比例 / 固定额） */
export function Segmented<T extends string>({options, value, onChange, className}: SegmentedProps<T>) {
  return (
    <div className={cx('seg', className)}>
      {options.map((option) => (
        <Pressable
          key={option.value}
          className={cx('seg__item', option.value === value && 'seg__item--on')}
          hover="none"
          onClick={() => onChange(option.value)}>
          <p className="leading-none">{option.label}</p>
        </Pressable>
      ))}
    </div>
  )
}

export interface StepperProps {
  value: number
  onChange: (value: number) => void
  min?: number
  max?: number
  step?: number
  /** 值后的单位，如 `%` */
  suffix?: string
  className?: string
}

/** 步进器：±按钮 40×44，值 16 Inter Tight Bold 品牌色（02-components §2.5） */
export function Stepper({value, onChange, min = 0, max = 100, step = 1, suffix = '', className}: StepperProps) {
  const clamp = (next: number) => Math.min(max, Math.max(min, next))

  return (
    <div className={cx('stepper', className)}>
      <Pressable
        className={cx('stepper__btn', value <= min && 'stepper__btn--off')}
        hover="none"
        stop
        onClick={() => onChange(clamp(value - step))}>
        <Icon name="minus" size={16} />
      </Pressable>
      <p className="stepper__value">
        {value}
        {suffix}
      </p>
      <Pressable
        className={cx('stepper__btn', value >= max && 'stepper__btn--off')}
        hover="none"
        stop
        onClick={() => onChange(clamp(value + step))}>
        <Icon name="plus" size={16} />
      </Pressable>
    </div>
  )
}
