const validCode = /^(?:\d{6}|I[A-Z0-9]{5})$/i

export function parseRoomCode(value = ''): string {
  let decoded = value
  for (let pass = 0; pass < 3; pass += 1) {
    try {
      const next = decodeURIComponent(decoded)
      if (next === decoded) break
      decoded = next
    } catch {
      break
    }
  }
  const text = decoded.trim()
  if (validCode.test(text)) return text.toUpperCase()
  const param = /(?:^|[?&=])r=(\d{6}|I[A-Z0-9]{5})(?:$|[&#])/i.exec(text)
  const caption = /^帮记房间码[：:]\s*(\d{6}|I[A-Z0-9]{5})$/i.exec(text)
  return (param?.[1] ?? caption?.[1] ?? '').toUpperCase()
}
