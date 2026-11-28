import {useEffect, useState} from 'react'

import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {SectionTitle} from '@/components/ui/Typography'
import {cx} from '@/utils/cx'

/**
 * S21 · 台球本局结束（sheet）
 * ---------------------------------------------------------------------------
 * 单页完成「选赢方 → 选余球 → 看折算 → 确认」，不再分两步 + 系统 showModal 二次确认：
 * 设计稿 S21 只给了一个「确认本局结果」按钮，sheet 本身就是那次确认。
 *
 * 浮点陷阱：cards = 局分 + 余球 × 折算比例，ratio 是 0.5 这类小数，
 * 直接 1 + 3 * 0.5 会出现 2.4999…；这里统一用「十分位整数」算再转串，
 * 只影响展示。提交给后端的仍是 (winnerSide, surplusBalls) 原参数，后端算法不动。
 */
interface SideInfo {
  label: string
  names: string
}

interface Props {
  visible: boolean
  sideA: SideInfo
  sideB: SideInfo
  surplusEnabled: boolean
  /** 本局局号，用于标题「第 6 局结束」；不传则退化为「本局结束」 */
  gameNo?: number
  /** 以下三项只用于折算预览的展示，不参与提交 */
  faceValue?: number
  gamePoints?: number
  surplusRatio?: number
  onClose: () => void
  onConfirm: (winnerSide: 'a' | 'b', surplusBalls: number) => void
}

/** 十分位整数 → 展示串：25 → 2.5 / 20 → 2（整数不带 .0）
 *  与 pages/billiards/hud.ts 的同名函数保持一致：组件不反向依赖页面目录，
 *  两处都是 8 行纯函数，改一处时记得同步另一处。 */
function formatTenths(tenths: number): string {
  const safe = Math.round(tenths)
  if (safe % 10 === 0) return String(safe / 10)
  return (safe / 10).toFixed(1)
}

/** 折算比例展示：0.5 → 0.5，1 → 1（不写 1.0） */
function formatRatio(ratio: number): string {
  return Number.isInteger(ratio) ? String(ratio) : ratio.toFixed(1)
}

const SURPLUS_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7]

export function EndGameModal({
  visible,
  sideA,
  sideB,
  surplusEnabled,
  gameNo,
  faceValue = 1,
  gamePoints = 1,
  surplusRatio = 0.5,
  onClose,
  onConfirm
}: Props) {
  const [winner, setWinner] = useState<'a' | 'b' | null>(null)
  const [surplus, setSurplus] = useState<number | null>(null)

  // 每次打开都清空：避免上一次的余球值被当成这一次的选择直接提交
  useEffect(() => {
    if (visible) {
      setWinner(null)
      setSurplus(null)
    }
  }, [visible])

  if (!visible) return null

  const cardsTenths = gamePoints * 10 + (surplusEnabled && surplus !== null ? surplus * Math.round(surplusRatio * 10) : 0)
  const cardsText = formatTenths(cardsTenths)
  const canConfirm = !!winner && (!surplusEnabled || surplus !== null)
  const winnerShort = winner === 'a' ? 'A' : winner === 'b' ? 'B' : ''

  const handleConfirm = () => {
    if (!winner) return
    if (surplusEnabled && surplus === null) return
    onConfirm(winner, surplusEnabled ? (surplus ?? 0) : 0)
  }

  return (
    <Sheet
      visible={visible}
      title={gameNo ? `第 ${gameNo} 局结束` : '本局结束'}
      subtitle={surplusEnabled ? '选好赢方与输方余球，确认后计入本场张数' : '未启用余球，选好赢方直接确认'}
      onClose={onClose}
      footer={
        <AppButton variant="primary" className="h-[50px]" disabled={!canConfirm} onClick={handleConfirm}>
          确认本局结果
        </AppButton>
      }>
      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="WINNER · 本局赢方" />
        <div className="flex gap-[10px]">
          <WinnerCard info={sideA} selected={winner === 'a'} onSelect={() => setWinner('a')} />
          <WinnerCard info={sideB} selected={winner === 'b'} onSelect={() => setWinner('b')} />
        </div>
      </section>

      {surplusEnabled ? (
        <section className="flex flex-col gap-[8px]">
          <SectionTitle label="REMAIN · 输方余球（0–7）" aside={surplus === null ? '必选' : `已选 ${surplus}`} />
          <div className="grid grid-cols-4 gap-[8px]">
            {SURPLUS_OPTIONS.map((ball) => {
              const on = surplus === ball
              return (
                <Pressable
                  key={ball}
                  className={cx(
                    'h-[46px] rounded-[12px] border flex items-center justify-center',
                    on ? 'border-brand bg-brand-softer' : 'border-line-weak bg-surface2'
                  )}
                  hover="none"
                  onClick={() => setSurplus(ball)}>
                  {/*
                    青柠色放在外层：本项目 tailwind 的 `brand` 同时是颜色与 fontSize token，
                    `text-brand` 会连字阶一起改成 26px。所以数字自己写死 18px、颜色从父级继承。
                  */}
                  <div className={cx('flex items-center justify-center', on ? 'text-brand' : 'text-t2')}>
                    <p className="num text-[18px] leading-none font-bold">{ball}</p>
                  </div>
                </Pressable>
              )
            })}
          </div>
        </section>
      ) : null}

      {/* 折算预览：牌面 / 局分 / 余球 × 折算，算出本局张数（赢方视角） */}
      <Card variant="inset" className="flex items-center justify-between gap-[10px] px-[12px] py-[10px] rounded-[12px]">
        <p className="text-[10px] leading-[1.4] text-t4">
          牌面 {faceValue} · 局分 {gamePoints}
          {surplusEnabled ? ` · 余球 ${surplus === null ? '待选' : surplus} × ${formatRatio(surplusRatio)}` : ''}
        </p>
        <p className={cx('num text-[13px] leading-none font-bold shrink-0', winner ? 'text-win' : 'text-t5')}>
          {winner ? `${winnerShort} +${cardsText} 张` : '待选赢方'}
        </p>
      </Card>
    </Sheet>
  )
}

interface WinnerCardProps {
  info: SideInfo
  selected: boolean
  onSelect: () => void
}

/**
 * 赢方卡：队名 15 + 成员 10。
 * 选中态 = 深底 brand-softer + 青柠描边（01-tokens §4：选中用描边色表达，不用外发光/铺底）；
 * 描边宽度保持 1px 不随选中变化，避免点选时卡片高度跳动。
 */
function WinnerCard({info, selected, onSelect}: WinnerCardProps) {
  return (
    <Card
      variant="inset"
      onClick={onSelect}
      className={cx(
        'flex-1 min-w-[0px] flex flex-col gap-[4px] px-[12px] py-[12px] rounded-[14px]',
        selected && 'bg-brand-softer border-brand'
      )}>
      <div className="flex items-center justify-between gap-[6px]">
        {/* 队名保持 text-t1：选中态只靠底色 + 描边表达（`text-brand` 在本项目会连带 26px 字阶） */}
        <p className="text-[15px] leading-none font-bold text-t1">{info.label}</p>
        {selected ? <Icon name="check" size={14} className="text-brand" /> : null}
      </div>
      <p className="text-[10px] leading-[1.4] text-t4 truncate">{info.names}</p>
    </Card>
  )
}
