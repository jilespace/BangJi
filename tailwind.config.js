/* eslint-disable */
/**
 * 帮记 v2「夜场 HUD」Tailwind 配置
 * ---------------------------------------------------------------------------
 * 色板 / 字阶同步自 docs/design/v2-hud/01-tokens.md，
 * 与 src/styles/_tokens.scss 是同一套值（那份给 SCSS 组件层用，这份给工具类用）。
 * 改色必须三处一起改：设计文档 → _tokens.scss → 本文件。
 *
 * ⚠️ 单位约定：designWidth = 390（与设计稿 1:1）。
 *   - 间距/尺寸一律用**任意值 + px**：`p-[20px]` `gap-[14px]` `w-[44px]`
 *   - **不要**用 Tailwind 的 spacing 刻度（`p-4`）与 rem 字阶（`text-xl`）：
 *     weapp-tailwindcss 的 rem2rpx.rootValue=24，与设计稿 4 栅格对不上。
 */
const {iconsPlugin, getIconCollections} = require('@egoist/tailwindcss-icons')

/** 字号档位： [fontSize, {lineHeight, letterSpacing}]，单位 px（设计稿实测值） */
const fontSize = {
  micro: ['10px', {lineHeight: '14px', letterSpacing: '0.4px'}],
  'micro-en': ['9px', {lineHeight: '12px', letterSpacing: '1.3px'}],
  caption: ['12px', {lineHeight: '18px'}],
  body: ['14px', {lineHeight: '20px'}],
  'body-lg': ['15px', {lineHeight: '22px'}],
  h3: ['16px', {lineHeight: '22px'}],
  h2: ['20px', {lineHeight: '28px'}],
  h1: ['22px', {lineHeight: '30px'}],
  // ⚠️ 不能叫 brand：颜色 token 也叫 brand，同名会生成两个 .text-brand，
  //    字阶那条会把所有「青柠文字」的字号一并顶成 26px（血泪教训）
  logotype: ['26px', {lineHeight: '32px', letterSpacing: '1.2px'}],
  'num-s': ['15px', {lineHeight: '18px', letterSpacing: '-0.3px'}],
  'num-m': ['20px', {lineHeight: '24px', letterSpacing: '-0.4px'}],
  'stat-sm': ['28px', {lineHeight: '28px', letterSpacing: '-1px'}],
  'stat-m': ['26px', {lineHeight: '28px', letterSpacing: '-0.9px'}],
  'stat-l': ['34px', {lineHeight: '36px', letterSpacing: '-1.2px'}],
  'stat-xl': ['44px', {lineHeight: '44px', letterSpacing: '-1.8px'}],
  metric: ['56px', {lineHeight: '56px', letterSpacing: '-1.8px'}],
  display: ['112px', {lineHeight: '104px', letterSpacing: '-5px'}],
}

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./public/index.html', './src/**/*.{html,js,ts,jsx,tsx}'],
  theme: {
    // 圆角只保留 0 与全圆；设计稿用的是 12/14/16/18/20/26 这类具体值，
    // 一律写任意值 rounded-[16px]。这样 Tailwind 的 rem 圆角刻度（rounded-lg …）
    // 不会生成，写错了 audit-classes 会直接报出来。
    borderRadius: {
      none: '0',
      full: '999px',
    },
    extend: {
      colors: {
        // 面与线
        canvas: '#07080B',
        surface: '#101319',
        surface2: '#0C0E13',
        raised: '#14171F',
        raised2: '#1A1F27',
        line: '#242A35',
        'line-weak': '#1E232D',
        'line-strong': '#2A3140',
        // 文字 6 级
        t1: '#F2F5F9',
        t2: '#9AA4B2',
        t3: '#6B7484',
        t4: '#5B6473',
        t5: '#4E5766',
        t6: '#3F4753',
        // 语义色
        brand: '#C8F751',
        'brand-ink': '#0A0F04',
        'brand-press': '#B8E646',
        gold: '#FFB93D',
        win: '#FF5C5C',
        loss: '#34D399',
        teamB: '#5AC8FA',
        zero: '#7C879A',
        // 语义底（小面积）
        'brand-soft': '#1D2413',
        'brand-softer': '#12160E',
        'gold-soft': '#1A1710',
        'gold-line': '#3A3020',
        'fund-bg': '#14120C',
        'fund-line': '#39301C',
        'win-soft': '#231316',
        'teamB-soft': '#0D1726',
        'win-line': '#5A3030',
        'teamB-line': '#2A4A66',
        'self-bg': '#12161C',
        'self-line': '#4A5C28',
      },
      fontFamily: {
        num: ['Inter Tight', 'DIN Alternate', '-apple-system', 'Helvetica Neue', 'sans-serif'],
        cn: ['PingFang SC', 'HarmonyOS Sans SC', 'Noto Sans SC', 'Source Han Sans SC', 'sans-serif'],
      },
      fontSize,
      transitionTimingFunction: {
        hud: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
      },
    },
  },
  plugins: [
    // 设计规范禁止 emoji / Unicode 当图标；保留插件只为存量类名不报错，
    // 新页面统一用 src/components/ui/Icon.tsx（走 assets/icons 的 mask 图标）。
    iconsPlugin({
      collections: getIconCollections(['mdi', 'lucide']),
    }),
  ],
}
