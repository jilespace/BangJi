import assert from 'node:assert/strict'
import test from 'node:test'

import {needsProfileOnboarding} from './profileOnboarding'

const defaultNickname = '玩家A01F'
const savedAvatar = 'https://example.test/avatar.png'

test('房间只引导头像与昵称都为默认值的已登录用户', () => {
  assert.equal(needsProfileOnboarding(null), false)
  assert.equal(needsProfileOnboarding({avatar: '', nickname: defaultNickname}), true)
  assert.equal(needsProfileOnboarding({avatar: '', nickname: ' 微信用户 '}), true)
  assert.equal(needsProfileOnboarding({avatar: '', nickname: ' '}), true)
})

test('只保存昵称或头像后也不再引导', () => {
  assert.equal(needsProfileOnboarding({avatar: '', nickname: '老周'}), false)
  assert.equal(needsProfileOnboarding({avatar: savedAvatar, nickname: defaultNickname}), false)
  assert.equal(needsProfileOnboarding({avatar: savedAvatar, nickname: '老周'}), false)
})
