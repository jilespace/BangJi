import {useCallback, useState} from 'react'
import Taro from '@tarojs/taro'
import {Canvas, Image} from '@tarojs/components'

import {ChipPile, expandComposition, type ChipCompositionItem} from '@/components/chip'
import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {FullPanel} from '@/components/ui/Sheet'
import {SectionTitle} from '@/components/ui/Typography'
import {cx} from '@/utils/cx'
import {formatDate, formatDuration, formatScore, formatThousands, scoreTextClass} from '@/utils/format'
import type {Room} from '@/db/types'

export interface RankedMember {
  openid: string
  nickname: string
  avatar: string
  total_score: number
  win_rounds: number
  lose_rounds: number
  bet_count: number
}

export interface TeaStats {
  enabled: boolean
  ownerName: string
  ownerAvatar: string
  teaTotal: number
  collectedRounds: number
  totalRounds: number
  potFlow: number
}

/** 本局结算数据（S6「本局结算」形态）；不传时面板退化为「最终战绩」形态 */
export interface RoundSettlement {
  roundNo: number
  /** 结算前的注池快照 —— 结算后 room 已经进入下一局，注池会被清零 */
  pot: number
  winner: {openid: string; nickname: string; avatar: string; net: number; tea: number}
  teaOwnerName: string
  teaEnabled: boolean
  /** 本局下注按面额聚合（来自 getRoundBets 的真实数据，不是固定图案） */
  composition: ChipCompositionItem[]
}

interface FinalSettlementProps {
  visible: boolean
  room: Room | null
  members: RankedMember[]
  teaStats?: TeaStats | null
  onClose: () => void
  onHome: () => void
  /** 有值 → 本局结算（确认 · 开下一局 / 修正本局）；无值 → 最终战绩（返回首页 / 保存图片） */
  round?: RoundSettlement | null
  /** 房主才显示「修正本局」（改赢家走 S16 同一条 change_winner 路径） */
  isOwner?: boolean
  onFix?: () => void
}

/** 导出海报是位图，canvas 2d 拿不到 CSS 变量，色值只能落在这一处（与 _tokens.scss 同值） */
const POSTER = {
  bg: '#07080B',
  surface: '#101319',
  text: '#F2F5F9',
  win: '#FF5C5C',
  loss: '#34D399',
  mute: '#5B6473',
  brand: '#C8F751'
}

function pad2(value: number): string {
  return String(Math.max(0, Math.trunc(value))).padStart(2, '0')
}

/** 赢家头像（52 r14）：加载失败退回线性图标，避免破图出现在结算面板正中间 */
function WinnerAvatar({src}: {src: string}) {
  const [failed, setFailed] = useState(false)
  const show = !!src && !failed

  return (
    <div className="flex items-center justify-center shrink-0 w-[52px] h-[52px] rounded-[14px] overflow-hidden bg-raised2">
      {show ? (
        <Image src={src} mode="aspectFill" className="w-full h-full" onError={() => setFailed(true)} />
      ) : (
        <Icon name="user" size={20} className="text-t4" />
      )}
    </div>
  )
}

/**
 * S6 · 结算面板（全屏 + 筹码堆）
 * ---------------------------------------------------------------------------
 * 两种形态共用一套骨架，差别只在数据源与底部动作：
 *   本局结算 —— 赢家区 + 筹码堆（本局注池构成）+ 排名 + 感谢金 + 「确认 · 开下一局」
 *   最终战绩 —— 大赢家 + 排名 + 感谢金汇总 + 「返回首页 / 保存图片」（房间归档与历史回放用）
 * 筹码堆必须按 bets 聚合出的真实面额渲染（03-pages §S6 坑），所以构成由调用方算好传进来。
 */
