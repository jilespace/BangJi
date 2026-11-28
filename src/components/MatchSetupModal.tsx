import {useEffect, useState} from 'react'
import Taro from '@tarojs/taro'

import {AppButton} from '@/components/ui/AppButton'
import {Field, Segmented} from '@/components/ui/Form'
import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {SectionTitle} from '@/components/ui/Typography'
import {cx} from '@/utils/cx'

/**
 * 换阵 / 选择对阵（Sheet）
 * ---------------------------------------------------------------------------
 * 只重做视觉与结构：props、回调签名、校验规则、onConfirm 的数据形状全部保持原样。
 * 队伍色沿用 S8 的三层信号（A = win 红 / B = teamB 蓝），
 * 保证用户在这个弹层里选的人，回到对阵卡上是同一套颜色。
 */
interface MemberOption {
  openid: string
  nickname: string
}

interface MatchSetupData {
  mode: '1v1' | '2v2'
  sideA: string[]
  sideB: string[]
  staticHandicap: string
  staticValue: number
  breaker: string
}

interface Props {
  visible: boolean
  options: MemberOption[]
  onClose: () => void
  onConfirm: (data: MatchSetupData) => void
}

type Side = 'a' | 'b'

const MODE_OPTIONS: Array<{value: '1v1' | '2v2'; label: string}> = [
  {value: '1v1', label: '1 对 1'},
  {value: '2v2', label: '2 对 2'}
]

const GIVER_OPTIONS: Array<{value: Side; label: string}> = [
  {value: 'a', label: 'A 让 B'},
  {value: 'b', label: 'B 让 A'}
]

const BREAKER_OPTIONS: Array<{value: Side; label: string}> = [
  {value: 'a', label: 'A 方'},
  {value: 'b', label: 'B 方'}
]

