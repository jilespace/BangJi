#!/usr/bin/env node
/**
 * 一键校验（等价于 `npm run lint` 的四项检查，但不依赖 mp-devkit-lint 在 Windows 上
 * 找不到 .CMD shim 的问题）
 * ---------------------------------------------------------------------------
 *   node scripts/check-all.mjs
 *
 * 1. SCSS 语法（dart-sass 逐个文件编译）
 * 2. biome  lint（代码风格 / 可疑写法）
 * 3. tsgo   类型检查（tsconfig.check.json，strictNullChecks 开启）
 * 4. oxlint 自定义规则（Taro app.config 页面与 tabBar 图标存在性、图片导入存在性等）
 */

import {spawnSync} from 'node:child_process'
import {readdirSync, statSync} from 'node:fs'
import {dirname, join, relative} from 'node:path'
import {fileURLToPath} from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const BIN = join(ROOT, 'node_modules', '.bin')
const isWin = process.platform === 'win32'

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: 'utf8',
    shell: isWin,
    maxBuffer: 32 * 1024 * 1024,
    ...opts
  })
}

function bin(name) {
  return join(BIN, isWin ? `${name}.CMD` : name)
}

function walkScss(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walkScss(full, out)
    else if (entry.endsWith('.scss')) out.push(full)
  }
  return out
}

const results = []

// 1. SCSS
{
  const files = walkScss(join(ROOT, 'src'))
  const failed = []
  for (const file of files) {
    const res = run(bin('sass'), [
      '--no-source-map',
      `--load-path=${join(ROOT, 'node_modules')}`,
      file
    ])
    if (res.status !== 0) failed.push({file: relative(ROOT, file), msg: res.stderr})
  }
  if (files.length === 0) results.push({name: 'scss', ok: true, note: 'no files'})
  else results.push({name: 'scss', ok: failed.length === 0, note: `${files.length} files`, failed})
}

// 2. biome
{
  const res = run(bin('biome'), ['lint', '--diagnostic-level=error', '.'])
  results.push({name: 'biome', ok: res.status === 0, out: `${res.stdout || ''}${res.stderr || ''}`.trim()})
}

// 3. tsgo
{
  const res = run(bin('tsgo'), ['-p', 'tsconfig.check.json'])
  results.push({name: 'tsgo', ok: res.status === 0, out: `${res.stdout || ''}${res.stderr || ''}`.trim()})
}

// 4. oxlint
{
  const config = join(ROOT, 'node_modules', 'miaoda-miniprogram-devkit', 'oxlint-config.json')
  const res = run(bin('oxlint'), ['-c', config, 'src'])
  results.push({name: 'oxlint', ok: res.status === 0, out: `${res.stdout || ''}${res.stderr || ''}`.trim()})
}

let failedCount = 0
for (const r of results) {
  if (r.ok) {
    console.log(`  ✓ ${r.name.padEnd(7)} ${r.note ?? ''}`)
    continue
  }
  failedCount += 1
  console.log(`  ✗ ${r.name.padEnd(7)} FAILED`)
  if (r.failed) {
    for (const f of r.failed) console.log(`      ${f.file}\n${f.msg}`)
  } else if (r.out) {
    console.log(
      r.out
        .split('\n')
        .filter((line) => !line.includes('Browserslist:'))
        .map((line) => `      ${line}`)
        .join('\n')
    )
  }
}

console.log('')
if (failedCount > 0) {
  console.log(`RESULT: FAILED — ${failedCount} 项未通过`)
  process.exit(1)
}
console.log('RESULT: ALL CHECKS PASSED ✓')
