import {cx} from '@/utils/cx'

/**
 * 全屏加载（首屏 auth / 数据未就绪）
 * 用纯 CSS 转圈：不依赖图标字体，也不会因为 setData 抖动。
 */
export function Loading({className, tip}: {className?: string; tip?: string}) {
  return (
    <div className={cx('flex flex-1 flex-col items-center justify-center gap-[14px]', className)}>
      <div className="spinner" />
      {tip ? <p className="text-[11px] text-t4">{tip}</p> : null}
    </div>
  )
}

/** 行内加载（按钮旁 / 骨架行） */
export function InlineLoading({className}: {className?: string}) {
  return <div className={cx('spinner spinner--sm', className)} />
}
