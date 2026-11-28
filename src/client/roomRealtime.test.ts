import assert from 'node:assert/strict'
import {createRequire, Module} from 'node:module'
import test, {beforeEach, type TestContext} from 'node:test'

const require = createRequire(import.meta.url)
const taroPath = require.resolve('@tarojs/taro')
const taro = new Module(taroPath)
const requests: {url: string; header: {Authorization: string}}[] = []
const sockets: FakeSocket[] = []
let revision: number
let archived: boolean
let visible: boolean
let platform: string
let socketAttempts: number
let rejectNextConnection: boolean
let connectionGate: Promise<void> | undefined
let nextSnapshotGate: Promise<void> | undefined
let pendingReads: number
let maxPendingReads: number

class FakeSocket {
  readonly OPEN = 1
  readyState = 0
  closed = false
  sent: string[] = []
  private openCallback?: () => void
  private closeCallback?: () => void
  private errorCallback?: () => void
  private messageCallback?: (message: {data: string}) => void

  onOpen(callback: () => void) {
    this.openCallback = callback
  }

  onClose(callback: () => void) {
    this.closeCallback = callback
  }

  onError(callback: () => void) {
    this.errorCallback = callback
  }

  onMessage(callback: (message: {data: string}) => void) {
    this.messageCallback = callback
  }

  send({data}: {data: string}) {
    this.sent.push(data)
  }

  close() {
    this.closed = true
    this.readyState = 3
    this.closeCallback?.()
  }

  open() {
    this.readyState = this.OPEN
    this.openCallback?.()
  }

  fail() {
    this.errorCallback?.()
  }

  message(data: string) {
    this.messageCallback?.({data})
  }

  version(revision: number, roomId = '101') {
    this.message(JSON.stringify({type: 'room.version', roomId, revision}))
  }
}

const tea = {enabled: false, mode: 'fixed', ratio: 0, fixed: 0, cap: 0, recipientId: null, version: 1}
const createdAt = '2026-11-29T12:00:00'

taro.exports = {
  ENV_TYPE: {WEAPP: 'weapp'},
  getEnv: () => platform,
  getStorageSync: () => 'fixture-token',
  async connectSocket({url, header}: typeof requests[number]) {
    requests.push({url, header})
    socketAttempts++
    if (rejectNextConnection) {
      rejectNextConnection = false
      throw new Error('upgrade unavailable')
    }
    const socket = new FakeSocket()
    sockets.push(socket)
    await connectionGate
    return socket
  },
  async request({url, method, header}: typeof requests[number] & {method: string}) {
    assert.equal(new URL(url).pathname, '/api/bangji/rooms/101')
    assert.equal(method, 'GET')
    requests.push({url, header})
    const snapshot = visible ? {
      room: {
        id: 101, roomCode: '654321', name: '房间', gameType: 'zjh', ownerId: 21,
        status: archived ? 'archived' : 'active', roundNo: 1,
        playedCount: 1, revision, teaFund: 0, createdAt, archivedAt: archived ? createdAt : null
      },
      rules: {denominations: [], proxyMode: false, tea, billiards: {}, ledger: {}},
      me: {leftAt: null}, members: [], recentEvents: [], currentBets: [], recentTransfers: [],
      lastSettlement: null, match: null, pot: 0, roundTea: tea, totalSettledPot: 0, teaCollectedRounds: 0
    } : null
    const gate = nextSnapshotGate
    nextSnapshotGate = undefined
    maxPendingReads = Math.max(maxPendingReads, ++pendingReads)
    await gate
    pendingReads--
    return snapshot
      ? {statusCode: 200, data: {code: 200, data: snapshot}}
      : {statusCode: 404, data: {code: 404, msg: '房间不存在'}}
  }
}
taro.loaded = true
require.cache[taroPath] = taro

const {assetUrl}: typeof import('./bangji') = require('./bangji')
const {startRoomSync}: typeof import('./roomRealtime') = require('./roomRealtime')
const snapshots = () => requests.filter(({url}) => /^https?:/.test(url)).length
const settle = () => new Promise<void>((resolve) => setImmediate(resolve))

beforeEach(() => {
  requests.length = sockets.length = 0
  revision = 1
  archived = false
  visible = true
  platform = 'weapp'
  socketAttempts = pendingReads = maxPendingReads = 0
  rejectNextConnection = false
  connectionGate = nextSnapshotGate = undefined
})

async function start(t: TestContext) {
  t.mock.timers.enable({apis: ['setTimeout', 'setInterval']})
  const versions: (number | null)[] = []
  const errors: unknown[] = []
  const sync = startRoomSync('101', (view) => versions.push(view?.revision ?? null), (error) => errors.push(error))
  t.after(sync.stop)
  await settle()
  return {sync, versions, errors}
}

async function tick(t: TestContext, delay: number) {
  t.mock.timers.tick(delay)
  await settle()
}

async function ready() {
  sockets[0].open()
  sockets[0].version(revision)
  await settle()
  return sockets[0]
}