export function MatchSetupModal({visible, options, onClose, onConfirm}: Props) {
  const [mode, setMode] = useState<'1v1' | '2v2'>('1v1')
  const [sideA, setSideA] = useState<string[]>([])
  const [sideB, setSideB] = useState<string[]>([])
  const [handicapValue, setHandicapValue] = useState('')
  const [handicapGiver, setHandicapGiver] = useState<Side>('a')
  const [breaker, setBreaker] = useState<Side>('a')

  useEffect(() => {
    if (visible) {
      setMode('1v1')
      setSideA([])
      setSideB([])
      setHandicapValue('')
      setHandicapGiver('a')
      setBreaker('a')
    }
  }, [visible])

  if (!visible) return null

  const limit = mode === '1v1' ? 1 : 2

  const assign = (openid: string, side: Side) => {
    if (side === 'a') {
      if (sideA.includes(openid)) return
      if (sideA.length >= limit) {
        Taro.showToast({title: `A方最多 ${limit} 人`, icon: 'none'})
        return
      }
      setSideA((prev) => [...prev, openid])
      setSideB((prev) => prev.filter((id) => id !== openid))
    } else {
      if (sideB.includes(openid)) return
      if (sideB.length >= limit) {
        Taro.showToast({title: `B方最多 ${limit} 人`, icon: 'none'})
        return
      }
      setSideB((prev) => [...prev, openid])
      setSideA((prev) => prev.filter((id) => id !== openid))
    }
  }

  const remove = (openid: string, side: Side) => {
    if (side === 'a') setSideA((prev) => prev.filter((id) => id !== openid))
    else setSideB((prev) => prev.filter((id) => id !== openid))
  }

  const nameOf = (openid: string) => options.find((o) => o.openid === openid)?.nickname || '玩家'

  const pool = options.filter((o) => !sideA.includes(o.openid) && !sideB.includes(o.openid))

  const handleConfirm = () => {
    if (sideA.length !== limit || sideB.length !== limit) {
      Taro.showToast({title: `每方需 ${limit} 人`, icon: 'none'})
      return
    }
    let staticValue = 0
    if (handicapValue.trim()) {
      staticValue = parseInt(handicapValue, 10)
      if (isNaN(staticValue) || staticValue < 0 || staticValue > 10) {
        Taro.showToast({title: '让球尾数范围 0-10', icon: 'none'})
        return
      }
    }
    const giverLabel = handicapGiver === 'a' ? 'A方' : 'B方'
    const recvLabel = handicapGiver === 'a' ? 'B方' : 'A方'
    const staticHandicap = staticValue > 0 ? `${giverLabel}让${recvLabel} ${staticValue} 尾` : ''
    const breakerOpenid = breaker === 'a' ? sideA[0] : sideB[0]
    onConfirm({mode, sideA, sideB, staticHandicap, staticValue, breaker: breakerOpenid})
  }

  return (
    <Sheet
      visible={visible}
      title="选择对阵"
      subtitle="选好双方阵容后开始新的一场"
      onClose={onClose}
      footer={
        <AppButton variant="primary" onClick={handleConfirm}>
          开始对局
        </AppButton>
      }>
      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="MODE · 对局模式" />
        <Segmented<'1v1' | '2v2'>
          options={MODE_OPTIONS}
          value={mode}
          onChange={(next) => {
            setMode(next)
            // 切换模式后人数上限变了，先清空阵容避免出现 2v2 残局
            setSideA([])
            setSideB([])
          }}
        />
      </section>

      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="SIDES · 双方阵容" aside={`每方 ${limit} 人`} />
        <div className="flex gap-[10px]">
          <SideColumn
            side="a"
            label="A 方"
            limit={limit}
            members={sideA.map((id) => ({id, name: nameOf(id)}))}
            onRemove={remove}
          />
          <SideColumn
            side="b"
            label="B 方"
            limit={limit}
            members={sideB.map((id) => ({id, name: nameOf(id)}))}
            onRemove={remove}
          />
        </div>
      </section>

      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="PLAYERS · 待分配" aside={`${pool.length} 人`} />
        {pool.length === 0 ? (
          <p className="text-[11px] leading-[1.4] text-t5">所有成员已分配</p>
        ) : (
          <div className="flex flex-col">
            {pool.map((option) => (
              <div key={option.openid} className="flex items-center justify-between gap-[10px] h-[48px]">
                <p className="text-[13px] leading-none text-t1 truncate">{option.nickname}</p>
                <div className="flex items-center gap-[6px] shrink-0">
                  <Pressable
                    className="w-[46px] h-[40px] rounded-[10px] border border-win-line bg-win-soft flex items-center justify-center"
                    hover="press"
                    onClick={() => assign(option.openid, 'a')}>
                    <p className="text-[11px] leading-none font-bold text-win">A</p>
                  </Pressable>
                  <Pressable
                    className="w-[46px] h-[40px] rounded-[10px] border border-teamB-line bg-teamB-soft flex items-center justify-center"
                    hover="press"
                    onClick={() => assign(option.openid, 'b')}>
                    <p className="text-[11px] leading-none font-bold text-teamB">B</p>
                  </Pressable>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="HANDICAP · 静态让球（选填）" />
        <div className="flex items-center gap-[10px]">
          <Segmented<Side> options={GIVER_OPTIONS} value={handicapGiver} onChange={setHandicapGiver} className="flex-1 min-w-[0px]" />
          <Field
            className="w-[92px] h-[44px] shrink-0"
            value={handicapValue}
            onChange={setHandicapValue}
            placeholder="0-10"
            type="number"
            maxLength={2}
          />
        </div>
      </section>

      <section className="flex flex-col gap-[8px]">
        <SectionTitle label="BREAK · 开球方" />
        <Segmented<Side> options={BREAKER_OPTIONS} value={breaker} onChange={setBreaker} />
      </section>
    </Sheet>
  )
}

interface SideColumnProps {
  side: Side
  label: string
  limit: number
  members: Array<{id: string; name: string}>
  onRemove: (id: string, side: Side) => void
}

/** 单侧阵容列：底色 + 顶部 3px 队伍色条 + 圆点，与 S8 对阵卡同一套信号 */
function SideColumn({side, label, limit, members, onRemove}: SideColumnProps) {
  const bar = side === 'a' ? 'bg-win' : 'bg-teamB'
  const soft = side === 'a' ? 'bg-win-soft' : 'bg-teamB-soft'
  const line = side === 'a' ? 'border-win-line' : 'border-teamB-line'
  const text = side === 'a' ? 'text-win' : 'text-teamB'

  return (
    <div className={cx('flex-1 min-w-[0px] overflow-hidden rounded-[14px] border flex flex-col', soft, line)}>
      <div className={cx('h-[3px] w-full', bar)} />
      <div className="flex flex-col gap-[6px] p-[10px]">
        <div className="flex items-center gap-[6px]">
          <div className={cx('w-[10px] h-[10px] rounded-full shrink-0', bar)} />
          <p className={cx('text-[11px] leading-none font-bold', text)}>{label}</p>
          <p className="num text-[10px] leading-none text-t4 ml-auto">
            {members.length}/{limit}
          </p>
        </div>

        {members.length === 0 ? (
          <p className="text-[10px] leading-[1.4] text-t5">从下方点 A / B 分配</p>
        ) : (
          members.map((member) => (
            <div key={member.id} className="flex items-center justify-between gap-[6px] h-[30px] px-[8px] rounded-[8px] bg-surface">
              <p className="text-[12px] leading-none text-t1 truncate">{member.name}</p>
              <Pressable
                className="w-[22px] h-[22px] flex items-center justify-center shrink-0"
                hover="none"
                stop
                onClick={() => onRemove(member.id, side)}>
                <Icon name="close" size={14} className="text-t5" />
              </Pressable>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
