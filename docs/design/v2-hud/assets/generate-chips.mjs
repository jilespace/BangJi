#!/usr/bin/env node
/**
 * 帮记 · v2「夜场 HUD」矢量资产生成器
 * ---------------------------------------------------------------------------
 * 生成：
 *   chips/  六档面额 × 关键尺寸的筹码 SVG、选中态、自定义面额、sprite.svg
 *   icons/  24×24 单色图标集（currentColor）
 *
 * 用法（Windows / macOS / Linux 均可，需要 Node 18+，无第三方依赖）：
 *   cd docs/design/v2-hud/assets
 *   node generate-chips.mjs
 *
 * 几何、配色、字号全部来自设计稿实测值（Ardot 文件 752292160387942 S5 筹码系统），
 * 修改前请先改设计稿，再同步这里，避免两边漂移。
 */

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const CHIPS_DIR = join(HERE, 'chips')
const ICONS_DIR = join(HERE, 'icons')

/* =========================================================================
 * 1. 筹码几何（单位 px，cx = cy = D / 2）
 *    body  盘体半径
 *    win   弧形窗：粗虚线描边（半径 / 线宽 / dasharray），8 段环绕一周
 *    ring  内圈细虚线（半径 / 线宽 / dasharray），迷你尺寸没有这一层
 * ========================================================================= */
const CHIP_SIZES = {
  16: {
    // 注池堆叠 / 流水标记：无虚线环、无数字，中心实心点
    body: 7.5,
    bodyStroke: 1,
    win: { r: 5.9, sw: 2.8, dash: '5.4 3.87' },
    ring: null,
    dot: 2.3,
  },
  40: {
    // 列表 / 流水行内
    body: 19,
    bodyStroke: 1,
    win: { r: 16.2, sw: 4.7, dash: '7.6 5.1' },
    ring: { r: 11.4, sw: 1.3, dash: '2.1 3.1' },
  },
  44: {
    // 下注轨主尺寸
    body: 21,
    bodyStroke: 1,
    win: { r: 17.9, sw: 5.2, dash: '8.4 5.66' },
    ring: { r: 12.6, sw: 1.4, dash: '2.3 3.4' },
  },
  56: {
    // 组件示例 / 海报 2x 基准
    body: 27,
    bodyStroke: 1,
    win: { r: 22.8, sw: 6.6, dash: '10.7 7.2' },
    ring: { r: 16.2, sw: 1.7, dash: '3 4.4' },
  },
  72: {
    // 规范板（S5 · 02 面额）
    body: 34,
    bodyStroke: 1,
    win: { r: 29.3, sw: 8.5, dash: '13.8 9.2' },
    ring: { r: 20.8, sw: 2.2, dash: '3.8 5.6' },
  },
  160: {
    // 解剖图 / 海报大图
    body: 76,
    bodyStroke: 1.6,
    win: { r: 65.2, sw: 18.9, dash: '30.7 20.5' },
    ring: { r: 46.4, sw: 4.9, dash: '8.4 12.4' },
  },
}

/* 六档面额配色：盘体 / 描边 / 弧形窗与内环 / 数字 */
const DENOMS = [
  { v: 1, body: '#E8E0D0', stroke: '#B5AC99', accent: '#B9AC8E', text: '#1A1610' },
  { v: 5, body: '#E8763C', stroke: '#A84E22', accent: '#FFC49B', text: '#FFF6EE' },
  { v: 10, body: '#3D93CF', stroke: '#256A9B', accent: '#A9DAF7', text: '#FFFFFF' },
  { v: 20, body: '#D9639A', stroke: '#A33B6E', accent: '#F7BCD5', text: '#FFFFFF' },
  { v: 50, body: '#8A6FD4', stroke: '#6249A3', accent: '#CDBEF9', text: '#FFFFFF' },
  { v: 100, body: '#D8A94B', stroke: '#9C7723', accent: '#FFE1A6', text: '#2A1D02' },
]

