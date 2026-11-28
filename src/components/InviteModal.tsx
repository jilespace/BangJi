// S18 · 邀请好友进房（sheet，03-pages §S18）
import {useCallback, useEffect, useRef, useState} from 'react'
import Taro from '@tarojs/taro'
import {Image} from '@tarojs/components'

import {InlineLoading} from '@/components/ui/Loading'
import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {getRoomInvite, type Invite} from '@/db/api'
import {useAuth} from '@/contexts/AuthContext'
import type {Room} from '@/db/types'
import {formatRoomCode} from '@/utils/format'

export function InviteButton({onClick}: {onClick: () => void}) {
  return (
    <Pressable
      className="flex items-center gap-[5px] h-[32px] px-[12px] rounded-[16px] bg-raised"
      onClick={onClick}>
      <Icon name="share" size={14} className="text-t2" />
      <p className="text-[11px] text-t1 leading-none">邀请</p>
    </Pressable>
  )
}

interface InviteModalProps {
  visible: boolean
  onClose: () => void
  room: Room | null
  memberCount: number
  roundNo: number
}

/**
 * 邀请（S18）
 * ---------------------------------------------------------------------------
 * 结构：标题 + 副标题 → 二维码白卡 188 r18（生成中骨架 / 失败给房间码 + 重试）
 * → 房间码行（复制）→ 分享到群聊 → 脚注。
 *
 * 分享按钮必须是原生 <button open-type="share">：小程序只认这个才唤起转发面板，
 * 视觉由内部的 .btn.btn--primary 保证与设计稿一致（外层 button 的默认外观全部覆盖掉）。
 */
export function InviteModal({visible, onClose, room}: InviteModalProps) {
  const {user} = useAuth()
  const [invite, setInvite] = useState<Invite | null>(null)
  const [qrError, setQrError] = useState(false)
  const [busy, setBusy] = useState(false)
  const sequence = useRef(0)
  const roomId = room?.room_id ?? ''
  const roomCode = room?.room_code ?? ''
  const owner = !!room && room.owner_openid === user?.id

  const loadQr = useCallback(async (regenerate = false) => {
    if (!roomId) return
    const requestNo = ++sequence.current
    setBusy(true)
    setQrError(false)
    setInvite(null)
    const result = await getRoomInvite(roomId, regenerate)
    if (requestNo !== sequence.current) return
    if (result.ok) setInvite(result.data)
    else setQrError(true)
    setBusy(false)
  }, [roomId])

  useEffect(() => {
    if (visible) void loadQr()
    return () => {++sequence.current}
  }, [visible, loadQr])

  const copyCode = useCallback(async () => {
    if (!roomCode) return
    await Taro.setClipboardData({data: roomCode})
    Taro.showToast({title: '房间码已复制', icon: 'none'})
  }, [roomCode])

  return (
    <Sheet
      visible={visible}
      title="邀请好友进房"
      subtitle="扫码或输入房间码，好友即可加入"
      onClose={onClose}
      footer={
        <>
          <button
            type="button"
            {...({openType: 'share', hoverClass: 'none'} as any)}
            className="w-full p-0 m-0 bg-transparent border-0 rounded-[16px] leading-normal after:border-0">
            {/* 原生 button 只负责 open-type，视觉交给 .btn.btn--primary，保证与设计稿 1:1 */}
            <div className="btn btn--primary">
              <p className="leading-none">分享到群聊</p>
            </div>
          </button>
          {owner ? (
            <Pressable disabled={busy} className="h-[38px] flex items-center justify-center" onClick={() => loadQr(true)}>
              <p className="text-[11px] text-t2">重新生成邀请码</p>
            </Pressable>
          ) : null}
          <p className="sheet__foot-note">邀请码 7 天有效 · 房间码可手动输入</p>
        </>
      }>
      {/* 二维码白卡 188 r18：生成中 / 失败都在这张卡里就地表达 */}
      <div className="flex justify-center">
        {invite && !qrError ? (
          <div className="w-[188px] h-[188px] rounded-[18px] bg-t1 overflow-hidden">
            <Image src={invite.url} mode="aspectFit" onError={() => setQrError(true)} className="w-full h-full" />
          </div>
        ) : qrError ? (
          <div className="flex flex-col items-center justify-center gap-[10px] w-[188px] h-[188px] rounded-[18px] bg-surface2 border border-line-weak">
            <p className="text-[10px] leading-none text-t4">房间码</p>
            <p className="num text-[24px] font-bold leading-none tracking-[3px] text-t1">{formatRoomCode(roomCode)}</p>
            <Pressable
              className="flex items-center justify-center h-[32px] px-[14px] rounded-full border border-line-strong"
              hover="none"
              onClick={() => loadQr()}>
              <p className="text-[11px] leading-none text-t2">重新生成</p>
            </Pressable>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center gap-[10px] w-[188px] h-[188px] rounded-[18px] bg-surface2 border border-line-weak">
            <InlineLoading />
            <p className="text-[10px] leading-none text-t4">正在获取邀请码</p>
          </div>
        )}
      </div>

      {/* 房间码行（设计稿 2:1951：pad 16/12，r14；右侧是文字「复制」而不是图标按钮） */}
      <div className="card card--inset flex items-center justify-between gap-[10px] px-[16px] py-[12px]">
        <div className="flex flex-col gap-[3px] min-w-0">
          <p className="text-[8px] leading-none tracking-[1.3px] text-t4">ROOM CODE · 房间码</p>
          <p className="num text-[24px] font-bold leading-none text-t1 tracking-[3px]">{formatRoomCode(roomCode)}</p>
        </div>
        <Pressable
          className="flex items-center justify-center h-[34px] px-[12px] shrink-0 rounded-[10px] bg-raised2"
          hover="press"
          onClick={copyCode}>
          <p className="text-[11px] leading-none font-medium text-brand">复制</p>
        </Pressable>
      </div>
    </Sheet>
  )
}
