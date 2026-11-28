import Taro from '@tarojs/taro'

/**
 * 后端地址
 * ---------------------------------------------------------------------------
 * ⚠️ 不要在模块顶层直接读 `process.env.XXX`：小程序运行时没有 node 的 `process`，
 * 一旦该变量没被 Taro 静态替换掉，产物里就会保留这段代码并抛出
 * `ReferenceError: process is not defined` —— 它在模块顶层执行，会把整包打断，
 * 所有页面都注册不上（`Page "pages/xxx" has not been registered yet`）。
 *
 * 需要改地址时：设环境变量 `TARO_APP_BANGJI_API_BASE_URL` 后重新构建
 * （由 config/index.ts 的 defineConstants 在构建期注入 `__BANGJI_API_BASE_URL__`）。
 * `typeof` 兜底：万一没注入也不会抛，只会用默认域名。
 */
const ENV_ORIGIN = typeof __BANGJI_API_BASE_URL__ === 'string' ? __BANGJI_API_BASE_URL__ : ''
const DEFAULT_ORIGIN = 'https://java.api.nnmi.cn'

const origin = (ENV_ORIGIN || DEFAULT_ORIGIN).replace(/\/+$/, '')
const tokenKey = 'bangji.session.v1'

export interface ProfileResponse {
  userId: number
  nickname: string
  avatarUrl: string | null
  configured: boolean
}

interface Session {
  token: string
  profile: ProfileResponse
}

interface StoredSession {
  token: string
  userId?: string
  origin?: string
}

interface Envelope<T> {
  code: number
  msg: string
  errorCode?: string
  data?: T
}

export class BangjiApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly details?: unknown) {
    super(message)
    this.name = 'BangjiApiError'
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'DELETE'

function unwrap<T>(status: number, body: Envelope<T> | undefined): T {
  if (status >= 200 && status < 300 && body?.code === 200) return body.data as T
  throw new BangjiApiError(body?.msg || '服务暂时不可用，请重试', status, body?.errorCode, body?.data)
}

export function assetUrl(path: string): string {
  return path.startsWith('/') ? origin + path : path
}

function storedSession(): StoredSession {
  const stored = Taro.getStorageSync<StoredSession | string>(tokenKey)
  if (typeof stored === 'string') return {token: stored}
  if (stored?.origin === origin && typeof stored.token === 'string') return stored
  return {token: ''}
}

const sessionListeners = new Set<() => void>()

export function subscribeToSession(listener: () => void) {
  sessionListeners.add(listener)
  return () => { sessionListeners.delete(listener) }
}

export function scoreboardAccountId(): string | null {
  try {
    const {token, userId} = storedSession()
    return token && typeof userId === 'string' && userId ? userId : null
  } catch {
    return null
  }
}

function rememberSession(token: string, userId: number) {
  const id = String(userId)
  const current = storedSession()
  if (current.token === token && current.userId === id) return
  Taro.setStorageSync(tokenKey, {token, userId: id, origin})
  sessionListeners.forEach((listener) => listener())
}

export function scoreboardStorageKey(key: string, accountId: string | null) {
  return key + ':' + origin + ':' + (accountId ?? 'guest')
}

function accountChanged() {
  return new BangjiApiError('登录账号已切换，请重试', 409, 'ACCOUNT_CHANGED')
}

let signingIn: Promise<Session> | undefined

function signIn(): Promise<Session> {
  if (!signingIn) {
    signingIn = (async () => {
      const previousToken = storedSession().token
      if (Taro.getEnv() !== Taro.ENV_TYPE.WEAPP) throw new Error('请在微信小程序中登录')
      const {code} = await Taro.login()
      if (!code) throw new Error('微信登录失败，请重试')
      const session = await send<Session>('/auth/wx-login', 'POST', '', {code})
      if (storedSession().token !== previousToken) throw accountChanged()
      rememberSession(session.token, session.profile.userId)
      return session
    })().finally(() => {
      signingIn = undefined
    })
  }
  return signingIn
}

async function send<T>(path: string, method: Method, accessToken: string, data?: object, key?: string): Promise<T> {
  const header: Record<string, string> = {'Content-Type': 'application/json'}
  if (accessToken) header.Authorization = 'Bearer ' + accessToken
  if (key) header['Idempotency-Key'] = key
  const response = await Taro.request<Envelope<T>>({
    url: assetUrl('/api/bangji' + path),
    method,
    data,
    header,
    timeout: 12000
  })
  return unwrap(response.statusCode, response.data)
}

async function withSession<T>(invoke: (accessToken: string) => Promise<T>): Promise<T> {
  const accessToken = storedSession().token || (await signIn()).token
  try {
    return await invoke(accessToken)
  } catch (error) {
    if (!(error instanceof BangjiApiError) || error.status !== 401) throw error
    if (storedSession().token === accessToken) {
      Taro.removeStorageSync(tokenKey)
      sessionListeners.forEach((listener) => listener())
    }
    return invoke(storedSession().token || (await signIn()).token)
  }
}

export function request<T>(path: string, method: Method = 'GET', data?: object, key?: string): Promise<T> {
  return withSession((accessToken) => send(path, method, accessToken, data, key))
}

export async function connectBangjiRoomSocket(roomId: string): Promise<Taro.SocketTask | null> {
  if (Taro.getEnv() !== Taro.ENV_TYPE.WEAPP || typeof Taro.connectSocket !== 'function') return null
  const {token} = storedSession()
  if (!token) throw new Error('房间连接需要登录')

  const url = assetUrl('/api/bangji/ws/rooms?roomId=' + encodeURIComponent(roomId))
    .replace(/^http(s?):/, 'ws$1:')
  return Taro.connectSocket({url, header: {Authorization: 'Bearer ' + token}})
}

export async function requestForScoreboardAccount<T>(accountId: string, path: string, method: Method = 'GET', data?: object): Promise<T> {
  if (scoreboardAccountId() !== accountId) throw accountChanged()
  return withSession(async (accessToken) => {
    const current = storedSession()
    if (current.token !== accessToken || current.userId !== accountId) throw accountChanged()
    const result = await send<T>(path, method, accessToken, data)
    if (scoreboardAccountId() !== accountId) throw accountChanged()
    return result
  })
}

export function loadProfile(): Promise<ProfileResponse> {
  if (!storedSession().token) return signIn().then(({profile}) => profile)
  return withSession(async (accessToken) => {
    const profile = await send<ProfileResponse>('/profile', 'GET', accessToken)
    if (storedSession().token !== accessToken) throw accountChanged()
    rememberSession(accessToken, profile.userId)
    return profile
  })
}

export async function uploadProfileWithAvatar(nickname: string, filePath: string): Promise<ProfileResponse> {
  return withSession(async (accessToken) => {
    const response = await Taro.uploadFile({
      url: assetUrl('/api/bangji/profile'), filePath, name: 'file', formData: {nickname},
      header: {Authorization: 'Bearer ' + accessToken}, timeout: 12000
    })
    let body: Envelope<ProfileResponse> | undefined
    try {
      body = JSON.parse(response.data)
    } catch {
      throw new BangjiApiError('资料保存失败，请重试', response.statusCode)
    }
    return unwrap(response.statusCode, body)
  })
}

export function requestKey(): string {
  return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2)
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : '网络连接失败，请重试'
}
