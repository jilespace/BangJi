/**
 * 极简 className 拼接：过滤 false/null/undefined，避免到处写模板字符串。
 * 例：cx('btn', disabled && 'btn--off', className)
 */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ')
}
