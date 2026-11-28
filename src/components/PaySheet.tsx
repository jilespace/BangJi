// S17 · 记一笔（sheet，03-pages §S17）
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import Taro from '@tarojs/taro'

import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {readInputValue} from '@/components/ui/Form'
import {Icon} from '@/components/ui/Icon'
import {Pill} from '@/components/ui/Labels'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {SectionTitle} from '@/components/ui/Typography'
import {MemberPicker, type MemberWithProfile} from '@/components/MemberPicker'
import {createTransfer} from '@/db/api'
import {requestKey} from '@/client/bangji'
import {cx} from '@/utils/cx'

export interface PayResult {
  /** 转账金额（分） */
  amount: number
  /** 茶饭抽成（分） */
  fee: number
  /** 收款方实际到账（分） */
  received: number
  payer: string
  payee: string
}

export interface PaySheetProps {
  visible: boolean
  roomId: string
  /** 当前操作人；付款人默认是 TA */
  currentOpenid: string
  /** 房间内可选成员（含自己） */
  members: MemberWithProfile[]
  /** 代记模式：付款人可切换；普通模式付款人锁定自己 */
  agentMode: boolean
  /** 茶饭抽成比例（0 = 未开启，不显示抽成条） */
  teaPct: number
  /** 单笔抽成上限（分） */
  teaCap: number
  /** 常用金额（分） */
  quickAmounts: number[]
  /** 预填收款人（点成员卡进来时 = 被点的成员）；'' 表示还没选 */
  defaultPayee: string
  onClose: () => void
  /** 记账成功：父级负责关闭弹层、刷新数据、飘字 */
  onPaid: (result: PayResult) => void
}

/**
 * 记一笔
 * ---------------------------------------------------------------------------
 * 结构照 03-pages §S17：付款/收款两栏 → 金额区（56 主色 + 「分」）→ 常用金额 5 pill
 * → 茶饭抽成条 → 确认按钮 → 脚注。
 *
 * 为什么金额用原生 input 而不是 Field：设计稿的金额是 56px 主色大字，
 * 输入框必须长成这个数字本身，点数字直接唤起数字键盘（小程序 input type=number），
 * 不再叠一个 48 高的输入框破坏视觉。
 */
