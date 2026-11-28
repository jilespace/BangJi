#!/usr/bin/env node
/**
 * class 名可用性审计
 * ---------------------------------------------------------------------------
 *   node scripts/audit-classes.mjs
 *
 * 为什么需要它：小程序没有"构建期样式校验"，写错的 class（`bg-brand-sof`、
 * `border-line-weakk`、`text-stat-sl`）**不会报错、只会静默失效**，靠肉眼很难发现。
 * 这里用真实的 Tailwind 编译器 + 我们的 SCSS 产物，反查出"用了但不存在"的类名。
 *
 * 做法：
 *   1. 用项目 tailwind.config.js 编译一次 utilities（content 已覆盖 src/**）；
 *   2. 用 dart-sass 编译我们的样式层，收集 .xxx 组件类；
 *   3. 从 src 下所有 tsx 的字面量里抽出「看起来像工具类」的 token，与上面两集合比对。
 */

import {execFileSync} from 'node:child_process'
import {mkdirSync, readFileSync, readdirSync, statSync, writeFileSync} from 'node:fs'
import {dirname, join, relative} from 'node:path'
import {fileURLToPath} from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const TMP = join(ROOT, '.design-preview')
const BIN = (name) => join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? `${name}.CMD` : name)
const SHELL = process.platform === 'win32'

/** 工具类前缀（只审计这些，避免把业务字符串误判成类名） */
const UTIL_PREFIX = /^(?:bg|text|border|rounded|flex|grid|items|justify|gap|p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|w|h|min|max|size|absolute|relative|fixed|sticky|inset|top|left|right|bottom|z|overflow|opacity|font|leading|tracking|whitespace|truncate|shrink|grow|basis|order|col|row|self|place|content|object|cursor|select|pointer|shadow|ring|outline|divide|space|align|list|table|aspect|from|via|to|after|before|num|an|is)(?:-|$)/

/** 我们自己定义的组件类（非 Tailwind 生成） */
const OWN_CLASS = /^(?:card|btn|icon-btn|pill|status|tag-gold|badge|metric|sec|row|flow-row|field|code-box|caret|toggle|seg|stepper|scrim|sheet|empty|chip|ic|tile|screen|head|footbar|tabbar|stack|spacer|num|num-tight|ellipsis|ellipsis-2|is-press|is-press-strong|is-disabled|tappable|spinner|an-|dot|divider|avatar|t-|hero|hud)/

/** 真实存在的「单单词」类名（没有连字符，容易和属性值混淆，所以要白名单） */
const SINGLE_WORD = /^(?:flex|block|hidden|relative|absolute|fixed|sticky|static|truncate|ellipsis|num|card|btn|scrim|sheet|spacer|chip|ic|tile|empty|metric|row|sec|badge|pill|status|head|footbar|tabbar|stack|screen|caret|toggle|seg|stepper|spinner|tappable|divider|avatar)$/

const walk = (dir, filter, out = []) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, filter, out)
    else if (filter(entry)) out.push(full)
  }
  return out
}

mkdirSync(TMP, {recursive: true})

/* ---- 1. Tailwind utilities ---- */
const twIn = join(TMP, 'tw-in.css')
const twOut = join(TMP, 'tw-out.css')
writeFileSync(twIn, '@tailwind utilities;\n', 'utf8')
execFileSync(BIN('tailwindcss'), ['-c', 'tailwind.config.js', '-i', twIn, '-o', twOut], {
  cwd: ROOT,
  encoding: 'utf8',
  shell: SHELL
})
const twCss = readFileSync(twOut, 'utf8')

/* ---- 2. 我们的组件类 ---- */
const scssEntry = join(TMP, 'classes.scss')
writeFileSync(
  scssEntry,
  [
    "@use '../src/styles/globals';",
    "@use '../src/styles/ui';",
    "@use '../src/styles/layout';",
    "@use '../src/styles/generated/chips';",
    "@use '../src/styles/generated/icons';",
    ''
  ].join('\n'),
  'utf8'
)
const ownCss = execFileSync(BIN('sass'), ['--no-source-map', '--load-path=' + join(ROOT, 'node_modules'), scssEntry], {
  cwd: ROOT,
  encoding: 'utf8',
  shell: SHELL
})

/** 从 CSS 文本里收集 .class 名（含转义处理） */
const collectClasses = (css) => {
  const set = new Set()
  const re = /\.((?:\\.|[^\s{),>+~:])+)/g
  let m
  while ((m = re.exec(css))) {
    const raw = m[1]
    if (!raw || raw.startsWith('\\3')) continue // 数字开头的转义序列，不是我们的类
    const name = raw.replace(/\\/g, '')
    if (/^[a-zA-Z]/.test(name)) set.add(name)
    // 伪类选择器（.chip:hover）会被切掉尾巴，这里不影响判断
  }
  return set
}

const available = new Set([...collectClasses(twCss), ...collectClasses(ownCss)])

/* ---- 3. 使用处 ---- */
const files = walk(join(ROOT, 'src'), (name) => name.endsWith('.tsx'))
const used = new Map() // className -> Set<file>

for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/')
  const source = readFileSync(file, 'utf8')

  // 属性值不是类名（`icon="empty-room"` / `variant="secondary"` …），先记下来排除掉
  const propValues = new Set()
  for (const m of source.matchAll(/([a-zA-Z]+)="([^"]*)"/g)) {
    if (m[1] === 'className' || m[1] === 'class') continue
    propValues.add(m[2])
  }

  // 抽出所有字符串字面量（单/双引号），再按空白切词
  const literals = source.match(/'[^'\n]*'|"[^"\n]*"/g) ?? []
  for (const literal of literals) {
    if (!/[-[a-z]/.test(literal)) continue
    const inner = literal.slice(1, -1)
    if (propValues.has(inner)) continue
    for (const token of inner.split(/\s+/)) {
      if (!token || token.includes('$') || token.includes('{')) continue
      // BEM 修饰符（chip--mini / card--pot）只在组合选择器里生效，单独出现不算缺失
      if (token.includes('--')) continue
      // 单单词 token 极容易和属性值/对象键混淆（`variant: 'secondary'`），
      // 只审计带连字符或带任意值的类名，外加下面这份真实单单词类白名单
      if (!token.includes('-') && !SINGLE_WORD.test(token)) continue
      // 去掉状态前缀后再判断
      const bare = token.replace(
        /^(?:hover|active|focus|disabled|after|before|placeholder|first|last|odd|even):/,
        ''
      )
      if (!UTIL_PREFIX.test(bare) && !OWN_CLASS.test(bare)) continue
      if (available.has(bare)) continue
      if (!used.has(token)) used.set(token, new Set())
      used.get(token).add(rel)
    }
  }
}

if (used.size === 0) {
  console.log(`✓ class 名审计通过（${files.length} 个 tsx，${available.size} 个可用类名）`)
  process.exit(0)
}

console.log(`✗ class 名审计发现 ${used.size} 个「用了但不存在」的类名\n`)
const sorted = [...used.entries()].sort((a, b) => a[0].localeCompare(b[0]))
for (const [token, where] of sorted) {
  console.log(`  ${token}`)
  console.log(`     ${[...where].slice(0, 3).join(', ')}${where.size > 3 ? ` …(+${where.size - 3})` : ''}`)
}
process.exit(1)
