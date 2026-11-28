import {SectionTitle} from '@/components/ui/Typography'
import {cx} from '@/utils/cx'

import {SIDE_BG, SIDE_LABEL, SIDE_SHORT, SIDE_TEXT, formatCardValue, type Side} from './hud'

/**
 * 逐局列表 + 张牌区（S8 第 4、5 块）
 * ---------------------------------------------------------------------------
 * 逐局行高 36：左「第 5 局 · A 方胜 · 余球 2」11 / 右「A +2 张」12 Bold（红/蓝按赢方）。
 * 张牌行高 38：A/B 各一行，右侧是本场累计张数。
 * 逐局只画最近 5 局：一屏内保证「对阵卡 + 逐局 + 张牌 + 底部操作」不打架，
 * 完整流水仍在「更多 · 逐局流水」里回放，信息不丢。
 */
const RECENT_LIMIT = 5

export interface GameRecord {
  no: number
  side: Side
  surplus: number
  cards: number
}

export interface TeamCardRecord {
  side: Side
  name: string
  cards: number
}

export function GamesSection({games, surplusEnabled}: {games: GameRecord[]; surplusEnabled: boolean}) {
  const shown = games.slice(-RECENT_LIMIT).reverse()
  const truncated = games.length > shown.length

  return (
    <section className="flex flex-col">
      <SectionTitle
        label="GAMES · 本场逐局"
        aside={truncated ? `最近 ${shown.length} / 共 ${games.length} 局` : `共 ${games.length} 局`}
        className="mb-[6px]"
      />
      {shown.length === 0 ? (
        <p className="text-[11px] leading-[36px] text-t5">本场还没有结束的局</p>
      ) : (
        <div className="flex flex-col">
          {shown.map((game) => (
            <div key={game.no} className="flex items-center justify-between gap-[10px] h-[36px]">
              <p className="text-[11px] leading-none text-t2 truncate">
                第 {game.no} 局 · {SIDE_LABEL[game.side]}胜
                {surplusEnabled ? ` · 余球 ${game.surplus}` : ''}
              </p>
              <p className={cx('num text-[12px] leading-none font-bold shrink-0', SIDE_TEXT[game.side])}>
                {SIDE_SHORT[game.side]} +{formatCardValue(game.cards)} 张
              </p>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

export function CardsSection({teams}: {teams: TeamCardRecord[]}) {
  return (
    <section className="flex flex-col">
      <SectionTitle label="CARDS · 本场张牌" aside="按赢方累计" className="mb-[6px]" />
      {teams.map((team) => (
        <div key={team.side} className="flex items-center gap-[10px] h-[38px]">
          {/* 与对阵卡同一条队伍色圆点，保证「这是哪一队」不靠读字 */}
          <div className={cx('w-[10px] h-[10px] rounded-full shrink-0', SIDE_BG[team.side])} />
          <p className={cx('text-[11px] leading-none font-bold shrink-0', SIDE_TEXT[team.side])}>{SIDE_LABEL[team.side]}</p>
          <p className="text-[10px] leading-none text-t4 flex-1 min-w-[0px] truncate">{team.name}</p>
          <p className={cx('num text-[14px] leading-none font-bold shrink-0', SIDE_TEXT[team.side])}>
            {formatCardValue(team.cards)} 张
          </p>
        </div>
      ))}
    </section>
  )
}
