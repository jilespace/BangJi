import {cx} from '@/utils/cx'
import {Chip} from './Chip'
import {CHIP_SIZE, PILE_BOX, PILE_SLOTS, type ChipDenom} from './chipLayout'

export interface ChipPileProps {
  /** 要渲染的筹码（≤13 枚，面额由外到内） */
  chips: ChipDenom[]
  className?: string
}

/**
 * 结算筹码堆（S6）
 * ---------------------------------------------------------------------------
 * 13 枚一层压一层，**每一枚都带面额数字**（只给前排带数字会让用户以为后排是空白盘）。
 * 角度与错位全部来自 PILE_SLOTS 的静态数据，不在渲染时随机，避免每次重渲染闪动。
 */
export function ChipPile({chips, className}: ChipPileProps) {
  return (
    <div className={cx('relative shrink-0', className)} style={{width: `${PILE_BOX.width}px`, height: `${PILE_BOX.height}px`}}>
      {chips.slice(0, PILE_SLOTS.length).map((denom, index) => {
        const slot = PILE_SLOTS[index]
        return (
          <Chip
            key={`${denom}-${index}`}
            denom={denom}
            size={CHIP_SIZE.rail}
            className="absolute"
            style={{
              left: `${slot.cx - CHIP_SIZE.rail / 2}px`,
              top: `${slot.cy - CHIP_SIZE.rail / 2}px`,
              transform: `rotate(${slot.rot}deg)`,
              zIndex: index + 1
            }}
          />
        )
      })}
    </div>
  )
}
