# 帮记 · v2「夜场 HUD」矢量资产

本目录是从 Ardot 设计稿 **`帮记 BangJi · 全新视觉重构 v1`**（file `752292160387942`，S2 下注轨 / S5 筹码系统 / S6 结算筹码堆）导出的落地资产。
所有文件都是**可直接引入的独立 SVG**，无外部引用、无位图、无 emoji。

- **筹码**：6 档面额 × 6 个尺寸 + 选中态 + 自定义入口 + `<symbol>` sprite
- **图标**：26 个 24×24 单色图标（`currentColor`）

```
assets/
├── generate-chips.mjs          # 唯一生成脚本：chips/ + icons/ 全部由它产出
├── README.md                   # 本文件
├── chips/                      # 39 个（38 个筹码 + 1 个 sprite）
│   ├── chip-{1,5,10,20,50,100}-44.svg      # 下注轨主尺寸
│   ├── chip-{1,5,10,20,50,100}-40.svg      # 列表 / 流水行内
│   ├── chip-{1,5,10,20,50,100}-56.svg      # 组件示例（海报 2× 基准）
│   ├── chip-{1,5,10,20,50,100}-72.svg      # 规范板面额
│   ├── chip-{1,5,10,20,50,100}-160.svg     # 解剖图 / 海报大图
│   ├── chip-{1,5,10,20,50,100}-16.svg      # 注池堆叠（迷你，无数字）
│   ├── chip-20-selected-44.svg             # 选中态（青柠外环 + 徽标预留）
│   ├── chip-custom-44.svg                  # 自定义面额入口（虚线盘 + 加号）
│   └── sprite.svg                          # 38 个 <symbol>
└── icons/                      # 26 个 24×24 图标
```

---

## 一、如何重跑

```bash
cd docs/design/v2-hud/assets
node generate-chips.mjs
```

- 需要 Node 18+（当前项目 node v24），**零第三方依赖**，Windows / macOS 通用。
- 脚本会**覆盖** `chips/` 与 `icons/` 下同名文件，可反复重跑。
- 几何、配色、字号全部写在脚本顶部的常量里；改设计稿时**先改设计稿，再同步脚本**，不要只改产物。

---

## 二、筹码（chips/）

### 2.1 结构

每枚筹码 = **3 个 `<circle>`**：

| 层 | 作用 | 实现 |
|---|---|---|
| 盘体 | 面额底色 + 1px 同色系深描边 | `fill=盘色 stroke=描边色 stroke-width=1`（160 档为 1.6） |
| 弧形窗 | 8 个环形窗口，筹码的物理签名 | 一圈**粗虚线描边**：`stroke-dasharray` 等分一周，天然贴弧，无需画 8 条路径 |
| 内圈虚线环 | 锁住视觉重心 | 细虚线，半径约在 47% 处 |
| 数字（或中心点） | 第一读法 | `<text>` 居中；16px 档改为中心实心点 |

选中态在此基础上**多一圈 `#C8F751` 外环**（半径 = 盘体半径 − 0.3，避免被 viewBox 裁掉）。

### 2.2 尺寸与用途

| 尺寸 | 文件后缀 | 推荐用途 |
|---|---|---|
| 16 | `-16` | 注池里的迷你筹码堆、流水标记（无数字，中心实心点） |
| 40 | `-40` | 列表行内、历史卡内、创建房间的面额开关 |
| 44 | `-44` | **下注轨主尺寸**（一屏 7 枚：6 面额 + 自定义） |
| 56 | `-56` | 组件示例、朋友圈/海报的 2× 渲染基准 |
| 72 | `-72` | 规范板面额排、设计评审图 |
| 160 | `-160` | 解剖图、结算海报大图、开屏物料 |

> 建议：**界面上只用 16 / 40 / 44**，其余三档是文档与物料尺寸；不要在小程序里动态缩放 160 的图当 44 用（弧形窗会变细、数字会失真）。

### 2.3 配色（自设计稿实测，勿改）

