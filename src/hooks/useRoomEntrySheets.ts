import {useCallback, useState} from 'react'
import {useAuth} from '@/contexts/AuthContext'
import {needsProfileOnboarding} from '@/utils/profileOnboarding'

let sessionSkipped = false

export function useRoomEntrySheets(roomReady: boolean, autoInvite: boolean) {
  const {profile, loading: authLoading} = useAuth()
  const [onboardDismissed, setOnboardDismissed] = useState(false)
  const [inviteRequested, setInviteRequested] = useState(autoInvite)
  const ready = roomReady && !authLoading
  const showOnboard = ready && !onboardDismissed && !sessionSkipped && needsProfileOnboarding(profile)
  const showInvite = ready && !showOnboard && inviteRequested

  const closeOnboard = useCallback(() => setOnboardDismissed(true), [])
  const skipOnboard = useCallback(() => {
    sessionSkipped = true
    closeOnboard()
  }, [closeOnboard])
  const openInvite = useCallback(() => setInviteRequested(true), [])
  const closeInvite = useCallback(() => setInviteRequested(false), [])

  return {showOnboard, closeOnboard, skipOnboard, showInvite, openInvite, closeInvite}
}
