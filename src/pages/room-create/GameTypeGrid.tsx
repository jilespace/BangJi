// S7 · 玩法选择网格（2×2，卡约 170 宽 / pad14 / r16）
// ---------------------------------------------------------------------------
// 玩法瓦片必须整块使用（底色与「8」「账单折线」的负形都烘在 SVG 里），
// 因此这里只做定位（右上角 36×36），不拆开画。追分未开放：瓦片 dim + 文字 text-t5 + 「敬请期待」。
import {GameTile} from '@/components/ui/Icon'
import type {GameTileName} from '@/components/ui/iconNames'
import {Pressable} from '@/components/ui/Pressable'
import {cx} from '@/utils/cx'

export interface GameTypeItem {
  key: string
  label: string
  /** 规则副标（10px，一行放得下） */
  rule: string
  tile: GameTileName
  /** 未开放：整卡弱化、瓦片 dim、点按只提示不切换 */
  soon?: boolean
}

export const GAME_TYPES: GameTypeItem[] = [
  {key: 'zjh', label: '炸金花', rule: '比牌池 · 收注', tile: 'zjh'},
  {key: 'billiards8', label: '中式八球', rule: '2v2 · 让尾折算', tile: 'billiards8'},
  {key: 'cardbook', label: '打牌记账', rule: '茶饭基金 · 分账', tile: 'cardbook'},
  // 「敬请期待」并进副标而不是单独占一行：否则它那张卡比同排高一行，
  // 2×2 网格里四张卡高度就不一致了（设计稿是四张等高的 170×64）
  {key: 'chase', label: '追分', rule: '趋势记分 · 敬请期待', tile: 'chase', soon: true}
]

export interface GameTypeGridProps {
  value: string
  onChange: (item: GameTypeItem) => void
}

export function GameTypeGrid({value, onChange}: GameTypeGridProps) {
  return (
    <div className="grid grid-cols-2 gap-[10px]">
      {GAME_TYPES.map((item) => {
        const active = value === item.key && !item.soon
        return (
          <Pressable
            key={item.key}
            className={cx(
              'relative flex flex-col gap-[4px] min-h-[64px] p-[14px] pr-[54px] rounded-[16px] border',
              active ? 'bg-brand-softer border-brand' : item.soon ? 'bg-surface border-line-weak' : 'bg-surface border-line'
            )}
            hover="press"
            onClick={() => onChange(item)}>
            <p className={cx('text-[15px] font-bold leading-[1.2] ellipsis', item.soon ? 'text-t5' : 'text-t1')}>
              {item.label}
            </p>
            {/* 副标固定一行：卡片高度由「两行文字 + 内边距」决定，四张卡才能一样高 */}
            <p className={cx('text-[10px] leading-[1.4] ellipsis', item.soon ? 'text-t6' : 'text-t4')}>{item.rule}</p>
            <div className="absolute top-[12px] right-[14px]">
              <GameTile name={item.tile} dim={item.soon} />
            </div>
          </Pressable>
        )
      })}
    </div>
  )
}
