import type {HTMLAttributes} from 'react'

/**
 * 小程序专有属性（hoverClass / catchMove / scrollX …）不在 React 的 HTML 属性类型里。
 * 用这个函数在类型层面放行，运行时原样透传给 Taro 元素。
 *
 * 典型用法：
 *   <div {...taroAttrs({hoverClass: 'is-press'})} onClick={...} />
 */
export function taroAttrs(attrs?: Record<string, unknown>): HTMLAttributes<HTMLDivElement> {
  return (attrs ?? {}) as unknown as HTMLAttributes<HTMLDivElement>
}
