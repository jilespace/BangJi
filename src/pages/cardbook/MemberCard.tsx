// S3 · 成员卡（2 列网格，02-components §4.4）
import {useState} from 'react'
import {Image} from '@tarojs/components'

import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import type {NumTone} from '@/components/ui/Typography'
import {cx} from '@/utils/cx'
import {formatScore, scoreTone} from '@/utils/format'

/** 记账成功后在卡片上浮出的 +N / -N（1.2s 后由页面卸载） */
export interface MemberFloat {
  text: string
  /** 语义色 class（text-win / text-loss / text-gold），由页面决定 */
  toneClass: string
}

export interface MemberCardData {
  openid: string
  nickname: string
  avatar: string
  role: 'owner' | 'player'
  total_score: number
}

export interface MemberCardProps {
  member: MemberCardData
  /** 自己那张：描边 + 底色双变化，不只换颜色（04-handoff §8） */
  isMe: boolean
  /** 当日收款笔数 */
  inCount: number
  /** 当日付款笔数 */
  outCount: number
  float?: MemberFloat
  /** 点卡片 → S17 记一笔（收款方预填本人） */
  onClick: () => void
  /** 长按卡片 → 个人流水 */
  onLongPress: () => void
}

/** 语义色档位 → Tailwind 文字色（正=红涨 / 负=绿跌 / 零=灰，03-pages §0.3） */
const TONE_CLASS: Record<NumTone, string> = {
  plain: 'text-t1',
  gold: 'text-gold',
  pos: 'text-win',
  neg: 'text-loss',
  zero: 'text-zero',
  brand: 'text-brand'
}

export function MemberCard({member, isMe, inCount, outCount, float, onClick, onLongPress}: MemberCardProps) {
  return (
    <Pressable
      className={cx(
        'relative flex flex-col gap-[10px] rounded-[16px] border p-[14px]',
        // 不裁切：+N 飘字要能从卡片顶部浮出去（1.2s 上浮 24px 后淡出）
        isMe ? 'border-self-line bg-brand-softer' : 'border-line bg-surface'
      )}
      onClick={onClick}
      onLongPress={onLongPress}>
      {float ? (
        <p className={cx('absolute right-[12px] top-[10px] num text-[14px] font-bold an-float', float.toneClass)}>
          {float.text}
        </p>
      ) : null}

      {/* 设计稿只给头像 + 昵称，房主身份在「更多」里体现 */}
      <div className="flex items-center gap-[8px] min-w-0">
        <CardAvatar src={member.avatar} />
        <p className="text-[13px] leading-[1.2] font-bold text-t1 ellipsis flex-1 min-w-0">{member.nickname}</p>
      </div>

      <p className={cx('num text-[26px] leading-none font-bold', TONE_CLASS[scoreTone(member.total_score)])}>
        {formatScore(member.total_score)}
      </p>

      <p className="text-[10px] leading-none text-t3">
        收 {inCount} 笔 · 付 {outCount} 笔
      </p>
    </Pressable>
  )
}

/** 28px 圆角方形头像（01-tokens §3.3：房间内头像不用正圆） */
function CardAvatar({src}: {src: string}) {
  const [failed, setFailed] = useState(false)
  const show = !!src && !failed

  return (
    <div className="flex items-center justify-center w-[28px] h-[28px] shrink-0 overflow-hidden rounded-[10px] bg-raised">
      {show ? (
        <Image src={src} mode="aspectFill" className="w-full h-full" onError={() => setFailed(true)} />
      ) : (
        <Icon name="user" size={14} className="text-t5" />
      )}
    </div>
  )
}