| 面额 | 盘体 | 描边 | 弧形窗 / 内环 | 数字 |
|---|---|---|---|---|
| 1 | `#E8E0D0` | `#B5AC99` | `#B9AC8E` | `#1A1610` |
| 5 | `#E8763C` | `#A84E22` | `#FFC49B` | `#FFF6EE` |
| 10 | `#3D93CF` | `#256A9B` | `#A9DAF7` | `#FFFFFF` |
| 20 | `#D9639A` | `#A33B6E` | `#F7BCD5` | `#FFFFFF` |
| 50 | `#8A6FD4` | `#6249A3` | `#CDBEF9` | `#FFFFFF` |
| 100 | `#D8A94B` | `#9C7723` | `#FFE1A6` | `#2A1D02` |

避开了红（=赢）、薄荷绿（=输）、青柠（=选中）、天蓝（=对手）四个语义色，因此**筹码色和结果色不会互相误读**。

### 2.4 数字字号与居中

`font-family="Inter Tight" font-weight="700"`，横向用 `text-anchor="middle"`（按 advance 宽度居中）。

**纵向居中不用 `dominant-baseline`**——该属性在部分渲染器（含小程序内核）会被忽略，文字将贴基线渲染、整体偏上。改为显式基线偏移：

```
baseline y = 圆心 + 0.37 × fontSize
```

0.37 来自实测：Inter Tight Bold 的数字墨迹 `ascent = 0.74em`、`descent = 0`，取一半即为墨迹中心到基线的距离。这样 `墨迹中心 = 圆心`，与字体加载失败时的回退字体也基本一致（回退字体的 cap 比例接近）。回归做法见 §5.4。

| 尺寸 | 两位数字 | 三位（100） |
|---|---|---|
| 40 | 15 | 11 |
| 44 | 15 | 12 |
| 56 | 19 | 14\* |
| 72 | 24 | 18 |
| 160 | 52 | 39\* |

\* 56 / 160 的设计稿只给了两位字号，三位按 44 与 72 的同比例（≈0.75×）推导，保持一致观感。

### 2.5 选中态与计数徽标

`chip-20-selected-44.svg` 内含青柠外环，并在文件里用注释声明了**徽标预留区**（徽标本身不随 SVG 导出，由实现层叠加）：

```
17×15，左上角 (25, 27)，填充 #C8F751、描边 #07080B 2px、圆角 8
```

即：选中态只负责"亮起来"，"投了几枚"这个数字由前端用 `position:absolute` 叠一枚小青柠胶囊，避免每次投注都重新生成 SVG。

### 2.6 自定义入口与 sprite

- `chip-custom-44.svg`：虚线盘（`stroke-dasharray="5 4"`）+ 加号，与 44 档同高，可直接并进下注轨第 7 位。
- `chips/sprite.svg`：38 个 `<symbol>`，id 规则 `chip-{面额}-{尺寸}`，另有 `chip-20-selected-44`、`chip-custom-44`。仅 H5 可用：

```html
<svg width="44" height="44"><use href="#chip-20-44" /></svg>
```

> 小程序**不支持** `<use>` 引用外部 sprite，见第四节。

---

## 三、图标（icons/）

### 3.0 玩法瓦片（`game-tile-*`，36×36，含底色）

创建房间的 4 种玩法各有一枚 **36×36 圆角瓦片**（圆角 12，内部 24 图标居中）。底色已烘进文件，直接按 36×36 使用：

| 文件 | 玩法 | 瓦片底 | 图标色 |
|---|---|---|---|
| `game-tile-zjh.svg` | 炸金花（黑桃 ♠） | `#1D2413` | `#C8F751` |
| `game-tile-billiards8.svg` | 中式八球（8 号球） | `#1A1F27` | `#B6C0CE` |
| `game-tile-cardbook.svg` | 打牌记账（账单） | `#1A1F27` | `#B6C0CE` |
| `game-tile-chase.svg` | 追分（趋势箭头，未开放） | `#14181F` | `#4E5766` |

> 这些图标里的「8」、账单折线用的是**挖空**（瓦片底色充当负形），因此必须**整瓦片使用**，不要把图标单独抠到别的底色上。未开放玩法整瓦片降 `opacity: 0.6`。
> 造型来源：黑桃与 8 号球按评审提供的参考图重绘（实心剪影），账单与趋势箭头为同风格补充。

### 3.1 线性图标

- 全部 **24×24**、`viewBox="0 0 24 24"`、`stroke="currentColor"`，线宽 1.6–2.2，圆头圆角。
- 未写死颜色：放进页面后跟随文字色。设计稿默认色是 **`#9AA4B2`**，即容器上给一次 `color: #9AA4B2` 即可。
- 线性图标 `fill="none"`（`more-dots` 为实心圆点）。

