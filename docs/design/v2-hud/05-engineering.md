# 05 · 工程落地约定（v2 夜场 HUD）

> 本文是**代码契约**，不是设计规范。设计值看 [01-tokens](./01-tokens.md) / [02-components](./02-components.md) / [03-pages](./03-pages.md)；
> 本文只回答"代码怎么写、能复用哪些基元、不许做什么"。

---

## 1. 目录结构

```
src/
├─ app.scss                  # 全局样式唯一入口（顺序见文件内注释）
├─ app.config.ts             # 页面注册 + 沉浸式 window（无原生 tabBar）
├─ styles/
│  ├─ _tokens.scss           # SCSS 变量（颜色/字体/圆角/间距/动效），唯一数值来源
│  ├─ _globals.scss          # page 底色、字体栈、.num / .ellipsis / .is-press
│  ├─ _ui.scss               # 组件类：.btn .card .pill .field .sheet .metric …
│  ├─ _layout.scss           # 布局类：.screen .head .footbar .tabbar
│  └─ generated/             # ⚠️ 自动生成：_chips.scss / _icons.scss
├─ components/
│  ├─ ui/                    # 纯展示基元（无业务、无数据请求）
│  ├─ chip/                  # 筹码系统（Chip / ChipRail / ChipPile + 布局常量）
│  ├─ layout/                # Screen / AppTabBar
│  └─ *.tsx                  # 业务组件（弹层、卡片），按设计稿逐屏重做
├─ pages/                    # 一屏一目录，index.tsx + index.config.ts
├─ utils/                    # format / cx / taroDom
└─ hooks/                    # useSafeArea 等
```

**依赖方向单向**：`pages / 业务组件 → components/ui + chip + layout + utils`。
`components/ui` **不许** import `db/`、`contexts/`、`pages/`。

---

## 2. 单位与构建

| 项 | 值 | 说明 |
|---|---|---|
| `designWidth` | **390** | 与设计稿 1:1，代码里写 `20px` 就是设计稿的 20 |
| `deviceRatio` | 补 `390: 750/390` | 见 `config/index.ts` |
| 内联 `style` 的 px | **真实像素**，不换算 | 只用于安全区（`statusBarHeight`），不要拿它写设计尺寸 |
| 间距写法 | Tailwind 任意值 `p-[20px]` `gap-[14px]` `h-[52px]` | **禁止** `p-4` / `text-xl` 这类 rem 刻度（rem2rpx.rootValue=24 与 4 栅格不冲突但不直观） |
| 颜色 | Tailwind token（`text-t2` `bg-surface` `border-line`）或组件类 | **禁止裸 hex**，除 `_tokens.scss` 与自动生成文件 |

---

## 3. 样式分层规则

1. `_tokens.scss` 里的值 → 只被 `_ui.scss` / `_layout.scss` 使用；**页面不要 `@use` 任何 scss**。
2. 页面 = 组件类（`.card` `.btn` `.pill` …）+ Tailwind 布局工具类。
3. 需要局部微调时**用工具类覆盖组件类**（`<Card className="p-[16px]">`）——
   `app.scss` 已把 `@tailwind utilities` 放在组件层之后，工具类权重更高。
4. 新增视觉样式，优先加进 `_ui.scss` 变成可复用类；只有"这一屏独有且不会再出现"的才写在页面里（用 Tailwind 工具类）。

---

## 4. 可用基元（`@/components/ui`）

```tsx
import {
  Icon, GameTile,
  Pressable, AppButton,
  Card, Pill, StatusPill, TagGold, Badge,
  SectionTitle, Metric, Note, Divider,
  Field, Toggle, SwitchRow, Segmented, Stepper, readInputValue,
  Sheet, FullPanel, EmptyState, PageHeader, Loading, InlineLoading
} from '@/components/ui'
```