test('首个快照验证房间后以 Bearer 握手，版本推送和资料通知立即拉快照', async (t) => {
  const {versions, errors} = await start(t)
  assert.equal(snapshots(), 1)
  assert.deepEqual(requests[1], {
    url: assetUrl('/api/bangji/ws/rooms?roomId=101').replace(/^http(s?):/, 'ws$1:'),
    header: {Authorization: 'Bearer fixture-token'}
  })
  const socket = await ready()
  assert.deepEqual(socket.sent, ['ping'])
  assert.equal(snapshots(), 2)
  await tick(t, 2500)
  assert.equal(snapshots(), 2)

  revision = 3
  socket.version(3, '102')
  socket.message('bad payload')
  await settle()
  assert.equal(snapshots(), 2)
  socket.version(3)
  socket.version(2)
  socket.version(3)
  await settle()
  assert.deepEqual(versions, [1, 1, 3])
  socket.message(JSON.stringify({type: 'room.profile', roomId: '101'}))
  await settle()
  assert.deepEqual(versions, [1, 1, 3, 3])
  assert.deepEqual(errors, [])
})

test('在途读取合并重复通知，手动刷新等待后续读取并且版本不会倒退', async (t) => {
  const {sync, versions} = await start(t)
  const socket = await ready()
  let release!: () => void
  nextSnapshotGate = new Promise<void>((resolve) => { release = resolve })
  const inFlight = sync.refresh()
  await settle()
  revision = 3
  socket.version(2)
  socket.version(3)
  socket.version(3)
  const manual = sync.refresh()
  release()
  await Promise.all([inFlight, manual])
  assert.deepEqual(versions, [1, 1, 1, 3])
  assert.equal(maxPendingReads, 1)
  revision = 2
  await sync.refresh()
  assert.equal(versions.at(-1), 3)
})

test('升级失败继续轮询，重连成功补拉；断开时恢复快速轮询', async (t) => {
  rejectNextConnection = true
  const {versions} = await start(t)
  assert.equal(socketAttempts, 1)
  revision = 2
  await tick(t, 1000)
  assert.equal(socketAttempts, 2)
  await tick(t, 1500)
  assert.equal(versions.at(-1), 2)

  await ready()
  assert.equal(snapshots(), 3)
  sockets[0].fail()
  await settle()
  assert.equal(snapshots(), 4)
  revision = 3
  await tick(t, 1000)
  await tick(t, 1500)
  assert.equal(versions.at(-1), 3)
  assert.equal(socketAttempts, 3)
  sockets[1].open()
  revision = 4
  sockets[1].version(4)
  await settle()
  assert.equal(versions.at(-1), 4)
})

test('心跳超时退出连接并再次尝试，已归档房间停止 socket 和轮询', async (t) => {
  const {versions} = await start(t)
  const socket = await ready()
  await tick(t, 15000)
  assert.deepEqual(socket.sent, ['ping', 'ping'])
  await tick(t, 15000)
  assert.equal(snapshots(), 3)
  await tick(t, 5000)
  assert.equal(socket.closed, true)
  assert.equal(snapshots(), 4)
  revision = 2
  archived = true
  await tick(t, 1000)
  assert.equal(socketAttempts, 2)
  sockets[1].version(2)
  await settle()
  assert.equal(versions.at(-1), 2)
  assert.equal(sockets[1].closed, true)
  const settled = snapshots()
  await tick(t, 60000)
  assert.equal(socketAttempts, 2)
  assert.equal(snapshots(), settled)
})

test('页面退出废弃在途快照与旧回调，H5 不发起连接', async (t) => {
  platform = 'web'
  const {sync, versions} = await start(t)
  await tick(t, 2500)
  assert.equal(socketAttempts, 0)
  assert.equal(snapshots(), 2)
  let release!: () => void
  nextSnapshotGate = new Promise<void>((resolve) => { release = resolve })
  revision = 2
  const pending = sync.refresh()
  await settle()
  sync.stop()
  release()
  await pending
  await tick(t, 60000)
  assert.equal(snapshots(), 3)
  assert.deepEqual(versions, [1, 1])
})

test('快照确认房间不可用后关闭连接，不再接收通知或计划读取', async (t) => {
  const {versions} = await start(t)
  const socket = await ready()
  visible = false
  socket.version(2)
  await settle()
  assert.deepEqual(versions, [1, 1, null])
  assert.equal(socket.closed, true)
  socket.version(3)
  await tick(t, 60000)
  assert.equal(snapshots(), 3)
  assert.equal(socketAttempts, 1)
})

test('退出时关闭迟到的 SocketTask，回到前台由新快照重新订阅', async (t) => {
  let release!: () => void
  connectionGate = new Promise<void>((resolve) => { release = resolve })
  const {sync, versions} = await start(t)
  sync.stop()
  release()
  await settle()
  assert.equal(sockets[0].closed, true)
  await tick(t, 10000)
  assert.deepEqual(versions, [1])
  assert.equal(socketAttempts, 1)

  revision = 3
  const restored: (number | null)[] = []
  const resumed = startRoomSync('101', (view) => restored.push(view?.revision ?? null), assert.fail)
  t.after(resumed.stop)
  await settle()
  assert.deepEqual(restored, [3])
  assert.equal(socketAttempts, 2)
  sockets[0].version(4)
  await settle()
  assert.deepEqual(restored, [3])
})