| 文件 | 中文用途 | 文件 | 中文用途 |
|---|---|---|---|
| `back.svg` | 返回（带尾巴箭头） | `user.svg` | 成员 |
| `chevron-left.svg` | 左折角 | `user-minus.svg` | 移出成员 |
| `chevron-right.svg` | 右折角（可进入） | `user-swap.svg` | 转让房主 |
| `arrow-right.svg` | 主按钮内右箭头 | `scoreboard.svg` | 计分板 |
| `close.svg` | 关闭 | `backspace.svg` | 退格 |
| `plus.svg` | 新增 / 空态加号 | `clock.svg` | 用时 / 5 分钟窗口 |
| `minus.svg` | 减一 | `history.svg` | 历史 / 回放 |
| `check.svg` | 确认 | `percent.svg` | 比例 / 抽成 |
| `more-dots.svg` | 更多（三点） | `settings.svg` | 设置 |
| `scan.svg` | 扫码 | `info.svg` | 关于 / 说明 |
| `share.svg` | 分享 | `empty-room.svg` | 空态：无房间 |
| `copy.svg` | 复制 | `empty-history.svg` | 空态：无历史 |
| `warning-triangle.svg` | 警告 / 解散 | `empty-score.svg` | 空态：无计分 |

**关于空态图标的双色效果**：设计稿里空态是「虚线框 `#2E3744` + 青柠加号 `#C8F751`」。本套资产为**单色**（遵守"只用 `currentColor`"的规范），还原方式：把 `empty-room.svg` 当底、把 `plus.svg` 以 `#C8F751` 叠在中间即可，两个文件已经按同一 24 网格绘制。

---

## 四、微信小程序不支持内联 SVG —— 三条替代路径

小程序（weapp）没有 DOM，`<svg>` 内联标签、`<use>`、外部 `<use href>` **都不可用**。以下三条路任选，按场景排序：

### 路径 1（推荐，图标首选）：base64 / URL 编码成 `background-image`

把 SVG 文本塞进 CSS，交给渲染层光栅化，**保真、可任意缩放、免发版额外资源**。

```bash
# 生成 data URI（注意必须编码，否则 # 会被当成 fragment）
node -e "const fs=require('fs');const s=fs.readFileSync('icons/scan.svg','utf8');console.log('data:image/svg+xml;base64,'+Buffer.from(s).toString('base64'))"
```

```scss
.icon-scan {
  width: 20px;
  height: 20px;
  background-image: url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0i...');
  background-repeat: no-repeat;
  background-size: 100% 100%;
}
```

两个坑：
1. **不要**在 CSS 里写未编码的 `#RRGGBB`，`#` 会被解析成 URL fragment，颜色直接丢；要么 base64，要么把 `#` 换成 `%23`。
2. 想改颜色时，把 `currentColor` 替换成目标色再编码（`currentColor` 在 background-image 里取不到继承色，会退化成黑色）。

### 路径 2：`<image>` 引用包内 SVG 文件

```jsx
<image src='/assets/icons/scan.svg' mode='aspectFit' style={{width: 20, height: 20}} />
```

- 需要把 `icons/`、`chips/` 下的 svg 一起打进小程序包（本目录可直接复制到 `src/assets/`）。
- ⚠️ **必须真机回归**：weapp 对 svg 的 `<image>` 支持按基础库版本不一致，部分机型会出现空白。**降级方案**是路径 1 或路径 3。
- 好处是文件可缓存、不重复塞进 JS/CSS 体积。

### 路径 3（最稳，物料/复杂图首选）：预渲染 PNG 1x / 2x / 3x

筹码数字依赖 `Inter Tight` 字体，**光栅化能把字形固定住**，避免不同设备字体回退导致数字变形。适合：结算海报、分享图、以及任何要在 canvas 里画的筹码。

```bash
# 任选一个光栅化工具（示例为 resvg，也可用 sharp / inkscape / 设计工具批量导出）
npx @resvg/resvg-js-cli chips/chip-20-44.svg -z 2 -o chip-20-44@2x.png
```

命名约定与使用：

```
chip-20-44.png      # 1x  44×44
chip-20-44@2x.png   # 2x  88×88
chip-20-44@3x.png   # 3x  132×132
```