/* 数字字号：两位 = 常规，三位（100）单独一档，避免右侧贴边 */
const FONT_SIZES = {
  40: { two: 15, three: 11 },
  44: { two: 15, three: 12 },
  56: { two: 19, three: 14 }, // 三位字号由 44 / 72 的同比例（≈0.75×）推导
  72: { two: 24, three: 18 },
  160: { two: 52, three: 39 }, // 同上推导
}

const SELECTED_RING = '#C8F751'
const CUSTOM = {
  // 自定义面额入口：虚线盘 + 加号（值取自设计稿 S2 下注轨第 7 枚）
  size: 44,
  body: '#262B34',
  stroke: '#4A5261',
  accent: '#5C6675',
  plus: '#AAB4C2',
}

/* =========================================================================
 * 2. 筹码构造
 * ========================================================================= */

/** 筹码内部图形（不含外层 <svg>），供独立文件与 sprite 共用 */
function chipMarkup(denom, size, { selected = false } = {}) {
  const s = CHIP_SIZES[size]
  const c = size / 2
  const parts = [
    `<circle cx="${c}" cy="${c}" r="${s.body}" fill="${denom.body}" stroke="${denom.stroke}" stroke-width="${s.bodyStroke}"/>`,
  ]

  // 选中态：额外一圈青柠环，压在盘沿内侧（半径 = 盘体 - 0.3，避免被 viewBox 裁掉）
  if (selected) {
    const r = +(s.body - 0.3).toFixed(1)
    parts.push(
      `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="${SELECTED_RING}" stroke-width="1.6"/>`
    )
  }

  // 弧形窗：一圈粗虚线，8 段围绕一周
  parts.push(
    `<circle cx="${c}" cy="${c}" r="${s.win.r}" fill="none" stroke="${denom.accent}" stroke-width="${s.win.sw}" stroke-dasharray="${s.win.dash}"/>`
  )

  // 内圈细虚线
  if (s.ring) {
    parts.push(
      `<circle cx="${c}" cy="${c}" r="${s.ring.r}" fill="none" stroke="${denom.accent}" stroke-width="${s.ring.sw}" stroke-dasharray="${s.ring.dash}"/>`
    )
  }

  // 中心：迷你尺寸是实心点，其余是面额数字
  if (s.dot) {
    parts.push(`<circle cx="${c}" cy="${c}" r="${s.dot}" fill="${denom.accent}"/>`)
  } else {
    const f = FONT_SIZES[size]
    const fontSize = String(denom.v).length >= 3 ? f.three : f.two
    // 居中对齐：横向用 text-anchor="middle"；纵向**不用 dominant-baseline**
    // （该属性在部分渲染器/小程序内核里被忽略，文字会贴基线渲染、整体偏上）。
    // 改用显式基线偏移：实测 Inter Tight Bold 数字墨迹 ascent=0.74em、descent=0，
    const baselineY = (c + fontSize * 0.37).toFixed(2)
    parts.push(
      `<text x="${c}" y="${baselineY}" text-anchor="middle" font-family="Inter Tight" font-weight="700" font-size="${fontSize}" fill="${denom.text}">${denom.v}</text>`
    )
  }

  return parts.map((p) => '  ' + p).join('\n')
}

/** 自定义面额筹码（虚线盘 + 加号） */
function customMarkup() {
  const size = CUSTOM.size
  const s = CHIP_SIZES[size]
  const c = size / 2
  return [
    `  <circle cx="${c}" cy="${c}" r="${s.body}" fill="${CUSTOM.body}" stroke="${CUSTOM.stroke}" stroke-width="1.4" stroke-dasharray="5 4"/>`,
    `  <circle cx="${c}" cy="${c}" r="${s.win.r}" fill="none" stroke="${CUSTOM.accent}" stroke-width="${s.win.sw}" stroke-dasharray="${s.win.dash}"/>`,
    `  <path d="M${c} ${c - 6.5}v13M${c - 6.5} ${c}h13" stroke="${CUSTOM.plus}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`,
  ].join('\n')
}

