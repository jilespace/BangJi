# 帮记 v2 ·「夜场 HUD」设计规范包

> **状态**：设计定稿（25 屏 + 2 块规范板），**已进入代码实现**（2026-11-28 起）。
> **设计文件**：[Ardot · 帮记 BangJi · 全新视觉重构 v1](https://ardot.tencent.com/file/752292160387942)（fileId `752292160387942`）
> **基准视口**：390 × 844

---

## 1. 这是什么

v2 是一次**整体推翻重做**：从 v1 的「莫兰迪暖米色手帐风」换成「夜场 HUD 深色战术风」——近黑底、单一青柠主色、金色只给钱、数字做主角。

这个目录是**从设计稿到代码之间的唯一桥梁**：颜色、字阶、组件、逐屏结构、资产、验收口径都在这里，实施者不需要再去猜设计稿。

---

## 2. 文件索引

| 文件 | 内容 | 谁看 |
|---|---|---|
| [01-tokens.md](./01-tokens.md) | 色板 / 字阶 / 间距 / 圆角 / 效果 / 动效 / 状态透明度 | 设计师 + 前端 |
| [02-components.md](./02-components.md) | 按钮 / 输入 / 卡片 / 筹码 / 列表 / Sheet 骨架 / Tab / 空态 / 图标规则 | 前端（组件化） |
| [03-pages.md](./03-pages.md) | 25 屏逐屏：结构树 / 交互 / 状态位 / 数据位 / 实现坑 | 前端（实现） |
| [04-handoff.md](./04-handoff.md) | 单位换算 / 字体落地 / SVG 资产接入 / 动效 / 性能 / 对比度 / 差距清单 / 验收清单 | 前端 + 评审 |
| [05-engineering.md](./05-engineering.md) | **代码契约**：目录结构 / 可用基元 / 样式分层 / 硬性禁止 / 资产管线 / 自检命令 | 前端（写代码前必读） |
| [assets/](./assets/README.md) | 筹码 SVG（39）+ 图标（26）+ 生成脚本 + 小程序接入三种路径 | 前端 |
| [preview/](./preview/) | 实现阶段的静态自检截图（用**真实样式层**渲染，非真机截图） | 评审 |



---

## 3. 25 屏清单

| # | 屏 | 落地路由 / 形态 |
|---|---|---|
| S1 | 首页（进行中） | `pages/home/index` · tab |
| S2 | 炸金花房间 | `pages/room/index` |
| S3 | 打牌记账房间 | `pages/cardbook/index` |
| S4 | 通用计分板 | `pages/scoreboard/board/index` |
| S5 | 筹码系统（规范板） | — 文档用 |
| S6 | 结算面板 + 筹码堆 | `components/FinalSettlement`（重做） |
| S7 | 创建房间 | `pages/room-create/index` |
| S8 | 台球对局 | `pages/billiards/index` |
| S9 | 加入房间 | `pages/join/index` |
| S10 | 历史房间 | `pages/history/index` |
| S11 | 房间回放 | `pages/history-detail/index` |
| S12 | 我的 | `pages/mine/index` · tab |
| S13 | 关于与免责 | `pages/about/index` |
| S14 | 计分板选择 | `pages/scoreboard/select/index` |
| S15 | 计分历史 | `pages/scoreboard/history/index` |
| S16 | 结算确认 | sheet · `components/SettleConfirm`（重做） |
| S17 | 记一笔 | sheet · `components/PaySheet`（新增） |
| S18 | 邀请 | sheet · `components/InviteModal`（重做） |
| S19 | 更多菜单 | sheet · `components/MoreMenu`（重做） |
| S20 | 感谢金设置 | sheet · `components/TeaSettingsModal`（重做） |
| S21 | 台球本局结束 | sheet · `components/EndGameModal`（重做） |
| S22 | 自定义面额 | sheet · `components/CustomBetModal`（重做） |
| S23 | 首页空态 | `pages/home` 状态 |
| S24 | 历史空态 | `pages/history` 状态 |
| S25 | 计分历史空态 | `pages/scoreboard/history` 状态 |

> 「重做/新增」标注指相对于现有代码；具体改动范围见 [04-handoff §7](./04-handoff.md)。

---

## 4. 五条关键决策（看这一节就够开工）

1. **数字是主角，标签是配角**：比分/注池/金额优先用 26–112px 的 Inter Tight，中文标签压到 9–11px 辅助色。
2. **功能性文案全中文**：`当前局数 / 本局注池 / 我的净额 / 累计`；英文微型标签只能作装饰且必须与中文并列（`POT · 本局注池`）。
3. **颜色分工不可串**：青柠＝操作/选中；金色＝钱；红绿＝输赢；蓝＝对手。全屏青柠面积 < 5%。
4. **层级靠描边不靠阴影**：卡片 = `#101319` + 1px `#242A35`；全设计稿只有注池卡与基金卡两处发光。
5. **筹码是 SVG 不是图片**：6 面额 × 5 尺寸，全部由 3 个 `<circle>` 生成（弧形窗用粗虚线描边实现），可用 [generate-chips.mjs](./assets/generate-chips.mjs) 重跑。

---

## 4.1 实现阶段的两处**有意偏离**（以代码为准）

| # | 设计稿写法 | 实现采用 | 原因 |
|---|---|---|---|
| 1 | 底部是**原生 tabBar 之上的悬浮胶囊导航**（S1/S12） | **去掉原生 tabBar**，胶囊导航改为页面内组件 `<AppTabBar>`，切换用 `Taro.reLaunch` | 微信原生 tabBar 只能是整条色带，做不出 62 高、36 圆角、左右 21 边距的悬浮胶囊；去掉后视觉与设计稿一致，导航能力等价（只损失"切 tab 保留栈"，本项目两个 tab 都是根页面） |
| 2 | 筹码数字写在 SVG `<text>` 里 | 盘面 SVG **不含数字**，数字由 `<Chip>` 用文本层叠加（`flex` 居中 + `line-height:1`） | ① 数字走真实字体栈，缺 Inter Tight 时不会整体偏位；② 垂直居中由布局引擎保证（实测墨迹中心偏差 < 0.2px，比 `dominant-baseline` / 手算基线更稳）；③ 同一份盘面图形可复用到 40 / 44 两档（两档几何按 0.905 等比），资产从 12 份降到 6 份 |

> 设计源 SVG（`assets/chips/*.svg`）**保持带 `<text>` 不变**：它是设计交付物与物料（海报、canvas）的来源。
> 小程序端的派生由 `scripts/build-design-assets.mjs` 自动完成，不需要手工维护两份。


---

## 5. 变更记录

| 日期 | 版本 | 变更 |
|---|---|---|
| 2026-11-28 | v2.0 | 25 屏 + 2 规范板定稿；筹码改为「8 弧形窗 + 内圈虚线环」实体语言并上色 |
| 2026-11-28 | v2.1 | 按评审反馈修正 ① S1 数据行标签 `ROUND/POT/MY NET` → 中文，删除数字列间竖线 ② 修掉迷你筹码 `x:-8` 导致的半圆裁切（容器 44→56、间距 20）③ 全稿清理英文孤悬标签（`POT TOTAL`→注池合计、`JOIN ROOM` 删除、`ROUND 04`→第 04 局、`NET`→累计） |
| 2026-11-28 | v2.2 | 修掉筹码数字居中问题（两个独立原因）：① 设计稿里数字是手摆坐标，40px 档偏差达 ±1px、44/72 有 0.5px 级偏差 → 按实测文本框宽高用 `(D − w) / 2` 重算全部 25 个数字节点 ② 导出的 SVG 用 `dominant-baseline="central"` 居中，该属性在部分渲染器/小程序内核被忽略 → 改为显式基线 `y = 圆心 + 0.37em`（实测 Inter Tight 数字墨迹 ascent 0.74em、descent 0）。回归：38 枚筹码墨迹中心与圆心偏差 ≤ 0.17px |
| 2026-11-28 | v2.3 | 按评审反馈迭代 5 处 ① S6 筹码堆：13 枚全部带面额数字，并加入 ±11° 随机旋转与错位，做出"手抓一把"的凌乱感 ② S4 计分板：红蓝两队加底色（红 `#231316` / 蓝 `#0D1726`）+ 比分改队伍色 + 队名加粗 + `-1` 按钮按阵营描边 ③ S7 创建房间：4 种玩法卡加图标 ④ S9 扫码按钮由透明描边改为 `#1A2029` 底 + `#3F4A5C` 描边 + 青柠图标 ⑤ S4 `GAME 3 / 5` → `第 3 局 · 共 5 局` |
| 2026-11-28 | v2.4 | S7 玩法图标重做（按参考图：实心剪影派）① 炸金花改用**黑桃 ♠**（三角+双圆瓣+外扩尾）② 中式八球改为**8 号球**（实心球 + 深色环 + 挖空数字 8）③ 打牌记账改为**实心账单**（锯齿底 + 挖空行）④ 追分由"旗"改为**上升趋势箭头**（小尺寸可读性更好）⑤ 每个图标加 36×36 圆角瓦片底，瓦片作为整体资产导出（`assets/icons/game-tile-*.svg`） |
| 2026-11-28 | v2.5（实现） | 进入代码阶段：`designWidth` 改 390；新增 [05-engineering.md](./05-engineering.md) 代码契约；新增 `scripts/build-design-assets.mjs`（设计 SVG → `src/styles/generated/_chips.scss` / `_icons.scss`）；新增 `scripts/preview-components.mjs`（浏览器组件自检页）；两处有意偏离见 §4.1 |

---

## 6. 维护约定

1. **设计稿是源，文档是派生**：改设计必须同一轮更新本目录，并在 §5 记一行。
2. 改筹码几何或配色后，执行：
   ```bash
   cd docs/design/v2-hud/assets
   node generate-chips.mjs            # 39 枚筹码 + 26 图标（设计交付物），幂等
   cd ../../../..
   node scripts/build-design-assets.mjs   # 再派生成小程序可用的 WXSS 类，幂等
   ```
3. 新增颜色/字号必须先补 [01-tokens](./01-tokens.md)，不允许在页面里写裸 hex。
4. 本目录**只放设计规范与资产**，不含业务代码；实现细节写进 [05-engineering](./05-engineering.md)，不要回写到逐屏说明里。

---

## 7. 还没做的

- **真机回归**：本项目环境无法启动 `dev/build`，视觉一致性靠「lint + 类型检查 + 一致性审计 + 浏览器 390 宽静态自检页」把关；Inter Tight 缺失时的数字宽度差异、`hoverClass` 按下反馈、SVG data URI 在低版本基础库的表现，都需要一次真机走查（清单见 [04-handoff §8](./04-handoff.md)）。
- **深色下的极端场景**（系统字号放大、无障碍对比模式）未单独出稿；
- 微信审核敏感词文案中性化（`下注 / 注池 / 炸金花`）需产品确认后统一改文案，属产品决策，见 `docs/migration/00-migration-plan.md §8.2`。
- 已知可优化项：三处内联的圆角方形头像（房间成员行 / 记账成员卡 / 选人卡）可以复用 `components/Avatar.tsx` 去重；`RouteGuard` 仍是模板遗留的未使用 HOC。

