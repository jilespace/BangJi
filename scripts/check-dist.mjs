#!/usr/bin/env node
/**
 * 构建产物体检（导入微信开发者工具之前跑一次）
 * ---------------------------------------------------------------------------
 *   node scripts/check-dist.mjs
 *
 * 小程序运行时没有 node 的 `process` 全局，也没有 `require` / `Buffer`。
 * 只要产物里残留一处 `process.env.XXX`（且没被 `typeof` 保护），模块顶层就会抛
 * `ReferenceError: process is not defined`，把 common.js 整包打断，
 * 真机/模拟器表现为白屏 + 「Page "pages/xxx" has not been registered yet」。
 *
 * 检查项：
 *   1. 产物里是否残留 `process.env` / 裸 `process`
 *   2. 构建期注入常量是否漏替换（`__XXX__` 占位符还在）
 *   3. app.json 的 pages 与 pages/ 目录是否对得上（防止「页面没注册」）
 */

import {existsSync, readdirSync, readFileSync, statSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {fileURLToPath} from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DIST = join(ROOT, 'dist')

if (!existsSync(DIST)) {
  console.log('· 没有 dist/ 目录，跳过（先构建一次再跑）')
  process.exit(0)
}

const walk = (dir, filter, out = []) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, filter, out)
    else if (filter(entry)) out.push(full)
  }
  return out
}

const rel = (file) => file.replace(ROOT + '\\', '').replace(/\\/g, '/')
const problems = []

/** 本来就该留在产物里的双下划线全局（不是我们的构建期注入常量） */
const IGNORE_PLACEHOLDERS = new Set(['__REACT_DEVTOOLS_GLOBAL_HOOK__'])

/* 1 + 2：process 残留 与 未替换占位符 */
const jsFiles = walk(DIST, (name) => name.endsWith('.js'))
const envHits = []
const bareHits = []
const placeholderHits = []

for (const file of jsFiles) {
  const code = readFileSync(file, 'utf8')
  // process.env.X
  for (const m of code.matchAll(/process\.env\.[A-Za-z_][A-Za-z0-9_]*/g)) {
    envHits.push({file: rel(file), hit: m[0]})
  }
  // 裸 process（排除 typeof process，那是安全写法；也排除 xprocess / processCount 这类标识符）
  for (const m of code.matchAll(/(?<![A-Za-z0-9_$.])process(?![A-Za-z0-9_$])/g)) {
    const before = code.slice(Math.max(0, m.index - 8), m.index)
    if (/typeof\s$/.test(before)) continue
    bareHits.push({file: rel(file), hit: 'process'})
  }
  // 构建期常量漏替换（白名单：React 自带的 devtools 钩子，本来就该留在产物里）
  for (const m of code.matchAll(/__[A-Z][A-Z0-9_]*__/g)) {
    if (IGNORE_PLACEHOLDERS.has(m[0])) continue
    placeholderHits.push({file: rel(file), hit: m[0]})
  }
}

if (envHits.length) {
  problems.push(
    `产物里残留 ${envHits.length} 处 process.env：\n` +
      envHits.slice(0, 8).map((h) => `   ${h.file}  ${h.hit}`).join('\n') +
      `\n   → 源码里不要读 process.env，改用 config/index.ts 的 defineConstants 注入`
  )
}
if (bareHits.length) {
  problems.push(
    `产物里残留 ${bareHits.length} 处裸 process：\n` +
      bareHits.slice(0, 8).map((h) => `   ${h.file}`).join('\n')
  )
}
if (placeholderHits.length) {
  problems.push(
    `构建期常量没被替换：\n` +
      [...new Set(placeholderHits.map((h) => h.hit))].map((h) => `   ${h}`).join('\n') +
      `\n   → 检查 config/index.ts 的 defineConstants 是否生效`
  )
}

/* 3：app.json 与 pages/ 目录一致性 */
const appJsonPath = join(DIST, 'app.json')
if (!existsSync(appJsonPath)) {
  problems.push('缺少 dist/app.json —— 构建产物不完整')
} else {
  const app = JSON.parse(readFileSync(appJsonPath, 'utf8'))
  const missing = (app.pages ?? []).filter(
    (page) => !existsSync(join(DIST, `${page}.js`)) || !existsSync(join(DIST, `${page}.wxml`))
  )
  if (missing.length) {
    problems.push(`app.json 里这些页面在产物中缺文件：\n   ${missing.join('\n   ')}`)
  }
  if (!Array.isArray(app.pages) || app.pages.length === 0) {
    problems.push('app.json 的 pages 为空')
  } else {
    console.log(`· app.json 页面 ${app.pages.length} 个，入口 ${app.pages[0]}`)
  }
}

const sizeKb = jsFiles.reduce((sum, f) => sum + statSync(f).size, 0) / 1024
console.log(`· dist 共 ${jsFiles.length} 个 js，合计 ${sizeKb.toFixed(0)} KB`)

if (problems.length === 0) {
  console.log('✓ 产物体检通过：没有 process 残留，页面注册完整')
  process.exit(0)
}

console.log(`\n✗ 产物体检发现 ${problems.length} 个问题：\n`)
for (const p of problems) console.log(` ${p}\n`)
process.exit(1)
