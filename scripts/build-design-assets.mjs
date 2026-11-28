#!/usr/bin/env node
/**
 * 帮记 v2「夜场 HUD」——设计资产 → 小程序可用的 WXSS 类
 * ---------------------------------------------------------------------------
 * 输入（设计交付物，唯一事实来源，不要手改）：
 *   docs/design/v2-hud/assets/chips/*.svg   Ardot 导出的筹码 SVG
 *   docs/design/v2-hud/assets/icons/*.svg   Ardot 导出的 24×24 图标 SVG
 *
 * 输出（生成物，勿手改）：
 *   src/styles/generated/_chips.scss   .chip--v{n} / .chip--mini--v{n} / .chip--custom
 *   src/styles/generated/_icons.scss   .ic--{name}（26 个线性图标）+ .tile--{game}
 *
 * 为什么要转成 data URI：
 *   微信小程序没有 DOM，不支持内联 <svg> / <use>；用 CSS url(data:image/svg+xml,...)
 *   交给渲染层光栅化，保真、可任意缩放、不占包内二进制资源。
 *   注意 SVG 里的 `#` 必须编码成 %23，否则会被当成 URL fragment 截断。
 *
 * 筹码为什么去掉数字：
 *   数字改由 <Chip> 组件用文本层叠加（见 src/components/chip/Chip.tsx）——
 *   ① 数字走真实字体栈，任意机型都不会因缺字而整体偏位；
 *   ② 垂直居中由 flex + line-height 精确控制（v2.2 修过的居中问题不再复发）；
 *   ③ 同一份盘面图形可复用到 40/44 两档（实测两档几何按 0.905 等比缩放，
 *      差异仅在小数点取整内），资产从 12 份降到 6 份 + 迷你 6 份。
 *
 * 用法：
 *   node scripts/build-design-assets.mjs
 */

import {readFileSync, writeFileSync, mkdirSync, readdirSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = join(HERE, '..')
const SRC = join(ROOT, 'docs/design/v2-hud/assets')
const OUT = join(ROOT, 'src/styles/generated')

const CHIP_DENOMS = [1, 5, 10, 20, 50, 100]
/** 迷你筹码（注池堆叠）用的设计档位；其余尺寸复用 44 档盘面 */
const MINI_SIZE = 16

/* ------------------------------------------------------------------ utils */

/** 读取 svg，剥掉 xml 头 / title / 描述性属性，返回 `<svg ...>inner</svg>` 的 inner 部分 */
function readSvg(relPath, {dropText = false} = {}) {
  const raw = readFileSync(join(SRC, relPath), 'utf8')
  let inner = raw.replace(/^[\s\S]*?<svg\b[^>]*>/, '').replace(/<\/svg>\s*$/, '')
  inner = inner.replace(/<title>[\s\S]*?<\/title>/g, '')
  if (dropText) inner = inner.replace(/<text\b[\s\S]*?<\/text>/g, '')
  return inner.replace(/\s*\n\s*/g, '').trim()
}

/** 取 svg 根节点的 viewBox（缺省时用 width/height 推导） */
function readViewBox(relPath) {
  const raw = readFileSync(join(SRC, relPath), 'utf8')
  const vb = /\bviewBox="([^"]+)"/.exec(raw)
  if (vb) return vb[1]
  const w = /\bwidth="([\d.]+)"/.exec(raw)?.[1] ?? '24'
  const h = /\bheight="([\d.]+)"/.exec(raw)?.[1] ?? w
  return `0 0 ${w} ${h}`
}

/**
 * 把 SVG 包成 CSS url()。
 * `currentColor` 在 data URI 里取不到继承色（会退化成黑色），
 * 单色图标的处理方式是改用 mask（见 _icons.scss），所以这里只服务筹码/瓦片：
 * 二者颜色全部写死在 SVG 内，无 currentColor。
 */
function cssUrl(inner, viewBox) {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" fill="none">${inner}</svg>`
  return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`
}

function header(title, note) {
  return [
    `// ${title}`,
    '// ---------------------------------------------------------------------------',
    ...note.map((l) => `// ${l}`),
    '//',
    '// ⚠️ 自动生成，请勿手改。',
    '// 重新生成：node scripts/build-design-assets.mjs',
    '// 设计源：docs/design/v2-hud/assets/',
    '',
  ].join('\n')
}

/* ------------------------------------------------------------------ chips */

