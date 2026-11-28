import {useState, useCallback} from 'react'
import {useAuth} from '@/contexts/AuthContext'
import {needsProfileOnboarding} from '@/utils/profileOnboarding'

// 会话级跳过标记：用户点击"暂不设置"后，本应用生命周期内不再重复弹出
let sessionSkipped = false

// 进房自动完善个人信息：进入房间时若用户信息未完善则自动唤起弹窗
export function useProfileOnboard() {
  const {profile} = useAuth()
  const [showOnboard, setShowOnboard] = useState(false)
  const needsOnboarding = needsProfileOnboarding(profile)

  const triggerCheck = useCallback(() => {
    if (!sessionSkipped && needsOnboarding) setShowOnboard(true)
  }, [needsOnboarding])

  const handleSkip = useCallback(() => {
    sessionSkipped = true
    setShowOnboard(false)
  }, [])

  return {showOnboard: showOnboard && needsOnboarding, setShowOnboard, triggerCheck, handleSkip}
}
