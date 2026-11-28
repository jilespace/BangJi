// @title 创建房间
// ---------------------------------------------------------------------------
// S7 · 结构（自上而下）：
//   页头（返回 32 + 创建房间 20 Black）
//   → GAME TYPE 2×2 玩法卡（玩法瓦片）
//   → ROOM NAME 房名输入
//   → CHIPS 面额开关（40px 筹码，炸金花）/ TABLE 台球配置 / AMOUNTS 常用金额（记账）
//   → 感谢金行 56 → S20 sheet
//   → 代记区
//   → 弹性留白 → 底部主按钮（放在 Screen footer 插槽，内容区内部滚动时不会跟着滚走）
// 业务逻辑（create_room 参数、已在房分支、各玩法的校验）与原实现一致，只换视觉与结构。
import {useCallback, useEffect, useMemo, useState} from 'react'
import Taro from '@tarojs/taro'

import {useAuth} from '@/contexts/AuthContext'
import {createRoom, leaveRoom, type BilliardsConfig, type CardbookConfig, type TeaConfig} from '@/db/api'
import {CHIP_DENOMS} from '@/components/chip'
import {CustomBetModal} from '@/components/CustomBetModal'
import {DEFAULT_TEA, TeaSettingsSheet, normalizeTeaForCreate, teaSummary, validateTea} from '@/components/TeaSettings'
import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Field, SwitchRow} from '@/components/ui/Form'
import {Icon} from '@/components/ui/Icon'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import {SectionTitle} from '@/components/ui/Typography'
import {cx} from '@/utils/cx'

import {BilliardsPanel} from './BilliardsPanel'
import {DenomPicker} from './DenomPicker'
import {GameTypeGrid, type GameTypeItem} from './GameTypeGrid'

/** 六档固定面额（与筹码盘面资产一一对应） */
const FIXED: readonly number[] = CHIP_DENOMS
/** 炸金花自定义面额上限（03-pages §S7 坑 3：单值 1–10000、最多 6 档） */
const MAX_CUSTOM = 6
/** 记账房常用金额档上限（沿用旧实现的 8 档） */
const MAX_CARD_CUSTOM = 8
/** 感谢金试算的示例注池：建房阶段还没有注池，取设计稿示例值 1,280 让「抽多少」有直观量级 */
const SAMPLE_POT = 1280