function buildChips() {
  const lines = [
    header('筹码 · 盘面图形（v2 夜场 HUD · S5 筹码系统）', [
      '用法：<view class="chip chip--v20" style="width:44px;height:44px" />',
      '数字由 <Chip> 组件以文本层叠加，盘面 SVG 内不含 <text>。',
      '迷你档（16px）用于注池堆叠，无数字、中心为实心点。',
    ]),
    '.chip {',
    '  position: relative;',
    '  display: block;',
    '  border-radius: 999px;',
    '  background-image: var(--chip);',
    '  background-repeat: no-repeat;',
    '  background-position: center;',
    '  background-size: 100% 100%;',
    '}',
    '',
    '/* 反例兜底：万一渲染层不支持 SVG data URI，至少保留盘面色。 */',
  ]

  // 盘面色兜底（与设计稿 01-tokens §1.4 一致）
  const BODY = {
    1: '#E8E0D0',
    5: '#E8763C',
    10: '#3D93CF',
    20: '#D9639A',
    50: '#8A6FD4',
    100: '#D8A94B',
  }
  for (const d of CHIP_DENOMS) {
    lines.push(`.chip--v${d} { background-color: ${BODY[d]}; }`)
  }
  lines.push('.chip--custom { background-color: #262B34; }', '')

  lines.push('/* 常规盘面（44 档为基准，40 档按 0.905 等比缩放复用同一份盘面） */')
  for (const d of CHIP_DENOMS) {
    const file = `chips/chip-${d}-44.svg`
    lines.push(`.chip--v${d} { --chip: ${cssUrl(readSvg(file, {dropText: true}), readViewBox(file))}; }`)
  }
  lines.push('')

  lines.push('/* 迷你盘面（16 档：无内圈虚线环、无数字，中心实心点） */')
  for (const d of CHIP_DENOMS) {
    const file = `chips/chip-${d}-${MINI_SIZE}.svg`
    lines.push(
      `.chip--mini.chip--v${d} { --chip: ${cssUrl(readSvg(file, {dropText: true}), readViewBox(file))}; }`
    )
  }
  lines.push('')

  // 自定义面额入口：只有 44 档源图，40 档直接等比缩小使用
  {
    const file = 'chips/chip-custom-44.svg'
    lines.push(
      `.chip--custom { --chip: ${cssUrl(readSvg(file, {dropText: true}), readViewBox(file))}; }`
    )
  }
  lines.push('')

  lines.push(
    [
      '/* 选中态：青柠外环。环半径 = 盘体半径 − 0.3（设计稿 02-components §5），',
      '   用组件层叠加而不是烘进 SVG —— 选中可以发生在任一档面额上。 */',
      '.chip__ring {',
      '  position: absolute;',
      '  border-radius: 999px;',
      '  border: 1.6px solid #C8F751;',
      '  inset: 1.3px;',
      '  pointer-events: none;',
      '}',
      '',
      '.chip--40 .chip__ring {',
      '  inset: 1.2px;',
      '  border-width: 1.5px;',
      '}',
      '',
      '/* 计数徽标（已投枚数）：17×15 r8，右下 (25,27)，2px 盘色描边做分隔 */',
      '.chip__badge {',
      '  position: absolute;',
      '  right: -4px;',
      '  bottom: -2px;',
      '  min-width: 17px;',
      '  height: 15px;',
      '  padding: 0 3px;',
      '  border-radius: 8px;',
      '  background: #C8F751;',
      '  color: #0A0F04;',
      '  font-size: 9px;',
      '  line-height: 15px;',
      '  font-weight: 700;',
      '  text-align: center;',
      '  border: 2px solid #07080B;',
      '}',
      '',
      '/* 数字层：flex 居中 + 行高 = 盘面直径，数字墨迹中心与圆心偏差 < 0.2px',
      '   （推导见 docs/design/v2-hud/assets/README.md §2.4；禁止 dominant-baseline） */',
      '.chip__label {',
      '  position: absolute;',
      '  inset: 0;',
      '  display: flex;',
      '  align-items: center;',
      '  justify-content: center;',
      '  font-family: "Inter Tight", "DIN Alternate", -apple-system, sans-serif;',
      '  font-weight: 700;',
      '  letter-spacing: -0.2px;',
      '  line-height: 1;',
      '  font-variant-numeric: tabular-nums;',
      '}',
      '',
      '/* 面额数字色（设计稿 01-tokens §1.4：象牙/玄金是浅盘 → 用深字） */',
      '.chip--v1 .chip__label { color: #1A1610; }',
      '.chip--v5 .chip__label { color: #FFF6EE; }',
      '.chip--v10 .chip__label { color: #FFFFFF; }',
      '.chip--v20 .chip__label { color: #FFFFFF; }',
      '.chip--v50 .chip__label { color: #FFFFFF; }',
      '.chip--v100 .chip__label { color: #2A1D02; }',
      '',
      '/* 数字字号（设计稿 assets/README §2.4：两位于三位各一档，100 用更小一号避免贴边） */',
      '.chip--44 .chip__label { font-size: 15px; }',
      '.chip--44.chip--three .chip__label { font-size: 12px; }',
      '.chip--40 .chip__label { font-size: 15px; }',
      '.chip--40.chip--three .chip__label { font-size: 11px; }',
      '',
    ].join('\n')
  )

  return lines.join('\n')
}

/* ------------------------------------------------------------------ icons */

