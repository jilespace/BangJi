// @title 打牌记账
import {useCallback, useEffect, useMemo, useRef, useState} from 'react'
import Taro, {useDidShow, useShareAppMessage, useShareTimeline} from '@tarojs/taro'

import {Disclaimer} from '@/components/Disclaimer'
import {InviteModal} from '@/components/InviteModal'
import {MemberPicker, type MemberWithProfile} from '@/components/MemberPicker'
import {MoreMenu} from '@/components/MoreMenu'
import {PaySheet, type PayResult} from '@/components/PaySheet'
import {ProfileEditModal} from '@/components/ProfileEditModal'
import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {EmptyState} from '@/components/ui/EmptyState'
import {Icon} from '@/components/ui/Icon'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import {SectionTitle} from '@/components/ui/Typography'
import {useAuth} from '@/contexts/AuthContext'
import {
  archiveRoom,
  kickMember,
  leaveRoom,
  revokeTransfer,
  teaTransferOut,
  teaTreat,
  transferOwner,
  updateCardbookTeaRule
} from '@/db/api'
import type {RoomMember, TeaLog, Transfer} from '@/db/types'
import {errorMessage} from '@/client/bangji'
import {getLedgerLogs, getPersonalTransfers, profileMapOf} from '@/db/roomData'
import {useRoomView} from '@/hooks/useRoomView'
import {useProfileOnboard} from '@/hooks/useProfileOnboard'
import {cx} from '@/utils/cx'
import {formatRoomCode, formatThousands, formatTime} from '@/utils/format'

import {FinalPanel} from './FinalPanel'
import {FlowSheet} from './FlowSheet'
import {MemberCard} from './MemberCard'
import {TeaRuleSheet} from './TeaRuleSheet'
import {TeaSheet} from './TeaSheet'

/** 成员选择器的三种用途（转让房主 / 移出成员 / 茶饭转出） */
type PickerMode = 'transfer' | 'kick' | 'teaTarget' | null

/** 记账成功后在卡片上浮出的反馈，1.5s 后自动卸载 */
interface FloatAnim {
  key: number
  openid: string
  text: string
  /** 语义色 class（正=red、负=green、钱=gold） */
  toneClass: string
}

