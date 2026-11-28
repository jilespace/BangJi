// 感谢金（茶位费）配置：S20 表单本体 + 校验/摘要工具
// ---------------------------------------------------------------------------
// 为什么把表单抽成一个 Sheet 而不是保留原来的「折叠卡」：
// S7 创建房间是「本地草稿 → 建房时一次性提交」，房间内 S20 是「改规则 → 立即 update_tea_rule」，
// 两边视觉与校验完全一致，只有保存动作不同，因此表单收口为 TeaSettingsSheet，
// 由两处各自传入 onSave，避免同一套控件写两遍后样式漂移。
import {useCallback, useEffect, useRef, useState} from 'react'
import Taro from '@tarojs/taro'

import type {TeaConfig} from '@/db/api'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {Segmented, Stepper, SwitchRow, type SegmentedOption} from '@/components/ui/Form'
import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {Note} from '@/components/ui/Typography'
import {cx} from '@/utils/cx'
import {formatThousands} from '@/utils/format'

/** 感谢金归属人：只需 openid + 昵称，头像不参与本弹层排版 */
export interface TeaMember {
  openid: string
  nickname: string
  avatar?: string
}

const MODE_OPTIONS: Array<SegmentedOption<'ratio' | 'fixed'>> = [
  {value: 'ratio', label: '按比例'},
  {value: 'fixed', label: '固定额'}
]

export const DEFAULT_TEA: TeaConfig = {
  enabled: false,
  mode: 'ratio',
  ratio: 10,
  fixed: 10,
  cap: 100,
  owner: ''
}

// 建房时还没有成员 openid：归属人留空，后端默认落房主
export function normalizeTeaForCreate(tea: TeaConfig): TeaConfig {
  if (!tea.enabled) return {...tea, owner: ''}
  return tea
}

// 校验配置合法性，返回错误信息或空串（保存前统一走这里，两个入口共用同一口径）
export function validateTea(tea: TeaConfig): string {
  if (!tea.enabled) return ''
  if (tea.mode === 'ratio' && (tea.ratio < 1 || tea.ratio > 20)) return '比例需在 1%-20% 之间'
  if (tea.mode === 'fixed' && (tea.fixed < 1 || tea.fixed > 200)) return '固定值需在 1-200 之间'
  if (tea.cap < 1 || tea.cap > 500) return '封顶需在 1-500 之间'
  return ''
}

// 供设置弹窗 / 房间内胶囊使用的摘要文案
export function teaSummary(tea: TeaConfig): string {
  if (!tea.enabled) return '未开启'
  if (tea.mode === 'ratio') return `按比例 ${tea.ratio}% · 封顶 ${tea.cap}`
  return `每局固定 ${tea.fixed}`
}

/** 判断草稿相对打开时的值有没有改动（用于关闭前二次确认） */
function isDirty(tea: TeaConfig, base: TeaConfig): boolean {
  return (
    tea.enabled !== base.enabled ||
    tea.mode !== base.mode ||
    tea.ratio !== base.ratio ||
    tea.fixed !== base.fixed ||
    tea.cap !== base.cap ||
    tea.owner !== base.owner
  )
}

export interface TeaSettingsSheetProps {
  visible: boolean
  initial: TeaConfig
  /** 房间内可选归属人；创建房间阶段为空数组（归属房主，不可选） */
  members?: TeaMember[]
  /**
   * 试算用的本局注池（分）。
   * 设计稿示例是 1,280；房间内传真实注池，创建房间阶段还没有注池，用 100 作示例值。
   */
  samplePot?: number
  /** 主按钮文案（房间内为「保存（下一局生效）」） */
  saveLabel?: string
  /** 副标题（房间内强调「下一局生效」，建房时对首局即生效） */
  subtitle?: string
  saving?: boolean
  onClose: () => void
  onSave: (tea: TeaConfig) => void
}

/**
 * S20 感谢金设置（统一 Sheet 骨架）
 * 结构：开关行 → 分段（按比例/固定额）→ 比例（或固定额）步进行 → 封顶行 → 归属人行 → 试算条 → 主按钮
 * 关闭感谢金时下方整块置灰（`.is-disabled`），但仍保留布局，避免开关一按高度跳动。
 */
