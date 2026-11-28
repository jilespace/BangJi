import type {ReactNode} from 'react'

import {cx} from '@/utils/cx'
import {Pressable} from './Pressable'

export interface PillProps {
  children: ReactNode
  /** 选中：青柠实心 + 深色字；未选：描边 + 次文字色 */
  active?: boolean
  onClick?: () => void
  className?: string
}

/** 胶囊标签 / 筛选（S10 历史房间筛选） */
export function Pill({children, active = false, onClick, className}: PillProps) {
  return (
    <Pressable
      className={cx('pill', active ? 'pill--on' : 'pill--off', className)}
      hover={active ? 'none' : 'press'}
      onClick={onClick}>
      <p className="leading-none">{children}</p>
    </Pressable>
  )
}

export interface StatusPillProps {
  children: ReactNode
  /** 进行中（青柠）/ 其它（弱化） */
  tone?: 'live' | 'muted'
  className?: string
}

/** 状态胶囊：内含 6px 圆点 + 11 字（S1 进行中 / S10 已归档） */
export function StatusPill({children, tone = 'live', className}: StatusPillProps) {
  return (
    <div className={cx('status', tone === 'muted' && 'status--muted', className)}>
      <div className="status__dot" />
      <p className="leading-none">{children}</p>
    </div>
  )
}

/** 感谢金胶囊：金色只用于钱（S2 注池卡右上角） */
export function TagGold({children, className}: {children: ReactNode; className?: string}) {
  return <div className={cx('tag-gold', className)}>{children}</div>
}

/** 计数徽标（筹码已投枚数 / 列表数字提示） */
export function Badge({children, className}: {children: ReactNode; className?: string}) {
  return <div className={cx('badge', className)}>{children}</div>
}
