// S3 · 归档后的最终战绩面板（房间归档 / 解散后进入，沿用旧最终面板的数据）
import {useMemo, useState} from 'react'
import {Image} from '@tarojs/components'

import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {FullPanel} from '@/components/ui/Sheet'
import type {Room, TeaLog, Transfer} from '@/db/types'
import {px, useSafeArea} from '@/hooks/useSafeArea'
import {cx} from '@/utils/cx'
import {formatRoomCode, formatScore, formatThousands, scoreTextClass} from '@/utils/format'

export interface FinalMember {
  openid: string
  nickname: string
  avatar: string
  total_score: number
}

export interface FinalPanelProps {
  visible: boolean
  room: Room
  members: FinalMember[]
  transfers: Transfer[]
  teaLogs: TeaLog[]
  onClose: () => void
  onHome: () => void
}

/** 最终战绩：段位只保留「谁赢 / 谁输 / 总流水」三个结论，细节留给历史回放 */
export function FinalPanel({visible, room, members, transfers, teaLogs, onClose, onHome}: FinalPanelProps) {
  const {statusBarHeight} = useSafeArea()

  const ranked = useMemo(() => [...members].sort((a, b) => b.total_score - a.total_score), [members])
  const activeTransfers = useMemo(() => transfers.filter((t) => t.status === 'active'), [transfers])
  const totalAmount = useMemo(() => activeTransfers.reduce((sum, t) => sum + t.amount, 0), [activeTransfers])
  const treatCount = useMemo(
    () => teaLogs.filter((log) => log.type === 'treat' || log.type === 'transfer_out').length,
    [teaLogs]
  )

  const winner = ranked[0]
  const loser = ranked[ranked.length - 1]

  return (
    <FullPanel visible={visible}>
      <div className="flex flex-col h-full" style={{paddingTop: px(statusBarHeight)}}>
        <div className="flex items-start justify-between gap-[10px] px-[20px] pt-[8px] pb-[14px]">
          <div className="min-w-0">
            <p className="sec__label">FINAL · 最终战绩</p>
            <p className="text-[22px] leading-[1.2] font-black text-t1 mt-[6px] ellipsis">{room.name}</p>
            <p className="text-[10px] leading-[1] text-t4 mt-[6px]">
              NO. {formatRoomCode(room.room_code)} · {activeTransfers.length} 笔流水
            </p>
          </div>
          <Pressable className="icon-btn icon-btn--36 icon-btn--raised" hover="none" onClick={onClose}>
            <Icon name="close" size={16} />
          </Pressable>
        </div>

        <div className="flex-1 overflow-y-auto px-[20px] flex flex-col gap-[14px] pb-[14px]">
          <div className="flex gap-[10px]">
            <FinalCell label="大赢家" value={winner ? winner.nickname : '—'} tone="text-win" />
            <FinalCell label="大冤种" value={loser ? loser.nickname : '—'} tone="text-loss" />
            <FinalCell label="总流水" value={formatThousands(totalAmount)} tone="text-gold" />
          </div>

          <Card className="p-[0px] overflow-hidden">
            {ranked.map((member, index) => (
              <div
                key={member.openid}
                className={cx(
                  'flex items-center gap-[10px] h-[52px] px-[14px]',
                  index < ranked.length - 1 && 'border-b border-line-weak'
                )}>
                <p className="num w-[20px] text-[12px] text-t4 shrink-0">{index + 1}</p>
                <RankAvatar src={member.avatar} />
                <p className="text-[14px] font-bold text-t1 leading-[1.2] flex-1 min-w-0 ellipsis">{member.nickname}</p>
                <p className={cx('num text-[18px] font-bold shrink-0', scoreTextClass(member.total_score))}>
                  {formatScore(member.total_score)}
                </p>
              </div>
            ))}
          </Card>

          <Card variant="inset" className="p-[14px]">
            <div className="flex items-center justify-between h-[28px]">
              <p className="text-[11px] text-t2">茶饭基金请客 / 转出</p>
              <p className="num text-[13px] font-bold text-t1">{treatCount} 笔</p>
            </div>
            <div className="flex items-center justify-between h-[28px]">
              <p className="text-[11px] text-t2">撤销的流水</p>
              <p className="num text-[13px] font-bold text-t1">{transfers.length - activeTransfers.length} 笔</p>
            </div>
          </Card>
        </div>

        <div className="px-[20px] pb-[21px]">
          <AppButton variant="primary" className="h-[52px]" onClick={onHome}>
            回到首页
          </AppButton>
        </div>
      </div>
    </FullPanel>
  )
}

function FinalCell({label, value, tone}: {label: string; value: string; tone: string}) {
  return (
    <Card variant="inset" className="flex-1 min-w-0 p-[12px]">
      <p className="text-[9px] leading-none text-t4">{label}</p>
      <p className={cx('text-[13px] font-bold leading-[1.2] mt-[6px] ellipsis', tone)}>{value}</p>
    </Card>
  )
}

/** 32px 圆角方形头像（房内头像不用正圆，01-tokens §3.3） */
function RankAvatar({src}: {src: string}) {
  const [failed, setFailed] = useState(false)
  const show = !!src && !failed

  return (
    <div className="flex items-center justify-center w-[32px] h-[32px] shrink-0 overflow-hidden rounded-[12px] bg-raised">
      {show ? (
        <Image src={src} mode="aspectFill" className="w-full h-full" onError={() => setFailed(true)} />
      ) : (
        <Icon name="user" size={16} className="text-t5" />
      )}
    </div>
  )
}
