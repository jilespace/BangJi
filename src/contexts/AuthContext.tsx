import {createContext, type ReactNode, useCallback, useContext, useEffect, useState, useSyncExternalStore} from 'react'
import {errorMessage, loadProfile, type ProfileResponse, request, scoreboardAccountId, subscribeToSession, uploadProfileWithAvatar} from '@/client/bangji'
import type {Profile} from '@/db/types'

interface AuthContextType {
  user: {id: string} | null
  profile: Profile | null
  loading: boolean
  authError: string | null
  refreshProfile: () => Promise<void>
  updateProfile: (nickname: string, avatarFile?: string) => Promise<{error: Error | null}>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function toProfile(profile: ProfileResponse): Profile {
  return {id: String(profile.userId), nickname: profile.nickname, avatar: profile.avatarUrl || '', configured: profile.configured}
}

export function AuthProvider({children}: {children: ReactNode}) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState<string | null>(null)

  const refreshProfile = useCallback(async () => {
    setLoading(true)
    try {
      setProfile(toProfile(await loadProfile()))
      setAuthError(null)
    } catch (error) {
      setAuthError(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }, [])

  const updateProfile = useCallback(async (nickname: string, avatarFile?: string) => {
    try {
      const updated = avatarFile
        ? await uploadProfileWithAvatar(nickname, avatarFile)
        : await request<ProfileResponse>('/profile', 'PUT', {nickname})
      setProfile(toProfile(updated))
      setAuthError(null)
      return {error: null}
    } catch (error) {
      return {error: new Error(errorMessage(error))}
    }
  }, [])

  useEffect(() => {
    void refreshProfile()
  }, [refreshProfile])

  return (
    <AuthContext.Provider value={{user: profile, profile, loading, authError, refreshProfile, updateProfile}}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}

export function useScoreboardAccount() {
  return useSyncExternalStore(subscribeToSession, scoreboardAccountId)
}