export default function RoomCreate() {
  const {profile} = useAuth()

  const [gameType, setGameType] = useState('zjh')
  const [denoms, setDenoms] = useState<number[]>([...FIXED])
  const [proxyMode, setProxyMode] = useState(false)
  const [creating, setCreating] = useState(false)
  const [tea, setTea] = useState<TeaConfig>(DEFAULT_TEA)
  const [showTea, setShowTea] = useState(false)
  const [billiards, setBilliards] = useState<BilliardsConfig>({
    cardFaceValue: 10,
    gamePoints: 1,
    surplusEnabled: true,
    surplusRatio: 1,
    elasticEnabled: false,
    handicapCap: 2
  })
  const [cardAmounts, setCardAmounts] = useState<number[]>([...FIXED])
  const [cardAgentMode, setCardAgentMode] = useState(false)
  /** 自定义档弹层的目标：炸金花面额 / 记账常用金额 */
  const [customTarget, setCustomTarget] = useState<'denom' | 'amount' | null>(null)

  /** 房名默认值：昵称加载完成后会自动补齐 */
  const defaultName = useMemo(() => {
    const who = profile?.nickname || '我'
    if (gameType === 'billiards8') return `${who}的台球房间`
    if (gameType === 'cardbook') return `${who}的记账房间`
    return `${who}的炸金花房间`
  }, [profile, gameType])

  const [name, setName] = useState(defaultName)
  const [nameEdited, setNameEdited] = useState(false)

  // 房名默认值只在用户没手动改过时跟随玩法变化。
  // 旧实现是「切玩法就直接 setName」，会把用户刚输入的房名冲掉（03-pages §S7 坑 1）。
  useEffect(() => {
    if (!nameEdited) setName(defaultName)
  }, [defaultName, nameEdited])

  const handleNameChange = useCallback((value: string) => {
    setNameEdited(true)
    setName(value)
  }, [])

  const customDenoms = useMemo(() => denoms.filter((value) => !FIXED.includes(value)), [denoms])
  const cardCustom = useMemo(() => cardAmounts.filter((value) => !FIXED.includes(value)), [cardAmounts])

  // 自定义档只能用长按移除，这里补一句 toast，避免用户以为「点了没反应」
  const updateDenoms = useCallback(
    (next: number[]) => {
      const removed = denoms.filter((value) => !next.includes(value) && !FIXED.includes(value))
      if (removed.length > 0) Taro.showToast({title: `已移除 ${removed[0]} 档`, icon: 'none'})
      setDenoms(next)
    },
    [denoms]
  )

  const updateCardAmounts = useCallback(
    (next: number[]) => {
      const removed = cardAmounts.filter((value) => !next.includes(value) && !FIXED.includes(value))
      if (removed.length > 0) Taro.showToast({title: `已移除 ${removed[0]} 档`, icon: 'none'})
      setCardAmounts(next)
    },
    [cardAmounts]
  )

  const openCustom = useCallback(
    (target: 'denom' | 'amount') => {
      const full = target === 'denom' ? customDenoms.length >= MAX_CUSTOM : cardCustom.length >= MAX_CARD_CUSTOM
      if (full) {
        Taro.showToast({
          title: target === 'denom' ? `最多 ${MAX_CUSTOM} 档自定义面额` : `最多 ${MAX_CARD_CUSTOM} 档自定义金额`,
          icon: 'none'
        })
        return
      }
      setCustomTarget(target)
    },
    [customDenoms.length, cardCustom.length]
  )

  const handleAddCustom = useCallback(
    (value: number) => {
      if (customTarget === 'amount') setCardAmounts((prev) => [...prev, value].sort((a, b) => a - b))
      else if (customTarget === 'denom') setDenoms((prev) => [...prev, value].sort((a, b) => a - b))
      setCustomTarget(null)
    },
    [customTarget]
  )

  const handleGameType = useCallback((item: GameTypeItem) => {
    if (item.soon) {
      Taro.showToast({title: `${item.label}玩法即将开放`, icon: 'none'})
      return
    }
    setGameType(item.key)
  }, [])

  // 沉浸式页面没有系统返回键：从分享/直达链路进来时栈里只有自己，直接回首页兜底
  const handleBack = useCallback(() => {
    if (Taro.getCurrentPages().length > 1) Taro.navigateBack()
    else Taro.reLaunch({url: '/pages/home/index'})
  }, [])

  const handleCreate = useCallback(async () => {
    if (creating) return
    const teaErr = validateTea(tea)
    if (teaErr) {
      Taro.showToast({title: teaErr, icon: 'none'})
      return
    }
    if (gameType === 'zjh') {
      if (denoms.length === 0) {
        Taro.showToast({title: '请至少选择一个面额', icon: 'none'})
        return
      }
    } else if (gameType === 'billiards8') {
      if (billiards.cardFaceValue < 1 || billiards.cardFaceValue > 100) {
        Taro.showToast({title: '牌面分值范围 1-100', icon: 'none'})
        return
      }
      if (billiards.gamePoints < 1 || billiards.gamePoints > 10) {
        Taro.showToast({title: '局分范围 1-10', icon: 'none'})
        return
      }
    } else if (gameType === 'cardbook') {
      if (cardAmounts.length === 0) {
        Taro.showToast({title: '请至少选择一个金额档', icon: 'none'})
        return
      }
    }
    setCreating(true)
    const cardbookConfig: CardbookConfig = {
      quickAmounts: cardAmounts,
      teaPct: 0,
      teaCap: 50,
      agentMode: cardAgentMode
    }
    const create = () => gameType === 'billiards8'
      ? createRoom(name.trim(), 'billiards8', [], proxyMode, normalizeTeaForCreate(tea), billiards)
      : gameType === 'cardbook'
        ? createRoom(name.trim(), 'cardbook', [], false, undefined, undefined, cardbookConfig)
        : createRoom(name.trim(), 'zjh', denoms, proxyMode, normalizeTeaForCreate(tea))
    try {
      let result = await create()
      if (result.code === 'ALREADY_IN_ROOM' && result.existingRoomId) {
        const confirm = await Taro.showModal({
          title: '已在房间中',
          content: '是否退出当前房间并创建新房间？',
          confirmText: '退出并创建',
          cancelText: '取消'
        })
        if (!confirm.confirm) return
        const left = await leaveRoom(result.existingRoomId)
        if (!left.ok) {
          Taro.showToast({title: left.error, icon: 'none'})
          return
        }
        result = await create()
      }
      if (!result.ok) {
        Taro.showToast({title: result.error, icon: 'none'})
        return
      }
      Taro.redirectTo({url: `/pages/room/index?id=${result.data.id}&invite=1`})
    } finally {
      setCreating(false)
    }
  }, [creating, tea, gameType, denoms, billiards, cardAmounts, cardAgentMode, name, proxyMode])

  const denomMissing = gameType === 'zjh' && denoms.length === 0
  const amountMissing = gameType === 'cardbook' && cardAmounts.length === 0
  const createHint = denomMissing ? '至少开启 1 个面额' : amountMissing ? '至少开启 1 个金额档' : ''
  const canCreate = !denomMissing && !amountMissing

  return (
    <Screen
      footer={
        <div className="footbar">
          {createHint ? <p className="text-[10px] text-win leading-none text-center">{createHint}</p> : null}
          <AppButton variant="primary" loading={creating} disabled={!canCreate} onClick={handleCreate}>
            创建并生成房间码
          </AppButton>
        </div>
      }>
      <PageHeader title="创建房间" onBack={handleBack} />

      <div className="flex flex-col gap-[18px] pb-[4px]">
        {/* 玩法：2×2 网格，追分未开放 */}
        <div className="flex flex-col gap-[10px]">
          <SectionTitle label="GAME TYPE · 选玩法" />
          <GameTypeGrid value={gameType} onChange={handleGameType} />
        </div>

        {/* 房名（可选） */}
        <div className="flex flex-col gap-[10px]">
          <SectionTitle label="ROOM NAME · 房间名（可选）" />
          <Field value={name} onChange={handleNameChange} placeholder="不填就用默认名" maxLength={30} />
        </div>

        {/* 炸金花：40px 面额筹码开关 */}
        {gameType === 'zjh' ? (
          <div className="flex flex-col gap-[10px]">
            <SectionTitle label="CHIPS · 筹码面额" aside={`点按开关 · 已选 ${denoms.length}`} />
            <DenomPicker
              values={denoms}
              maxCustom={MAX_CUSTOM}
              onOpenCustom={() => openCustom('denom')}
              onChange={updateDenoms}
            />
          </div>
        ) : null}

        {/* 中式八球：牌面 / 局分 / 让尾 */}
        {gameType === 'billiards8' ? <BilliardsPanel value={billiards} onChange={setBilliards} /> : null}

        {/* 打牌记账：常用金额档 */}
        {gameType === 'cardbook' ? (
          <div className="flex flex-col gap-[10px]">
            <SectionTitle label="AMOUNTS · 常用金额" aside={`点按开关 · 已选 ${cardAmounts.length}`} />
            <DenomPicker
              values={cardAmounts}
              maxCustom={MAX_CARD_CUSTOM}
              onOpenCustom={() => openCustom('amount')}
              onChange={updateCardAmounts}
            />
          </div>
        ) : null}

        {/* 感谢金行（记账房不用感谢金，茶饭规则在房间内单独设置） */}
        {gameType !== 'cardbook' ? (
          <Pressable
            className="flex items-center justify-between gap-[12px] h-[56px] px-[14px] rounded-[14px] bg-surface border border-line"
            hover="press"
            onClick={() => setShowTea(true)}>
            <div className="flex flex-col gap-[4px] min-w-0">
              <p className="text-[14px] font-bold text-t1 leading-none">感谢金</p>
              <p className={cx('text-[10px] leading-none', tea.enabled ? 'text-gold' : 'text-t4')}>{teaSummary(tea)}</p>
            </div>
            <Icon name="chevron-right" size={16} className="text-t5" />
          </Pressable>
        ) : null}

        {/* 代记模式 */}
        {gameType === 'zjh' ? (
          <div className="flex flex-col gap-[8px]">
            <p className="text-[12px] text-t2 leading-[1.5]">一台手机帮全桌记账时开启</p>
            <SwitchRow title="代记模式" desc="点成员头像即可替他下注" checked={proxyMode} onChange={setProxyMode} />
            <p className="text-[10px] text-t4 leading-[1.5]">开启后房主可替其他成员下注；只改记账对象，不影响结算规则</p>
          </div>
        ) : null}
        {gameType === 'cardbook' ? (
          <div className="flex flex-col gap-[8px]">
            <p className="text-[12px] text-t2 leading-[1.5]">一台手机帮全桌记账时开启</p>
            <SwitchRow title="代记模式" desc="点成员卡片即可记一笔" checked={cardAgentMode} onChange={setCardAgentMode} />
            <p className="text-[10px] text-t4 leading-[1.5]">开启后房主可替其他成员记账；流水仍记录操作人与实际收付方</p>
          </div>
        ) : null}
      </div>

      <div className="spacer" />

      {/* S22：新增一档面额 / 常用金额 */}
      <CustomBetModal
        visible={customTarget !== null}
        mode="denom"
        existing={customTarget === 'amount' ? [...FIXED, ...cardCustom] : [...FIXED, ...customDenoms]}
        tier={(customTarget === 'amount' ? cardAmounts.length : denoms.length) + 1}
        full={customTarget === 'amount' ? cardCustom.length >= MAX_CARD_CUSTOM : customDenoms.length >= MAX_CUSTOM}
        hint={
          customTarget === 'amount'
            ? `金额 1–10000 的正整数 · 最多 ${MAX_CARD_CUSTOM} 档`
            : `面额 1–10000 的正整数 · 最多 ${MAX_CUSTOM} 档`
        }
        fullHint={
          customTarget === 'amount' ? `最多 ${MAX_CARD_CUSTOM} 档自定义金额` : `最多 ${MAX_CUSTOM} 档自定义面额`
        }
        onClose={() => setCustomTarget(null)}
        onConfirm={handleAddCustom}
      />

      {/* S20：建房阶段规则对首局就生效（没有「下一局」），所以副标题与按钮文案在这里换成建房语义 */}
      <TeaSettingsSheet
        visible={showTea}
        initial={tea}
        samplePot={SAMPLE_POT}
        saveLabel="保存"
        subtitle="结算时从赢家净赢中扣取 · 建房后立即生效"
        onClose={() => setShowTea(false)}
        onSave={(next) => {
          setTea(next)
          setShowTea(false)
        }}
      />
    </Screen>
  )
}
