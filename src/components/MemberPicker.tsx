// 成员选择器（S17 / S20 / 转让房主共用）· v2 底部 sheet 骨架
import {useState} from 'react'
import {Image} from '@tarojs/components'

import {Icon} from '@/components/ui/Icon'
import {Pressable} from '@/components/ui/Pressable'
import {cx} from '@/utils/cx'

export interface MemberWithProfile {
  openid: string
  nickname: string
  avatar: string
}

interface MemberPickerProps {
  visible: boolean
  members: MemberWithProfile[]
  selected: string | null
  title?: string
  onClose: () => void
  onSelect: (openid: string) => void
}

/**
 * 成员选择器
 * ---------------------------------------------------------------------------
 * props 签名保持原样（room / billiards 页也在用），只换 v2 视觉。
 * 为什么不用 <Sheet>：本组件会被别的弹层（S17 记一笔）盖在自己上面，
 * 而 .sheet 的 z-index 是固定的 41，只能自己画一层 z-[60] 的浮层才压得住。
 */
export function MemberPicker({visible, members, selected, title = '为谁下注？', onClose, onSelect}: MemberPickerProps) {
  if (!visible) return null

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-canvas/75" onClick={onClose} />
      <div className="absolute bottom-0 left-0 right-0 flex flex-col max-h-[70vh] rounded-t-[26px] bg-surface px-[20px] pb-[21px]">
        <div className="sheet__grip" />
        <div className="sheet__head">
          <p className="sheet__title">{title}</p>
          <Pressable className="icon-btn icon-btn--30 icon-btn--raised" hover="none" stop onClick={onClose}>
            <Icon name="close" size={16} />
          </Pressable>
        </div>
        <div className="flex flex-col gap-[6px] overflow-y-auto">
          {members.length === 0 ? (
            <p className="text-[11px] text-t4 leading-[1.6] py-[18px] text-center">房间内还没有可选成员</p>
          ) : null}
          {members.map((member) => {
            const active = selected === member.openid
            return (
              <Pressable
                key={member.openid}
                className={cx(
                  'flex items-center gap-[12px] h-[56px] px-[10px] rounded-[14px]',
                  active ? 'bg-brand-softer border border-brand' : 'bg-surface2 border border-line-weak'
                )}
                hover="press"
                onClick={() => onSelect(member.openid)}>
                <PickerAvatar src={member.avatar} />
                <p className="text-[14px] font-bold text-t1 leading-[1.2] flex-1 min-w-0 ellipsis">{member.nickname}</p>
                {active ? <Icon name="check" size={18} className="text-brand shrink-0" /> : null}
              </Pressable>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/** 32px 圆角方形头像（房内头像不用正圆，01-tokens §3.3） */
function PickerAvatar({src}: {src: string}) {
  const [failed, setFailed] = useState(false)
  const show = !!src && !failed

  return (
    <div className="flex items-center justify-center w-[32px] h-[32px] shrink-0 overflow-hidden rounded-[12px] bg-raised">
      {show ? (
        <Image src={src} mode="aspectFill" className="w-full h-full" onError={() => setFailed(true)} />
      ) : (
        <Icon name="user" size={16} className="text-t5" />
      )}
    </div>
  )
}
