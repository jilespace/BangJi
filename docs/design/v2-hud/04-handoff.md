# 04 · 落地映射与验收

> 本文回答"怎么把这个设计稿变成 Taro 代码"，**不含业务逻辑改动**。逐屏结构见 [03-pages](./03-pages.md)。

---

## 1. 视口与单位换算

设计基准 **390 × 844**。

| 方案 | 换算 | 评价 |
|---|---|---|
| **A（推荐）** 把 `config/index.ts` 的 `designWidth` 改为 **390** | 设计稿 px **1:1** 写进代码 | 最省事，改一处即可；`deviceRatio` 需补 `390: 750/390 ≈ 1.923` |
| B 保持 `designWidth: 375` | 设计 px × **0.9615** = 代码 px | 全表格都要换算，容易漏 |

rpx 换算（无论 A/B 最终都落到 rpx）：`rpx = 设计 px × 750 / 390 = 设计 px × 1.923`

常用值对照（方案 A 可忽略）：

| 设计 px | 4 | 8 | 12 | 14 | 16 | 18 | 20 | 24 | 32 | 44 | 52 | 62 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| rpx | 7.7 | 15.4 | 23.1 | 26.9 | 30.8 | 34.6 | 38.5 | 46.2 | 61.5 | 84.6 | 100 | 119.2 |

### Tailwind 映射注意

当前 `weapp-tailwindcss` 配置为 `rem2rpx.rootValue = 24`，即 **1rem = 24px**：

- `tailwind spacing` 里的 `4`（1rem）在真机上是 **24px**，不是 16px —— 与设计稿的 4 栅格对不上；
- 建议：**不要在间距/尺寸上用 Tailwind 的 spacing 刻度**，改用任意值 `gap-[14px]` / `p-[20px]` / `rounded-[16px]`（weapp-tailwindcss 会按 designWidth 自动转 rpx）；
- 颜色用 CSS 变量 + `bg-[var(--bg-surface)]` 这类写法，避免每处硬编码 hex。

---

## 2. 字体

| 用途 | 字体 | 落地方式 | 备注 |
|---|---|---|---|
| 数字（比分/注池/金额） | **Inter Tight** Bold/Black | 取**数字子集**（0-9 , . + - / %）转 ttf，约 10–20KB | 用 `wx.loadFontFace`（`source` 用 CDN 或 base64，**不支持包内相对路径**） |
| 英文微标签 | Inter Medium | 同上，可与数字子集合并 | 仅装饰用途，加载失败可接受 |
| 中文 | Noto Sans SC | **不建议打包**（全量 10MB+） | 回落到系统字体：`PingFang SC` → `HarmonyOS Sans SC` → `Source Han Sans` |

`font-family` 建议写法：

```
font-family: "Inter Tight", "DIN Alternate", -apple-system, "PingFang SC", sans-serif;  /* 数字 */
font-family: "PingFang SC", "HarmonyOS Sans SC", "Noto Sans SC", sans-serif;           /* 中文 */
```

**风险**：字体未就绪时数字宽度会变（Inter Tight 是窄体），首屏可能出现一次跳动。处理：字号锁定 + `font-variant-numeric: tabular-nums`，或首屏用系统数字、字体就绪后再切换。

---

## 3. 资产使用（筹码 / 图标）—— 已落地

> 完整清单与生成方式见 [assets/README](./assets/README.md)；代码侧契约见 [05-engineering §7](./05-engineering.md)。

微信小程序不支持内联 SVG 标签。三条候选路径中，实现阶段选了**路径 1（CSS data URI）**，并由脚本自动生成，理由：

| 资产 | 实现方式 | 为什么 |
|---|---|---|
| 筹码盘面 | `background-image: url("data:image/svg+xml,…")`，一个面额一份类（`.chip--v20`） | 矢量保真、零二进制资源、任意尺寸缩放不失真；约 10KB CSS 覆盖 6 面额 × 2 档盘面 |
| 筹码数字 | **不进 SVG**，由 `<Chip>` 用文本层叠加 | 字体回退不会整体偏位；居中由 flex 保证（见 [README §4.1](./README.md)） |
| 26 个线性图标 | `mask-image: var(--ic)` + `background-color: currentColor` | 颜色跟随 `text-*`，一个图标只需一份 URI；与项目既有的 tailwindcss-icons 机制一致 |
| 36×36 玩法瓦片 | `background-image`（底色与负形已烘进 SVG） | 必须整块使用 |

生成命令（幂等，产物已提交，日常不需要重跑）：

```bash
node scripts/build-design-assets.mjs
# 产出：src/styles/generated/_chips.scss、_icons.scss、src/components/ui/iconNames.ts
```

**不要**再退回 `<image src="*.svg">` 方案（weapp 支持按基础库版本不一致），也**不要**在每个 cell 的 render 里拼 SVG 字符串 —— 全部编译期生成。


---

## 4. 动效实现

| 场景 | 实现 |
|---|---|
| 按压缩放 | `class` 切换 `transform: scale(0.96)`，`transition: transform 120ms` |
| 数字滚动 | 用 `transform: translateY` 做位移，或用 3 层 `<text>` 位移；**不要** setState 每帧 |
| Sheet 升起 | 容器初始 `translateY(100%)`，打开时切 `translateY(0)` + `transition 260ms` |
| Scrim | `opacity 0 → 1`，180ms |
| 结算飘字 | 绝对定位 + `transform: translateY(-24px)` + `opacity 0`，1.2s 后卸载 |

