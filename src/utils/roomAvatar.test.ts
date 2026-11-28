import assert from 'node:assert/strict'
import test from 'node:test'

import {reuseRoomAvatarUrl} from './roomAvatar'

const path = 'https://test-123.cos.ap-guangzhou.myqcloud.com/bangji/avatars/21/avatar-a.png'

function signed(start: number, end: number, image = path, separator = '%3B'): string {
  return `${image}?q-sign-algorithm=sha1&q-sign-time=${start}${separator}${end}&q-signature=signature-${start}`
}

test('同一张房间头像在轮询时复用仍有效的完整签名 URL', () => {
  const previous = signed(1000, 4600)
  assert.equal(reuseRoomAvatarUrl(previous, signed(1003, 4603)), previous)
  assert.equal(reuseRoomAvatarUrl(previous, signed(4299, 7899, path, ';')), previous)
})

test('签名临近到期或已过期时采用新签名 URL', () => {
  const previous = signed(1000, 4600)
  const renew = signed(4300, 7900)
  const expired = signed(4650, 8250)
  assert.equal(reuseRoomAvatarUrl(previous, renew), renew)
  assert.equal(reuseRoomAvatarUrl(previous, expired), expired)
})

test('更换或移除头像会即时更新，其他链接按原样展示', () => {
  const previous = signed(1000, 4600)
  const replacement = signed(1003, 4603, path.replace('avatar-a.png', 'avatar-b.png'))
  const external = 'https://example.test/avatar.png?version=2'
  assert.equal(reuseRoomAvatarUrl(undefined, previous), previous)
  assert.equal(reuseRoomAvatarUrl(previous, replacement), replacement)
  assert.equal(reuseRoomAvatarUrl(previous, ''), '')
  assert.equal(reuseRoomAvatarUrl(previous, external), external)
  assert.equal(reuseRoomAvatarUrl(path, signed(1003, 4603)), signed(1003, 4603))
})
