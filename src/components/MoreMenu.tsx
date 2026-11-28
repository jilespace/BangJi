import {AppButton} from '@/components/ui/AppButton'
import {Icon} from '@/components/ui/Icon'
import type {IconName} from '@/components/ui/iconNames'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {cx} from '@/utils/cx'

interface MoreMenuItem {
  key: string
  label: string
  icon: IconName
  /** 右侧说明（10，弱化）；没有就不占位 */
  desc?: string
  danger?: boolean
}

export interface MoreMenuProps {
  visible: boolean
  isOwner: boolean
  variant?: 'zjh' | 'billiards' | 'cardbook'
  onClose: () => void
  onAction: (key: string) => void
  /** 感谢金开关状态，用于「感谢金设置」右侧说明（不传则不显示说明） */
  teaLabel?: string
  /** 房间人数，用于「转让房主」右侧说明 */
  memberCount?: number
}

/**
 * S19 · 更多菜单（sheet）
 * ---------------------------------------------------------------------------
 * 三个变体（zjh / billiards / cardbook）的调用方各自处理 key。
 * 行高 52、无分隔线，靠行高形成节奏（02-components §6.1）；危险行只描红不铺底。
 */
export function MoreMenu({
  visible,
  isOwner,
  variant = 'zjh',
  onClose,
  onAction,
  teaLabel,
  memberCount
}: MoreMenuProps) {
  const items: MoreMenuItem[] =
    variant === 'billiards'
      ? [
          {key: 'flow', label: '查看流水', icon: 'history', desc: '全部对局'},
          {key: 'undo', label: '撤销上一局', icon: 'backspace', desc: '回滚结算'},
          {key: 'leave', label: '退出房间', icon: 'chevron-left', danger: true}
        ]
      : variant === 'cardbook'
        ? [{key: 'leave', label: '退出房间', icon: 'chevron-left', danger: true}]
        : [
            {key: 'flow', label: '查看流水', icon: 'history', desc: '全部对局'},
            {key: 'undo', label: '撤销上一局', icon: 'backspace', desc: '回滚结算'},
            {key: 'change_winner', label: '修改上一局赢家', icon: 'user-swap', desc: '5 分钟内'},
            {key: 'leave', label: '退出房间', icon: 'chevron-left', danger: true}
          ]

  if (isOwner) {
    if (variant === 'billiards') {
      items.push(
        {key: 'billiards_config', label: '台球专属配置', icon: 'settings', desc: '让尾 / 牌面'},
        {key: 'tea', label: '感谢金设置', icon: 'percent', desc: teaLabel},
        {key: 'transfer', label: '转让房主', icon: 'share', desc: memberCount ? `${memberCount} 人可选` : undefined},
        {key: 'kick', label: '移出成员', icon: 'user-minus', desc: '仅未下注者'},
        {key: 'archive', label: '解散房间', icon: 'warning-triangle', desc: '不可恢复', danger: true}
      )
    } else if (variant === 'cardbook') {
      items.push(
        {key: 'teaSettings', label: '茶/饭设置', icon: 'percent', desc: teaLabel},
        {key: 'transfer', label: '转让房主', icon: 'share', desc: memberCount ? `${memberCount} 人可选` : undefined},
        {key: 'kick', label: '移出成员', icon: 'user-minus', desc: '仅未下注者'},
        {key: 'archive', label: '解散房间', icon: 'warning-triangle', desc: '不可恢复', danger: true}
      )
    } else {
      items.push(
        {key: 'tea', label: '感谢金设置', icon: 'percent', desc: teaLabel},
        {key: 'transfer', label: '转让房主', icon: 'share', desc: memberCount ? `${memberCount} 人可选` : undefined},
        {key: 'kick', label: '移出成员', icon: 'user-minus', desc: '仅未下注者'},
        {key: 'archive', label: '解散房间', icon: 'warning-triangle', desc: '不可恢复', danger: true}
      )
    }
  }

  const visibleItems = isOwner ? items : items.filter((item) => item.key !== 'undo' && item.key !== 'change_winner')

  return (
    <Sheet
      visible={visible}
      title="更多"
      headerRight={<p className="text-[10px] text-t4 leading-none">{isOwner ? '房主身份' : '成员身份'}</p>}
      onClose={onClose}
      footer={
        <AppButton variant="secondary" onClick={onClose}>
          取消
        </AppButton>
      }>
      <div className="flex flex-col">
        {visibleItems.map((item) => (
          <Pressable
            key={item.key}
            className="flex items-center gap-[12px] h-[52px]"
            hover="press"
            onClick={() => onAction(item.key)}>
            <Icon name={item.icon} size={18} className={item.danger ? 'text-win' : 'text-t2'} />
            <p
              className={cx(
                'flex-1 min-w-0 text-[14px] font-medium leading-none ellipsis',
                item.danger ? 'text-win' : 'text-t1'
              )}>
              {item.label}
            </p>
            {item.desc ? (
              <p className={cx('text-[10px] leading-none', item.danger ? 'text-win-line' : 'text-t5')}>{item.desc}</p>
            ) : null}
          </Pressable>
        ))}
      </div>
    </Sheet>
  )
}
