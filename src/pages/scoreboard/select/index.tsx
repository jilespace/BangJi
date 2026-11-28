// @title 计分板
import {useCallback, useState} from 'react'
import Taro from '@tarojs/taro'

import {useScoreboardAccount} from '@/contexts/AuthContext'
import {cx} from '@/utils/cx'
import {
  TEMPLATES,
  type ScoreConfig,
  type ScoreTeam,
  type TemplateKey,
  createSession,
  defaultTeams,
  loadTeamNames,
  saveSession,
  saveTeamNames
} from '@/utils/scoreboard'

import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Field, Segmented, SwitchRow} from '@/components/ui/Form'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import {SectionTitle} from '@/components/ui/Typography'

/** 数字输入统一宽度：两个数字 + 内边距刚好放进 92 */
const NUMBER_FIELD_CLASS = 'w-[92px]'

interface NumberInputProps {
  value: number
  /** 允许区间，超出不写回（与旧稿校验一致） */
  min: number
  max: number
  onChange: (value: number) => void
}

/** 规则里的数字项：只接受区间内的整数，非法输入直接忽略而不是写回 0 */
function NumberInput({value, min, max, onChange}: NumberInputProps) {
  return (
    <Field
      value={String(value)}
      type="number"
      className={NUMBER_FIELD_CLASS}
      onChange={(raw) => {
        const parsed = Number.parseInt(raw.replace(/\D/g, ''), 10)
        if (Number.isNaN(parsed) || parsed < min || parsed > max) return
        onChange(parsed)
      }}
    />
  )
}

interface RuleEditorProps {
  config: ScoreConfig
  onChange: (config: ScoreConfig) => void
}

/**
 * 规则编辑（仅「自定义」模板展开，03-pages §S14）
 * 球类模板的规则是预设死的，只有自定义需要逐项调整，因此这里不做模板分支。
 */
function RuleEditor({config, onChange}: RuleEditorProps) {
  const set = (patch: Partial<ScoreConfig>) => onChange({...config, ...patch})

  return (
    <div className="flex flex-col gap-[10px]">
      <div className="flex items-center justify-between gap-[10px]">
        <p className="text-[13px] text-t2">单局目标分</p>
        <NumberInput value={config.target} min={1} max={99} onChange={(target) => set({target})} />
      </div>

      <SwitchRow
        title="领先 2 分获胜"
        desc="达到目标分后仍需领先 2 分"
        checked={config.leadByTwo}
        onChange={(leadByTwo) => set({leadByTwo})}
        className="rounded-[14px]"
      />

      <SwitchRow
        title="设置封顶分"
        desc="先到封顶分直接胜出，避免拉锯"
        checked={config.capScore != null}
        onChange={(enabled) => set({capScore: enabled ? (config.target || 11) + 9 : null})}
        className="rounded-[14px]"
      />
      {config.capScore != null ? (
        <div className="flex items-center justify-between gap-[10px] pl-[14px]">
          <p className="text-[13px] text-t3">封顶分值</p>
          <NumberInput value={config.capScore} min={1} max={99} onChange={(capScore) => set({capScore})} />
        </div>
      ) : null}

      <div className="flex flex-col gap-[8px]">
        <p className="text-[13px] text-t2">局制</p>
        <Segmented
          options={[
            {value: '1', label: '单局'},
            {value: '3', label: '三局两胜'},
            {value: '5', label: '五局三胜'},
            {value: '0', label: '抢 N 局'}
          ]}
          value={String(config.bestOf)}
          onChange={(next) => set({bestOf: Number(next)})}
        />
      </div>
      {config.bestOf === 0 ? (
        <div className="flex items-center justify-between gap-[10px]">
          <p className="text-[13px] text-t3">先赢局数</p>
          <NumberInput value={config.raceTo} min={1} max={20} onChange={(raceTo) => set({raceTo})} />
        </div>
      ) : null}

      {config.bestOf !== 1 ? (
        <>
          <SwitchRow
            title="决胜局独立目标分"
            desc="最后一局改用更短的目标分"
            checked={config.deciderTarget != null}
            onChange={(enabled) => set({deciderTarget: enabled ? 15 : null})}
            className="rounded-[14px]"
          />
          {config.deciderTarget != null ? (
            <div className="flex items-center justify-between gap-[10px] pl-[14px]">
              <p className="text-[13px] text-t3">决胜局目标分</p>
              <NumberInput
                value={config.deciderTarget}
                min={1}
                max={99}
                onChange={(deciderTarget) => set({deciderTarget})}
              />
            </div>
          ) : null}
        </>
      ) : null}

      <div className="flex flex-col gap-[8px]">
        <p className="text-[13px] text-t2">加分步长</p>
        <Segmented
          options={[
            {value: '1', label: '每按 +1'},
            {value: '2', label: '每按 +2'}
          ]}
          value={String(config.step)}
          onChange={(next) => set({step: Number(next)})}
        />
      </div>
    </div>
  )
}