/** 独立筹码文件 */
function chipFile(denom, size, { selected = false } = {}) {
  const label = `面额 ${denom.v} 的筹码，${size} 像素${selected ? '，选中态' : ''}`
  const doc = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none" role="img" aria-label="${label}">`,
    `  <title>chip ${denom.v} · ${size}${selected ? ' · selected' : ''}</title>`,
  ]

  if (selected) {
    // 计数徽标（已投枚数）不随 SVG 导出，由实现层叠加，这里只声明预留区
    const badgeX = size / 2 + 3
    const badgeY = size / 2 + 5
    doc.push(
      `  <!-- 计数徽标预留：17×15，左上角 (${badgeX}, ${badgeY})，填充 ${SELECTED_RING}、描边 #07080B 2px、圆角 8 -->`
    )
  }

  doc.push(chipMarkup(denom, size, { selected }))
  doc.push('</svg>')
  return doc.join('\n') + '\n'
}

function customFile() {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CUSTOM.size}" height="${CUSTOM.size}" viewBox="0 0 ${CUSTOM.size} ${CUSTOM.size}" fill="none" role="img" aria-label="自定义面额筹码，${CUSTOM.size} 像素">`,
    `  <title>chip custom · ${CUSTOM.size}</title>`,
    customMarkup(),
    '</svg>',
  ].join('\n') + '\n'
}

/* =========================================================================
 * 3. 图标集（24×24，单色 currentColor，圆头圆角）
 * ========================================================================= */
const STROKE = 1.8

const line = (d, opt = {}) => {
  const sw = opt.sw ?? STROKE
  const extra = opt.noFill === false ? '' : ' fill="none"'
  return `<path d="${d}" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`
}

