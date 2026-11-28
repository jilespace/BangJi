#!/usr/bin/env node
/**
 * v2「夜场 HUD」一致性审计
 * ---------------------------------------------------------------------------
 *   node scripts/audit-v2.mjs          # 审计，列出违规
 *   node scripts/audit-v2.mjs --quiet  # 只输出计数
 *
 * 检查六类"看起来没问题但会破坏一致性"的写法：
 *   1. 裸 hex 颜色（颜色必须走 token / 组件类）
 *   2. Tailwind 的 rem 刻度（p-4 / text-xl / w-6 …，与 390 设计稿的 4 栅格对不上）
 *   3. v1 遗留的语义色类（bg-background / text-primary / text-score-* …）
 *   4. v1 遗留的图标类（i-mdi-* / i-lucide-*）与 Unicode 符号当图标
 *   5. 已废弃的 API（switchTab —— 已无原生 tabBar）
 *   6. 设计规范明令禁止的写法（dominant-baseline、渲染期随机）
 *
 * 白名单只给"必须写死值"的地方（app.config.ts 的 window 配色、生成文件、样式层）。
 */

import {readFileSync, readdirSync, statSync} from 'node:fs'
import {dirname, join, relative} from 'node:path'
import {fileURLToPath} from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const QUIET = process.argv.includes('--quiet')

/** 不参与审计的文件（相对路径前缀） */
const ALLOW_FILES = new Set([
  'src/app.config.ts', // window 配色必须写死 hex（小程序配置不认 CSS 变量）
  'src/styles/_tokens.scss',
  'src/utils/chipSvg.ts',
  'src/utils/scoreboard.ts', // 队伍配色是数据层色卡（多队伍计分板），不是页面样式
  'src/theme/index.ts'
])
/** 不参与审计的目录（相对路径前缀） */
const ALLOW_DIRS = [
  'src/styles/generated/', // 自动生成
  'src/components/ui/iconNames.ts', // 自动生成
  'src/db/',
  'src/client/',
  'src/types/'
]

/** [名称, 正则, 说明, 例外正则] */
const RULES = [
  [
    '裸 hex 颜色',
    /#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g,
    '颜色必须用 token 类（text-t2 / bg-surface / border-line …）或组件类，不要写死 hex',
    // canvas 2D 绘图拿不到 CSS 变量，只能写死色值；这类行单独人工复核配色是否为 v2 色板
    // （同上：canvas 用到的调色板常量对象 `bg: '#07080B'` 也是允许的形态）
    /ctx\.|fillStyle|strokeStyle|createLinearGradient|createRadialGradient|^\s*(?:[a-zA-Z]+):\s*'#[0-9a-fA-F]{3,8}'/
  ],
  [
    'Tailwind rem 刻度',
    /\b(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|w|h|size|min-w|min-h|max-w|max-h|space-x|space-y|inset|top|left|right|bottom|rounded)-(?:0\.5|1|1\.5|2|2\.5|3|3\.5|4|5|6|7|8|9|10|11|12|14|16|20|24|28|32|36|40|44|48|52|56|60|64|72|80|96)\b/g,
    'rem 刻度（1rem→24rpx）与 390 设计稿对不上，请用任意值：p-[20px] h-[52px] gap-[14px]',
    null
  ],
  [
    'v1 语义色类',
    /\b(?:bg|text|border|from|to|via|ring|fill|stroke)-(?:background|foreground|card|border|input|ring|primary|secondary|muted|accent|popover|destructive|sidebar|chart-\d)(?:-foreground)?\b/g,
    'v1 的 HSL 语义色已移除，请换 v2 token（canvas / surface / t1..t6 / brand / gold / win / loss）',
    null
  ],
  [
    'v1 分数色类',
    /\btext-score-(?:positive|negative|zero)\b/g,
    '改用 text-win / text-loss / text-zero，或 <Metric tone="pos|neg|zero">',
    null
  ],
  [
    'v1 图标类',
    /\bi-(?:mdi|lucide)-[a-z0-9-]+\b/g,
    '统一用 <Icon name="…">（assets/icons 的 26 个图标），不要用 iconify 图标类',
    null
  ],
  [
    'Unicode 符号当图标',
    /[→←↑↓›✓✔✕✖▶◀★☆＋]/g,
    '箭头/对勾一律用 <Icon name="arrow-right|chevron-right|check|close">，不要用文字符号',
    null
  ],
  [
    'emoji',
    /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu,
    '设计规范禁止 emoji，请用 <Icon>',
    null
  ],
  [
    'switchTab',
    /Taro\.switchTab\s*\(/g,
    '已取消原生 tabBar，跳首页用 Taro.reLaunch({url:"/pages/home/index"})',
    null
  ],
  [
    'dominant-baseline',
    /dominant-baseline/g,
    '该属性在小程序内核会被忽略导致数字偏位，见 assets/README §2.4',
    null
  ],
  [
    '渲染期随机',
    /(?:Math\.random\(\)|renderRandom)/g,
    '筹码旋转/错位必须是静态数据，渲染期随机会每次重绘闪动（uuid / 随机昵称等非布局用途不算）',
    // 只审计"随机数参与布局/样式"的行
    /^(?!.*(?:style|rotate|translate|deg|left:|top:|jitter|spread)).*$/
  ]
]

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(tsx?|scss)$/.test(entry)) out.push(full)
  }
  return out
}

const files = walk(join(ROOT, 'src')).filter((file) => {
  const rel = relative(ROOT, file).replace(/\\/g, '/')
  if (ALLOW_FILES.has(rel)) return false
  if (ALLOW_DIRS.some((dir) => rel.startsWith(dir))) return false
  return true
})

const findings = []
for (const file of files) {
  const rel = relative(ROOT, file).replace(/\\/g, '/')
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, index) => {
    // 跳过整行注释（含 JSX 注释 {/* … */}）
    if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line)) return
    for (const [name, regex, hint, allow] of RULES) {
      regex.lastIndex = 0
      const matches = line.match(regex)
      if (!matches) continue
      if (allow && allow.test(line)) continue
      findings.push({
        file: rel,
        line: index + 1,
        rule: name,
        hit: Array.from(new Set(matches)).slice(0, 4).join(' '),
        hint,
        code: line.trim().slice(0, 120)
      })
    }
  })
}

if (findings.length === 0) {
  console.log(`✓ v2 一致性审计通过（${files.length} 个文件，0 处违规）`)
  process.exit(0)
}

const grouped = new Map()
for (const f of findings) {
  if (!grouped.has(f.rule)) grouped.set(f.rule, [])
  grouped.get(f.rule).push(f)
}

console.log(`✗ v2 一致性审计发现 ${findings.length} 处违规（${files.length} 个文件）\n`)
for (const [rule, items] of grouped) {
  console.log(`── ${rule}（${items.length} 处）`)
  console.log(`   ${items[0].hint}`)
  if (!QUIET) {
    for (const item of items.slice(0, 30)) {
      console.log(`   ${item.file}:${item.line}  [${item.hit}]`)
      console.log(`     ${item.code}`)
    }
    if (items.length > 30) console.log(`   … 另有 ${items.length - 30} 处`)
  }
  console.log('')
}
process.exit(1)