export function FinalSettlement({
  visible,
  room,
  members,
  teaStats,
  onClose,
  onHome,
  round = null,
  isOwner = false,
  onFix
}: FinalSettlementProps) {
  const ranked = [...members].sort((a, b) => b.total_score - a.total_score)
  const champion = ranked[0]
  const pile = round ? expandComposition(round.composition) : null

  const winnerAvatar = round ? round.winner.avatar : champion?.avatar ?? ''
  const winnerName = round ? round.winner.nickname : champion?.nickname ?? '还没有人上榜'
  const winnerNet = round ? round.winner.net : champion?.total_score ?? 0
  const winnerNote = round
    ? `净赢 · 已扣感谢金 ${formatThousands(round.winner.tea)}`
    : champion
      ? `累计净额 · 赢 ${champion.win_rounds} 局`
      : '打一局之后这里会显示赢家'

  const teaRow = round
    ? {
        label:
          round.winner.tea > 0
            ? `感谢金 · 已扣给 ${round.teaOwnerName || '房主'}`
            : round.teaEnabled
              ? '感谢金 · 本局免收'
              : '感谢金 · 本局未开启',
        amount: round.winner.tea
      }
    : teaStats?.enabled
      ? {
          label: `感谢金 · 归 ${teaStats.ownerName} · ${teaStats.collectedRounds}/${teaStats.totalRounds} 局`,
          amount: teaStats.teaTotal
        }
      : null

  const metaLine = [
    room?.name || '',
    `第 ${Math.max(1, (room?.round_no ?? 1) - 1)} 局`,
    `${members.length} 人`,
    room?.created_at ? formatDate(room.created_at) : '',
    room?.archived_at && room.created_at ? formatDuration(room.created_at, room.archived_at) : ''
  ]
    .filter(Boolean)
    .join(' · ')

  // 战绩海报：把面板上的名次压成一张图，用户自己存相册（与面板同一套深色语义）
  const handleSave = useCallback(async () => {
    if (Taro.getEnv() !== Taro.ENV_TYPE.WEAPP) {
      Taro.showToast({title: '请在微信小程序中保存', icon: 'none'})
      return
    }
    try {
      const query = Taro.createSelectorQuery()
      query
        .select('#settle-canvas')
        .fields({node: true, size: true})
        .exec((res) => {
          const item = res?.[0]
          if (!item?.node) {
            Taro.showToast({title: '保存失败', icon: 'none'})
            return
          }
          const canvas = item.node
          const ctx = canvas.getContext('2d')
          const dpr = Taro.getSystemInfoSync().pixelRatio || 2
          const w = 320
          const h = 120 + ranked.length * 44 + 80
          canvas.width = w * dpr
          canvas.height = h * dpr
          ctx.scale(dpr, dpr)
          ctx.fillStyle = POSTER.bg
          ctx.fillRect(0, 0, w, h)
          ctx.fillStyle = POSTER.surface
          ctx.fillRect(0, 0, w, 64)
          ctx.fillStyle = POSTER.brand
          ctx.font = 'bold 20px sans-serif'
          ctx.fillText('帮记 · 战绩', 16, 30)
          ctx.fillStyle = POSTER.mute
          ctx.font = '13px sans-serif'
          ctx.fillText(room?.name || '', 16, 52)

          let y = 84
          ranked.forEach((member, index) => {
            ctx.fillStyle = POSTER.mute
            ctx.font = 'bold 13px sans-serif'
            ctx.fillText(pad2(index + 1), 16, y)
            ctx.fillStyle = POSTER.text
            ctx.font = '15px sans-serif'
            ctx.fillText(member.nickname.slice(0, 8), 44, y)
            ctx.fillStyle =
              member.total_score > 0 ? POSTER.win : member.total_score < 0 ? POSTER.loss : POSTER.mute
            ctx.font = 'bold 16px sans-serif'
            ctx.fillText(formatScore(member.total_score), w - 80, y)
            y += 44
          })

          ctx.fillStyle = POSTER.mute
          ctx.font = '12px sans-serif'
          ctx.fillText('本工具仅用于线下娱乐记分，与任何真实货币无关', 16, h - 24)

          Taro.canvasToTempFilePath({
            canvas,
            success: (result) => {
              Taro.saveImageToPhotosAlbum({
                filePath: result.tempFilePath,
                success: () => Taro.showToast({title: '已保存到相册', icon: 'success'}),
                fail: () => Taro.showToast({title: '保存失败', icon: 'none'})
              })
            },
            fail: () => Taro.showToast({title: '生成图片失败', icon: 'none'})
          })
        })
    } catch {
      Taro.showToast({title: '保存失败', icon: 'none'})
    }
  }, [ranked, room])

  if (!visible) return null

  return (
    <FullPanel visible={visible}>
      <Canvas
        id="settle-canvas"
        type="2d"
        className="absolute"
        style={{left: '-9999px', top: 0, width: '320px', height: '600px'}}
      />
      <Screen
        footer={
          round ? (
            <div className="footbar">
              <AppButton variant="primary" onClick={onClose}>
                确认 · 开下一局
              </AppButton>
              {isOwner && onFix ? (
                <AppButton variant="ghost" size="sm" onClick={onFix}>
                  修正本局（房主）
                </AppButton>
              ) : null}
            </div>
          ) : (
            <div className="footbar">
              <div className="footbar__row">
                <div className="flex-1">
                  <AppButton variant="secondary" onClick={onHome}>
                    返回首页
                  </AppButton>
                </div>
                <div className="flex-1">
                  <AppButton variant="primary" onClick={handleSave}>
                    保存图片
                  </AppButton>
                </div>
              </div>
            </div>
          )
        }>
        <div className="flex flex-col gap-[16px] pb-[16px]">
          {/* 1 · 面板头部 */}
          <div className="flex items-start justify-between gap-[10px] pt-[4px]">
            <div className="flex flex-col gap-[6px] min-w-0">
              <p className="sec__label">
                {round ? `SETTLEMENT · 第 ${pad2(round.roundNo)} 局` : 'SETTLEMENT · 已归档'}
              </p>
              <p className="text-[24px] font-black text-t1 leading-[1.2]">{round ? '本局结算' : '最终战绩'}</p>
              {round ? null : <p className="text-[10px] text-t4 leading-[1.4] ellipsis">{metaLine}</p>}
            </div>
            <Pressable className="icon-btn icon-btn--raised" hover="none" onClick={onClose}>
              <Icon name="close" size={16} />
            </Pressable>
          </div>

          {/* 2 · 赢家区（设计稿里只有筹码堆是卡，赢家区直接坐在画布上） */}
          <div className="flex items-center gap-[12px] py-[2px]">
            <WinnerAvatar src={winnerAvatar} />
            <div className="flex flex-col flex-1 gap-[4px] min-w-0">
              <p className="sec__label">{round ? 'WINNER · 本局赢家' : 'WINNER · 大赢家'}</p>
              <p className="text-[20px] font-bold text-t1 leading-[1.2] ellipsis">{winnerName}</p>
              <p className="text-[10px] text-t4 leading-[1.4] ellipsis">{winnerNote}</p>
            </div>
            <p className={cx('num text-[34px] font-bold leading-none shrink-0', scoreTextClass(winnerNet))}>
              {formatScore(winnerNet)}
            </p>
          </div>

          {/* 3 · 筹码堆卡（只有本局结算有注池构成） */}
          {round && pile ? (
            <Card className="p-[18px]">
              <div className="flex items-center gap-[8px]">
                <p className="sec__label">CHIP STACK · 本局注池</p>
                <p className="text-[9px] text-t5 leading-none">{pile.total} 枚</p>
              </div>
              <div className="flex items-center justify-between gap-[8px] mt-[12px]">
                <ChipPile chips={pile.chips} className="-ml-[8px]" />
                <div className="flex flex-col items-end flex-1 gap-[5px] min-w-0">
                  <p className="sec__label text-right leading-[1.4]">POT TOTAL · 注池合计</p>
                  <p className="num text-[32px] font-bold leading-none text-gold">{formatThousands(round.pot)}</p>
                  <p className="text-[10px] text-t5 leading-none">
                    {round.composition.filter((item) => item.count > 0).length} 种面额
                  </p>
                </div>
              </div>
              {pile.overflow > 0 ? (
                <p className="text-[10px] text-t5 leading-[1.6] mt-[8px]">还有 +{pile.overflow} 枚未展开</p>
              ) : null}
            </Card>
          ) : null}

          {/* 4 · 排名区 */}
          <section className="flex flex-col gap-[4px]">
            <SectionTitle label="RANK · 累计净额" aside={`${ranked.length} 人`} />
            <div className="flex flex-col">
              {ranked.length === 0 ? (
                <p className="text-[11px] text-t5 leading-[1.6] py-[8px]">还没有人上榜，打完一局就有名次了</p>
              ) : (
                ranked.map((member, index) => (
                  <div key={member.openid} className="flex items-center gap-[10px] h-[40px]">
                    <p className="num w-[20px] text-[11px] text-t5 leading-none">{pad2(index + 1)}</p>
                    <p className="flex-1 min-w-0 text-[13px] text-t1 leading-none ellipsis">{member.nickname}</p>
                    <p
                      className={cx(
                        'num text-[16px] font-bold leading-none shrink-0',
                        scoreTextClass(member.total_score)
                      )}>
                      {formatScore(member.total_score)}
                    </p>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* 5 · 感谢金行（46，单行不铺卡内卡片，避免卡片里再套三层） */}
          {teaRow ? (
            <Card variant="inset" className="flex items-center justify-between gap-[10px] h-[46px] px-[14px] py-0">
              <div className="flex items-center gap-[6px] min-w-0">
                <Icon name="percent" size={14} className="text-gold" />
                <p className="text-[11px] text-t2 leading-none ellipsis">{teaRow.label}</p>
              </div>
              <p className="num text-[15px] font-bold leading-none text-gold shrink-0">
                {teaRow.amount > 0 ? `+${formatThousands(teaRow.amount)}` : '0'}
              </p>
            </Card>
          ) : null}
        </div>

        {/* 6 · 弹性留白：内容不满一屏时把动作压到底部 */}
        <div className="spacer" />
      </Screen>
    </FullPanel>
  )
}
