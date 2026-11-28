import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {Sheet} from '@/components/ui/Sheet'
import {cx} from '@/utils/cx'
import {formatThousands} from '@/utils/format'

export interface SettleConfirmProps {
  visible: boolean
  pot: number
  onClose: () => void
  onConfirm: () => void
  /** 本局我投入的分（对账区第二行）；缺省按 0 处理 */
  myBet?: number
  winnerName?: string
  /** 前端试算净赢（已扣感谢金）；缺省按「注池 − 我的投入」退化 */
  netWin?: number
  /** 感谢金试算说明，最终进账以后端 settle 结果为准 */
  teaNote?: string
  /** 「不是我」→ 交给房主重新指定赢家 */
  onReject?: () => void
}

interface ReconcileRowProps {
  label: string
  value: string
  tone?: 'plain' | 'gold' | 'win'
  strong?: boolean
}

function ReconcileRow({label, value, tone = 'plain', strong = false}: ReconcileRowProps) {
  const toneClass = tone === 'gold' ? 'text-gold' : tone === 'win' ? 'text-win' : 'text-t1'

  return (
    <div className="flex items-center justify-between gap-[10px]">
      <p className="text-[11px] text-t3 leading-none">{label}</p>
      <p className={cx('num leading-none font-bold', strong ? 'text-[17px]' : 'text-[15px]', toneClass)}>{value}</p>
    </div>
  )
}

/**
 * S16 · 结算确认（sheet）
 * ---------------------------------------------------------------------------
 * 三行对账区是用户点「确认」前唯一能核对的口径，所以收在一块 card--inset 里，
 * 数值全部右对齐、用语义色分层（注池=金 / 投入=白 / 净赢=红）。
 * 净赢是前端试算（03-pages §S16 数据位），真正金额以 settle_round 返回为准。
 */
export function SettleConfirm({
  visible,
  pot,
  onClose,
  onConfirm,
  myBet = 0,
  winnerName,
  netWin,
  teaNote,
  onReject
}: SettleConfirmProps) {
  const net = netWin ?? pot - myBet

  return (
    <Sheet
      visible={visible}
      title={winnerName ? '确认本局赢家' : '你是本局赢家？'}
      subtitle={winnerName ? `确认后，净赢将记入 ${winnerName} 名下` : '确认后，本局净赢将记入你名下'}
      onClose={onClose}
      footer={
        <>
          <AppButton variant="primary" onClick={onConfirm}>
            {winnerName ? '确认结算' : '确认，我是赢家'}
          </AppButton>
          {onReject ? (
            <AppButton variant="secondary" size="sm" onClick={onReject}>
              {winnerName ? '重新选择赢家' : '不是我，重新确认赢家'}
            </AppButton>
          ) : null}
          <p className="sheet__foot-note">结算后 5 分钟内，房主可发起修正</p>
        </>
      }>
      <Card variant="inset" className="flex flex-col gap-[12px]">
        <ReconcileRow label="本局注池" value={`${formatThousands(pot)} 分`} tone="gold" />
        <ReconcileRow label={winnerName ? '赢家投入' : '我的投入'} value={`${formatThousands(myBet)} 分`} />
        <ReconcileRow
          label="净赢（已扣感谢金）"
          value={`${net > 0 ? '+' : ''}${formatThousands(net)} 分`}
          tone="win"
          strong
        />
      </Card>
      {teaNote ? <p className="text-[10px] leading-[1.6] text-gold">{teaNote}</p> : null}
    </Sheet>
  )
}