const ICONS = {
  // —— 导航 / 基础 ——
  back: line('M20 12H5.5M11.5 6 5.5 12l6 6'),
  'chevron-left': line('M15 5.5 8.5 12l6.5 6.5'),
  'chevron-right': line('M9.5 5.5 16 12l-6.5 6.5'),
  'arrow-right': line('M4.5 12h14M13 6.5l5.5 5.5-5.5 5.5'),
  close: line('M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5', { sw: 1.9 }),
  plus: line('M12 5.5v13M5.5 12h13', { sw: 1.9 }),
  minus: line('M5.5 12h13', { sw: 1.9 }),
  check: line('M4.5 12.5l5 5L19.5 7', { sw: 2 }),
  'more-dots':
    '<circle cx="5.8" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="18.2" cy="12" r="1.7" fill="currentColor"/>',

  // —— 扫码 / 分享 / 复制 ——
  scan:
    line('M3.5 8.5V6a2.5 2.5 0 0 1 2.5-2.5h2.5M15.5 3.5H18A2.5 2.5 0 0 1 20.5 6v2.5M20.5 15.5V18a2.5 2.5 0 0 1-2.5 2.5h-2.5M8.5 20.5H6A2.5 2.5 0 0 1 3.5 18v-2.5') +
    line('M9.6 9.6h4.8v4.8H9.6z', { sw: 1.6 }),
  share:
    line('M12 15.5V4.5M8.5 8 12 4.5 15.5 8') +
    line('M5 14v4.5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V14'),
  copy:
    line('M8.5 8.5h9A2 2 0 0 1 19.5 10.5v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z', { sw: 1.7 }) +
    line('M15.5 8.5v-2a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2', { sw: 1.7 }),

  // —— 提示 / 设置 ——
  'warning-triangle':
    line('M12 4.4 20.8 19.6H3.2L12 4.4z') + line('M12 9.9v3.4M12 16.3v.7', { sw: 1.9 }),
  info:
    line('M12 3.4a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2z', { sw: 1.7 }) +
    line('M12 11.2v5.4M12 7.9v.7', { sw: 2 }),
  settings:
    line('M12 8.9a3.1 3.1 0 1 1 0 6.2 3.1 3.1 0 0 1 0-6.2z') +
    line('M12 3.6v2.2M12 18.2v2.2M4.9 7.8l1.9 1.1M17.2 15.1l1.9 1.1M4.9 16.2l1.9-1.1M17.2 8.9l1.9-1.1'),
  percent:
    line('M7.9 4.9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z') +
    line('M16.1 13.1a3 3 0 1 1 0 6 3 3 0 0 1 0-6z') +
    line('M6.3 17.7 17.7 6.3'),
  clock:
    line('M12 3.4a8.6 8.6 0 1 1 0 17.2 8.6 8.6 0 0 1 0-17.2z', { sw: 1.7 }) +
    line('M12 7.6V12l3.2 1.9'),
  history:
    line('M12 3.6a8.4 8.4 0 1 1-8.4 8.4', { sw: 1.7 }) +
    line('M12 3.6 9.5 6.1M12 3.6l2.5 2.5', { sw: 1.7 }) +
    line('M12 8v4l2.8 1.7'),

  // —— 成员 ——
  user:
    line('M12 4.9a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2z') +
    line('M4.9 19.6c.8-3.6 3.7-5.7 7.1-5.7s6.3 2.1 7.1 5.7'),
  'user-minus':
    line('M10 5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z') +
    line('M3.8 19.4c.8-3.5 3.3-5.5 6.2-5.5 1.3 0 2.6.4 3.6 1.1') +
    line('M15.8 16.4h5.4'),
  'user-swap':
    line('M9.4 5.4a3.3 3.3 0 1 1 0 6.6 3.3 3.3 0 0 1 0-6.6z') +
    line('M3.6 19.2c.8-3.3 3.1-5.2 5.8-5.2s5 1.9 5.8 5.2') +
    line('M16.4 9.6h4.8M18.9 7.1l2.3 2.5-2.3 2.5'),

  // —— 业务 ——
  scoreboard:
    line('M5 4.5h14a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5H5A2.5 2.5 0 0 1 2.5 17V7A2.5 2.5 0 0 1 5 4.5z', { sw: 1.7 }) +
    line('M7.6 9.4h3M7.6 13.4h3M14 9.4h2.4M14 13.4h2.4', { sw: 1.7 }),
  backspace:
    line('M8.9 5.6h10.2a2 2 0 0 1 2 2v8.8a2 2 0 0 1-2 2H8.9L3 12l5.9-6.4z', { sw: 1.7 }) +
    line('M11.4 9.7l4.8 4.8M16.2 9.7l-4.8 4.8', { sw: 1.7 }),

  // —— 空态（单色；与 plus 组合可还原设计稿的双色效果）——
  'empty-room':
    line('M6.6 3.9h10.8a3.4 3.4 0 0 1 3.4 3.4v9.4a3.4 3.4 0 0 1-3.4 3.4H6.6a3.4 3.4 0 0 1-3.4-3.4V7.3a3.4 3.4 0 0 1 3.4-3.4z', { sw: 1.6 }) +
    line('M12 8.9v6.2M8.9 12h6.2', { sw: 1.7 }),
  'empty-history':
    line('M6.6 3.9h10.8a3.4 3.4 0 0 1 3.4 3.4v9.4a3.4 3.4 0 0 1-3.4 3.4H6.6a3.4 3.4 0 0 1-3.4-3.4V7.3a3.4 3.4 0 0 1 3.4-3.4z', { sw: 1.6 }) +
    line('M8.4 9.2h7.2M8.4 12.6h4.4', { sw: 1.7 }) +
    line('M17.6 16.4v3.6M15.8 18.2h3.6', { sw: 1.6 }),
  'empty-score':
    line('M6.6 3.9h10.8a3.4 3.4 0 0 1 3.4 3.4v9.4a3.4 3.4 0 0 1-3.4 3.4H6.6a3.4 3.4 0 0 1-3.4-3.4V7.3a3.4 3.4 0 0 1 3.4-3.4z', { sw: 1.6 }) +
    line('M9.6 9.4v5.2M14.4 9.4v5.2', { sw: 1.7 }) +
    line('M17.6 16.4v3.6M15.8 18.2h3.6', { sw: 1.6 }),
}

