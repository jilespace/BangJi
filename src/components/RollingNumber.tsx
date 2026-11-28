import {useEffect, useRef, useState} from 'react'

import {formatThousands} from '@/utils/format'

/**
 * 注池滚动数字（S2 注池 / S6 注池合计）
 * ---------------------------------------------------------------------------
 * 设计稿只有三条约束，实现时最容易做错的是第一条：
 *   ① 只有「值真的变了」才滚 —— 房间页 2.5s 轮询一次，每次重渲染都滚会一直闪（03-pages §S2 坑 4）
 *   ② 300ms 一位 + 缓出曲线（01-tokens §6「数字变化 300ms 滚动」）
 *   ③ 千分位逗号不是数字，静态渲染 —— 逗号若跟着滚，一眼假
 * 每一位用「从右数第几位」做 key：数值进位（99 → 100）时前面补出的新位不会污染已有位的动画。
 */

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']
const REPEAT = DIGITS.length
// 数字带铺 3 段：每次只在「当前索引之后」找目标位，滚轮方向因此恒定，不会来回抽搐
const STRIP = [...DIGITS, ...DIGITS, ...DIGITS]
const DURATION = 300
const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)'

interface RollingDigitProps {
  digit: string
  height: number
  className: string
}

function RollingDigit({digit, height, className}: RollingDigitProps) {
  const start = REPEAT + Math.max(0, DIGITS.indexOf(digit))
  const [index, setIndex] = useState(start)
  const [animate, setAnimate] = useState(false)
  const indexRef = useRef(start)

  useEffect(() => {
    const target = DIGITS.indexOf(digit)
    if (target < 0) return
    // 这一位没变就什么都不做：轮询刷新时整块数字必须纹丝不动
    if (STRIP[indexRef.current] === digit) return

    let next = -1
    for (let i = indexRef.current + 1; i < STRIP.length; i += 1) {
      if (STRIP[i] === digit) {
        next = i
        break
      }
    }
    if (next < 0) next = REPEAT + target
    indexRef.current = next
    setAnimate(true)
    setIndex(next)

    if (next < 2 * REPEAT) return
    // 滚到末段后瞬移回中段的等价位置（同一个数字同一个位置，用户看不到跳变），数字带才不会用尽
    const timer = setTimeout(() => {
      indexRef.current = REPEAT + target
      setAnimate(false)
      setIndex(REPEAT + target)
    }, DURATION + 40)
    return () => clearTimeout(timer)
  }, [digit])

  return (
    <div style={{height: `${height}px`, overflow: 'hidden'}}>
      <div
        style={{
          transform: `translateY(-${index * height}px)`,
          transition: animate ? `transform ${DURATION}ms ${EASE}` : 'none'
        }}>
        {STRIP.map((item, i) => (
          <div
            key={`${i}-${item}`}
            className={className}
            style={{height: `${height}px`, lineHeight: `${height}px`, textAlign: 'center'}}>
            {item}
          </div>
        ))}
      </div>
    </div>
  )
}

export interface RollingNumberProps {
  value: number
  /** 每位数字的窗口高度，与字号一致才不会让基线跳（56 对应 text-metric） */
  height: number
  /** 每一位的排版类（字号 / 字重 / 颜色）；父级已给时传空串即可继承 */
  className: string
  /** 千分位，默认开（与 formatThousands 同口径，避免同一数字两种写法） */
  grouped?: boolean
}

export function RollingNumber({value, height, className, grouped = true}: RollingNumberProps) {
  const text = grouped ? formatThousands(value) : String(Math.trunc(value))

  return (
    <div className="flex items-center" style={{height: `${height}px`}}>
      {text.split('').map((char, i) => {
        const posFromRight = text.length - 1 - i
        if (/\d/.test(char)) {
          return <RollingDigit key={`digit-${posFromRight}`} digit={char} height={height} className={className} />
        }
        // 逗号 / 负号：静态的，但不改字号与行高，否则整行会抖一下
        return (
          <div
            key={`symbol-${posFromRight}`}
            className={className}
            style={{height: `${height}px`, lineHeight: `${height}px`}}>
            {char}
          </div>
        )
      })}
    </div>
  )
}
