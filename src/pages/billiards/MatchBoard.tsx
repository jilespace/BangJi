import {Card} from '@/components/ui/Card'
import {cx} from '@/utils/cx'

import {SIDE_BG, SIDE_BG_SOFT, SIDE_TEXT, type Side} from './hud'

/**
 * 对阵卡（S8 第 3 块，`pad16 r20`）
 * ---------------------------------------------------------------------------
 * 结构：顶部规则行 9 → 比分行（A 区块 / `:` / B 区块）→ 局分点条 130×6 + 右侧元信息 10。
 * 队伍三层信号（02-components §5「队伍区」）在这里落地：
 *   ① 区块底色 A=win-soft / B=teamB-soft
 *   ② 顶部 3px 队伍色条 + 队名前 10px 圆点
 *   ③ 局分数字本身用队伍色（红=A / 蓝=B；本屏红蓝是「队」，不是「输赢」）
 * 色条走普通流（不是 border-top / 绝对定位）：父级 overflow-hidden 裁圆角，
 * 不额外压 padding，也不会和 1px 描边抢同一像素。
 */
export interface MatchBoardProps {
  /** A 方文案（2v2 时是「老周、阿伟」这种顿号串） */
  sideAName: string
  sideBName: string
  /** 本场局分（赢的局数） */
  scoreA: number
  scoreB: number
  /** 已结算逐局赢方，按局号升序；用于局分点条着色 */
  winnerSides: Side[]
  /** 顶部规则行：`2v2 · 第 3 局 · 静态让尾 …` */
  ruleText: string
  /** 右下元信息：`本场净胜 A 3 张 · 余球折算 0.5` */
  metaText: string
}

/** 局分点条上限：抢 5 局最多 9 局；不足 5 格时也铺满 5 格，避免条子忽长忽短 */
const MIN_SLOTS = 5
const MAX_SLOTS = 9

export function MatchBoard({sideAName, sideBName, scoreA, scoreB, winnerSides, ruleText, metaText}: MatchBoardProps) {
  const slotCount = Math.min(MAX_SLOTS, Math.max(MIN_SLOTS, winnerSides.length))
  const slots = Array.from({length: slotCount}, (_, index) => winnerSides[index] ?? null)

  return (
    <Card className="p-[16px] rounded-[20px]">
      {/* 规则行：装饰性英文（1v1 / 2v2）+ 中文，9px 弱化，不参与读数 */}
      <p className="num text-[9px] leading-[12px] text-t4 tracking-[1.3px]">{ruleText}</p>

      <div className="flex items-stretch gap-[8px] mt-[12px]">
        <TeamBlock side="a" name={sideAName} score={scoreA} />
        <div className="flex items-center justify-center shrink-0 w-[12px]">
          <p className="num text-[24px] leading-none text-t3">:</p>
        </div>
        <TeamBlock side="b" name={sideBName} score={scoreB} />
      </div>

      <div className="flex items-center justify-between gap-[10px] mt-[14px]">
        {/* 局分点条：每局一格，赢方着色；未打的格子压到最暗一级 */}
        <div className="flex items-center gap-[4px] w-[130px] shrink-0">
          {slots.map((side, index) => (
            <div
              key={`slot-${index}`}
              className={cx('flex-1 h-[6px] rounded-[2px]', side ? SIDE_BG[side] : 'bg-raised2')}
            />
          ))}
        </div>
        <p className="text-[10px] leading-[1.4] text-t4 text-right flex-1 min-w-[0px]">{metaText}</p>
      </div>
    </Card>
  )
}

interface TeamBlockProps {
  side: Side
  name: string
  score: number
}

/** 单侧队伍区块：底色 + 顶部色条 + 圆点 + 队名 11 + 局分 48 Black */
function TeamBlock({side, name, score}: TeamBlockProps) {
  return (
    <div
      className={cx(
        'flex-1 min-w-[0px] overflow-hidden rounded-[14px] flex flex-col items-center',
        SIDE_BG_SOFT[side]
      )}>
      {/* ②-a 顶部 3px 队伍色条（普通流，圆角由父级 overflow-hidden 裁） */}
      <div className={cx('h-[3px] w-full', SIDE_BG[side])} />

      <div className="flex flex-col items-center px-[12px] pt-[10px] pb-[12px] w-full">
        <div className="flex items-center gap-[6px] max-w-full">
          {/* ②-b 队名前 10px 圆点 */}
          <div className={cx('w-[10px] h-[10px] rounded-full shrink-0', SIDE_BG[side])} />
          <p className="text-[11px] font-bold leading-[1.2] text-t2 truncate">{name}</p>
        </div>
        {/* ③ 局分 48 Black，用队伍色；key 取分数，只有值变化时才重挂、重放 .an-num */}
        <p
          key={`${side}-${score}`}
          className={cx('num-tight an-num text-[48px] leading-[48px] font-black mt-[6px] tracking-[-2px]', SIDE_TEXT[side])}>
          {score}
        </p>
      </div>
    </div>
  )
}
