import path from 'node:path'
import {defineConfig, type UserConfigExport} from '@tarojs/cli'
import tailwindcss from 'tailwindcss'
import type {Plugin} from 'vite'
import {UnifiedViteWeappTailwindcssPlugin as uvtw} from 'weapp-tailwindcss/vite'

import devConfig from './dev'
import lintConfig from './lint'
import prodConfig from './prod'

const base = String(process.argv[process.argv.length - 1])
const publicPath = base.startsWith('http') ? base : '/'
const reactOptimizeDeps = [
  'react',
  'react-dom',
  'react-dom/client',
  'react/jsx-runtime',
  'react/jsx-dev-runtime'
]

// https://taro-docs.jd.com/docs/next/config#defineconfig-辅助函数
export default defineConfig<'vite'>(async (merge) => {
  const baseConfig: UserConfigExport<'vite'> = {
    projectName: 'taro-vite',
    date: '2025-8-25',
    // 设计稿基准视口 390（docs/design/v2-hud/01-tokens.md），
    // 因此设计稿 px 与代码 px 1:1；deviceRatio 补 390 = 750 / 390
    designWidth: 390,
    deviceRatio: {
      640: 2.34 / 2,
      750: 1,
      375: 2,
      828: 1.81 / 2,
      390: 750 / 390
    },
    sourceRoot: 'src',
    outputRoot: 'dist',
    plugins: [
      '@tarojs/plugin-generator',
      'miaoda-taro-plugin-html'
    ],
    alias: {
      '@': path.resolve(__dirname, '../src')
    },
    /**
     * 构建期常量
     * -----------------------------------------------------------------------
     * ⚠️ 小程序运行时**没有** node 的 `process` 全局。源码里直接写
     * `process.env.XXX` 而该变量又没被 Taro 静态替换时，产物会原样保留这段代码，
     * 运行时抛 `ReferenceError: process is not defined` —— 因为它在模块顶层执行，
     * 会把 common.js 整包打断，页面全部注册不上（真机表现为白屏 +
     * 「Page "pages/xxx" has not been registered yet」）。
     *
     * 所以：源码不读 process.env，需要环境变量时在这里注入；
     * 源码用 `typeof __X__ === 'string'` 安全读取（未注入也不会抛）。
     */
    defineConstants: {
      __APP_ENV__: JSON.stringify(process.env.TARO_APP_ENV || process.env.NODE_ENV || ''),
      __BANGJI_API_BASE_URL__: JSON.stringify(process.env.TARO_APP_BANGJI_API_BASE_URL || '')
    },
    copy: {
      patterns: [],
      options: {}
    },
    framework: 'react',
    compiler: {
      type: 'vite',
      vitePlugins: [
        {
          name: 'react-dependency-prebundle',
          config() {
            if (process.env.TARO_ENV !== 'h5') return

            return {
              optimizeDeps: {
                include: reactOptimizeDeps
              }
            }
          }
        },
        {
          // 通过 vite 插件加载 postcss,
          name: 'postcss-config-loader-plugin',
          config(config) {
            // 加载 tailwindcss
            if (typeof config.css?.postcss === 'object') {
              config.css?.postcss.plugins?.unshift(tailwindcss())
            }
          }
        },
        uvtw({
          // rem转rpx
          rem2rpx: {
            rootValue: 24,
            propList: ['*'],
            transformUnit: 'rpx'
          } as any,
          cssChildCombinatorReplaceValue: ['view', 'text', 'button'],
          // 除了小程序这些，其他平台都 disable
          disabled: process.env.TARO_ENV === 'h5',
          // 由于 taro vite 默认会移除所有的 tailwindcss css 变量，所以一定要开启这个配置，进行css 变量的重新注入
          injectAdditionalCssVarScope: true
        })
      ] as Plugin[]
    },
    mini: {
      // 禁止将图片转换为 base64，确保图片作为独立文件输出
      imageUrlLoaderOption: {
        limit: 0,
        // Windows 下 Vite 的模块 ID 使用正斜杠，按 src 的相对路径生成文件名。
        name: (id: string) => path.relative(path.resolve(__dirname, '../src'), id).split(path.sep).join('/')
      },
      fontUrlLoaderOption: {
        limit: 0
      },
      mediaUrlLoaderOption: {
        limit: 0
      },
      postcss: {
        pxtransform: {
          enable: true,
          config: {
            baseFontSize: 12,
            minRootSize: 12
          }
        },
        cssModules: {
          enable: false, // 默认为 false，如需使用 css modules 功能，则设为 true
          config: {
            namingPattern: 'module', // 转换模式，取值为 global/module
            generateScopedName: '[name]__[local]___[hash:base64:5]'
          }
        }
      }
    },
    h5: {
      publicPath,
      staticDirectory: 'static',

      sassLoaderOption: {
        additionalData: `@use "@/styles/overrides.scss";`
      },

      miniCssExtractPluginOption: {
        ignoreOrder: true,
        filename: 'css/[name].[hash].css',
        chunkFilename: 'css/[name].[chunkhash].css'
      },
      postcss: {
        pxtransform: {
          enable: true,
          config: {
            baseFontSize: 12,
            minRootSize: 12
          }
        },
        autoprefixer: {
          enable: true,
          config: {}
        },
        cssModules: {
          enable: false, // 默认为 false，如需使用 css modules 功能，则设为 true
          config: {
            namingPattern: 'module', // 转换模式，取值为 global/module
            generateScopedName: '[name]__[local]___[hash:base64:5]'
          }
        }
      },
      devServer: {
        open: false
      }
    }
  }

  if (process.env.LINT_MODE === 'true') {
    return merge({}, baseConfig, lintConfig)
  }

  if (process.env.NODE_ENV === 'development') {
    // 本地开发构建配置（不混淆压缩）
    return merge({}, baseConfig, devConfig)
  }

  // 生产构建配置（默认开启压缩混淆等）
  return merge({}, baseConfig, prodConfig)
})
