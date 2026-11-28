import {useCallback, useEffect, useState} from 'react'
import Taro from '@tarojs/taro'

import {useAuth} from '@/contexts/AuthContext'
import {uploadAvatar} from '@/utils/avatar'
import {needsProfileOnboarding} from '@/utils/profileOnboarding'
import {errorMessage} from '@/client/bangji'

import {AppButton} from '@/components/ui/AppButton'
import {Field} from '@/components/ui/Form'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {Avatar} from '@/components/Avatar'

interface ProfileEditModalProps {
  visible: boolean
  onClose: () => void
  onSaved?: () => void
  variant?: 'edit' | 'onboard'
  onSkip?: () => void
}

/**
 * 资料编辑弹层（S12 资料卡「编辑」/ 房间内快捷改昵称头像 / 进房自动完善信息）
 * ---------------------------------------------------------------------------
 * v2 统一用底部 Sheet 骨架（02-components §7），不再自绘居中卡片：
 * 底部升起在单手拇指区，也不会把页面内容顶开。
 * 选图沿用原调用：小程序走 chooseAvatar 按钮，其它端走 chooseMedia 后上传。
 */
export function ProfileEditModal({visible, onClose, onSaved, variant = 'edit', onSkip}: ProfileEditModalProps) {
  const {profile, user, updateProfile} = useAuth()
  const isWeapp = Taro.getEnv() === Taro.ENV_TYPE.WEAPP
  const [nickname, setNickname] = useState(profile?.nickname || '')
  const [avatar, setAvatar] = useState(profile?.avatar || '')
  const [saving, setSaving] = useState(false)
  const [avatarFile, setAvatarFile] = useState('')

  // 弹层可能长期挂载在页面里：每次打开都对齐一次最新资料，避免上次编辑残留
  useEffect(() => {
    if (!visible) return
    setNickname(profile?.nickname || '')
    setAvatar(profile?.avatar || '')
    setAvatarFile('')
  }, [visible, profile])

  const handleChooseAvatar = useCallback(
    async (e: any) => {
      const tempPath = e?.detail?.avatarUrl
      if (!tempPath || !user) return
      setAvatarFile(tempPath)
      setAvatar(tempPath)
    },
    [user]
  )

  const pickAvatarH5 = useCallback(async () => {
    if (!user) return
    try {
      const {tempFilePaths} = await Taro.chooseImage({count: 1})
      const path = tempFilePaths[0]
      if (!path) return
      setAvatarFile(path)
      setAvatar(path)
    } catch {
      // 用户取消选图时保留原头像。
    }
  }, [user])

  const handleSave = useCallback(async () => {
    const name = nickname.trim()
    if (!name) {
      Taro.showToast({title: '请输入昵称', icon: 'none'})
      return
    }
    if (saving || !user) return
    // 若头像已上传但昵称保存失败，预览仍可用于重试提交。
    if (variant === 'onboard' && needsProfileOnboarding({nickname: name, avatar})) {
      Taro.showToast({title: '请选择头像或修改昵称', icon: 'none'})
      return
    }
    setSaving(true)
    try {
      if (avatarFile) {
        await uploadAvatar(avatarFile)
        setAvatarFile('')
      }
      const {error} = await updateProfile(name)
      if (error) throw error
      Taro.showToast({title: '已保存', icon: 'success'})
      onSaved?.()
      onClose()
    } catch (error) {
      Taro.showToast({title: errorMessage(error), icon: 'none'})
    } finally {
      setSaving(false)
    }
  }, [nickname, avatar, avatarFile, saving, user, updateProfile, onSaved, onClose, variant])

  const avatarBox = <Avatar src={avatar} name={nickname} size={64} radius={20} brand={!avatar} />

  // 小程序侧用官方 chooseAvatar 按钮（可用微信头像），其它端用 chooseMedia
  const avatarTrigger = isWeapp ? (
    <button
      type="button"
      {...({openType: 'chooseAvatar', onChooseAvatar: handleChooseAvatar} as any)}
      className="block w-[64px] h-[64px] p-0 leading-none break-keep bg-transparent border-0 shrink-0">
      {avatarBox}
    </button>
  ) : (
    <Pressable className="block shrink-0" hover="press" onClick={pickAvatarH5}>
      {avatarBox}
    </Pressable>
  )

  return (
    <Sheet
      visible={visible}
      title={variant === 'onboard' ? '完善个人信息' : '修改我的资料'}
      subtitle={variant === 'onboard' ? '设置头像与昵称，牌友在房间里才认得出你' : '保存后房间内所有人会同步看到'}
      onClose={onClose}
      footer={
        <>
          <AppButton variant="primary" loading={saving} onClick={handleSave}>
            保存
          </AppButton>
          <AppButton variant="secondary" onClick={variant === 'onboard' ? onSkip : onClose}>
            {variant === 'onboard' ? '暂不设置' : '取消'}
          </AppButton>
        </>
      }>
      <div className="flex items-center gap-[14px]">
        {avatarTrigger}
        <div className="flex flex-col gap-[5px] min-w-0">
          <p className="text-[13px] font-bold text-t1 leading-[1.2]">头像</p>
          <p className="text-[10px] text-t3 leading-[1.5]">点击左侧方块，从相册或相机选择</p>
        </div>
      </div>

      <div className="flex flex-col gap-[6px]">
        <p className="text-[10px] text-t4 leading-none">昵称</p>
        <Field value={nickname} onChange={setNickname} placeholder="请输入昵称" maxLength={20} />
      </div>

      <p className="text-[10px] text-t5 leading-[1.5]">头像与昵称会显示在你参与的房间里，随时可以再来修改</p>
    </Sheet>
  )
}
