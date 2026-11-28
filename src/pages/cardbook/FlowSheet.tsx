// S3 · 个人流水（长按成员卡打开，S17 之外沿用旧 FlowModal 的业务逻辑）
import {useMemo} from 'react'

import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import type {Transfer} from '@/db/types'
import {cx} from '@/utils/cx'
import {formatThousands, formatTime} from '@/utils/format'

export interface FlowSheetProps {
  visible: boolean
  targetOpenid: string
  transfers: Transfer[]
  profileOf: (openid: string) => {nickname: string; avatar: string}
  currentUserId: string
  isOwner: boolean
  onClose: () => void
  onRevoke: (transferId: string) => void
}

/** 个人流水：只看某个成员付出去 / 收到的账，房主与本人可撤销 */
export function FlowSheet({
  visible,
  targetOpenid,
  transfers,
  profileOf,
  currentUserId,
  isOwner,
  onClose,
  onRevoke
}: FlowSheetProps) {
  const rows = useMemo(
    () => transfers.filter((t) => t.payer_openid === targetOpenid || t.payee_openid === targetOpenid),
    [transfers, targetOpenid]
  )

  // 只统计在账的（撤销的不算），用来给标题下面一行小字
  const inCount = rows.filter((t) => t.status === 'active' && t.payee_openid === targetOpenid).length
  const outCount = rows.filter((t) => t.status === 'active' && t.payer_openid === targetOpenid).length

  return (
    <Sheet
      visible={visible}
      title={`${profileOf(targetOpenid).nickname} 的流水`}
      subtitle={`收 ${inCount} 笔 · 付 ${outCount} 笔`}
      onClose={onClose}>
      {rows.length === 0 ? (
        <p className="text-[11px] text-t4 leading-[1.6] py-[20px] text-center">
          还没有流水 · 点成员卡给对方记一笔
        </p>
      ) : null}

      {rows.map((transfer) => {
        const isPayer = transfer.payer_openid === targetOpenid
        const other = isPayer ? transfer.payee_openid : transfer.payer_openid
        const amount = isPayer ? transfer.amount : transfer.payee_received
        const revoked = transfer.status === 'revoked'
        const canRevoke = !revoked && (transfer.payer_openid === currentUserId || isOwner)

        return (
          <div
            key={transfer.transfer_id}
            className={cx('flex items-center justify-between gap-[10px] h-[52px]', revoked && 'opacity-40')}>
            <div className="flex flex-col min-w-0 flex-1">
              <p className="text-[13px] leading-[1.2] text-t1 ellipsis">
                {isPayer ? `付给 ${profileOf(other).nickname}` : `收到 ${profileOf(other).nickname} 的`}
              </p>
              <p className="text-[10px] leading-[1.4] text-t5 mt-[2px]">
                {formatTime(transfer.created_at)}
                {revoked ? ' · 已撤销' : ''}
              </p>
            </div>
            <p className={cx('num text-[15px] font-bold shrink-0', isPayer ? 'text-loss' : 'text-win')}>
              {isPayer ? '-' : '+'}
              {formatThousands(amount)}
            </p>
            {canRevoke ? (
              <Pressable
                className="flex items-center justify-center h-[32px] px-[10px] shrink-0 rounded-[8px] bg-raised2"
                hover="press"
                stop
                onClick={() => onRevoke(transfer.transfer_id)}>
                <p className="text-[11px] leading-none text-t2">撤销</p>
              </Pressable>
            ) : null}
          </div>
        )
      })}

      {rows.length > 0 ? (
        <div className="flex items-center justify-center gap-[6px] pt-[6px]">
          <Icon name="info" size={14} className="text-t5" />
          <p className="text-[10px] leading-[1.6] text-t5">撤回会留痕，5 分钟后不可撤销</p>
        </div>
      ) : null}
    </Sheet>
  )
}
