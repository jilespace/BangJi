// @title 加入房间
// ---------------------------------------------------------------------------
// S9 · 结构：品牌区（JOIN ROOM 微标签 + 30 Black 标题 + 副标题）
//   → 6 位码框（60 高 r14 gap8，已填 / 当前位 + 青柠光标）
//   → 最近进入 2 行 56 → 帮助卡
//   → 底部：扫码进入（次级实心）+ 加入房间（主按钮）
// 状态包括手动输码、正在加入和加入失败。
// 「自动提交」沿用原逻辑：URL / 小程序码带入的码、以及手输满 6 位，都只尝试一次（processedRef 幂等）。
import {useCallback, useEffect, useRef, useState} from 'react'
import Taro, {useDidShow, useLoad} from '@tarojs/taro'

import {useAuth} from '@/contexts/AuthContext'
import {getActiveRoom, joinRoom, switchRoom} from '@/db/api'
import {parseRoomCode} from '@/utils/roomCode'
import {cx} from '@/utils/cx'
import {formatRoomCode} from '@/utils/format'
import {taroAttrs} from '@/utils/taroDom'

import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {EmptyState} from '@/components/ui/EmptyState'
import {readInputValue} from '@/components/ui/Form'
import {Icon} from '@/components/ui/Icon'
import {Loading} from '@/components/ui/Loading'
import {Pressable} from '@/components/ui/Pressable'
import {Note, SectionTitle} from '@/components/ui/Typography'

/** 六格码框的槽位序号（0–5），只用于渲染 */
const CODE_SLOTS = [0, 1, 2, 3, 4, 5]

/** 本地「最近进入」缓存：后端没有对应接口，只能记本机，设计稿要求 2 行 */
const RECENT_KEY = 'bj.recentRooms'

type Status = 'input' | 'loading' | 'error'

interface RecentRoom {
  roomId: string
  code: string
}

/** Taro 的 input 事件在小程序端是 detail.value，H5 端是 target.value */
interface InputLikeEvent {
  detail?: {value?: string}
  target?: {value?: string}
}

function parseCode(): string {
  const params = Taro.getCurrentInstance().router?.params || {}
  return parseRoomCode(params.scene) || parseRoomCode(params.r)
}

function readRecentRooms(): RecentRoom[] {
  try {
    const raw = Taro.getStorageSync<unknown>(RECENT_KEY)
    if (!Array.isArray(raw)) return []
    return raw
      .filter((item): item is RecentRoom => {
        const entry = item as Partial<RecentRoom> | null
        return !!entry && typeof entry.roomId === 'string' && typeof entry.code === 'string'
      })
      .slice(0, 2)
  } catch {
    return []
  }
}

function saveRecentRooms(list: RecentRoom[]): void {
  try {
    Taro.setStorageSync(RECENT_KEY, list)
  } catch {
    // 缓存写失败不影响进房主流程
  }
}

