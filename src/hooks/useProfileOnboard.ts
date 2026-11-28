import {useState, useCallback} from 'react'
import {useAuth} from '@/contexts/AuthContext'

// 会话级跳过标记：用户点击"暂不设置"后，本应用生命周期内不再重复弹出
let sessionSkipped = false

// 进房自动完善个人信息：进入房间时若用户信息未完善则自动唤起弹窗
export function useProfileOnboard() {
  const {profile} = useAuth()
  const [showOnboard, setShowOnboard] = useState(false)

  const isIncomplete = useCallback(() => {
    return !!profile && !profile.configured
  }, [profile])

  const triggerCheck = useCallback(() => {
    if (sessionSkipped) return
    if (isIncomplete()) setShowOnboard(true)
  }, [isIncomplete])

  const handleSkip = useCallback(() => {
    sessionSkipped = true
    setShowOnboard(false)
  }, [])

  return {showOnboard, setShowOnboard, triggerCheck, handleSkip}
}