export function PaySheet({
  visible,
  roomId,
  currentOpenid,
  members,
  agentMode,
  teaPct,
  teaCap,
  quickAmounts,
  defaultPayee,
  onClose,
  onPaid
}: PaySheetProps) {
  const [payer, setPayer] = useState('')
  const [payee, setPayee] = useState('')
  const [amountText, setAmountText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [picker, setPicker] = useState<'payer' | 'payee' | null>(null)
  // setState 到下一次渲染之间存在窗口，用 ref 兜住「连点两次确认」的重复提交
  const busyRef = useRef(false)
  const pending = useRef<{identity: string; key: string} | null>(null)

  // 每次打开都回到干净状态：付款人默认「我」，收款人用调用方预填值
  useEffect(() => {
    if (!visible) return
    setPayer(currentOpenid)
    setPayee(defaultPayee)
    setAmountText('')
    setSubmitting(false)
    setPicker(null)
    busyRef.current = false
  }, [visible, currentOpenid, defaultPayee])

  const nameOf = useCallback(
    (openid: string) => members.find((m) => m.openid === openid)?.nickname || '选择成员',
    [members]
  )

  /** 金额只收整数「分」：后端 create_transfer 也是 integer */
  const amount = useMemo(() => (/^\d+$/.test(amountText) ? Number(amountText) : 0), [amountText])
  const amountValid = amount >= 1 && amount <= 10000
  const amountError = amountText !== '' && !amountValid ? '金额范围 1-10000 分' : ''

  /** 抽成预览必须与后端 create_transfer 同一条公式：min(floor(amount*pct/100), cap) */
  const fee = useMemo(() => {
    if (teaPct <= 0 || amount <= 0) return 0
    return Math.min(Math.floor((amount * teaPct) / 100), teaCap)
  }, [amount, teaPct, teaCap])

  const samePerson = !!payer && payer === payee
  const canSubmit = amountValid && !!payer && !!payee && !samePerson && !submitting

  /** 选付款人时排除收款人，选收款人时排除付款人 —— 自己付给自己前端就拦住 */
  const payerOptions = useMemo(() => members.filter((m) => m.openid !== payee), [members, payee])
  const payeeOptions = useMemo(() => members.filter((m) => m.openid !== payer), [members, payer])

  const submit = useCallback(async () => {
    if (!canSubmit || busyRef.current) return
    busyRef.current = true
    setSubmitting(true)
    try {
      const identity = [roomId, payer, payee, amount].join(':')
      if (pending.current?.identity !== identity) pending.current = {identity, key: requestKey()}
      const res = await createTransfer(roomId, payer, payee, amount, pending.current.key)
      if (!res.ok) {
        Taro.showToast({title: res.error, icon: 'none'})
        return
      }
      pending.current = null
      onPaid({amount: res.data.amount, fee: res.data.fee, received: res.data.received, payer, payee})
    } catch {
      // 弱网/断网时 create_transfer 可能直接 reject：给一句人话，别让按钮一直转
      Taro.showToast({title: '网络异常，请重试', icon: 'none'})
    } finally {
      busyRef.current = false
      setSubmitting(false)
    }
  }, [amount, canSubmit, onPaid, payee, payer, roomId])

  return (
    <>
      <Sheet
        visible={visible}
        title="记一笔"
        onClose={onClose}
        footer={
          <>
            <AppButton variant="primary" loading={submitting} disabled={!canSubmit} onClick={submit}>
              确认记账
            </AppButton>
            <p className="sheet__foot-note">提交后 5 分钟内可撤销，撤回会留痕</p>
          </>
        }>
        {/* 付款 → 收款 */}
        <div className="flex items-center gap-[10px]">
          <PartyBox
            label="FROM · 付款"
            name={payer ? nameOf(payer) : '选择成员'}
            muted={!payer}
            locked={!agentMode}
            onClick={() => setPicker('payer')}
          />
          <Icon name="arrow-right" size={18} className="text-t3 shrink-0" />
          <PartyBox
            label="TO · 收款"
            name={payee ? nameOf(payee) : '选择成员'}
            muted={!payee}
            locked={false}
            onClick={() => setPicker('payee')}
          />
        </div>

        {/* 金额区（设计稿 2:1619）：表头与数字 gap 2，数字 56 主色 + 单位「分」紧贴其后。
            数字用 p 显示、上面盖一个透明 input —— 这样「120 分」能像 Metric 一样紧贴，
            同时点数字就能唤起数字键盘（用原生 input 的自动聚焦，不依赖 focus 属性）。 */}
        <div className="flex flex-col gap-[2px]">
          <SectionTitle label="AMOUNT · 金额" />
          <div className="relative">
            <div className="flex items-end gap-[8px]">
              <p className="num text-metric font-bold text-brand leading-[56px]">{amountText || '0'}</p>
              <p className="text-[14px] leading-none text-t4 shrink-0 pb-[12px]">分</p>
            </div>
            <input
              className="absolute inset-0 w-full h-full p-[0px] m-[0px] bg-transparent text-transparent caret-transparent outline-none"
              type="number"
              value={amountText}
              maxLength={5}
              onInput={(event) => {
                const raw = readInputValue(event as unknown as Parameters<typeof readInputValue>[0])
                // 只留数字并限 5 位（上限 10000）：小数在「分」这个单位下没有意义
                setAmountText(raw.replace(/\D/g, '').slice(0, 5))
              }}
            />
          </div>
          {amountError ? <p className="text-[10px] leading-[1.4] text-win mt-[4px]">{amountError}</p> : null}
          {samePerson ? <p className="text-[10px] leading-[1.4] text-win mt-[4px]">付款人与收款人不能相同</p> : null}
        </div>

        {/* 常用金额：点按覆盖金额（设计稿 2:1624，h40 r12，数字 14 Bold） */}
        <div className="flex items-stretch gap-[8px]">
          {quickAmounts.slice(0, 5).map((value) => {
            const active = amountText === String(value)
            return (
              <Pill
                key={value}
                active={active}
                className={cx('h-[40px] rounded-[12px] flex-1 px-[0px]', !active && 'bg-surface2')}
                onClick={() => setAmountText(String(value))}>
                <span className={cx('num text-[14px] font-bold leading-none', active ? 'text-brand-ink' : 'text-t1')}>
                  {value}
                </span>
              </Pill>
            )
          })}
        </div>

        {/* 茶饭抽成条：暖金底（设计稿 2:1635）；基金关闭（teaPct=0）时整条不出现 */}
        {teaPct > 0 ? (
          <Card variant="inset" className="p-[12px] bg-fund-bg border-gold-line">
            <div className="flex items-center justify-between gap-[10px]">
              <p className="text-[11px] leading-none text-gold/60">茶饭基金抽 {teaPct}% = {fee}</p>
              <p className="text-[11px] leading-none font-medium text-gold">实际到账 {Math.max(0, amount - fee)}</p>
            </div>
          </Card>
        ) : null}
      </Sheet>

      {/* 成员选择器必须渲染在 Sheet 之外：sheet 的动画 transform 会让 fixed 子元素失去视口定位 */}
      <MemberPicker
        visible={picker !== null}
        members={picker === 'payer' ? payerOptions : payeeOptions}
        selected={picker === 'payer' ? payer : payee}
        title={picker === 'payer' ? '选付款人' : '选收款人'}
        onClose={() => setPicker(null)}
        onSelect={(openid) => {
          if (picker === 'payer') setPayer(openid)
          else setPayee(openid)
          setPicker(null)
        }}
      />
    </>
  )
}

/** 付款 / 收款两栏（次级卡 pad12；锁定付款人时不可点） */
function PartyBox({
  label,
  name,
  muted,
  locked,
  onClick
}: {
  label: string
  name: string
  muted: boolean
  locked: boolean
  onClick: () => void
}) {
  const body = (
    <div className="flex flex-col gap-[4px] min-w-0">
      <p className="text-[8px] leading-none tracking-[1.3px] text-t4">{label}</p>
      <p className={cx('text-[14px] font-bold leading-[1.2] ellipsis', muted ? 'text-t4' : 'text-t1')}>{name}</p>
    </div>
  )

  if (locked) {
    return <div className="flex-1 min-w-0 card card--inset p-[12px]">{body}</div>
  }

  return (
    <Pressable className="flex-1 min-w-0 card card--inset p-[12px]" hover="press" onClick={onClick}>
      {body}
    </Pressable>
  )
}