export default function CardbookPage() {
  const {user} = useAuth()
  const {showOnboard, setShowOnboard, triggerCheck, handleSkip} = useProfileOnboard()
  const roomId = useMemo(() => Taro.getCurrentInstance().router?.params?.id || '', [])
  const autoInvite = useMemo(() => Taro.getCurrentInstance().router?.params?.invite === '1', [])
  const myOpenid = user?.id || ''

  const {view, loading, loadError, refresh: loadAll} = useRoomView(roomId)
  const room = view?.room ?? null
  const members = useMemo(() => view?.members ?? [], [view])
  const transfers = useMemo(() => view?.transfers ?? [], [view])
  const profileMap = useMemo(() => profileMapOf(view?.profiles ?? []), [view])
  const [teaLogs, setTeaLogs] = useState<TeaLog[]>([])
  const [personalTransfers, setPersonalTransfers] = useState<Transfer[]>([])

  const [showInvite, setShowInvite] = useState(false)
  const [showMore, setShowMore] = useState(false)
  const [showPay, setShowPay] = useState(false)
  /** S17 预填收款人：点成员卡进来 = 被点的成员 */
  const [payDefaultPayee, setPayDefaultPayee] = useState('')
  const [showTeaSheet, setShowTeaSheet] = useState(false)
  const [showTeaRule, setShowTeaRule] = useState(false)
  const [showFlow, setShowFlow] = useState(false)
  const [flowTarget, setFlowTarget] = useState('')
  const [showFinal, setShowFinal] = useState(false)
  const [pickerMode, setPickerMode] = useState<PickerMode>(null)
  const [floats, setFloats] = useState<FloatAnim[]>([])
  const floatKey = useRef(0)
  /** 归档面板只自动弹一次：2.5s 轮询会把已关闭的面板又弹回来 */
  const finalShownRef = useRef(false)

  const activeMembers = useMemo(() => members.filter((m) => !m.left_at), [members])
  const activeCount = activeMembers.length
  const isOwner = !!members.find((m) => m.openid === myOpenid && m.role === 'owner')
  const agentMode = room?.agent_mode || false
  const quickAmounts: number[] = useMemo(() => {
    const list = (room?.quick_amounts as number[]) || []
    return list.length ? list : [5, 10, 20, 50, 100]
  }, [room])
  const teaFund = room?.card_tea_fund || 0
  const teaPct = room?.card_tea_pct || 0
  const teaCap = room?.card_tea_cap ?? 50

  const displayMembers: (RoomMember & {nickname: string; avatar: string})[] = useMemo(
    () =>
      activeMembers.map((m) => {
        const p = profileMap[m.openid]
        return {...m, nickname: p?.nickname || '微信用户', avatar: p?.avatar || ''}
      }),
    [activeMembers, profileMap]
  )

  const memberProfiles: MemberWithProfile[] = useMemo(
    () => displayMembers.map((m) => ({openid: m.openid, nickname: m.nickname, avatar: m.avatar})),
    [displayMembers]
  )

  const profileOf = useCallback(
    (openid: string) => profileMap[openid] || {nickname: '玩家', avatar: ''},
    [profileMap]
  )

  /** 在账的流水（撤销的不进列表，也不算笔数） */
  const activeTransfers = useMemo(() => transfers.filter((t) => t.status === 'active'), [transfers])
  /** 首页流水区只展示最近 3 笔，明细走长按成员卡 */
  const latestFlows = useMemo(() => activeTransfers.slice(0, 3), [activeTransfers])

  const todaySummary = useMemo(() => Object.fromEntries(activeMembers.map((member) => [
    member.openid, {in: member.today_received_count, out: member.today_paid_count}
  ])), [activeMembers])

  useEffect(() => {
    if (room?.status === 'archived' && !finalShownRef.current) {
      finalShownRef.current = true
      setShowFinal(true)
    }
  }, [room?.status])

  useEffect(() => {
    if (autoInvite) setShowInvite(true)
  }, [autoInvite])

  useDidShow(() => Taro.showShareMenu({withShareTicket: false}))

  useEffect(() => {
    if (!showFlow || !flowTarget) return
    let current = true
    getPersonalTransfers(roomId, flowTarget).then((rows) => {
      if (current) setPersonalTransfers(rows)
    }).catch((error) => {
      if (current) Taro.showToast({title: errorMessage(error), icon: 'none'})
    })
    return () => {current = false}
  }, [roomId, flowTarget, showFlow, view?.revision])

  useEffect(() => {
    if (!showTeaSheet) return
    let current = true
    getLedgerLogs(roomId).then((rows) => {
      if (current) setTeaLogs(rows)
    }).catch((error) => {
      if (current) Taro.showToast({title: errorMessage(error), icon: 'none'})
    })
    return () => {current = false}
  }, [roomId, showTeaSheet, view?.revision])

  useEffect(() => {
    if (!loading) triggerCheck()
  }, [loading, triggerCheck])

  useShareAppMessage(() => ({
    title: `我在${room?.name || '帮记'}等你，一起来记账`,
    path: `/pages/join/index?r=${room?.room_code || ''}`
  }))
  useShareTimeline(() => ({title: `我在${room?.name || '帮记'}等你，一起来记账`}))

  const goHome = useCallback(() => {
    // 没有原生 tabBar，回首页只能用 reLaunch（switchTab 会失败）
    Taro.reLaunch({url: '/pages/home/index'})
  }, [])

  // 飘字动效
  const addFloat = useCallback((openid: string, text: string, toneClass: string) => {
    const key = ++floatKey.current
    setFloats((prev) => [...prev, {key, openid, text, toneClass}])
    setTimeout(() => setFloats((prev) => prev.filter((f) => f.key !== key)), 1500)
  }, [])

  /** 归档后房间只读：前端先给一句人话，不要等后端返回「房间已结束」 */
  const ensureActive = useCallback(() => {
    if (room?.status === 'active') return true
    Taro.showToast({title: '房间已结束，无法继续记账', icon: 'none'})
    return false
  }, [room?.status])

  /**
   * 点成员卡 → S17 记一笔（收款方预填被点的成员）。
   * ⚠️ 旧实现里 agentMode 下点成员会走 transferOwner（03-pages §4-1 记为 bug），
   * 这里一律进记账；代记模式只是让 S17 里的付款人可改，转让房主只从「更多」进。
   */
  const handleMemberClick = useCallback(
    (openid: string) => {
      if (!ensureActive()) return
      setPayDefaultPayee(openid === myOpenid ? '' : openid)
      setShowPay(true)
    },
    [ensureActive, myOpenid]
  )

  // 长按成员卡 → 个人流水
  const handleMemberLongPress = useCallback((openid: string) => {
    setPersonalTransfers([])
    setFlowTarget(openid)
    setShowFlow(true)
  }, [])

  /** 记一笔成功：飘字 + 关闭 + 刷新 */
  const handlePaid = useCallback(
    (result: PayResult) => {
      addFloat(result.payer, `-${formatThousands(result.amount)}`, 'text-loss')
      addFloat(result.payee, `+${formatThousands(result.received)}`, 'text-win')
      if (result.fee > 0) addFloat('__tea__', `+${formatThousands(result.fee)}`, 'text-gold')
      setShowPay(false)
      loadAll()
    },
    [addFloat, loadAll]
  )

  // 茶饭请客（基金清零，不可逆，二次确认）
  const handleTeaTreat = useCallback(async () => {
    if (!ensureActive()) return
    if (teaFund <= 0) {
      Taro.showToast({title: '基金为空', icon: 'none'})
      return
    }
    const res = await Taro.showModal({
      title: '请客',
      content: `确定把 ${formatThousands(teaFund)} 分茶饭基金清空？`,
      confirmText: '请客',
      cancelText: '取消'
    })
    if (!res.confirm) return
    const result = await teaTreat(roomId)
    if (result.error) {
      Taro.showToast({title: result.error, icon: 'none'})
      return
    }
    Taro.showToast({title: '请客成功', icon: 'success'})
    loadAll()
  }, [ensureActive, teaFund, roomId, loadAll])

  // 茶饭转给成员
  const handleTeaTransferOut = useCallback(
    async (targetOpenid: string) => {
      if (teaFund <= 0) {
        Taro.showToast({title: '基金为空', icon: 'none'})
        return
      }
      const res = await Taro.showModal({
        title: '转给成员',
        content: `确定把 ${formatThousands(teaFund)} 分转给 ${profileOf(targetOpenid).nickname}？`,
        confirmText: '确认',
        cancelText: '取消'
      })
      if (!res.confirm) return
      const result = await teaTransferOut(roomId, targetOpenid)
      if (result.error) {
        Taro.showToast({title: result.error, icon: 'none'})
        return
      }
      Taro.showToast({title: '转出成功', icon: 'success'})
      loadAll()
    },
    [teaFund, roomId, profileOf, loadAll]
  )

  const openTeaTransferOut = useCallback(() => {
    if (!ensureActive()) return
    if (teaFund <= 0) {
      Taro.showToast({title: '基金为空', icon: 'none'})
      return
    }
    setPickerMode('teaTarget')
  }, [ensureActive, teaFund])

  // 撤销转账
  const handleRevoke = useCallback(
    async (transferId: string) => {
      const res = await Taro.showModal({
        title: '撤销转账',
        content: '确定撤销该笔转账？撤回会留痕。',
        confirmText: '撤销',
        cancelText: '取消'
      })
      if (!res.confirm) return
      const result = await revokeTransfer(roomId, transferId)
      if (result.error) {
        Taro.showToast({title: result.error, icon: 'none'})
        return
      }
      Taro.showToast({title: '已撤销', icon: 'success'})
      loadAll()
    },
    [roomId, loadAll]
  )

  /** 邀请入口：join_room 在 20 人处硬拦，进房前先提示，别让好友白扫一次码 */
  const openInvite = useCallback(() => {
    if (activeCount >= 20) {
      Taro.showToast({title: '房间已满 20 人', icon: 'none'})
      return
    }
    setShowInvite(true)
  }, [activeCount])

  // 更多菜单操作（S19 cardbook 变体）
  const handleMoreAction = useCallback(
    (action: string) => {
      setShowMore(false)
      if (action === 'invite') openInvite()
      else if (action === 'teaSettings') setShowTeaRule(true)
      // MoreMenu 的 key 是 'transfer'，旧代码只判了 'transferOwner' 导致转让房主点不动
      else if (action === 'transfer' || action === 'transferOwner') setPickerMode('transfer')
      else if (action === 'kick') setPickerMode('kick')
      else if (action === 'leave') {
        Taro.showModal({
          title: '退出房间',
          content: '你的累计战绩将保留在房间中，退出后无法继续记账',
          confirmText: '退出',
          cancelText: '取消',
          success: async (r) => {
            if (!r.confirm) return
            const res = await leaveRoom(roomId)
            if (res.error) {
              Taro.showToast({title: res.error, icon: 'none'})
              return
            }
            goHome()
          }
        })
      } else if (action === 'archive') {
        Taro.showModal({
          title: '解散房间',
          content: '解散后本房间不可再加入、不可继续记账，确定解散？',
          confirmText: '解散',
          cancelText: '取消',
          success: async (r) => {
            if (!r.confirm) return
            const res = await archiveRoom(roomId)
            if (res.error) {
              Taro.showToast({title: res.error, icon: 'none'})
              return
            }
            setShowFinal(true)
          }
        })
      }
    },
    [roomId, goHome, openInvite]
  )

  // 成员选择器回调
  const handlePickerConfirm = useCallback(
    async (openid: string) => {
      const mode = pickerMode
      setPickerMode(null)
      if (mode === 'transfer') {
        const res = await transferOwner(roomId, openid)
        if (res.error) {
          Taro.showToast({title: res.error, icon: 'none'})
          return
        }
        Taro.showToast({title: '已转让房主', icon: 'success'})
        loadAll()
      } else if (mode === 'kick') {
        const res = await kickMember(roomId, openid)
        if (res.error) {
          Taro.showToast({title: res.error, icon: 'none'})
          return
        }
        Taro.showToast({title: '已移出', icon: 'success'})
        loadAll()
      } else if (mode === 'teaTarget') {
        handleTeaTransferOut(openid)
      }
    },
    [pickerMode, roomId, loadAll, handleTeaTransferOut]
  )

  // 茶饭规则保存（S20 语义，仅供 cardbook 的抽成用）
  const handleSaveTeaRule = useCallback(
    async (nextPct: number, nextCap: number) => {
      const res = await updateCardbookTeaRule(roomId, {quickAmounts, teaPct: nextPct, teaCap: nextCap, agentMode})
      if (res.error) {
        Taro.showToast({title: res.error, icon: 'none'})
        return false
      }
      Taro.showToast({title: '新规则将从下一笔生效', icon: 'none'})
      loadAll()
      return true
    },
    [roomId, quickAmounts, agentMode, loadAll]
  )

  const openPay = useCallback(() => {
    if (!ensureActive()) return
    setPayDefaultPayee('')
    setShowPay(true)
  }, [ensureActive])

  if (loading) {
    return (
      <Screen>
        <Loading tip="正在打开房间" />
      </Screen>
    )
  }

  if (!room) {
    return (
      <Screen>
        <EmptyState
          variant="centered"
          icon="empty-room"
          title="房间不存在"
          desc={loadError || '房间可能已经解散了 · 回首页看看别的局'}
          action={
            <AppButton variant="primary" onClick={goHome}>
              回到首页
            </AppButton>
          }
        />
      </Screen>
    )
  }

  const teaFloat = floats.find((f) => f.openid === '__tea__')
  /** 基金卡底部规则行（设计稿 2:244：每笔抽 5% · 封顶 20 · 仅房主可操作） */
  const teaRuleText = `${teaPct > 0 ? `每笔抽 ${teaPct}% · 封顶 ${teaCap}` : '当前未开启抽成'} · 仅房主可操作`

  return (
    <>
      <Screen
        footer={
          <div className="footbar">
            <p className="text-[10px] leading-[1.6] text-t5">点成员卡片记一笔 · 长按查看个人流水</p>
            <div className="footbar__row">
              {/* 52×52 方形图标按钮（设计稿 2:310 只有 more-dots 图标，不带文字） */}
              <Pressable
                className="flex items-center justify-center w-[52px] h-[52px] shrink-0 rounded-[16px] bg-raised border border-line"
                hover="press"
                onClick={() => setShowMore(true)}>
                <Icon name="more-dots" size={18} className="text-t2" />
              </Pressable>
              <AppButton variant="primary" trailingIcon="plus" className="flex-1 h-[52px]" onClick={openPay}>
                记一笔
              </AppButton>
            </div>
          </div>
        }>
        <PageHeader
          small
          title={room.name}
          meta={<span className="text-t3">{`NO. ${formatRoomCode(room.room_code)} · ${view?.transferCount ?? 0} 笔在账`}</span>}
          onBack={() => Taro.navigateBack()}
          right={
            <Pressable className="icon-btn" hover="press" onClick={openInvite}>
              <Icon name="share" size={18} className="text-t2" />
            </Pressable>
          }
        />

        {/* 茶饭基金卡：全稿仅有的两处发光之一，发光由 Card variant="fund" 自带，不再叠阴影 */}
        <Card variant="fund" className="relative p-[16px]">
          {teaFloat ? (
            <p className={cx('absolute right-[14px] top-[8px] num text-[14px] font-bold an-float', teaFloat.toneClass)}>
              {teaFloat.text}
            </p>
          ) : null}
          <div className="flex flex-col gap-[12px]">
            <div className="flex items-center justify-between gap-[10px]">
              {/* 点金额区看基金明细（设计稿没画明细入口，这里用「点数字」保留旧功能） */}
              <Pressable
                className="flex flex-col items-start gap-[4px] min-w-0"
                hover="none"
                onClick={() => setShowTeaSheet(true)}>
                <p className="text-[9px] leading-none tracking-[1.3px] text-gold/80">TEA FUND · 茶饭基金</p>
                <p className="num text-[34px] leading-none font-bold text-gold">{formatThousands(teaFund)}</p>
              </Pressable>
              {/* 非房主也保留两颗按钮但置灰：规则行写着「仅房主可操作」，比直接消失更好懂 */}
              <div className="flex items-center gap-[8px] shrink-0">
                <FundAction label="请客" disabled={!isOwner || teaFund <= 0} onClick={handleTeaTreat} />
                <FundAction label="转出" disabled={!isOwner} onClick={openTeaTransferOut} />
              </div>
            </div>
            <p className="text-[10px] leading-[1.4] text-gold/60">{teaRuleText}</p>
          </div>
        </Card>

        {/* 成员区：表头 + 2 列网格（卡宽 (350-10)/2 = 170） */}
        <div className="pt-[16px]">
          <SectionTitle label="LEDGER · 累计净额" aside="点按记一笔" />
          <div className="grid grid-cols-2 gap-[10px] mt-[10px]">
            {displayMembers.map((member) => {
              const summary = todaySummary[member.openid] || {in: 0, out: 0}
              const float = floats.find((f) => f.openid === member.openid)
              return (
                <MemberCard
                  key={member.openid}
                  member={member}
                  isMe={member.openid === myOpenid}
                  inCount={summary.in}
                  outCount={summary.out}
                  float={float ? {text: float.text, toneClass: float.toneClass} : undefined}
                  onClick={() => handleMemberClick(member.openid)}
                  onLongPress={() => handleMemberLongPress(member.openid)}
                />
              )
            })}
          </div>
        </div>

        {/* 流水区：表头 + 3 行 × 44；无流水时只给一行提示 */}
        <div className="pt-[18px]">
          <SectionTitle label="FLOW · 最近流水" aside={`共 ${view?.transferCount ?? 0} 笔`} />
          <div className="flex flex-col mt-[6px]">
            {latestFlows.length === 0 ? (
              <p className="text-[11px] leading-[1.6] text-t4 py-[10px]">还没有流水 · 点下方「记一笔」开始</p>
            ) : (
              latestFlows.map((transfer) => (
                <div key={transfer.transfer_id} className="flow-row h-[44px]">
                  <div className="flex flex-col gap-[2px] min-w-0 flex-1">
                    <p className="flow-row__label text-t1 font-medium ellipsis">
                      {profileOf(transfer.payer_openid).nickname} 付给 {profileOf(transfer.payee_openid).nickname}
                    </p>
                    <p className="text-[9px] leading-[1.4] text-t5 ellipsis">
                      {formatTime(transfer.created_at)}
                      {transfer.fee > 0 ? ` · 抽 ${transfer.fee} 入基金` : ''}
                    </p>
                  </div>
                  <p className="flow-row__value shrink-0 text-gold text-[16px]">{formatThousands(transfer.amount)}</p>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="spacer" />
        <Disclaimer />
      </Screen>

      {/* S17 记一笔 */}
      <PaySheet
        visible={showPay}
        roomId={roomId}
        currentOpenid={myOpenid}
        members={memberProfiles}
        agentMode={agentMode}
        teaPct={teaPct}
        teaCap={teaCap}
        quickAmounts={quickAmounts}
        defaultPayee={payDefaultPayee}
        onClose={() => setShowPay(false)}
        onPaid={handlePaid}
      />

      {/* S18 邀请 */}
      <InviteModal
        visible={showInvite}
        onClose={() => setShowInvite(false)}
        room={room}
        memberCount={activeCount}
        roundNo={room.round_no}
      />

      {/* S19 更多 */}
      <MoreMenu
        visible={showMore}
        isOwner={isOwner}
        variant="cardbook"
        onClose={() => setShowMore(false)}
        onAction={handleMoreAction}
      />

      {/* 成员选择器（转让房主 / 移出 / 茶饭转出） */}
      <MemberPicker
        visible={pickerMode !== null}
        members={memberProfiles}
        selected={''}
        title={pickerMode === 'transfer' ? '转让房主给' : pickerMode === 'kick' ? '移出成员' : '转给谁'}
        onClose={() => setPickerMode(null)}
        onSelect={handlePickerConfirm}
      />

      {/* 个人流水 */}
      <FlowSheet
        visible={showFlow}
        targetOpenid={flowTarget}
        transfers={personalTransfers}
        profileOf={profileOf}
        currentUserId={myOpenid}
        isOwner={isOwner}
        onClose={() => setShowFlow(false)}
        onRevoke={handleRevoke}
      />

      {/* 茶饭明细 */}
      <TeaSheet
        visible={showTeaSheet}
        fund={teaFund}
        pct={teaPct}
        cap={teaCap}
        logs={teaLogs}
        canOperate={isOwner}
        onTreat={handleTeaTreat}
        onTransferOut={openTeaTransferOut}
        onClose={() => setShowTeaSheet(false)}
      />

      {/* 茶饭规则（房主） */}
      <TeaRuleSheet
        visible={showTeaRule}
        pct={teaPct}
        cap={teaCap}
        onClose={() => setShowTeaRule(false)}
        onSave={handleSaveTeaRule}
      />

      {/* 进房自动引导完善资料（旧组件，未随 v2 重做） */}
      <ProfileEditModal
        variant="onboard"
        visible={showOnboard}
        onClose={() => setShowOnboard(false)}
        onSkip={handleSkip}
        onSaved={loadAll}
      />

      {/* 归档 / 解散后的最终战绩 */}
      <FinalPanel
        visible={showFinal}
        room={room}
        members={displayMembers}
        transfers={transfers}
        teaLogs={teaLogs}
        onClose={() => setShowFinal(false)}
        onHome={goHome}
      />
    </>
  )
}

/** 基金卡上的小操作：32 高 / r10 / 金底金描边 / 文字 11（设计稿 2:240、2:242） */
function FundAction({label, disabled = false, onClick}: {label: string; disabled?: boolean; onClick: () => void}) {
  return (
    <Pressable
      className={cx(
        'flex items-center justify-center h-[32px] px-[12px] rounded-[10px] bg-gold-soft border border-gold-line',
        disabled && 'is-disabled'
      )}
      hover="none"
      disabled={disabled}
      onClick={onClick}>
      <p className="text-[11px] leading-none text-gold">{label}</p>
    </Pressable>
  )
}
