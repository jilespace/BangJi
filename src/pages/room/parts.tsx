import {useState} from 'react'
import {Image} from '@tarojs/components'

import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {Metric} from '@/components/ui/Typography'
import {cx} from '@/utils/cx'
import {formatScore, formatThousands, scoreTone} from '@/utils/format'

/**
 * 房间页拆出来的纯展示件
 * ---------------------------------------------------------------------------
 * 只收已经算好的展示字段，不碰任何数据请求 —— 页面负责取数，这里负责长相，
 * 这样「成员行 / 流水行」两处排版规则（02-components §4.3 / §4.5）只有一份实现。
 */

interface MemberAvatarProps {
  src: string
  /** 尺寸与圆角走工具类（36 r12 成员行 / 52 r14 结算面板） */
  className: string
  iconSize?: 16 | 20
}

/** 头像：房间内是圆角方形，不用正圆（01-tokens §3.3） */
export function MemberAvatar({src, className, iconSize = 16}: MemberAvatarProps) {
  const [failed, setFailed] = useState(false)
  const show = !!src && !failed

  return (
    <div className={cx('flex items-center justify-center shrink-0 overflow-hidden bg-raised2', className)}>
      {show ? (
        <Image src={src} mode="aspectFill" className="w-full h-full" onError={() => setFailed(true)} />
      ) : (
        <Icon name="user" size={iconSize} className="text-t4" />
      )}
    </div>
  )
}

export interface MemberRowData {
  openid: string
  nickname: string
  avatar: string
  role: 'owner' | 'player'
  isMe: boolean
  isTeaOwner: boolean
  winRounds: number
  loseRounds: number
  roundBet: number
  teaTotal: number
  /** 累计净额：total_score − round_bet（本局投进注池的部分不算进累计） */
  score: number
}

interface MemberRowProps {
  member: MemberRowData
  onClick: () => void
}

/**
 * 成员行（高 56）
 * ---------------------------------------------------------------------------
 * 自己那一行靠「底色 + 左侧 3×28 青柠信号条」双重标记，不靠文字；
 * 右侧累计分用 Metric 的 20 档 + 「累计」微标签，和首页三列数据同一套读法。
 */
export function MemberRow({member, onClick}: MemberRowProps) {
  const marks = [
    member.isMe ? '我' : '',
    member.role === 'owner' ? '房主' : '',
    member.isTeaOwner ? `感谢 ${member.teaTotal}` : ''
  ].filter(Boolean)

  return (
    <Pressable className={cx('row h-[56px] px-[8px]', member.isMe && 'row--self')} onClick={onClick}>
      {member.isMe ? <div className="row__signal" /> : null}
      <MemberAvatar src={member.avatar} className="w-[36px] h-[36px] rounded-[12px]" />
      <div className="flex flex-col flex-1 gap-[4px] min-w-0">
        <div className="flex items-center gap-[5px] min-w-0">
          <p className="text-[14px] font-bold text-t1 leading-none ellipsis">{member.nickname}</p>
          {marks.map((mark) => (
            <p key={mark} className="text-[9px] text-t4 leading-none shrink-0">
              {mark}
            </p>
          ))}
        </div>
        <p className="text-[10px] text-t4 leading-none ellipsis">
          赢 {member.winRounds} 局 · 输 {member.loseRounds} 局
          {member.roundBet > 0 ? ` · 本局 ${member.roundBet}` : ''}
        </p>
      </div>
      <Metric label="累计" value={formatScore(member.score)} size="sm" tone={scoreTone(member.score)} align="right" />
    </Pressable>
  )
}

interface FlowRowProps {
  label: string
  amount: number
}

/** 本局流水行（36 高，无分隔线，金额金色 —— 金色只用于钱） */
export function FlowRow({label, amount}: FlowRowProps) {
  return (
    <div className="flow-row">
      <p className="flow-row__label ellipsis">{label}</p>
      <p className="flow-row__value text-gold shrink-0">{formatThousands(amount)}</p>
    </div>
  )
}