export function TeaSettingsSheet({
  visible,
  initial,
  members = [],
  samplePot = 100,
  saveLabel = '保存（下一局生效）',
  subtitle = '结算时从赢家净赢中扣取 · 规则从下一局生效',
  saving = false,
  onClose,
  onSave
}: TeaSettingsSheetProps) {
  const [tea, setTea] = useState<TeaConfig>(initial)
  const [pickingOwner, setPickingOwner] = useState(false)

  // 打开时从外部值重建草稿：关闭弹层不落库，避免残留上一次没保存的改动。
  // initial 是调用方每次渲染新建的对象（房间页 2.5s 轮询会重建），不能进依赖数组，
  // 否则用户正在拖步进器时会被父级重渲染重置，所以用 ref 取最新值、只依赖 visible。
  const initialRef = useRef(initial)
  initialRef.current = initial
  useEffect(() => {
    if (!visible) return
    setTea(initialRef.current)
    setPickingOwner(false)
  }, [visible])

  const update = useCallback((patch: Partial<TeaConfig>) => setTea((prev) => ({...prev, ...patch})), [])

  const ownerName = members.find((m) => m.openid === tea.owner)?.nickname || '房主'
  // 试算：比例模式取「注池 × 比例」并受封顶约束；固定额模式按固定值（固定额忽略封顶，D19 口径）
  const ratioAmount = Math.min(Math.floor((samplePot * tea.ratio) / 100), tea.cap)
  const teaAmount = tea.mode === 'ratio' ? ratioAmount : Math.min(tea.fixed, samplePot)

  const handleSave = useCallback(() => {
    const err = validateTea(tea)
    if (err) {
      Taro.showToast({title: err, icon: 'none'})
      return
    }
    onSave(tea)
  }, [tea, onSave])

  // 设计稿 03-pages §3：S20 允许点遮罩关闭，但「未保存需确认」，避免手滑丢掉刚调好的规则
  const handleClose = useCallback(() => {
    if (!isDirty(tea, initialRef.current)) {
      onClose()
      return
    }
    Taro.showModal({
      title: '放弃修改？',
      content: '感谢金设置还没保存，关闭后本次改动会丢失',
      confirmText: '放弃',
      cancelText: '继续编辑',
      success: (r) => {
        if (r.confirm) onClose()
      }
    })
  }, [tea, onClose])

  return (
    <Sheet
      visible={visible}
      title="感谢金设置"
      subtitle={subtitle}
      onClose={handleClose}
      footer={
        <AppButton variant="primary" className="h-[50px]" loading={saving} onClick={handleSave}>
          {saveLabel}
        </AppButton>
      }>
      <SwitchRow
        title="开启感谢金"
        desc={tea.enabled ? teaSummary(tea) : '未开启时结算不抽感谢金'}
        checked={tea.enabled}
        onChange={(enabled) => update({enabled})}
      />

      <div className={cx('flex flex-col gap-[14px]', !tea.enabled && 'is-disabled')}>
        <Segmented options={MODE_OPTIONS} value={tea.mode} onChange={(mode) => update({mode})} />

        {tea.mode === 'ratio' ? (
          <div className="flex items-center justify-between gap-[12px] h-[52px]">
            <p className="text-[12px] text-t2 leading-none">抽取比例</p>
            <Stepper value={tea.ratio} min={1} max={20} suffix="%" onChange={(ratio) => update({ratio})} />
          </div>
        ) : (
          <div className="flex items-center justify-between gap-[12px] h-[52px]">
            <p className="text-[12px] text-t2 leading-none">每局固定</p>
            <Stepper value={tea.fixed} min={1} max={200} onChange={(fixed) => update({fixed})} />
          </div>
        )}

        {tea.mode === 'ratio' ? (
          <div className="flex items-center justify-between gap-[12px] h-[44px]">
            <p className="text-[12px] text-t2 leading-none">单局封顶</p>
            <Stepper value={tea.cap} min={1} max={500} onChange={(cap) => update({cap})} />
          </div>
        ) : (
          <Note tone="t4">固定额模式不设封顶，直接按金额收取</Note>
        )}

        {members.length > 0 ? (
          <div className="flex flex-col gap-[6px]">
            <Pressable
              className="flex items-center justify-between gap-[12px] h-[44px]"
              hover="none"
              onClick={() => setPickingOwner((prev) => !prev)}>
              <p className="text-[12px] text-t2 leading-none">归属人</p>
              <div className="flex items-center gap-[6px]">
                <p className="text-[13px] font-bold text-gold leading-none">{ownerName}</p>
                <Icon name="chevron-right" size={14} className="text-t5" />
              </div>
            </Pressable>
            {pickingOwner ? (
              <div className="flex flex-col gap-[4px]">
                {members.map((member) => {
                  const active = tea.owner === member.openid
                  return (
                    <Pressable
                      key={member.openid}
                      className={cx(
                        'flex items-center justify-between h-[40px] px-[10px] rounded-[10px] bg-surface2 border',
                        active ? 'border-gold-line' : 'border-line-weak'
                      )}
                      hover="none"
                      onClick={() => {
                        update({owner: member.openid})
                        setPickingOwner(false)
                      }}>
                      <p className={cx('text-[13px] leading-none', active ? 'text-gold font-bold' : 'text-t2')}>{member.nickname}</p>
                      {active ? <Icon name="check" size={14} className="text-gold" /> : null}
                    </Pressable>
                  )
                })}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-[12px] h-[44px]">
            <p className="text-[12px] text-t2 leading-none">归属人</p>
            <p className="text-[13px] font-bold text-gold leading-none">房主（自动）</p>
          </div>
        )}

        <Card variant="inset" className="flex flex-col gap-[6px]">
          <p className="text-[11px] text-t2 leading-none">按本局 {formatThousands(samplePot)} 试算</p>
          <div className="flex items-center gap-[6px]">
            <p className="text-[11px] text-t2 leading-none">抽</p>
            <p className="num text-[16px] font-bold text-gold leading-none">{formatThousands(teaAmount)}</p>
            <Icon name="arrow-right" size={14} className="text-t4" />
            <p className="text-[11px] text-t2 leading-none">归{ownerName}</p>
          </div>
        </Card>
      </div>
    </Sheet>
  )
}