/** 令牌色：线性图标用 mask，颜色由使用处 text-* 决定，无需派生 */
function buildIcons() {
  const files = readdirSync(join(SRC, 'icons'))
    .filter((f) => f.endsWith('.svg') && !f.startsWith('game-tile-'))
    .sort()

  const lines = [
    header('图标 · 24×24 单色（v2 夜场 HUD · 02-components §10）', [
      '用法：<view class="ic ic--scan text-t2" style="width:18px;height:18px" />',
      '机制：mask-image + background-color: currentColor —— 颜色跟随文字色，',
      '      一个图标只需要一份 data URI（禁止 echo 图标 / Unicode 符号当图标）。',
    ]),
    '.ic {',
    '  display: inline-block;',
    '  flex-shrink: 0;',
    '  background-color: currentColor;',
    '  -webkit-mask-image: var(--ic);',
    '  mask-image: var(--ic);',
    '  -webkit-mask-repeat: no-repeat;',
    '  mask-repeat: no-repeat;',
    '  -webkit-mask-position: center;',
    '  mask-position: center;',
    '  -webkit-mask-size: 100% 100%;',
    '  mask-size: 100% 100%;',
    '}',
    '',
    '/* 尺寸档（设计稿：14 微标 / 16 按钮内 / 18 列表 / 20 顶部工具 / 24 大图标） */',
    '.ic--14 { width: 14px; height: 14px; }',
    '.ic--16 { width: 16px; height: 16px; }',
    '.ic--18 { width: 18px; height: 18px; }',
    '.ic--20 { width: 20px; height: 20px; }',
    '.ic--24 { width: 24px; height: 24px; }',
    '',
  ]

  for (const file of files) {
    const name = file.replace(/\.svg$/, '')
    const inner = readSvg(`icons/${file}`)
    // mask 只看 alpha：currentColor 在独立文档里解析为黑色 → alpha=1 → 可见
    lines.push(
      `.ic--${name} { --ic: ${cssUrl(inner, readViewBox(`icons/${file}`))}; }`
    )
  }
  lines.push('')

  /* 玩法瓦片（36×36，底色已烘进 SVG，必须整块使用） */
  const tiles = readdirSync(join(SRC, 'icons'))
    .filter((f) => f.startsWith('game-tile-'))
    .sort()
  if (tiles.length) {
    lines.push('/* 玩法瓦片：36×36 r12，底与图标色都已烘进 SVG，不可拆开用 */')
    lines.push('.tile {')
    lines.push('  display: block;')
    lines.push('  background-repeat: no-repeat;')
    lines.push('  background-position: center;')
    lines.push('  background-size: 100% 100%;')
    lines.push('  border-radius: 12px;')
    lines.push('}')
    lines.push('')
    for (const file of tiles) {
      const key = file.replace(/^game-tile-/, '').replace(/\.svg$/, '')
      lines.push(
        `.tile--${key} { background-image: ${cssUrl(readSvg(`icons/${file}`), readViewBox(`icons/${file}`))}; }`
      )
    }
    lines.push('')
  }

  return lines.join('\n')
}

/* ------------------------------------------------------------------- main */

mkdirSync(OUT, {recursive: true})

const chips = buildChips()
const icons = buildIcons()
writeFileSync(join(OUT, '_chips.scss'), chips, 'utf8')
writeFileSync(join(OUT, '_icons.scss'), icons, 'utf8')

/* 图标名联合类型：让 <Icon name="…" /> 在编译期就能查出拼错的图标 */
const iconNames = readdirSync(join(SRC, 'icons'))
  .filter((f) => f.endsWith('.svg') && !f.startsWith('game-tile-'))
  .map((f) => f.replace(/\.svg$/, ''))
  .sort()
const tileNames = readdirSync(join(SRC, 'icons'))
  .filter((f) => f.startsWith('game-tile-'))
  .map((f) => f.replace(/^game-tile-/, '').replace(/\.svg$/, ''))
  .sort()

const tsFile = [
  '// 图标 / 玩法瓦片清单（自动生成，请勿手改）',
  '// 重新生成：node scripts/build-design-assets.mjs',
  '',
  '/** 24×24 线性图标（mask + currentColor，颜色由使用处的 text-* 决定） */',
  'export const ICON_NAMES = [',
  ...iconNames.map((n) => `  '${n}',`),
  '] as const',
  '',
  'export type IconName = (typeof ICON_NAMES)[number]',
  '',
  '/** 36×36 玩法瓦片（底色已烘进 SVG，必须整块使用） */',
  'export const GAME_TILE_NAMES = [',
  ...tileNames.map((n) => `  '${n}',`),
  '] as const',
  '',
  'export type GameTileName = (typeof GAME_TILE_NAMES)[number]',
  '',
].join('\n')
mkdirSync(join(ROOT, 'src/components/ui'), {recursive: true})
writeFileSync(join(ROOT, 'src/components/ui/iconNames.ts'), tsFile, 'utf8')

const kb = (s) => (Buffer.byteLength(s, 'utf8') / 1024).toFixed(1)
console.log('帮记 v2 HUD · 设计资产编译完成')
console.log(`  _chips.scss              ${kb(chips)} KB`)
console.log(`  _icons.scss              ${kb(icons)} KB`)
console.log(`  ui/iconNames.ts          ${iconNames.length} 图标 + ${tileNames.length} 瓦片`)
console.log('  输出目录                 src/styles/generated/ , src/components/ui/')

