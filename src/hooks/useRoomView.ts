import {useCallback, useEffect, useRef, useState} from 'react'
import {useDidHide, useDidShow} from '@tarojs/taro'
import {errorMessage} from '@/client/bangji'
import {startRoomSync} from '@/client/roomRealtime'
import {type getRoomView, profileMapOf} from '@/db/roomData'
import {reuseRoomAvatarUrl} from '@/utils/roomAvatar'

type View = Awaited<ReturnType<typeof getRoomView>>

export function useRoomView(roomId: string) {
  const [view, setView] = useState<View>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [visibility, setVisibility] = useState({visible: true})
  const sync = useRef<ReturnType<typeof startRoomSync> | null>(null)

  const refresh = useCallback(async () => {
    await sync.current?.refresh()
  }, [])

  useDidShow(() => setVisibility((current) => current.visible ? current : {visible: true}))
  useDidHide(() => {
    sync.current?.stop()
    sync.current = null
    setVisibility((current) => current.visible ? {visible: false} : current)
  })
  useEffect(() => {
    if (!visibility.visible) return
    const current = startRoomSync(roomId, (next) => {
      setView((previous) => {
        if (!previous || !next || previous.room.room_id !== next.room.room_id) return next
        if (next.revision < previous.revision) return previous

        const previousProfiles = profileMapOf(previous.profiles)
        const profiles = next.profiles.map((profile) => {
          const avatar = reuseRoomAvatarUrl(previousProfiles[profile.id]?.avatar, profile.avatar)
          return avatar === profile.avatar ? profile : {...profile, avatar}
        })
        return {...next, profiles}
      })
      setLoadError('')
      setLoading(false)
    }, (error) => {
      setLoadError(errorMessage(error))
      setLoading(false)
    })
    sync.current = current
    return () => {
      sync.current = null
      current.stop()
    }
  }, [visibility, roomId])

  return {view: view?.room.room_id === roomId ? view : null, loading, loadError, refresh}
}