```jsx
<image src='/assets/chips/chip-20-44@2x.png' style={{width: 44, height: 44}} />
```

> 三档都要出：iOS 3x 屏用 1x 会糊，安卓低端机用 3x 白占体积。

---

## 五、canvas 海报里的筹码导出建议

结算面板（S6）的筹码堆和分享海报要在 canvas 里绘制，建议：

| 场景用图 | 设计尺寸 | **导出边长（2×）** | 说明 |
|---|---|---|---|
| 下注轨 / 结算堆 | 44 | **88** | 最常用，2× 足够覆盖 3x 屏的 1.5 倍放大余量 |
| 列表内小筹码 | 40 | **80** | 与 88 同一套堆叠逻辑 |
| 海报主视觉 | 56 | **112** | 分享图里当主角 |
| 解剖 / 大促海报 | 160 | **320** | 只在物料里出现 |

配套要点：

1. **透明底导出**，不要白底，否则叠在近黑画布上会有一圈白边。
2. 绘制时按 `devicePixelRatio` 放大：`canvas.width = cssW * dpr`，再 `ctx.drawImage(img, 0, 0, w, h)`，避免二次缩放糊边。
3. 海报里**不要把 44 的图拉到 200px**——弧形窗和虚线环会变胖。需要大尺寸就用 160 档的源，或直接按目标尺寸重新光栅化。
4. 字体：`Inter Tight` 必须存在于光栅化环境；CI 里请把字体装好，或改用手工转曲的源文件，确保数字字形与设计稿一致。

---

## 六、字体说明

- 筹码数字只做 `font-family="Inter Tight" font-weight="700"` 的**声明**，**不引用任何外部字体文件**（符合"资产不自带依赖"的约定）。
- 浏览器 / 小程序里若没有 Inter Tight，会回退到系统无衬线：形还在，但数字宽度和字重会变。**要像素级一致，请走路径 3（预渲染 PNG）**。
- 中文文案不在这套资产里（都由页面文本层输出），因此不需要附带中文字体。

---

## 七、验收口径

重跑脚本后用以下方式自检（也是本次交付实际执行过的检查）：

1. **XML 合法性**：65 个 svg 全部可被 XML 解析器解析，根节点 `svg`，除 `sprite.svg`（按设计无 viewBox）外均有 `viewBox`。
2. **几何断言**：38 个筹码文件逐一核对 `viewBox`、圆心 `cx=cy=D/2`、盘体 `r`、弧形窗 `r/sw/dasharray`、内环 `r/sw/dasharray`、circle 数量（常规 3 / 选中 4）、选中态青柠环与徽标注释、迷你档无数字且中心点 `r=2.3`。
3. **配色断言**：38 个筹码文件的盘体 / 描边 / 弧形窗 / 数字四个色值全部与 2.3 表一致；非选中态不得出现 `#C8F751`。
4. **字号与居中断言**：每个尺寸的两位 / 三位字号与 2.4 表一致；`text-anchor="middle"`；`y === 圆心 + 0.37 × fontSize`；文件里**不得出现 `dominant-baseline`**。
5. **图标断言**：26 个图标全部 24×24、含 `currentColor`、无硬编码色值、`stroke-width` ∈ [1.6, 2.2]、无 `<text>` / `<image>` / `xlink` 引用。
6. **sprite**：`<symbol>` 38 个、id 唯一 38 个。

> 本次结果：**0 错误**。

### 5.4 居中回归（改了字号或字体后必须跑）

把筹码 svg 内联进一个 HTML，用浏览器量"墨迹中心"是否等于圆心：

```js
// ASC/DESC 为 Inter Tight 在 SVG 布局盒里的 ascent/descent（em）：
// 由 getBBox().height / fontSize = 1.215 反推得 ASC=0.9688、DESC=0.2412
// CAP 为数字墨迹的 ascent（em），实测 0.74（canvas 像素扫描，descent=0）
const ASC = 0.9688, CAP = 0.74
const b = textEl.getBBox()
const baseline = b.y + ASC * fs
const inkCenter = baseline - (CAP * fs) / 2
Math.abs(inkCenter - chipCenterY) // 应 ≤ 0.5px
```

本次实测：38 枚筹码全部 **|偏差| ≤ 0.17px**。