export default function ScoreboardSelect() {
  const accountId = useScoreboardAccount()
  return <ScoreboardSelectForm key={accountId ?? 'guest'} accountId={accountId} />
}

function ScoreboardSelectForm({accountId}: {accountId: string | null}) {
  const [selectedKey, setSelectedKey] = useState<TemplateKey | null>(null)
  const [config, setConfig] = useState<ScoreConfig | null>(null)
  // 队伍名从本地记忆恢复：切模板不能把它们冲掉（03-pages §S14 坑 1）
  const [teams, setTeams] = useState<ScoreTeam[]>(() => defaultTeams(loadTeamNames(accountId)))

  const handleSelect = useCallback((key: TemplateKey) => {
    const tpl = TEMPLATES.find((item) => item.key === key)
    if (!tpl) return
    setSelectedKey(key)
    // 只重置规则到该模板的默认值；队伍名 / 队伍色保持用户当前输入
    setConfig({...tpl.config})
  }, [])

  const updateTeamName = useCallback(
    (index: number, name: string) => {
      const next = teams.map((team, teamIndex) => (teamIndex === index ? {...team, name} : team))
      setTeams(next)
      // 队伍名本地记忆：下次进来自动带出，不需要重填
      saveTeamNames(accountId, next.map((team) => team.name))
    },
    [accountId, teams]
  )

  const handleStart = useCallback(() => {
    if (!selectedKey || !config) {
      Taro.showToast({title: '请先选择运动模板', icon: 'none'})
      return
    }
    // 空名字兜底，保证计分板上不会出现空白队名
    const readyTeams = teams.map((team, index) => ({
      ...team,
      name: team.name.trim() || (index === 0 ? '主队' : '客队'),
      score: 0,
      games: 0
    }))
    saveSession(accountId, createSession(selectedKey, config, readyTeams))
    Taro.navigateTo({url: '/pages/scoreboard/board/index?restored=0'})
  }, [accountId, selectedKey, config, teams])

  const isCustom = selectedKey === 'custom'

  return (
    <Screen>
      <PageHeader title="计分板" onBack={() => Taro.navigateBack()} />

      <div className="flex flex-col gap-[18px]">
        <div className="flex flex-col gap-[10px]">
          <SectionTitle label="TEMPLATE · 选运动模板" aside={`${TEMPLATES.length} 种`} />
          <div className="flex flex-wrap gap-[10px]">
            {TEMPLATES.map((tpl) => {
              const active = selectedKey === tpl.key
              return (
                <Pressable
                  key={tpl.key}
                  className={cx(
                    'flex w-[170px] flex-col gap-[6px] rounded-[16px] border p-[14px]',
                    active ? 'border-brand bg-brand-softer' : 'border-line bg-surface'
                  )}
                  hover="press"
                  onClick={() => handleSelect(tpl.key)}>
                  <p className={cx('text-[15px] font-bold leading-[1.2]', active ? 'text-brand' : 'text-t1')}>
                    {tpl.name}
                  </p>
                  <p className={cx('text-[10px] leading-[1.5]', active ? 'text-t2' : 'text-t4')}>{tpl.summary}</p>
                </Pressable>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-[10px]">
          <SectionTitle label="TEAMS · 参赛方" />
          <div className="flex flex-col gap-[10px]">
            <div className="flex flex-col gap-[6px]">
              <div className="flex items-center gap-[6px]">
                {/* 圆点沿用 S4 的红蓝队信号，让选择页与计分板能对上号 */}
                <div className="h-[8px] w-[8px] rounded-full bg-win" />
                <p className="text-[10px] leading-none text-t4">主队</p>
              </div>
              <Field
                value={teams[0].name}
                onChange={(name) => updateTeamName(0, name)}
                placeholder="主队名称"
                maxLength={12}
              />
            </div>
            <div className="flex flex-col gap-[6px]">
              <div className="flex items-center gap-[6px]">
                <div className="h-[8px] w-[8px] rounded-full bg-teamB" />
                <p className="text-[10px] leading-none text-t4">客队</p>
              </div>
              <Field
                value={teams[1].name}
                onChange={(name) => updateTeamName(1, name)}
                placeholder="客队名称"
                maxLength={12}
              />
            </div>
          </div>
        </div>

        {isCustom && config ? (
          <div className="flex flex-col gap-[10px]">
            <SectionTitle label="RULES · 规则设置" aside="自定义模板" />
            <RuleEditor config={config} onChange={setConfig} />
          </div>
        ) : null}
      </div>

      <div className="spacer" />

      {/* 主按钮贴底：内容长的机型会跟着内容一起滚，不会被压住 */}
      <div className="pb-[21px] pt-[12px]">
        <AppButton variant="primary" disabled={!selectedKey} onClick={handleStart}>
          开始计分
        </AppButton>
      </div>
    </Screen>
  )
}