| 基元 | 关键 props | 设计依据 |
|---|---|---|
| `Icon` | `name`（编译期校验的 26 个图标）、`size` 14/16/18/20/24、`className` 控制颜色 | 02-components §10 |
| `GameTile` | `name: 'zjh' \| 'billiards8' \| 'cardbook' \| 'chase'`、`dim` | S7 玩法瓦片 |
| `Pressable` | `hover: 'press' \| 'strong' \| 'none'`、`stop`、`onLongPress` | 按下 0.96–0.98 |
| `AppButton` | `variant` primary/secondary/ghost/danger/solid、`size` lg52/md48/sm44、`icon`、`trailingIcon`、`loading` | 02-components §1 |
| `Card` | `variant` default/inset/pot/fund/room、`onClick`（自动变可点） | 02-components §3 |
| `Metric` | `label`（中文）、`value`、`size: 'display'\|'metric'\|'xl'\|'l'\|'stat28'\|'m'\|'sm'\|'xs'`、`tone: 'plain'\|'gold'\|'pos'\|'neg'\|'zero'\|'brand'`、`unit` | 02-components §4.1 |
| `SectionTitle` | `label`（`PLAYERS · 累计净额`）、`aside` | 02-components §4.1 |
| `Sheet` | `visible/title/subtitle/onClose/footer/maskClosable` | 02-components §7 |
| `FullPanel` | 全屏面板（S6） | 03-pages §S6 |
| `EmptyState` | `icon/title/desc/action`、`variant: 'card' \| 'centered'` | 02-components §9 |

筹码（`@/components/chip`）：

```tsx
import {Chip, ChipCustom, ChipRail, ChipPile, MiniChipStack, CHIP_DENOMS, CHIP_SIZE, expandComposition, pickMiniDenoms} from '@/components/chip'
```

| 组件 | 用在哪 | 说明 |
|---|---|---|
| `Chip` | 任何位置 | `denom`（1/5/10/20/50/100）、`size` 16/40/44、`selected`（青柠环）、`count`（徽标）、`disabled` |
| `ChipRail` | S2 下注轨 | 自带长按连加（400ms 后 150ms/次）；`enabled` 面额、`counts` 枚数、`activeDenom` |
| `ChipPile` | S6 结算筹码堆 | 传 `chips: ChipDenom[]`（≤13），角度/错位来自静态 `PILE_SLOTS` |
| `MiniChipStack` | S2 注池堆叠 | 16px，中心距 20，**不允许重叠** |

布局（`@/components/layout`）：`Screen`（安全区 + 20 边距 + footer 插槽）、`AppTabBar`（`active: 'home' \| 'mine'`）。

---

## 5. 页面骨架范式

```tsx
export default function Xxx() {
  return (
    <Screen footer={<AppTabBar active="home" />}>   {/* 无 tab 页不传 footer */}
      <PageHeader title="房间名" meta="NO. 482 913 · 第 04 局" onBack={() => Taro.navigateBack()} right={…} />
      <div className="flex flex-col gap-[14px]">…</div>
      <div className="spacer" />
      <div className="footbar">…</div>   {/* 或交给 Screen 的 footer */}
    </Screen>
  )
}
```

- 加载态：`<Loading tip="…" />`；空态：`<EmptyState …/>`（不要自己拼 div）
- 弹层：`<Sheet visible=… >`，页面主体照常渲染在下面（遮罩由 Sheet 负责）
- 数字一律 `Metric` / `className="num"`，不要用 `text-xl` 这类 rem 字阶

---

## 6. 硬性禁止

1. **禁止** emoji、Unicode 符号（`→` `›` `✓` `▶`）当图标 —— 只能用 `Icon`。
2. **禁止**页面里写裸 hex / 裸 rgb；颜色只走 token 或组件类。
3. **禁止**使用 Tailwind 的 rem 刻度（`p-4` / `text-2xl` / `w-6`）。
4. **禁止**在 `components/ui`、`components/chip`、`components/layout` 里写业务逻辑或请求数据。
5. **禁止**手改 `src/styles/generated/*`（改 `scripts/build-design-assets.mjs` 后重跑）。
6. **禁止**在渲染期随机（筹码旋转、抖动必须是静态数据）。
7. **禁止**用 `dominant-baseline` 给 SVG 文本居中（历史 bug，见 assets/README §2.4）。
8. 弹层关闭、返回、跳首页：`Taro.reLaunch({url:'/pages/home/index'})`（**没有原生 tabBar**，`switchTab` 会失败）。
9. **禁止**在源码里读写 `process.env`：小程序没有 node 全局，未替换的 `process.env.X` 会在模块顶层抛错、整包崩。环境变量走 `config/index.ts` 的 `defineConstants` 注入，源码用 `typeof __X__ === 'string'` 读取。

---

## 7. 设计资产管线

```bash
node scripts/build-design-assets.mjs   # 设计 SVG → src/styles/generated/*.scss + ui/iconNames.ts
```

