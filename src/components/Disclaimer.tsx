import {cx} from '@/utils/cx'

/**
 * 免责说明（设计稿 S1 第 5 块 / S13 页脚）
 * 合规文案，改动需产品确认；颜色压到最弱一级，不抢视觉。
 */
export function Disclaimer({className}: {className?: string}) {
  return (
    <div className={cx('w-full px-[20px] py-[8px]', className)}>
      <p className="text-[10px] leading-[1.6] text-t6 text-center">
        本工具仅用于线下娱乐记分，与任何真实货币无关
      </p>
    </div>
  )
}
