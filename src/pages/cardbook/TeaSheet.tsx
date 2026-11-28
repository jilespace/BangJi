// S3 · 茶饭基金明细（点基金卡「明细」打开）
import {AppButton} from '@/components/ui/AppButton'
import {Sheet} from '@/components/ui/Sheet'
import {Metric} from '@/components/ui/Typography'
import type {TeaLog} from '@/db/types'
import {formatThousands, formatTime} from '@/utils/format'

export interface TeaSheetProps {
  visible: boolean
  fund: number
  pct: number
  cap: number
  logs: TeaLog[]
  /** 房主才有请客 / 转出权限 */
  canOperate: boolean
  onTreat: () => void
  onTransferOut: () => void
  onClose: () => void
}

const LOG_LABEL: Record<TeaLog['type'], string> = {
  deduct: '转账抽成',
  rule_change: '规则变更',
  treat: '请客',
  transfer_out: '转给成员'
}

/** 茶饭明细：只读，请客 / 转出由基金卡与底部按钮触发（03-pages §S3） */
export function TeaSheet({visible, fund, pct, cap, logs, canOperate, onTreat, onTransferOut, onClose}: TeaSheetProps) {
  const empty = fund <= 0

  return (
    <Sheet
      visible={visible}
      title="茶饭基金"
      subtitle={pct > 0 ? `每笔抽 ${pct}% · 单笔上限 ${cap} 分` : '当前未开启抽成，基金不会增长'}
      onClose={onClose}
      footer={
        canOperate ? (
          <div className="flex gap-[10px]">
            <AppButton variant="secondary" className="flex-1" disabled={empty} onClick={onTreat}>
              请客
            </AppButton>
            <AppButton variant="secondary" className="flex-1" disabled={empty} onClick={onTransferOut}>
              转给成员
            </AppButton>
          </div>
        ) : undefined
      }>
      <Metric label="当前结余" value={formatThousands(fund)} size="l" tone="gold" unit="分" />

      {logs.length === 0 ? (
        <p className="text-[11px] text-t4 leading-[1.6] py-[20px] text-center">
          还没有茶饭记录 · 每笔转账的抽成会出现在这里
        </p>
      ) : null}

      {logs.slice(0, 20).map((log) => {
        const out = log.type === 'treat' || log.type === 'transfer_out'
        const neutral = log.type === 'rule_change'
        return (
          <div key={log.log_id} className="flex items-center justify-between gap-[10px] h-[44px]">
            <div className="flex flex-col min-w-0">
              <p className="text-[12px] leading-[1.2] text-t2">{LOG_LABEL[log.type]}</p>
              <p className="text-[10px] leading-[1.4] text-t5 mt-[2px]">{formatTime(log.created_at)}</p>
            </div>
            <p
              className={
                neutral
                  ? 'num text-[14px] font-bold shrink-0 text-t4'
                  : out
                    ? 'num text-[14px] font-bold shrink-0 text-t2'
                    : 'num text-[14px] font-bold shrink-0 text-gold'
              }>
              {neutral ? '—' : `${out ? '-' : '+'}${formatThousands(log.amount)}`}
            </p>
          </div>
        )
      })}

      {logs.length > 20 ? (
        <p className="text-[10px] leading-[1.6] text-t5 text-center">只显示最近 20 条 · 共 {logs.length} 条</p>
      ) : null}
    </Sheet>
  )
}