- 输入是 `docs/design/v2-hud/assets/`（Ardot 导出，**不要手改**）；
- 筹码盘面用 `background-image: url(data:image/svg+xml,…)`，数字由 `<Chip>` 文本层叠加；
- 图标用 `mask-image` + `background-color: currentColor`，颜色跟随 `text-*`；
- 小程序不支持内联 `<svg>` / `<use>`，不要试图引入 svg 组件库。

---

## 8. 自检命令

```bash
node scripts/check-all.mjs      # sass 语法 + biome + 类型检查 + oxlint 自定义规则
node scripts/audit-v2.mjs       # 一致性审计：裸 hex / rem 刻度 / v1 遗留类 / emoji / switchTab …
node scripts/audit-classes.mjs  # class 名审计：用了但 Tailwind 与 SCSS 都没有的类（写错的 token）
node scripts/check-dist.mjs     # 构建产物体检：process 残留 / 常量漏替换 / 页面注册完整性（导入开发者工具前跑）
node scripts/preview-components.mjs  # 生成 .design-preview/index.html，浏览器里看组件实际渲染
```

`pnpm lint` 在本机（Windows）会因 `mp-devkit-lint` 找不到 `.CMD` shim 而误报，用上面这几条代替。

**为什么要有 `audit-classes`**：小程序没有构建期样式校验，写错的 class（`text-stat-sl`、`bg-brand-sof`）不会报错、只会静默失效。

**为什么要有 `check-dist`**：小程序运行时没有 node 的 `process`。产物里残留一处未替换的 `process.env.XXX`（又在模块顶层执行），就会 `ReferenceError: process is not defined` 打断 `common.js`，页面全部注册不上、白屏。源码侧规则见 §6 第 9 条。

---

## 9. 迁移状态

| 范围 | 状态 |
|---|---|
| 设计 token / 全局样式 / 组件类 | ✅ 完成 |
| `components/ui` + `components/chip` + `components/layout` | ✅ 完成 |
| 筹码 / 图标资产管线 | ✅ 完成 |
| S1 首页 + S23 空态 | ✅ 完成（范式参考） |
| S2–S22、S24–S25 | ✅ 完成（25 屏全部按 390 视口重做） |
| 旧资产清理（`assets/chips/*.png`、`utils/chips.ts`） | ✅ 已移除 |
| 自检：`check-all` / `audit-v2` / `audit-classes` | ✅ 全绿 |

---

## 10. 踩过的坑（改之前先看这一节）

| # | 坑 | 现象 | 正确做法 |
|---|---|---|---|
| 1 | **Tailwind 同一个 `text-*` 名字既是颜色又是字号** | `fontSize.brand`（26px）与 `colors.brand` 生成两个 `.text-brand`，字阶那条会把所有青柠文字顶成 26px | 字号 token 不能与颜色 token 同名；品牌字阶已改名 `logotype`（类名 `text-logotype`，本项目没用到） |
| 2 | **Tailwind 的命名圆角是 rem 刻度** | `rounded-lg` = 0.5rem，经 rem2rpx 后与 390 设计稿对不上 | `theme.borderRadius` 只保留 `none` / `full`，其余一律 `rounded-[16px]` 写死 |
| 3 | **小程序没有 `:active`** | 按下反馈不触发 | 用 `hoverClass`（`<Pressable>` 已封装），配 `.is-press` / `.is-press-strong` |
| 4 | **`filter` 会成为 `position: fixed` 的包含块** | 注池卡/基金卡带 `drop-shadow`，把 Sheet 塞进卡里会被裁剪 | Sheet / FullPanel 只挂在页面顶层 |
| 5 | **canvas 2D 拿不到 CSS 变量** | 海报配色只能写死 hex | 收进组件内的 `POSTER` 常量并注释来源；`audit-v2` 对这类行放行 |
| 6 | **长按后补发 tap 导致重复下注** | 长按连加松手后又记一笔 | `ChipRail` 用 `suppressTapUntil` 窗口吞掉那次 click |
| 7 | **内容变长把底部按钮顶出屏幕** | 小屏机型上看不到主按钮 | `.screen` 定高 100vh + `.screen__body` 内部滚动，底部条放 `Screen footer` |
| 8 | **`100vh` 与安全区** | 顶部内容被状态栏压住 | `<Screen>` 用 `useSafeArea()` 的真实 `statusBarHeight` 撑开（内联 px 不走 rpx 换算） |
| 9 | 设计稿的「状态栏 62」是占位 | — | 用真实 `statusBarHeight`，不要硬写 62 |

---