const ICON_LABELS = {
  back: '返回（带尾巴的箭头）',
  'chevron-left': '左折角（列表/面板内返回）',
  'chevron-right': '右折角（可进入）',
  'arrow-right': '右箭头（主按钮内）',
  close: '关闭',
  plus: '新增 / 空态加号',
  minus: '减一',
  check: '确认',
  'more-dots': '更多（三点）',
  scan: '扫码',
  share: '分享',
  copy: '复制',
  'warning-triangle': '警告 / 解散',
  info: '关于 / 说明',
  settings: '设置',
  percent: '比例 / 抽成',
  clock: '用时 / 5 分钟窗口',
  history: '历史 / 回放',
  user: '成员',
  'user-minus': '移出成员',
  'user-swap': '转让房主',
  scoreboard: '计分板',
  backspace: '退格',
  'empty-room': '空态：无房间',
  'empty-history': '空态：无历史',
  'empty-score': '空态：无计分',
}

function iconFile(name) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" role="img" aria-label="${ICON_LABELS[name] ?? name}">`,
    `  <title>${ICON_LABELS[name] ?? name}</title>`,
    '  ' + ICONS[name],
    '</svg>',
  ].join('\n') + '\n'
}

/* =========================================================================
 * 4. sprite.svg —— <symbol> 集合，供 H5 用 <use href="#chip-20-44">
 * ========================================================================= */
function spriteFile(entries) {
  const symbols = entries.map(
    ({ id, size, markup }) =>
      `  <symbol id="${id}" viewBox="0 0 ${size} ${size}">\n${markup}\n  </symbol>`
  )
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;overflow:hidden" aria-hidden="true">',
    '  <!-- 用法（H5）：<svg width="44" height="44"><use href="#chip-20-44"/></svg> -->',
    '  <defs>',
    symbols.join('\n'),
    '  </defs>',
    '</svg>',
  ].join('\n') + '\n'
}

/* =========================================================================
 * 5. 输出
 * ========================================================================= */
const CHIP_SIZES_PLAN = ['44', '72', '40', '56', '160', '16']
const written = { chips: [], icons: [] }
const spriteEntries = []

mkdirSync(CHIPS_DIR, { recursive: true })
mkdirSync(ICONS_DIR, { recursive: true })

for (const sizeKey of CHIP_SIZES_PLAN) {
  const size = Number(sizeKey)
  for (const denom of DENOMS) {
    const file = `chip-${denom.v}-${size}.svg`
    writeFileSync(join(CHIPS_DIR, file), chipFile(denom, size), 'utf8')
    written.chips.push(file)
    spriteEntries.push({ id: `chip-${denom.v}-${size}`, size, markup: chipMarkup(denom, size) })
  }
}

// 选中态（仅 44，下注轨唯一用到选中态的尺寸）
const selDenom = DENOMS.find((d) => d.v === 20)
{
  const file = 'chip-20-selected-44.svg'
  writeFileSync(join(CHIPS_DIR, file), chipFile(selDenom, 44, { selected: true }), 'utf8')
  written.chips.push(file)
  spriteEntries.push({
    id: 'chip-20-selected-44',
    size: 44,
    markup: chipMarkup(selDenom, 44, { selected: true }),
  })
}

// 自定义面额
{
  const file = 'chip-custom-44.svg'
  writeFileSync(join(CHIPS_DIR, file), customFile(), 'utf8')
  written.chips.push(file)
  spriteEntries.push({ id: 'chip-custom-44', size: CUSTOM.size, markup: customMarkup() })
}

// sprite
{
  const file = 'sprite.svg'
  writeFileSync(join(CHIPS_DIR, file), spriteFile(spriteEntries), 'utf8')
  written.chips.push(file)
}

// 图标
for (const name of Object.keys(ICONS)) {
  const file = `${name}.svg`
  writeFileSync(join(ICONS_DIR, file), iconFile(name), 'utf8')
  written.icons.push(file)
}

const total = written.chips.length + written.icons.length
console.log('帮记 v2 HUD · 资产生成完成')
console.log(`  chips/  ${String(written.chips.length).padStart(2)} 个文件（含 sprite.svg）`)
console.log(`  icons/  ${String(written.icons.length).padStart(2)} 个文件`)
console.log(`  合计    ${total} 个文件`)
console.log(`  输出目录 ${HERE}`)

