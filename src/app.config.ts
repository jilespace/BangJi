const pages = [
  'pages/home/index',
  'pages/mine/index',
  'pages/room-create/index',
  'pages/room/index',
  'pages/billiards/index',
  'pages/cardbook/index',
  'pages/join/index',
  'pages/history/index',
  'pages/history-detail/index',
  'pages/about/index',
  'pages/scoreboard/select/index',
  'pages/scoreboard/board/index',
  'pages/scoreboard/history/index'
]

/**
 * v2「夜场 HUD」采用**沉浸式全屏**：
 * - 全局 navigationStyle: 'custom'，页头由各页自己用 <Screen>/<PageHeader> 绘制；
 * - 取消原生 tabBar，改用页面内的胶囊导航 <AppTabBar>（设计稿 S1 / S12 的底部形态）。
 *   首页与「我的」之间的切换统一用 Taro.reLaunch。
 */
export default defineAppConfig({
  pages,
  lazyCodeLoading: 'requiredComponents',
  window: {
    backgroundTextStyle: 'dark',
    backgroundColor: '#07080B',
    backgroundColorTop: '#07080B',
    backgroundColorBottom: '#07080B',
    navigationBarBackgroundColor: '#07080B',
    navigationBarTitleText: '帮记',
    navigationBarTextStyle: 'white',
    navigationStyle: 'custom'
  }
})
