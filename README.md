# 帮记 BangJi · 微信小程序

聚会记分与账目工具（炸金花 / 中式八球 / 打牌记账 / 通用计分板）。Taro 4 + React 18 + TypeScript + Tailwind，小程序端为主要目标平台。

---

## 目录结构

```
├── config/                         # Taro 构建配置（designWidth 390）
│   ├── index.ts
│   ├── dev.ts / prod.ts / lint.ts
├── docs/design/v2-hud/             # v2「夜场 HUD」设计规范与资产（唯一事实来源）
├── scripts/                        # 设计资产编译 + 质量自检脚本
├── src/
│   ├── app.config.ts               # 路由与沉浸式 window 配置（pages 必须与 src/pages 对应）
│   ├── app.scss                    # 全局样式入口
│   ├── app.tsx
│   ├── client/bangji.ts            # Java 后端会话、请求与上传
│   ├── db/                         # 接口调用与房间数据聚合
│   │   ├── api.ts
│   │   ├── roomData.ts
│   │   └── README.md
│   ├── styles/                     # token / 组件类 / 布局类 + 生成的设计资产
│   │   ├── _tokens.scss
│   │   ├── _globals.scss
│   │   ├── _ui.scss
│   │   ├── _layout.scss
│   │   └── generated/              # 自动生成：_chips.scss / _icons.scss
│   ├── components/
│   │   ├── ui/                     # 纯展示基元（按钮/卡片/弹层/表单/图标…）
│   │   ├── chip/                   # 筹码系统（Chip / ChipRail / ChipPile）
│   │   ├── layout/                 # Screen / 胶囊导航
│   │   └── *.tsx                   # 业务组件（结算面板、邀请、更多菜单…）
│   ├── pages/                      # 一屏一目录，对应 app.config.ts 的路由
│   ├── hooks/                      # useSafeArea 等
│   ├── utils/                      # format / cx / scoreboard …
│   └── types/global.d.ts
└── project.config.json             # appid: wxea49a65259fab3b1，miniprogramRoot: dist/
```

---

## 环境与构建

```bash
pnpm install                    # 安装依赖
npx taro build --type weapp     # 构建小程序（产物 dist/）
```

> 本仓库的 `package.json` 里 `dev` / `build` 脚本是占位提示，请直接用 `npx taro`。

---

## 小程序运行时注意（踩过的坑）

1. **没有 node 全局**：源码里禁止读写 `process.env`。需要环境变量时走 `config/index.ts` 的 `defineConstants` 注入，源码用 `typeof __X__ === 'string'` 读取。产物里残留一处未替换的 `process.env` 就会 `process is not defined`，整包崩、页面全部注册失败。
2. **不支持内联 SVG**：筹码与图标由 `scripts/build-design-assets.mjs` 编译成 data URI（筹码走 `background-image`，图标走 `mask-image + currentColor`）。
3. **弹层层级**：`.scrim` z-40 / `.sheet` z-41 / 全屏面板 z-50 / 成员选择器 z-60，底部条 z-10 且低于弹层。弹层必须是 `position: fixed`，且**不能待在 `overflow:auto` 的滚动容器里**（会被合成层吞掉 z-index，表现为"弹窗能透过去看到导航栏"）。

---

## 帮记后端

小程序通过 `Taro.login` 连接 `bliss-web-api` 的 `/api/bangji/**`。在对应构建模式的 `.env.<mode>` 中设置 `TARO_APP_BANGJI_API_BASE_URL`，默认使用 `https://java.api.nnmi.cn`。小程序后台需要登记服务的 request / uploadFile 域名，以及头像图片对应的 COS 域名。通用计分板对局在本地进行，保存战绩时使用微信会话。

联机房间通过同一后端域名的 WSS 接收版本通知，再用 HTTPS 读取快照。微信小程序后台需登记该域名为 socket 合法域名，网关需把 `/api/bangji/ws/rooms` 的 WebSocket Upgrade 转发给 Java 后端。连接异常或后端尚未提供订阅时，小程序会继续轮询。

---

## 设计规范

> 设计稿：[Ardot · 帮记 v2 夜场 HUD](https://ardot.tencent.com/file/752292160387942)（25 屏 + 2 块规范板，基准视口 390×844）
> 说明：本仓库的微信 appid 为 **`wxea49a65259fab3b1`**。

| 文档 | 内容 |
|---|---|
| [01-tokens](./docs/design/v2-hud/01-tokens.md) | 色板 / 字阶 / 间距 / 圆角 / 效果 / 动效 |
| [02-components](./docs/design/v2-hud/02-components.md) | 按钮 / 输入 / 卡片 / 筹码 / 弹层 / 空态 / 图标 |
| [03-pages](./docs/design/v2-hud/03-pages.md) | 25 屏逐屏结构、交互、状态位、数据位 |
| [04-handoff](./docs/design/v2-hud/04-handoff.md) | 单位换算 / 字体 / 资产 / 性能 / 验收清单 |
| [05-engineering](./docs/design/v2-hud/05-engineering.md) | 代码契约：目录结构、可用基元、样式分层、硬性禁止、踩坑 |
| [assets](./docs/design/v2-hud/assets/README.md) | 筹码 SVG（39）+ 图标（26）+ 生成脚本 |

---

## 质量自检

```pwsh
node scripts/check-all.mjs            # sass 语法 + biome + 类型检查 + oxlint 自定义规则
node scripts/audit-v2.mjs             # 一致性审计（裸 hex / rem 刻度 / v1 遗留类 / emoji / switchTab …）
node scripts/audit-classes.mjs        # class 名审计（用了但 Tailwind 与 SCSS 都没有的类名）
node scripts/check-dist.mjs           # 产物体检（process 残留 / 常量漏替换 / 页面注册完整性）
node scripts/build-design-assets.mjs  # 设计 SVG → WXSS 类（筹码 / 图标），幂等
node scripts/preview-components.mjs   # 生成浏览器自检页 .design-preview/index.html
```

`pnpm run lint` 在 Windows 上会因 `mp-devkit-lint` 找不到 `.cmd` shim 而误报，请用上面的脚本。
