#!/usr/bin/env node
/**
 * 组件视觉自检页生成器
 * ---------------------------------------------------------------------------
 * 把小程序的组件类（筹码 / 图标 / 按钮 / 卡片 / 弹层骨架…）渲染成一个可在浏览器里
 * 直接看的设计自检页，用来做「视觉一致性检查」——不需要构建小程序。
 *
 *   node scripts/preview-components.mjs
 *   # 产物：.design-preview/index.html（已内联编译好的 css）
 *
 * 注意：这是**开发自检工具**，不进小程序包；`.design-preview/` 是临时目录。
 * 浏览器里的字体若没有 Inter Tight，会回退到系统无衬线 —— 检查几何/颜色/间距够用，
 * 数字字形的最终一致性仍以真机为准。
 */

import {execFileSync} from 'node:child_process'
import {mkdirSync, readdirSync, writeFileSync} from 'node:fs'
import {dirname, join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {fileURLToPath} from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const OUT = join(ROOT, '.design-preview')
const BIN = join(ROOT, 'node_modules', '.bin', process.platform === 'win32' ? 'sass.CMD' : 'sass')

// 直接复用运行时常量（Node 24 原生支持 import .ts），避免自检页与实现漂移
const {PILE_SLOTS, PILE_BOX} = await import(
  pathToFileURL(join(ROOT, 'src/components/chip/chipLayout.ts')).href
)

const DENOMS = [1, 5, 10, 20, 50, 100]

/* ---------------------------------------------------------------- 片段生成 */

const chip = (denom, size, extra = '') =>
  `<div class="chip chip--${size} chip--v${denom}${extra}" style="width:${size}px;height:${size}px"><p class="chip__label">${denom}</p></div>`

const mini = (denom) =>
  `<div class="chip chip--mini chip--v${denom}" style="width:16px;height:16px"></div>`

const chipSection = () => `
<section>
  <h2>筹码 · 44（下注轨）</h2>
  <div class="row">${DENOMS.map((d) => chip(d, 44)).join('')}
    <div class="chip chip--custom chip--44" style="width:44px;height:44px"></div>
  </div>
  <h2>筹码 · 40（面额开关）</h2>
  <div class="row">
    ${DENOMS.map((d) => chip(d, 40)).join('')}
    ${chip(10, 40).replace('chip--v10', 'chip--v10 is-disabled')}
    ${chip(50, 40).replace('chip--v50', 'chip--v50 is-disabled')}
  </div>
  <h2>选中态 / 计数徽标</h2>
  <div class="row">
    <div class="chip chip--44 chip--v20" style="width:44px;height:44px">
      <p class="chip__label">20</p><div class="chip__ring"></div><div class="chip__badge">3</div>
    </div>
    <div class="chip chip--40 chip--v100 chip--three" style="width:40px;height:40px">
      <p class="chip__label">100</p><div class="chip__ring"></div>
    </div>
    <div class="chip chip--44 chip--v100 chip--three" style="width:44px;height:44px">
      <p class="chip__label">100</p>
    </div>
  </div>
  <h2>迷你 16（注池堆叠，中心距 20）</h2>
  <div class="row">${[100, 20, 5].map(mini).join('')}</div>
</section>`

const PILE_DENOMS = [100, 50, 50, 20, 20, 20, 10, 10, 10, 5, 5, 5, 1]

const pileSection = () => {
  const chips = PILE_DENOMS.map((denom, i) => {
    const s = PILE_SLOTS[i]
    return `<div class="chip chip--44 chip--v${denom}${denom >= 100 ? ' chip--three' : ''}"
      style="position:absolute;left:${s.cx - 22}px;top:${s.cy - 22}px;width:44px;height:44px;transform:rotate(${s.rot}deg);z-index:${i + 1}">
      <p class="chip__label">${denom}</p></div>`
  })
  return `
<section>
  <h2>S6 结算筹码堆（13 枚全部带数字，静态角度）</h2>
  <div style="position:relative;width:${PILE_BOX.width}px;height:${PILE_BOX.height}px">${chips.join('')}</div>
</section>`
}

const iconsSection = () => {
  const names = readdirSync(join(ROOT, 'docs/design/v2-hud/assets/icons'))
    .filter((f) => f.endsWith('.svg') && !f.startsWith('game-tile-'))
    .map((f) => f.replace(/\.svg$/, ''))
    .sort()
  const tiles = readdirSync(join(ROOT, 'docs/design/v2-hud/assets/icons'))
    .filter((f) => f.startsWith('game-tile-'))
    .map((f) => f.replace(/^game-tile-/, '').replace(/\.svg$/, ''))
    .sort()

  return `
<section>
  <h2>图标 26（mask + currentColor）</h2>
  <div class="grid">
    ${names
      .map(
        (n) =>
          `<div class="cell"><div class="ic ic--${n} ic--20"></div><small>${n}</small></div>`
      )
      .join('')}
  </div>
  <h2>玩法瓦片 4（整块使用）</h2>
  <div class="row">
    ${tiles.map((t) => `<div class="tile tile--${t}" style="width:36px;height:36px"></div>`).join('')}
    ${tiles.map((t) => `<div class="tile tile--${t}" style="width:36px;height:36px;opacity:.6"></div>`).join('')}
  </div>
</section>`
}

const uiSection = () => `
<section>
  <h2>按钮</h2>
  <div class="col">
    <div class="btn btn--primary">创建并生成房间码</div>
    <div class="btn btn--secondary">分享战绩</div>
    <div class="btn btn--ghost">修正本局</div>
    <div class="btn btn--danger">解散房间并结算</div>
    <div class="btn btn--solid">扫码进入</div>
    <div class="btn btn--primary btn--off">禁用态</div>
  </div>
  <h2>卡片</h2>
  <div class="col">
    <div class="card">主卡 · bg-surface + 1px 描边</div>
    <div class="card card--inset">次级卡 · 内嵌对账区</div>
    <div class="card card--pot">注池卡 · 唯一发光之一</div>
    <div class="card card--fund">茶饭基金卡 · 唯一发光之二</div>
  </div>
  <h2>胶囊 / 状态 / 徽标</h2>
  <div class="row">
    <div class="pill pill--on">全部</div>
    <div class="pill pill--off">炸金花</div>
    <div class="status"><div class="status__dot"></div><p>进行中</p></div>
    <div class="status status--muted"><div class="status__dot"></div><p>已归档</p></div>
    <div class="tag-gold">感谢金 5%</div>
    <div class="badge">3</div>
  </div>
  <h2>数据展示</h2>
  <div class="row" style="gap:24px;align-items:flex-end">
    <div class="metric"><p class="metric__label">本局注池</p><div class="flex"><p class="metric__value num-tone-gold" style="font-size:56px;line-height:56px;letter-spacing:-1.8px">1,280</p></div></div>
    <div class="metric"><p class="metric__label">我的净额</p><p class="metric__value num-tone-pos" style="font-size:44px;line-height:44px;letter-spacing:-1.8px">+320</p></div>
    <div class="metric"><p class="metric__label">累计</p><p class="metric__value" style="font-size:26px;line-height:28px">-75</p></div>
  </div>
  <h2>表单</h2>
  <div class="col">
    <div class="field"><input class="field__input" placeholder="输入 6 位房间码" /></div>
    <div class="field field--code"><input class="field__input" value="482913" /></div>
    <div class="row">
      <div class="code-box code-box--filled">4</div>
      <div class="code-box code-box--filled">8</div>
      <div class="code-box code-box--active"><div class="caret"></div></div>
      <div class="code-box"></div>
      <div class="code-box"></div>
      <div class="code-box"></div>
    </div>
    <div class="row">
      <div class="seg" style="width:200px">
        <div class="seg__item seg__item--on">按比例</div>
        <div class="seg__item">固定额</div>
      </div>
      <div class="stepper">
        <div class="stepper__btn"><div class="ic ic--minus ic--16"></div></div>
        <p class="stepper__value">5%</p>
        <div class="stepper__btn"><div class="ic ic--plus ic--16"></div></div>
      </div>
      <div class="toggle toggle--on"><div class="toggle__knob"></div></div>
      <div class="toggle"><div class="toggle__knob"></div></div>
    </div>
  </div>
  <h2>Sheet 骨架</h2>
  <div style="position:relative;height:300px;background:#07080B;border:1px solid #242A35;border-radius:12px;overflow:hidden">
    <div class="sheet" style="position:absolute;animation:none">
      <div class="sheet__grip"></div>
      <div class="sheet__head">
        <div><p class="sheet__title">你是本局赢家？</p><p class="sheet__sub">结算后 5 分钟内房主可发起修正</p></div>
        <div class="icon-btn icon-btn--30 icon-btn--raised"><div class="ic ic--close ic--16"></div></div>
      </div>
      <div class="sheet__body">
        <div class="card card--inset">对账区</div>
        <div class="btn btn--primary">确认，我是赢家</div>
        <div class="btn btn--secondary">不是我，重新确认赢家</div>
      </div>
    </div>
  </div>
  <h2>空态</h2>
  <div class="empty">
    <div class="empty__icon"><div class="ic ic--plus ic--24" style="color:#C8F751"></div></div>
    <p class="empty__title">还没有进行中的房间</p>
    <p class="empty__desc">创建一局，或用好友的 6 位房间码进入</p>
  </div>
</section>`

/* ------------------------------------------------------------------- 主体 */

const entryScss = `
@use '../src/styles/globals';
@use '../src/styles/ui';
@use '../src/styles/layout';
@use '../src/styles/generated/chips';
@use '../src/styles/generated/icons';
`

mkdirSync(OUT, {recursive: true})
writeFileSync(join(OUT, 'entry.scss'), entryScss, 'utf8')
const css = execFileSync(BIN, ['--no-source-map', '--load-path=' + join(ROOT, 'node_modules'), join(OUT, 'entry.scss')], {
  cwd: ROOT,
  encoding: 'utf8',
  shell: process.platform === 'win32'
})

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<title>帮记 v2 · 组件视觉自检</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link href="https://fonts.googleapis.com/css2?family=Inter+Tight:wght@700;900&display=swap" rel="stylesheet" />
<style>
${css}
* { box-sizing: border-box; }
body { margin: 0; padding: 24px; background: #07080B; color: #F2F5F9; font-family: "PingFang SC", "Microsoft YaHei", sans-serif; }
h1 { font-size: 20px; margin: 0 0 4px; }
h2 { font-size: 11px; letter-spacing: 1.3px; color: #5B6473; font-weight: 500; margin: 22px 0 10px; text-transform: uppercase; }
section { width: 390px; padding: 0 20px 18px; border-bottom: 1px dashed #242A35; }
.wrap { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
.row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.col { display: flex; flex-direction: column; gap: 10px; }
.flex { display: flex; align-items: baseline; gap: 2px; }
.grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 10px; }
.cell { display: flex; flex-direction: column; align-items: center; gap: 4px; color: #9AA4B2; }
.cell small { font-size: 8px; color: #4E5766; }
.num-tone-gold { color: #FFB93D; }
.num-tone-pos { color: #FF5C5C; }
.metric__value { font-family: "Inter Tight", sans-serif; font-weight: 700; }
</style>
</head>
<body>
<div class="wrap">
  ${chipSection()}
  ${pileSection()}
  ${iconsSection()}
  ${uiSection()}
</div>
</body>
</html>`

writeFileSync(join(OUT, 'index.html'), html, 'utf8')
console.log(`已生成 ${join('.design-preview', 'index.html')}`)
console.log('用浏览器打开即可做视觉自检（.design-preview/ 是临时目录，可随时删除）')