**只动 `transform` / `opacity`**。小程序 `setData` 每次都会穿透渲染层，动画不要绑定在 setData 上（用 CSS transition 或 `wx.createAnimation`）。

---

## 5. 性能红线

| 风险点 | 现状 | v2 要求 |
|---|---|---|
| 房间页轮询 | `setInterval 2500` 且**不休眠** | 至少加 `useDidHide` 暂停；更优：合并为一次 snapshot 请求（后端已在迁移方案里给出） |
| 每轮重复请求 | `getRoom` 每轮调用两次 | 修掉，一轮只取一次 |
| 列表上限 | bets 500 / rounds 200 一次拉全 | 首屏只取最近 30；滚动分页 |
| 筹码重绘 | 旧版用 PNG `<image>` | 预生成 data URI + 记忆化组件 |
| 长列表渲染 | 全量渲染 | 超过 50 行用 `scroll-view` + 窗口化 |

---

## 6. 对比度校验（实测值）

| 前景 / 背景 | 对比度 | 结论 |
|---|---|---|
| `--text-1` #F2F5F9 / `--bg-surface` #101319 | ≈ 15.8:1 | ✅ AAA |
| `--text-2` #9AA4B2 / `--bg-surface` | ≈ 7.3:1 | ✅ AA |
| `--text-3` #6B7484 / `--bg-surface` | ≈ **4.0:1** | ⚠️ 仅用于**非关键**辅助文字，且 ≥12px；正文请用 `--text-2` |
| `--brand` #C8F751 / `--bg-surface` | ≈ 15.7:1 | ✅ |
| `--gold` #FFB93D / `--bg-surface` | ≈ 10.7:1 | ✅ |
| `--win` #FF5C5C / `--bg-surface` | ≈ 5.9:1 | ✅ |
| `--loss` #34D399 / `--bg-surface` | ≈ 10.7:1 | ✅ |
| `--brand-ink` #0A0F04 / `--brand` | ≈ 16:1 | ✅ |

**红绿不可作为唯一区分**：正负分必须同时有 `+/−` 符号（设计稿已带），颜色只是强化。

---

## 7. 与现有代码的差距清单（实现阶段逐条处理）

> 状态更新（2026-11-28，v2.5）：第 1–9 项**已在基础层完成**，详见 [05-engineering](./05-engineering.md)。

| # | 现状 | v2 要求 | 状态 |
|---|---|---|---|
| 1 | `designWidth: 375` | 改为 390，补 deviceRatio | ✅ `config/index.ts` |
| 2 | `src/app.scss` 是 HSL 暖米色变量 | 按 [01-tokens](./01-tokens.md) 重写为深色变量 | ✅ `src/styles/_tokens.scss` |
| 3 | `app.config.ts` tabBar 米色 | 深色底 + 青柠选中 | ✅ 改为沉浸式 `navigationStyle: 'custom'` + 页面内胶囊导航（见 [README §4.1](./README.md)） |
| 4 | 筹码是 `src/assets/chips/chip-*.png`（6 张位图） | 换 v2 筹码（见 assets），删除旧 PNG | ✅ data URI 筹码 + 文本层数字，旧 PNG 已移除 |
| 5 | 字体 `OPPOSans / Inter` | Inter Tight（数字）+ 系统中文 | ✅ `tailwind.config.js` 的 `fontFamily.num` / `.cn` |
| 6 | 卡片大量用 Tailwind 语义色 + 圆角 12–16 混用 | 按 02-components 的三种卡片基型收敛 | ✅ `.card` / `.card--inset` / `.card--pot` / `.card--fund` |
| 7 | 图标散落为 SVG/字符混用 | 统一走 `assets/icons`，禁 Unicode 符号 | ✅ `<Icon>` + 26 个 mask 图标 |
| 8 | 页面标题字号各屏不一 | 统一 20–22 Black | ✅ `.head__title`（20 Black，房间页 15） |
| 9 | 弹层 `z-index`/结构各写各的 | 统一 Sheet 骨架（02-components §7） | ✅ `<Sheet>` / `<FullPanel>` |

---

## 8. 验收清单（可直接勾选）

**结构**
- [ ] 25 屏全部按 390×844 还原，无横向溢出、无内容被裁切
- [ ] 页面左右边距统一 20；卡片圆角只用 12/14/16/18/20/26
- [ ] 每屏只有一个主按钮（`--brand` 实心）

**视觉**
- [ ] 只用了 01-tokens 里的颜色，没有新增 hex
- [ ] 全屏 `--brand` 面积 < 5%
- [ ] 金色只出现在金额相关元素
- [ ] 红绿只用于分数，且都带 `+/−`
- [ ] 除注池卡/基金卡外无阴影
- [ ] 无 emoji、无 Unicode 箭头/对勾当图标

**交互**
- [ ] 所有可点区域 ≥ 44×44
- [ ] Sheet 有抓手，点 scrim / 点关闭 / 下滑三种关闭
- [ ] 选中态用"描边 + 底色"双变化，不只换颜色
- [ ] 数字变化有 300ms 滚动，非硬切

**文案**
- [ ] 功能性标签全中文
- [ ] 英文微标签必与中文并列
- [ ] 空态文案同时回答"会有什么"和"现在做什么"
- [ ] 敏感词已按微信审核口径收敛（`下注/注池/炸金花` 等需要产品确认，见 `docs/migration/00 §8.2`）

**性能**
- [ ] 房间页轮询在页面隐藏时暂停
- [ ] 列表首屏 ≤ 30 条
- [ ] 筹码 data URI 预生成并缓存
- [ ] 动画只用 transform / opacity
