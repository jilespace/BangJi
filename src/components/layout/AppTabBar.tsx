import Taro from '@tarojs/taro'

import {cx} from '@/utils/cx'
import {px, useSafeArea} from '@/hooks/useSafeArea'
import {Icon} from '@/components/ui/Icon'
import type {IconName} from '@/components/ui/iconNames'
import {Pressable} from '@/components/ui/Pressable'

export type TabKey = 'home' | 'mine'

interface TabItem {
  key: TabKey
  label: string
  icon: IconName
  path: string
}

const TABS: TabItem[] = [
  {key: 'home', label: '首页', icon: 'scoreboard', path: '/pages/home/index'},
  {key: 'mine', label: '我的', icon: 'user', path: '/pages/mine/index'}
]

export interface AppTabBarProps {
  active: TabKey
}

/**
 * 底部胶囊导航（S1 / S12）
 * ---------------------------------------------------------------------------
 * v2 取消原生 tabBar（它只能是整条色带，做不出设计稿的悬浮胶囊），
 * 改为页面内渲染 + `Taro.reLaunch` 切换 —— 不产生返回栈，等价于原来的 switchTab。
 * 只有两项：首页 / 我的，不要加第三项（02-components §8）。
 */
export function AppTabBar({active}: AppTabBarProps) {
  const {safeBottom} = useSafeArea()
  const bottomPadding = Math.max(21, safeBottom)

  return (
    <div className="tabbar" style={{paddingBottom: px(bottomPadding)}}>
      <div className="tabbar__inner">
        {TABS.map((tab) => {
          const on = tab.key === active
          return (
            <Pressable
              key={tab.key}
              className={cx('tabbar__item', on && 'tabbar__item--on')}
              hover="none"
              onClick={() => {
                if (on) return
                Taro.reLaunch({url: tab.path})
              }}>
              <Icon name={tab.icon} size={18} />
              <p className={cx('tabbar__label')}>{tab.label}</p>
            </Pressable>
          )
        })}
      </div>
    </div>
  )
}
