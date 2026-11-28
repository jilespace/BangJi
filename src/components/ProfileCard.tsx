import {useState} from 'react'

import {useAuth} from '@/contexts/AuthContext'

import {Avatar} from './Avatar'
import {ProfileEditModal} from './ProfileEditModal'
import {Card} from './ui/Card'
import {Pressable} from './ui/Pressable'
import {SectionTitle} from './ui/Typography'

interface ProfileCardProps {
  variant?: 'home' | 'mine'
  onSaved?: () => void
  /**
   * 外部入口（S12 页头「设置」）复用同一个编辑弹层时传进来；
   * 不传则资料卡自己弹（加入房间等页面的用法保持原样）。
   */
  onEdit?: () => void
}

/**
 * 把 uuid 里的十六进制抽前 4 位当展示用短 ID（纯装饰，不是业务主键）。
 * 设计稿示例 `ID 0x8f3a`，这里保持同样的 `0x` 形态，读起来像设备号。
 */
function shortId(id?: string): string {
  const hex = (id || '').replace(/[^0-9a-f]/gi, '').toLowerCase()
  return hex ? `0x${hex.slice(0, 4)}` : '0x----'
}

/**
 * 资料卡（S12 资料区 / S9 完善资料）
 * ---------------------------------------------------------------------------
 * 结构依据设计稿 node 2:1307：p16 r20，左头像 56 r18、中间昵称 18 Black + 微信息 10、
 * 右侧「编辑」32 高描边胶囊（设计稿是文字胶囊，不是齿轮图标，避免和页头设置重复）。
 * 编辑能力收敛到 <ProfileEditModal>（Sheet），本组件只负责展示与开弹层。
 */
export function ProfileCard({variant = 'mine', onSaved, onEdit}: ProfileCardProps) {
  const {profile} = useAuth()
  const [editing, setEditing] = useState(false)

  const hasAvatar = !!profile?.avatar
  const nickname = (profile?.nickname || '').trim()
  const nicknameReady = !!nickname && nickname !== '微信用户'
  const profileReady = hasAvatar && nicknameReady

  const openEdit = () => {
    if (onEdit) onEdit()
    else setEditing(true)
  }

  return (
    <div className="flex flex-col gap-[10px]">
      {variant === 'home' ? (
        <div className="flex flex-col gap-[4px]">
          <SectionTitle label="PROFILE · 我的资料" />
          <p className="text-[10px] text-t3 leading-[1.6]">设置头像与昵称，牌友在房间里才认得出你</p>
        </div>
      ) : null}

      <Card className="p-[16px] rounded-[20px]">
        <div className="flex items-center gap-[14px]">
          <Avatar src={profile?.avatar} size={56} radius={18} brand={!hasAvatar} />

          <div className="flex flex-1 flex-col gap-[5px] min-w-0">
            <p className="text-[18px] font-black text-t1 leading-[1.15] ellipsis">{nickname || '未设置昵称'}</p>
            <p className="num text-[10px] text-t3 leading-none tracking-[0.4px]">
              ID {shortId(profile?.id)} · {profileReady ? '已设置头像昵称' : '待完善头像昵称'}
            </p>
          </div>

          {/* 视觉 46×32，外层 p6 撑到 44 高的最小可点区域（04-handoff §8） */}
          <Pressable className="flex items-center justify-center p-[6px] -mr-[6px] shrink-0" hover="press" stop onClick={openEdit}>
            <div className="flex items-center justify-center h-[32px] px-[12px] rounded-[10px] border border-line-strong">
              <p className="text-[11px] text-t2 leading-none">编辑</p>
            </div>
          </Pressable>
        </div>
      </Card>

      {onEdit ? null : (
        <ProfileEditModal visible={editing} onClose={() => setEditing(false)} onSaved={onSaved} />
      )}
    </div>
  )
}
