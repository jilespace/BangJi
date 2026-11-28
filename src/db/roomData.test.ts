import assert from 'node:assert/strict'
import {createRequire, Module} from 'node:module'
import test from 'node:test'
import type {RoomEvent} from './roomData'

const require = createRequire(import.meta.url)
const taroPath = require.resolve('@tarojs/taro')
const taro = new Module(taroPath)
const requests: string[] = []
const createdAt = '2026-11-29T10:10:00'
const tea = {enabled: false, mode: 'fixed' as const, ratio: 0, fixed: 0, cap: 0, recipientId: null, version: 1}
const games: Extract<RoomEvent, {kind: 'game'}>[] = Array.from({length: 31}, (_, i) => ({
  id: 31 - i, actorId: 1, groupNo: 1, sequenceNo: 31 - i,
  createdAt, revokedAt: null, revokedBy: null, kind: 'game',
  detail: {
    winnerSide: 'a', winners: [1], surplusBalls: 0, cards: 1, net: 1, scoreDelta: {1: 1, 2: -1},
    teaAmount: 0, teaRecipientId: null, teaRule: tea, elasticHandicap: 0
  }
}))
const snapshot = {
  room: {
    id: 7, roomCode: '123456', name: '台球房', gameType: 'billiards8', ownerId: 1, status: 'active',
    roundNo: 1, playedCount: 31, revision: 32, teaFund: 0, createdAt, archivedAt: null
  },
  rules: {denominations: [], proxyMode: false, tea, billiards: {}, ledger: {}},
  match: {
    matchNo: 1, mode: '1v1', sideA: [1], sideB: [2], scoreA: 31, scoreB: 0, status: 'playing',
    staticHandicap: 'none', staticValue: 0, breakerId: null
  },
  me: {leftAt: null}, members: [], recentEvents: games.slice(0, 30),
  currentBets: [], lastSettlement: null, recentTransfers: [], pot: 0, roundTea: tea,
  totalSettledPot: 0, teaCollectedRounds: 0
}
let snapshotResponse: object = snapshot

taro.exports = {
  getStorageSync: () => 'test-session',
  async request({url}: {url: string}) {
    const request = new URL(url)
    const path = request.pathname
    requests.push(path)
    if (path === '/api/bangji/rooms/7') {
      return {statusCode: 200, data: {code: 200, data: snapshotResponse}}
    }
    assert.equal(path, '/api/bangji/rooms/7/events')
    if (!request.searchParams.has('kind')) {
      return {statusCode: 200, data: {code: 200, data: {items: games.slice(-1), nextBeforeId: null}}}
    }
    assert.equal(request.searchParams.get('kind'), 'game')
    assert.equal(request.searchParams.get('groupNo'), '1')
    return {statusCode: 200, data: {code: 200, data: {items: games, nextBeforeId: null}}}
  }
}
taro.loaded = true
require.cache[taroPath] = taro

const {getRoomView, getRoomReplay}: typeof import('./roomData') = require('./roomData')

test('房间快照包含当前场全部有效局时，只请求一次快照', async () => {
  requests.length = 0
  snapshotResponse = {...snapshot, currentMatchGames: games}
  const view = await getRoomView('7')
  assert.deepEqual(view?.games.map((game) => game.game_no), games.map((game) => game.sequenceNo))
  assert.equal(view?.match?.score_a, view?.games.length)
  assert.deepEqual(requests, ['/api/bangji/rooms/7'])
})

test('旧服务的快照缺少较早局时，继续通过现有流水接口补齐', async () => {
  requests.length = 0
  snapshotResponse = snapshot
  const view = await getRoomView('7')
  assert.equal(view?.games.at(-1)?.game_no, 1)
  assert.deepEqual(requests, ['/api/bangji/rooms/7', '/api/bangji/rooms/7/events'])
})

test('旧离房记录无规则和汇总时仍可读已授权的历史流水', async () => {
  requests.length = 0
  snapshotResponse = {
    partialReplay: true,
    room: {...snapshot.room, ownerId: null, roundNo: null, playedCount: null, revision: null, teaFund: null},
    rules: null, me: {leftAt: createdAt}, members: [], match: null
  }
  assert.equal(await getRoomView('7'), null)
  const replay = await getRoomReplay('7')
  assert.equal(replay?.partialReplay, true)
  assert.equal(replay?.leftAt, createdAt + 'Z')
  assert.deepEqual(replay?.members, [])
  assert.deepEqual(replay?.games.map((game) => game.game_no), [1])
  assert.deepEqual(requests, ['/api/bangji/rooms/7', '/api/bangji/rooms/7', '/api/bangji/rooms/7/events'])
})
