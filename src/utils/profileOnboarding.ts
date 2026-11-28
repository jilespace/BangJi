import type {Profile} from '@/db/types'

export function needsProfileOnboarding(profile: Pick<Profile, 'nickname' | 'avatar'> | null): boolean {
  if (!profile || profile.avatar.trim()) return false

  const nickname = profile.nickname.trim()
  return !nickname || nickname === '微信用户' || /^玩家[0-9A-F]{4}$/.test(nickname)
}
