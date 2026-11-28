// @title 关于与免责声明
import Taro from '@tarojs/taro'

import {cx} from '@/utils/cx'

import {Screen} from '@/components/layout/Screen'
import {PageHeader} from '@/components/ui/PageHeader'

/** 展示版本号（与设计稿 V1.2 一致）；「STAGE 2」这类内部阶段标记不进 UI 文案 */
const APP_VERSION = 'V1.2'

/**
 * 构建标记
 * ---------------------------------------------------------------------------
 * 03-pages §S13 的坑：设计稿里的 `STAGE 2` 是内部阶段，不能当 UI 文案硬编码。
 * 这里改为读构建期注入的 `__APP_ENV__`（见 config/index.ts 的 defineConstants），
 * 非正式包才追加 DEV，正式包只显示版本号。
 * ⚠️ 不读 process.env：小程序没有 node 全局，未替换的 process.env 会在运行时抛错。
 */
function buildTag(): string {
  const env = typeof __APP_ENV__ === 'string' ? __APP_ENV__ : ''
  return env && env !== 'production' ? 'DEV' : ''
}

const VERSION_LINE = [APP_VERSION, buildTag()].filter(Boolean).join(' · ')
const FOOTER_TEXT = `帮记 ${APP_VERSION} · 本工具不涉及真实货币`

interface Term {
  title: string
  body: string
}

/**
 * 条款文案与设计稿（Ardot node 2:1385 / 2:1388 / 2:1391）逐字一致：
 * 这三段涉及微信审核口径，改文案需要产品确认，本次只重做视觉。
 */
const TERMS: Term[] = [
  {
    title: '工具性质',
    body: '帮记仅提供线下聚会的记分与账目记录功能，不涉及真实货币交易、充值、提现或任何博彩性质的服务。'
  },
  {
    title: '数据与隐私',
    body: '仅收集头像、昵称与房间记录用于展示与结算；不读取通讯录，不上传聊天内容。清空小程序缓存将无法找回历史记录。'
  },
  {
    title: '免责声明',
    body: '记分结果由参与者自行确认，因线下约定产生的任何纠纷与工具提供方无关。请遵守当地法律法规。'
  }
]

/**
 * 关于与免责（S13）
 * ---------------------------------------------------------------------------
 * 结构依据设计稿 node 2:897：页头（返回 + 18 Black 标题）→ 品牌区（56 r18 青柠标记 +
 * 「帮记 · 聚会记分」17 Black + 版本 10）→ 3 段条款（13 Bold 小标题 + 11 正文）→ 弹性留白 → 页脚 10。
 * 静态页，没有任何业务交互，只保留返回。
 */
export default function About() {
  return (
    <Screen>
      <PageHeader
        title="关于与免责声明"
        titleClassName="text-[18px] leading-[24px] font-black"
        onBack={() => Taro.navigateBack()}
      />

      {/* 品牌区：青柠方块里的「帮」是 logo 字，不是图标，故用文案层承载 */}
      <div className="flex flex-col items-start gap-[10px] pt-[24px]">
        <div className="flex items-center justify-center w-[56px] h-[56px] rounded-[18px] bg-brand">
          <p className="text-[26px] font-black text-brand-ink leading-none">帮</p>
        </div>
        <p className="text-[17px] font-black text-t1 leading-[1.2]">帮记 · 聚会记分</p>
        <p className="num text-[10px] text-t4 leading-none tracking-[1px]">{VERSION_LINE}</p>
      </div>

      {TERMS.map((term, index) => (
        <div
          key={term.title}
          className={cx('flex flex-col gap-[8px]', index === 0 ? 'pt-[28px]' : 'pt-[20px]')}>
          <p className="text-[13px] font-bold text-t1 leading-[1.4]">{term.title}</p>
          <p className="text-[11px] text-t3 leading-[1.7]">{term.body}</p>
        </div>
      ))}

      <div className="spacer" />

      {/* 页脚：与 Disclaimer 同源的合规表述，压到最弱一级灰，不抢视觉 */}
      <div className="pt-[12px] pb-[21px]">
        <p className="text-[10px] text-t6 leading-[1.5] text-center">{FOOTER_TEXT}</p>
      </div>
    </Screen>
  )
}