export default function JoinPage() {
  const {user, loading: authLoading} = useAuth()
  const userId = user?.id
  const [urlCode] = useState(() => parseCode())
  const [status, setStatus] = useState<Status>(urlCode ? 'loading' : 'input')
  const [code, setCode] = useState(urlCode.replace(/\D/g, '').slice(0, 6))
  const [errorMsg, setErrorMsg] = useState('')
  const [roomConflict, setRoomConflict] = useState<{roomId: string; isOwner: boolean} | null>(null)
  const [recent, setRecent] = useState<RecentRoom[]>(() => readRecentRooms())
  const codeRef = useRef(code)
  const processedRef = useRef('')
  /** 手动提交的并发闸门（自动提交 effect 与按钮点击可能同时触发） */
  const submittingRef = useRef(false)

  const enterRoom = useCallback((roomId: string, roomCode?: string) => {
    if (roomCode) {
      // 记一条「最近进入」：同一房间去重后置顶，最多留 2 条
      const next = [{roomId, code: roomCode}, ...readRecentRooms().filter((item) => item.roomId !== roomId)].slice(0, 2)
      saveRecentRooms(next)
      setRecent(next)
    }
    Taro.redirectTo({url: `/pages/room/index?id=${roomId}`})
  }, [])

  const showRoomConflict = useCallback((roomId: string, isOwner: boolean) => {
    setRoomConflict({roomId, isOwner})
    setStatus('error')
  }, [])

  const attemptJoin = useCallback(async (roomCode: string) => {
    try {
      let result = await joinRoom(roomCode)
      if (result.code === 'ALREADY_IN_ROOM' && result.existingRoomId) {
        const current = result.existingRoomId
        const activeRoom = (await getActiveRoom().catch(() => null))?.room
        if (activeRoom && String(activeRoom.id) === current && String(activeRoom.ownerId) === userId) {
          showRoomConflict(current, true)
          return
        }

        let confirmed: boolean
        try {
          const choice = await Taro.showModal({
            title: '已在其他房间', content: '成功加入新房间时才会退出当前房间。',
            confirmText: '切换房间', cancelText: '回原房间'
          })
          confirmed = choice.confirm
        } catch {
          showRoomConflict(current, false)
          return
        }
        if (!confirmed) {
          enterRoom(current)
          return
        }

        result = await switchRoom(roomCode, current)
        if (result.code === 'OWNER_MUST_TRANSFER') {
          showRoomConflict(current, true)
          return
        }
      }
      if (result.ok) {
        enterRoom(String(result.data.id), result.data.roomCode)
        return
      }
      setStatus('error')
      setErrorMsg(result.error)
      if (result.code === 'ROOM_ARCHIVED' && result.roomId) {
        const id = result.roomId
        const choice = await Taro.showModal({
          title: '房间已解散', content: '是否查看最终战绩？', confirmText: '查看战绩'
        })
        if (choice.confirm) Taro.redirectTo({url: '/pages/history-detail/index?id=' + id})
      }
    } catch {
      setStatus('error')
      setErrorMsg('加入失败，请重试')
    }
  }, [enterRoom, showRoomConflict, userId])

  const submit = useCallback(async (input: string) => {
    const next = parseRoomCode(input)
    if (!next || submittingRef.current) return
    if (authLoading) {
      Taro.showToast({title: '登录中，请稍候', icon: 'none'})
      return
    }
    submittingRef.current = true
    codeRef.current = next
    setRoomConflict(null)
    setStatus('loading')
    try {
      await attemptJoin(next)
    } finally {
      submittingRef.current = false
    }
  }, [authLoading, attemptJoin])

  const startJoin = useCallback(() => {
    if (!urlCode || authLoading || processedRef.current === urlCode) return
    processedRef.current = urlCode
    void submit(urlCode)
  }, [urlCode, authLoading, submit])

  useLoad(() => {
    startJoin()
  })
  useDidShow(() => {
    startJoin()
  })
  // 认证完成后自动继续进房流程
  useEffect(() => {
    if (!authLoading) startJoin()
  }, [authLoading, startJoin])

  // 满 6 位自动提交（设计稿 S9 交互）
  useEffect(() => {
    if (status !== 'input') return
    if (code.length !== 6) return
    submit(code)
  }, [code, status, submit])

  const handleCodeInput = useCallback(
    (event: InputLikeEvent) => {
      const digits = readInputValue(event).replace(/\D/g, '').slice(0, 6)
      // 值没变（例如已满 6 位后再按数字键）就不要推进状态，否则会触发重复自动提交
      if (digits === code) return
      setCode(digits)
      // 出错后允许继续改码：回到输入态，改满 6 位会重新自动提交
      setStatus((prev) => (prev === 'error' ? 'input' : prev))
    },
    [code]
  )

  const handleScan = useCallback(async () => {
    try {
      const scanned = await Taro.scanCode({onlyFromCamera: false})
      const roomCode = parseRoomCode(scanned.path) || parseRoomCode(scanned.result)
      if (roomCode) await submit(roomCode)
      else Taro.showToast({title: '没识别到房间码', icon: 'none'})
    } catch {
      // 用户取消扫码时停留在输入页。
    }
  }, [submit])

  const handleRetry = useCallback(() => {
    submit(codeRef.current)
  }, [submit])

  const handleBackHome = useCallback(() => {
    Taro.reLaunch({url: '/pages/home/index'})
  }, [])

  // 手输房间码失败后要能改码：清空码与幂等标记，回到 S9 输入态
  const handleReenter = useCallback(() => {
    codeRef.current = ''
    processedRef.current = ''
    setCode('')
    setStatus('input')
  }, [])

  if (status === 'loading') {
    return (
      <Screen>
        <Loading tip="正在加入房间…" />
      </Screen>
    )
  }

  if (status === 'error') {
    const title = roomConflict
      ? (roomConflict.isOwner ? '你是原房间的房主' : '已在其他房间')
      : errorMsg || '加入失败'
    const description = roomConflict
      ? (roomConflict.isOwner ? '请先转让房主或解散原房间，再加入新房间。' : '你仍在原房间，可返回查看后再加入。')
      : '请确认房间码是否正确，或请房主检查目标房间人数'
    return (
      <Screen
        footer={
          <div className="footbar">
            <AppButton variant="primary" onClick={roomConflict ? () => enterRoom(roomConflict.roomId) : handleRetry}>
              {roomConflict ? '返回原房间' : '重试'}
            </AppButton>
            <AppButton variant="ghost" onClick={handleBackHome}>
              返回首页
            </AppButton>
            {/* 手输码打错时不能只有「重试」一条路，给一个回到输入态的出口 */}
            <Pressable className="flex items-center justify-center gap-[4px] h-[24px] text-t3" hover="none" onClick={handleReenter}>
              <p className="text-[11px] leading-none">换个房间码</p>
              <Icon name="chevron-right" size={14} />
            </Pressable>
          </div>
        }>
        <EmptyState
          variant="centered"
          icon="warning-triangle"
          title={title}
          desc={description}
        />
      </Screen>
    )
  }

  return (
    <Screen
      footer={
        <div className="footbar">
          <AppButton variant="solid" onClick={handleScan}>
            <div className="flex items-center gap-[8px]">
              <Icon name="scan" size={16} className="text-brand" />
              <p className="leading-none">扫码进入</p>
            </div>
          </AppButton>
          <AppButton variant="primary" disabled={code.length !== 6} onClick={() => submit(code)}>
            加入房间
          </AppButton>
        </div>
      }>
      <div className="flex flex-col gap-[16px] pt-[6px]">
        {/* 品牌区 */}
        <div className="flex flex-col gap-[6px]">
          <p className="sec__label">JOIN ROOM · 加入房间</p>
          <p className="text-[30px] font-black text-t1 leading-[36px] tracking-[-0.6px]">加入房间</p>
          <p className="text-[12px] text-t2 leading-[1.5]">输入好友分享的 6 位房间码，满 6 位自动进入</p>
        </div>

        {/* 6 位房间码：真实 input 铺在码框上（透明），负责唤起数字键盘与光标定位 */}
        <div className="relative">
          <input
            className="absolute inset-0 z-10 w-full h-full opacity-0"
            value={code}
            maxLength={6}
            onInput={(event) => handleCodeInput(event as unknown as InputLikeEvent)}
            {...taroAttrs({type: 'number'})}
          />
          <div className="flex gap-[8px]">
            {CODE_SLOTS.map((slot) => {
              const filled = slot < code.length
              const active = slot === code.length
              return (
                <div
                  key={slot}
                  className={cx('code-box', filled && 'code-box--filled', active && 'code-box--active')}>
                  {filled ? (
                    <p className="leading-none">{code[slot]}</p>
                  ) : active ? (
                    <div className="caret" />
                  ) : null}
                </div>
              )
            })}
          </div>
        </div>

        {/* 最近进入（本机缓存，最多 2 条；没有记录时整块不渲染，不放假数据） */}
        {recent.length > 0 ? (
          <div className="flex flex-col gap-[8px]">
            <SectionTitle label="RECENT · 最近进入" />
            {recent.map((item) => (
              <Pressable
                key={item.roomId}
                className="flex items-center gap-[10px] h-[56px] px-[14px] rounded-[14px] bg-surface border border-line"
                hover="press"
                onClick={() => submit(item.code)}>
                <Icon name="clock" size={18} className="text-t3" />
                <div className="flex-1 min-w-0 flex flex-col gap-[4px]">
                  <p className="num text-[13px] font-bold text-t1 leading-none">房间 {formatRoomCode(item.code)}</p>
                  <p className="text-[10px] text-t4 leading-none">点按加入房间</p>
                </div>
                <Icon name="chevron-right" size={16} className="text-t5" />
              </Pressable>
            ))}
          </div>
        ) : null}

        {/* 帮助卡 */}
        <Card variant="inset" className="flex flex-col gap-[8px]">
          <p className="text-[12px] font-bold text-t1 leading-none">没有房间码？</p>
          <div className="flex items-start gap-[8px]">
            <Icon name="info" size={14} className="text-t4 shrink-0 mt-[1px]" />
            <Note>让房主在房间里点「邀请」，把小程序码或房间码发给你</Note>
          </div>
          <div className="flex items-start gap-[8px]">
            <Icon name="scan" size={14} className="text-brand shrink-0 mt-[1px]" />
            <Note>也可以直接扫朋友的小程序码进入</Note>
          </div>
          {/* 颜色挂在容器上：`text-brand` 同时是主题里的 26px 字阶类，写在文字上会把字号顶成 26 */}
          <Pressable className="flex items-center gap-[4px] mt-[2px] text-brand" hover="none" onClick={handleBackHome}>
            <p className="text-[11px] font-bold leading-none">返回首页</p>
            <Icon name="chevron-right" size={14} />
          </Pressable>
        </Card>
      </div>

      <div className="spacer" />
    </Screen>
  )
}
