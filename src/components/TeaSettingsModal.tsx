// S20 感谢金设置（房间内）：把 TeaSettingsSheet 的草稿保存成后端规则
// ---------------------------------------------------------------------------
// 导出签名必须与 pages/room、pages/billiards 的调用保持一致
// （visible / roomId / initial / members / onClose / onSaved），这里只负责「落库」这一层。
import {useCallback, useState} from 'react'
import Taro from '@tarojs/taro'

import {updateTeaRule, type TeaConfig} from '@/db/api'
import {TeaSettingsSheet, type TeaMember} from '@/components/TeaSettings'

interface TeaSettingsModalProps {
  visible: boolean
  roomId: string
  initial: TeaConfig
  members: TeaMember[]
  onClose: () => void
  onSaved: () => void
}

export function TeaSettingsModal({visible, roomId, initial, members, onClose, onSaved}: TeaSettingsModalProps) {
  const [saving, setSaving] = useState(false)

  const handleSave = useCallback(
    async (tea: TeaConfig) => {
      if (saving) return
      setSaving(true)
      const res = await updateTeaRule(roomId, tea)
      setSaving(false)
      if (res.error) {
        Taro.showToast({title: res.error, icon: 'none'})
        return
      }
      // 规则只对下一局生效（tea_rule_version 机制），toast 里明确告诉用户
      Taro.showToast({title: '已保存，下一局生效', icon: 'success'})
      onSaved()
      onClose()
    },
    [saving, roomId, onSaved, onClose]
  )

  return (
    <TeaSettingsSheet
      visible={visible}
      initial={initial}
      members={members}
      saving={saving}
      onClose={onClose}
      onSave={handleSave}
    />
  )
}
