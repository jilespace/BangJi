const avatarPath = /^https:\/\/[^/?#]+\/bangji\/avatars\/[^?#]+\?/
const signatureTime = /[?&]q-sign-time=(\d+)(?:;|%3b)(\d+)(?:&|$)/i
const renewBeforeSeconds = 5 * 60

export function reuseRoomAvatarUrl(previous: string | undefined, next: string): string {
  const resource = next.match(avatarPath)?.[0]
  if (!resource || !previous?.startsWith(resource)) return next

  const previousSignature = previous.match(signatureTime)
  const nextSignature = next.match(signatureTime)
  if (!previousSignature || !nextSignature) return next

  // 用新签名的开始时间作参照，避免用户设备时钟偏差导致反复换地址。
  return Number(previousSignature[2]) > Number(nextSignature[1]) + renewBeforeSeconds ? previous : next
}
