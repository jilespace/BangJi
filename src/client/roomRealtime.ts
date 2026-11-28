import type Taro from '@tarojs/taro'
import {connectBangjiRoomSocket, subscribeToSession} from './bangji'
import {getRoomView} from '@/db/roomData'

const RETRY_DELAYS = [1000, 2000, 4000, 8000, 15000, 30000]
const CONNECT_TIMEOUT = 5000
const HEARTBEAT_INTERVAL = 15000
const HEARTBEAT_TIMEOUT = 35000
const FALLBACK_INTERVAL = 2500
const RECONCILE_INTERVAL = 30000

type View = Awaited<ReturnType<typeof getRoomView>>
type Timer = ReturnType<typeof setTimeout>
type Notice = {type: 'room.version'; revision: number} | {type: 'room.profile'}

function readNotice(data: unknown, roomId: string): Notice | null {
  if (typeof data !== 'string') return null
  try {
    const payload: {type?: unknown; roomId?: unknown; revision?: unknown} | null = JSON.parse(data)
    if (payload?.roomId !== roomId) return null
    if (payload.type === 'room.profile') return {type: 'room.profile'}
    const {revision} = payload
    if (payload.type === 'room.version' && typeof revision === 'number' && Number.isSafeInteger(revision) && revision > 0) {
      return {type: 'room.version', revision}
    }
    return null
  } catch {
    return null
  }
}

function closeSocket(task: Taro.SocketTask | undefined | null) {
  try {
    task?.close({code: 1000})
  } catch {
    // 微信可能已关闭该任务。
  }
}

function watchRoom(
  roomId: string,
  onNotice: (notice: Notice) => void,
  onConnected: (connected: boolean) => void
) {
  interface Connection {
    task?: Taro.SocketTask
    connected: boolean
    deadline?: Timer
    heartbeat?: ReturnType<typeof setInterval>
  }

  let stopped = false
  let connection: Connection | undefined
  let retry: Timer | undefined
  let failedAttempts = 0

  function release(current: Connection) {
    connection = undefined
    clearTimeout(current.deadline)
    clearInterval(current.heartbeat)
    closeSocket(current.task)
  }

  function closed(current: Connection) {
    if (connection !== current) return
    release(current)
    const delay = RETRY_DELAYS[Math.min(failedAttempts++, RETRY_DELAYS.length - 1)]
    retry = setTimeout(connect, delay)
    if (current.connected) onConnected(false)
  }

  function connect() {
    if (stopped) return
    const current: Connection = {connected: false}
    connection = current
    current.deadline = setTimeout(() => closed(current), CONNECT_TIMEOUT)

    void connectBangjiRoomSocket(roomId).then((task) => {
      if (connection !== current) {
        closeSocket(task)
        return
      }
      if (!task) {
        release(current)
        return
      }

      current.task = task
      const sendPing = () => {
        if (connection !== current) return
        try {
          task.send({data: 'ping', fail: () => closed(current)})
        } catch {
          closed(current)
        }
      }
      const startHeartbeat = () => {
        if (connection !== current || current.heartbeat !== undefined) return
        current.heartbeat = setInterval(sendPing, HEARTBEAT_INTERVAL)
        sendPing()
      }

      task.onClose(() => closed(current))
      task.onError(() => closed(current))
      task.onMessage(({data}) => {
        if (connection !== current) return
        const notice = readNotice(data, roomId)
        if (!notice) return
        if (notice.type === 'room.version') {
          clearTimeout(current.deadline)
          current.deadline = setTimeout(() => closed(current), HEARTBEAT_TIMEOUT)
          if (!current.connected) {
            current.connected = true
            failedAttempts = 0
            onConnected(true)
            startHeartbeat()
          }
        }
        onNotice(notice)
      })
      task.onOpen(startHeartbeat)
      // 拿到 SocketTask 时连接可能已经打开。
      if (task.readyState === (task.OPEN ?? 1)) startHeartbeat()
    }).catch(() => closed(current))
  }

  const unsubscribe = subscribeToSession(() => {
    clearTimeout(retry)
    const current = connection
    if (current) {
      release(current)
      if (current.connected) onConnected(false)
    }
    failedAttempts = 0
    connect()
  })
  connect()

  return () => {
    stopped = true
    unsubscribe()
    clearTimeout(retry)
    if (connection) release(connection)
  }
}

export function startRoomSync(roomId: string, onView: (view: View) => void, onError: (error: unknown) => void) {
  let stopped = false
  let polling = !!roomId
  let connected = false
  let poll: Timer | undefined
  let closeWatcher: (() => void) | undefined
  let request: Promise<void> | undefined
  let refreshQueued = false
  let revision = 0
  let requestedRevision = 0
  let queuedRevision = 0

  function schedulePoll() {
    clearTimeout(poll)
    if (stopped || !polling) return
    poll = setTimeout(() => {
      if (!request) void refresh()
      schedulePoll()
    }, connected ? RECONCILE_INTERVAL : FALLBACK_INTERVAL)
  }

  function drain() {
    if (request) return request
    request = Promise.resolve().then(async () => {
      try {
        while (!stopped && (refreshQueued || queuedRevision > revision)) {
          refreshQueued = false
          requestedRevision = queuedRevision
          queuedRevision = 0
          try {
            const view = roomId ? await getRoomView(roomId) : null
            if (stopped) return
            if (view && view.revision < revision) continue
            revision = view?.revision ?? 0
            onView(view)
            if (view?.room.status === 'active') {
              if (!polling) {
                polling = true
                schedulePoll()
              }
              closeWatcher ??= watchRoom(roomId, handleNotice, handleConnection)
            } else {
              closeWatcher?.()
              closeWatcher = undefined
              connected = false
              polling = false
              queuedRevision = 0
              schedulePoll()
            }
          } catch (error) {
            if (!stopped) onError(error)
          }
        }
      } finally {
        request = undefined
        requestedRevision = 0
      }
    })
    return request
  }

  function refresh() {
    refreshQueued = true
    return drain()
  }

  function handleNotice(notice: Notice) {
    if (notice.type === 'room.profile') {
      void refresh()
    } else if (notice.revision > Math.max(revision, requestedRevision, queuedRevision)) {
      queuedRevision = notice.revision
      void drain()
    }
  }

  function handleConnection(healthy: boolean) {
    connected = healthy
    schedulePoll()
    void refresh()
  }

  schedulePoll()
  void refresh()
  return {
    refresh,
    stop() {
      stopped = true
      clearTimeout(poll)
      closeWatcher?.()
    }
  }
}
