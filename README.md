# Project Overview

This repository is a Taro + React + TypeScript starter project for WeChat Mini-Programs and mobile H5, styled with Tailwind CSS and managed via pnpm.
This document explains how to set up your local environment, develop, test, lint, and build the project.
---

## Repository Structure

The project structure is as follows:

```

├── babel.config.js
├── package.json
├── pnpm-lock.yaml
├── postcss.config.js
├── project.config.json
├── README.md
├── tailwind.config.js
├── tsconfig.check.json
├── tsconfig.json
├── config/
│   ├── dev.ts
│   ├── index.ts
│   └── prod.ts
├── scripts/
├── src/
│   ├── app.config.ts               # Taro app configuration, defining routes and tabBar, Please note that the "pages" must correctly correspond to the routes defined in src/pages.
│   ├── app.scss
│   ├── app.ts
│   ├── index.html
│   ├── client/
│   │   └── bangji.ts               # Java API session, requests and uploads
│   ├── db/                         # 帮记接口调用与房间数据转换
│   │   └── README.md
│   ├── pages/                      # each folder corresponds to a route defined in app.config.ts
│   ├── store/                      # Global state management using Zustand for cross-page state sharing
│   │   └── README.md
│   └── types/                      # TypeScript type definitions
│       └── global.d.ts
└── supabase/
```

After you generate any files or update the structure of this project, please update the README.md file to reflect the changes.

## Installation and Setup

```bash
pnpm install # Install dependencies
```

```bash
pnpm run lint  # Lint source (Important: After modifying the code, please execute this command to perform necessary checks.)
```

## 帮记后端

微信小程序运行时通过 `Taro.login` 连接 `bliss-web-api` 的 `/api/bangji/**`。在对应构建模式的 `.env.<mode>` 中设置 `TARO_APP_BANGJI_API_BASE_URL`，填写服务器地址，默认使用 `https://java.api.nnmi.cn`。小程序后台需要登记服务的 request 和 uploadFile 域名，以及头像图片对应的 COS 域名。通用计分板对局在本地进行，保存战绩时使用微信会话。

## UI Design Archive

首页视觉稿、确认状态与交互说明保存在 [docs/design/home](docs/design/home/README.md)。

- [2026-10-27 默认首页最终设计稿](docs/design/home/2026-10-27-home-default-final.png)
- [默认首页设计与交互说明](docs/design/home/2026-10-27-home-default-final.md)
- [已有进行中房间：首页最终设计稿](docs/design/home/2026-10-27-home-active-final.png)
- [进行中房间首页设计与交互说明](docs/design/home/2026-10-27-home-active-final.md)

归档设计稿不代表对应界面已经实现。后续状态稿使用独立文件，保留已确认的最终稿。

当前两个首页状态均已确认；按用户要求，后续页面设计暂缓。
