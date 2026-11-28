/// <reference types="@tarojs/taro" />

declare module '*.png'
declare module '*.gif'
declare module '*.jpg'
declare module '*.jpeg'
declare module '*.svg'
declare module '*.css'
declare module '*.less'
declare module '*.scss'
declare module '*.sass'
declare module '*.styl'

/**
 * 构建期注入的常量（见 config/index.ts 的 defineConstants）
 * ---------------------------------------------------------------------------
 * 小程序运行时没有 node 的 `process`，所以源码里不要读 process.env；
 * 需要构建期变量时在这里注入，读取方式统一为：
 *
 *   const value = typeof __XXX__ === 'string' ? __XXX__ : ''
 *
 * `typeof` 对「未注入（标识符不存在）」是安全的，不会抛 ReferenceError。
 */
declare const __APP_ENV__: string
declare const __BANGJI_API_BASE_URL__: string

declare namespace NodeJS {
  interface ProcessEnv {
    /** NODE 内置环境变量, 会影响到最终构建生成产物 */
    NODE_ENV: 'development' | 'production'
    /** 当前构建的平台 */
    TARO_ENV: 'weapp' | 'swan' | 'alipay' | 'h5' | 'rn' | 'tt' | 'quickapp' | 'qq' | 'jd'
    /**
     * 当前构建的小程序 appid
     * @description 若不同环境有不同的小程序，可通过在 env 文件中配置环境变量`TARO_APP_APP_ID`来方便快速切换 appid， 而不必手动去修改 dist/project.config.json 文件
     * @see https://taro-docs.jd.com/docs/next/env-mode-config#特殊环境变量-taro_app_app_id
     */
    TARO_APP_APP_ID: string
  }
}
