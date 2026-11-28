import assert from 'node:assert/strict'
import {createRequire, Module} from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const taroPath = require.resolve('@tarojs/taro')
const taro = new Module(taroPath)
const sessions = new Map<string, unknown>()
let failPage = 0
const pageRequests: number[] = []

taro.exports = {
  getStorageSync: (key: string) => sessions.get(key),
  setStorageSync: (key: string, session: unknown) => { sessions.set(key, session) },
  async request({url}: {url: string}) {
    const request = new URL(url)
    assert.equal(request.pathname, '/api/bangji/scoreboard/records')
    const page = Number(request.searchParams.get('page'))
    const pageSize = Number(request.searchParams.get('pageSize'))
    assert.ok(page >= 1 && pageSize >= 1 && pageSize <= 100)
    pageRequests.push(page)
    if (page === failPage) return {statusCode: 503, data: {msg: '历史暂不可用'}}
    const total = 101
    const remaining = total - (page - 1) * pageSize
    const items = Array.from({length: Math.min(pageSize, remaining)}, (_, offset) => ({
      id: remaining - offset,
      clientRecordId: 'record-' + (remaining - offset),
      template: 'pingpong',
      createdAt: '2026-11-28T12:00:00',
      gameHistory: [{a: 11, b: 8}]
    }))
    return {statusCode: 200, data: {code: 200, data: {items, total, page, pageSize}}}
  }
}
taro.loaded = true
require.cache[taroPath] = taro

const {createRematch, createSession, defaultTeams, loadSession, matchResult, saveSession, templateOf}: typeof import('./scoreboard') =
  require('./scoreboard')
const {getScoreboardRecords}: typeof import('../db/api') = require('../db/api')
const {assetUrl, scoreboardStorageKey}: typeof import('../client/bangji') = require('../client/bangji')
sessions.set('bangji.session.v1', {token: 'test-session', userId: '1', origin: new URL(assetUrl('/')).origin})

test('再来一局分配新战绩标识，清除原比赛分数、历史及撤销记录', () => {
  const config = templateOf('pingpong').config
  const first = createSession('pingpong', config, defaultTeams(['甲队', '乙队']))
  first.teams[0] = {...first.teams[0], score: 11, games: 1}
  first.gameHistory = [{a: 11, b: 8}]
  first.undoStack = [{type: 'add', teamIndex: 0, prevScore: 10, prevGames: 0}]
  first.matchOver = true
  const next = createRematch(first)

  assert.notEqual(next.recordId, first.recordId)
  assert.deepEqual(next.config, first.config)
  assert.deepEqual(next.teams, defaultTeams(['甲队', '乙队']))
  assert.deepEqual(next.gameHistory, [])
  assert.deepEqual(next.undoStack, [])
  assert.equal(next.matchOver, false)
  assert.equal(first.teams[0].score, 11)
  assert.equal(first.gameHistory.length, 1)
})

test('按账号读取计分草稿，旧的无归属草稿保留在原键', () => {
  const initial = createSession('basketball', templateOf('basketball').config, defaultTeams(['甲队', '乙队']))
  const {recordId: _recordId, ...legacy} = initial
  const legacySession = {...legacy, updatedAt: 123}
  sessions.set('scoreboard_session', legacySession)
  assert.equal(loadSession(null), null)
  assert.equal(loadSession('1'), null)
  sessions.set(scoreboardStorageKey('scoreboard_session', '1'), legacySession)

  const restored = loadSession('1')
  assert.ok(restored)
  assert.equal(restored.recordId, 'legacy-123')
  assert.deepEqual(restored.teams, initial.teams)
  saveSession('1', restored)
  assert.equal(loadSession('1')?.recordId, restored.recordId)
  assert.equal(loadSession('2'), null)
  assert.equal(sessions.get('scoreboard_session'), legacySession)
})

test('无逐局记录时按得分判胜，已有逐局记录时按胜局数，比分相同保留平局', () => {
  const teams = defaultTeams(['甲队', '乙队'])
  teams[0].score = 12
  teams[1].score = 8
  assert.deepEqual(matchResult(teams, []), {a: 12, b: 8, winner: 0, unit: '分'})
  teams[0].score = 8
  assert.deepEqual(matchResult(teams, []), {a: 8, b: 8, winner: null, unit: '分'})

  teams[0].score = 11
  teams[0].games = 1
  teams[1].games = 2
  const games = [{a: 5, b: 11}, {a: 6, b: 11}, {a: 11, b: 8}]
  assert.deepEqual(matchResult(teams, games), {a: 1, b: 2, winner: 1, unit: '局'})
  teams[1].games = 1
  assert.deepEqual(matchResult(teams, games.slice(1)), {a: 1, b: 1, winner: null, unit: '局'})
})

test('战绩 API 返回分页信息，失败的后续页可重试并读到第 101 条战绩', async () => {
  failPage = 1
  await assert.rejects(getScoreboardRecords('1'), {message: '历史暂不可用'})
  failPage = 0
  const first = await getScoreboardRecords('1')
  assert.equal(first.total, 101)
  assert.equal(first.page, 1)
  assert.equal(first.items.length, first.pageSize)
  assert.equal(first.items[0].id, '101')
  assert.equal(first.items[0].created_at, '2026-11-28T12:00:00Z')
  assert.deepEqual(first.items[0].game_history, [{a: 11, b: 8}])

  const lastPage = Math.ceil(first.total / first.pageSize)
  const allIds = first.items.map((item) => item.id)
  for (let page = 2; page < lastPage; page += 1) {
    const result = await getScoreboardRecords('1', page)
    assert.equal(result.page, page)
    allIds.push(...result.items.map((item) => item.id))
  }
  failPage = lastPage
  await assert.rejects(getScoreboardRecords('1', lastPage), {message: '历史暂不可用'})
  failPage = 0
  const last = await getScoreboardRecords('1', lastPage)
  assert.equal(last.page, lastPage)
  assert.equal(last.items.at(-1)?.id, '1')
  allIds.push(...last.items.map((item) => item.id))
  assert.equal(new Set(allIds).size, first.total)
  assert.deepEqual(pageRequests, [1, ...Array.from({length: lastPage}, (_, index) => index + 1), lastPage])
})
