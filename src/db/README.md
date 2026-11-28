# db · 数据访问层

本目录是**唯一**允许拼接口路径 / 处理响应结构的地方，页面与组件不要直接调用 `Taro.request`。

## 后端

后端已切换为 **Java 服务**，通过 `src/client/bangji.ts` 的 `request()` 访问：

- 统一信封 `{code, msg, errorCode, data}`，成功码 200，`unwrap()` 在客户端统一处理
- 鉴权：`Taro.login` → `POST /auth/wx-login` → token 落在本地 storage（`bangji.session.v1`），
  同时绑定登录账号与服务地址。旧格式的 token 在线验证后补齐绑定，401 自动重登一次。
- 错误：抛 `BangjiApiError`（含 `status` / `code`），页面用 `errorMessage(error)` 取中文兜底文案
- 域名：默认 `https://java.api.nnmi.cn`，需要覆盖时改构建期变量 `TARO_APP_BANGJI_API_BASE_URL`
  （由 `config/index.ts` 的 `defineConstants` 注入，小程序里**不要**读 `process.env`）

> ⚠️ Supabase 已下线（`src/client/supabase.ts`、`src/utils/upload.ts` 已删除）。
> `package.json` 里的 `@supabase/supabase-js` / `supabase-wechat-js` 暂时保留但已无引用，
> 清理时记得同步更新 `pnpm-lock.yaml`。

## 文件

| 文件 | 职责 |
|---|---|
| `types.ts` | 与后端字段一一对应的 TS 类型（`Room` / `RoomMember` / `Round` / `Bet` / `Transfer` / `Match` / `Game` …） |
| `api.ts` | 房间生命周期、下注结算、转让踢人、台球比赛、计分板战绩等写/读接口 |
| `roomData.ts` | 页面级聚合读取（房间快照、回放数据），把多个接口拼成页面要的形状 |
| `scoreboardHistory.ts` | 按账号保存本机战绩，前台或恢复网络后补传，按客户端战绩编号合并云端及本机记录 |

计分战绩先写入本机，云端确认后保留本机副本和本机保存时间供离线查看。云端分页仍由战绩接口提供。补传以同一个 `clientRecordId` 重试，重新登录后只有原账号能继续同步。应用在前台且网络可用时，短暂失败会有限重试。需要先联网确认一次旧版本会话的账号归属。旧版本未记录归属的计分草稿保留在原存储键。

## 约定

1. **返回值统一为 `RpcResult`**（`{ok?, error?, ...}`）或具体实体，不要在页面里解信封。
2. **金额单位是「分」**，整数；展示层才补单位与千分位（见 `src/utils/format.ts`）。
3. 写操作尽量带幂等键（`requestKey()`），弱网重试不要重复记账。
4. 类型变动同步 `types.ts`，不要用 `any` 兜底。
