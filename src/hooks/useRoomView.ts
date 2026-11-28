import {useCallback, useEffect, useRef, useState} from 'react'
import {useDidHide, useDidShow} from '@tarojs/taro'
import {errorMessage} from '@/client/bangji'
import {getRoomView} from '@/db/roomData'

type View = Awaited<ReturnType<typeof getRoomView>>

export function useRoomView(roomId: string) {
  const [view, setView] = useState<View>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [visible, setVisible] = useState(true)
  const counter = useRef(0)
  const inFlight = useRef(false)

  const refresh = useCallback(async () => {
    const sequence = ++counter.current
    inFlight.current = true
    try {
      const next = roomId ? await getRoomView(roomId) : null
      if (sequence !== counter.current) return
      setView(next)
      setLoadError('')
    } catch (error) {
      if (sequence === counter.current) setLoadError(errorMessage(error))
    } finally {
      if (sequence === counter.current) {
        inFlight.current = false
        setLoading(false)
      }
    }
  }, [roomId])

  useDidShow(() => setVisible(true))
  useDidHide(() => setVisible(false))
  useEffect(() => {
    if (!visible) return
    void refresh()
    const timer = setInterval(() => {
      if (!inFlight.current) void refresh()
    }, 2500)
    return () => {
      ++counter.current
      inFlight.current = false
      clearInterval(timer)
    }
  }, [visible, refresh])

  return {view, loading, loadError, refresh}
}
