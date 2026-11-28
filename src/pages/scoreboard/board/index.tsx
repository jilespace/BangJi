// @title 计分板
import {useCallback, useEffect, useRef, useState} from 'react'
import Taro, {useShareAppMessage, useShareTimeline} from '@tarojs/taro'

import {useScoreboardAccount} from '@/contexts/AuthContext'
import {getLocalScoreboardRecords, storeCompletedScoreboard, subscribeToScoreboardHistory} from '@/db/scoreboardHistory'
import {cx} from '@/utils/cx'
import {
  type ScoreConfig,
  type ScoreboardSession,
  type UndoEntry,
  checkGameWin,
  checkMatchOver,
  createRematch,
  currentTarget,
  gamesNeeded,
  isDecidingGame,
  loadSession,
  matchResult,
  saveSession,
  serveHint,
  templateOf,
  vibrate
} from '@/utils/scoreboard'

import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {EmptyState} from '@/components/ui/EmptyState'
import {SwitchRow} from '@/components/ui/Form'
import {Icon} from '@/components/ui/Icon'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'
import {Pressable} from '@/components/ui/Pressable'
import {Sheet} from '@/components/ui/Sheet'
import {Note, SectionTitle} from '@/components/ui/Typography'

// 长按连加：400ms 后进入，150ms/次（03-pages §S4 交互）
const LONG_PRESS_DELAY = 400
const LONG_PRESS_INTERVAL = 150
// 撤销栈上限（业务约定 20 步）
const UNDO_LIMIT = 20
// 重置后撤回条的存活时间
const RESET_BAR_MS = 3000

/** 局制文案：抢5局 / 单局 / 五局三胜 */
function formatBestOf(config: ScoreConfig): string {
  if (config.bestOf === 0) return `抢 ${config.raceTo} 局`
  if (config.bestOf === 1) return '单局'
  return `${config.bestOf} 局 ${gamesNeeded(config)} 胜`
}

/**
 * 红蓝两队的三层视觉信号（02-components §5「队伍区」）
 * ① 区块底色 ② 顶部 3px 队色条 + 队名前 10px 圆点 ③ 比分字色（−1 按钮描边同阵营）
 * 注意：本屏的红蓝是「队」，不是「输赢」，所以走 --win / --teamB 这组队色而非语义色。
 */
interface TeamPalette {
  zone: string
  bar: string
  dot: string
  score: string
  minus: string
  plus: string
}

const PALETTE: Record<'a' | 'b', TeamPalette> = {
  a: {
    zone: 'bg-win-soft',
    bar: 'bg-win',
    dot: 'bg-win',
    score: 'text-win',
    minus: 'border-win-line',
    plus: 'bg-win'
  },
  b: {
    zone: 'bg-teamB-soft',
    bar: 'bg-teamB',
    dot: 'bg-teamB',
    score: 'text-teamB',
    minus: 'border-teamB-line',
    plus: 'bg-teamB'
  }
}

interface TeamZoneProps {
  side: 'a' | 'b'
  name: string
  score: number
  games: number
  /** 赢下比赛需要的局数 = 局分点条的格数 */
  needed: number
  /** 本局目标分，0 表示不限分 */
  target: number
  decider: boolean
  disabled: boolean
  /** 横屏压缩：可用高度只有 390/2 左右，比分降到 text-stat-xl 才放得下 */
  compact?: boolean
  onTap: () => void
  onMinus: () => void
  onPressStart: () => void
  onPressEnd: () => void
}

/**
 * 半边计分区（红队 / 蓝队各一个）
 * 左列信息（队名 / 比分 / 目标分 / 局分点条），右列 −1 与 +1 上下排 44 按钮。
 * 手势拆成三个兄弟层（背景手势层 / 信息层 / 按钮层），保证一次点击只加一分。
 */
function TeamZone({
  side,
  name,
  score,
  games,
  needed,
  target,
  decider,
  disabled,
  compact = false,
  onTap,
  onMinus,
  onPressStart,
  onPressEnd
}: TeamZoneProps) {
  const palette = PALETTE[side]
  // 格数取「需要的局数」与「已赢局数」的较大值，并封顶 12 格防止抢 20 局时点条挤出屏幕
  const segments = Math.min(Math.max(needed, games), 12)

  return (
    <div className={cx('relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[20px]', palette.zone)}>
      {/* 第二层信号：顶部 3px 队伍色条 */}
      <div className={cx('h-[3px] w-full shrink-0', palette.bar)} />
      <div
        className={cx(
          'relative flex min-h-0 flex-1 items-stretch gap-[10px] pl-[16px] pr-[14px]',
          compact ? 'pb-[10px] pt-[10px]' : 'pb-[14px] pt-[14px]'
        )}>
        {/*
          空白区手势层：绝对铺满、压在最底层。
          之所以不把整块做成 Pressable 再往里放按钮，是因为小程序里 tap 会原生冒泡，
          嵌套可点区域的 stopPropagation 并不可靠，容易一次点击加两分。
          拆成「背景手势层 + 信息层 + 按钮层」三个兄弟节点后，每次点击只命中一个。
        */}
        <Pressable
          className="absolute inset-0"
          hover="none"
          disabled={disabled}
          onClick={onTap}
          onPressStart={onPressStart}
          onPressEnd={onPressEnd}
        />
        <Pressable
          className={cx(
            'relative z-[1] flex min-w-0 flex-1 justify-center',
            compact ? 'flex-col gap-[4px]' : 'flex-col gap-[8px]'
          )}
          hover="none"
          disabled={disabled}
          onClick={onTap}
          onPressStart={onPressStart}
          onPressEnd={onPressEnd}>
          {compact ? (
            // 横屏：高度只有一半，队名与比分并排、目标分与点条并排
            <>
              <div className="flex items-center justify-between gap-[12px]">
                {/* 第二层信号：队名前 10px 圆点 */}
                <div className="flex min-w-0 items-center gap-[7px]">
                  <div className={cx('h-[10px] w-[10px] shrink-0 rounded-full', palette.dot)} />
                  <p className="ellipsis text-[13px] font-bold leading-[1.1] text-t1">{name}</p>
                </div>
                {/* 第三层信号：比分用队伍色（横屏用 44 号，避免压到下面那行） */}
                <p className={cx('num text-stat-xl font-black', palette.score)}>{score}</p>
              </div>
              <div className="flex items-center gap-[10px]">
                <p className="text-[10px] leading-none text-t4">
                  {target > 0 ? `目标 ${target} 分` : '不限分'}
                </p>
                {decider ? <p className="text-[10px] leading-none text-gold">决胜局</p> : null}
                <div className="flex items-center gap-[4px]">
                  {Array.from({length: segments}, (_, index) => (
                    <div
                      key={index}
                      className={cx('h-[8px] w-[8px] rounded-[2px]', index < games ? palette.dot : 'bg-raised2')}
                    />
                  ))}
                </div>
              </div>
            </>
          ) : (
            <>
              {/* 第二层信号：队名前 10px 圆点 */}
              <div className="flex min-w-0 items-center gap-[7px]">
                <div className={cx('h-[10px] w-[10px] shrink-0 rounded-full', palette.dot)} />
                <p className="ellipsis text-[13px] font-bold leading-[1.1] text-t1">{name}</p>
              </div>
              {/* 第三层信号：比分用队伍色，竖屏 text-display = 112 Black */}
              <p className={cx('num text-display font-black', palette.score)}>{score}</p>
              <div className="flex items-center gap-[8px]">
                <p className="text-[10px] leading-none text-t4">{target > 0 ? `目标 ${target} 分` : '不限分'}</p>
                {decider ? <p className="text-[10px] leading-none text-gold">决胜局</p> : null}
              </div>
              {/* 局分点条：已结束的局点亮成队伍色，未结束的用 raised2 */}
              <div className="flex items-center gap-[4px]">
                {Array.from({length: segments}, (_, index) => (
                  <div
                    key={index}
                    className={cx('h-[8px] w-[8px] rounded-[2px]', index < games ? palette.dot : 'bg-raised2')}
                  />
                ))}
              </div>
            </>
          )}
        </Pressable>

        <div className={cx('relative z-[1] flex shrink-0 flex-col justify-center', compact ? 'gap-[6px]' : 'gap-[8px]')}>
          {/* −1：描边按阵营着色（v2.3 修订） */}
          <Pressable
            className={cx('flex h-[44px] w-[44px] items-center justify-center rounded-[14px] border', palette.minus)}
            hover="none"
            disabled={disabled}
            onClick={onMinus}>
            <Icon name="minus" size={18} className={palette.score} />
          </Pressable>
          {/* +1：实心队伍色，是本屏最主要的手势目标 */}
          <Pressable
            className={cx('flex h-[44px] w-[44px] items-center justify-center rounded-[14px]', palette.plus)}
            hover="strong"
            disabled={disabled}
            onClick={onTap}>
            <Icon name="plus" size={18} className="text-canvas" />
          </Pressable>
        </div>
      </div>
    </div>
  )
}

export default function ScoreboardBoard() {
  const accountId = useScoreboardAccount()
  return <ScoreboardBoardView key={accountId ?? 'guest'} accountId={accountId} />
}

function ScoreboardBoardView({accountId}: {accountId: string | null}) {
  const [session, setSession] = useState<ScoreboardSession | null>(null)
  const [ready, setReady] = useState(false)
  const [resetBarVisible, setResetBarVisible] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [saveState, setSaveState] = useState<'unsaved' | 'pending' | 'synced'>('unsaved')
  const [vibrateOn, setVibrateOn] = useState(true)
  const [landscape, setLandscape] = useState(false)

  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  // 长按连加的计时器：同一时刻只允许一路（见 startRepeat）
  const repeatRef = useRef<{team: number; delay: ReturnType<typeof setTimeout> | null; tick: ReturnType<typeof setInterval> | null} | null>(null)
  const swallowTapTeam = useRef<number | null>(null)

  // 连续点击 / 长按连加时，只读 React state 会读到同一份旧快照，
  // 后写的覆盖先写的 —— 真机表现就是两个手指交替点、数字来回横跳。
  // 因此把「最新会话」同步放进 ref，记分永远基于上一次刚写进去的那一份。
  const sessionRef = useRef<ScoreboardSession | null>(null)
  const vibrateOnRef = useRef(true)
  const lastVibrateAt = useRef(0)

  const updateSaveState = useCallback(() => {
    const recordId = sessionRef.current?.recordId
    const saved = accountId && getLocalScoreboardRecords(accountId).find((record) => record.clientRecordId === recordId)
    setSaveState(!saved ? 'unsaved' : saved.pending ? 'pending' : 'synced')
  }, [accountId])

  useEffect(() => {
    if (accountId) return subscribeToScoreboardHistory(accountId, updateSaveState)
  }, [accountId, updateSaveState])

  // 初始化：restored=1 表示从首页「继续计分」进来，读本地会话；否则也从本地恢复（会话只存本地）
  useEffect(() => {
    const params = Taro.getCurrentInstance().router?.params || {}
    const restoredFlag = params.restored === '1'
    const savedSession = loadSession(accountId)
    if (savedSession) {
      sessionRef.current = savedSession
      setSession(savedSession)
      updateSaveState()
      // 明确告诉用户这是上次的比分，避免误以为开了新局
      if (restoredFlag) Taro.showToast({title: '已恢复上次比分', icon: 'none'})
    }
    setReady(true)

    // 计分时不让屏幕熄灭（灯光暗的球场/牌桌很常用）
    try {
      Taro.setKeepScreenOn({keepScreenOn: true})
    } catch {
      // 低版本基础库没有该 API，不影响计分
    }
    return () => {
      try {
        Taro.setKeepScreenOn({keepScreenOn: false})
      } catch {
        // 同上，静默忽略
      }
    }
  }, [accountId, updateSaveState])

  // 会话既进 React state 也进本地 storage，离开页面再回来能原样恢复；
  // 同时同步进 ref，保证连续事件不会基于旧快照计算。
  const persist = useCallback((next: ScoreboardSession) => {
    sessionRef.current = next
    setSession(next)
    saveSession(accountId, next)
  }, [accountId])

  useEffect(() => {
    vibrateOnRef.current = vibrateOn
  }, [vibrateOn])

  /** 震动节流：快速连点/连加时不要每一下都触发，否则手机马达会一直响 */
  const buzz = useCallback((force = false) => {
    if (!vibrateOnRef.current) return
    const now = Date.now()
    if (!force && now - lastVibrateAt.current < 60) return
    lastVibrateAt.current = now
    vibrate(true)
  }, [])

  // ============ 记分操作（业务逻辑保持原样） ============
  const addScore = useCallback(
    (teamIndex: number, silent = false) => {
      const current = sessionRef.current
      if (!current || current.matchOver) return

      const teams = current.teams.map((team) => ({...team}))
      const config = current.config
      const gameIndex = current.gameHistory.length
      const step = config.step

      teams[teamIndex].score += step

      const newGameHistory = [...current.gameHistory]
      let matchOver: boolean = current.matchOver
      let undoStack: UndoEntry[] = [...current.undoStack]

      const undoEntry: UndoEntry = {
        type: 'add',
        teamIndex,
        prevScore: teams[teamIndex].score - step,
        prevGames: teams[teamIndex].games
      }

      // 判定本局是否结束
      const scoreA = teams[0].score
      const scoreB = teams[1].score
      const winner = checkGameWin(config, scoreA, scoreB, gameIndex)

      if (winner != null) {
        newGameHistory.push({a: scoreA, b: scoreB})
        teams[winner].games += 1
        undoEntry.prevGames = teams[winner].games - 1
        undoEntry.type = 'game'
        undoEntry.gameScore = {a: scoreA, b: scoreB}

        if (checkMatchOver(config, teams[0].games, teams[1].games)) {
          matchOver = true
        } else {
          // 本局结束，进入下一局
          teams[0].score = 0
          teams[1].score = 0
        }
      }

      undoStack.push(undoEntry)
      if (undoStack.length > UNDO_LIMIT) undoStack = undoStack.slice(-UNDO_LIMIT)

      persist({...current, teams, gameHistory: newGameHistory, undoStack, matchOver})
      // 长按连加（silent）不震动：连续震会变成"马达一直响"
      if (!silent) buzz()
    },
    [persist, buzz]
  )

  const subScore = useCallback(
    (teamIndex: number) => {
      const current = sessionRef.current
      if (!current || current.matchOver) return
      const teams = current.teams.map((team) => ({...team}))
      if (teams[teamIndex].score <= 0) return
      teams[teamIndex].score -= current.config.step
      const undoStack = [...current.undoStack]
      undoStack.push({
        type: 'sub',
        teamIndex,
        prevScore: teams[teamIndex].score + current.config.step,
        prevGames: teams[teamIndex].games
      })
      persist({...current, teams, undoStack})
      buzz()
    },
    [persist, buzz]
  )

  const undo = useCallback(() => {
    const current = sessionRef.current
    if (!current || current.undoStack.length === 0) return
    const teams = current.teams.map((team) => ({...team}))
    const gameHistory = [...current.gameHistory]
    const undoStack = [...current.undoStack]
    const entry = undoStack.pop()!

    if (entry.type === 'game') {
      // 撤销记局：恢复局分并移除该局记录
      teams[entry.teamIndex].games = entry.prevGames
      if (gameHistory.length > 0) gameHistory.pop()
      teams[0].score = entry.gameScore?.a ?? 0
      teams[1].score = entry.gameScore?.b ?? 0
    } else {
      teams[entry.teamIndex].score = entry.prevScore
      teams[entry.teamIndex].games = entry.prevGames
    }

    persist({...current, teams, gameHistory, undoStack, matchOver: false})
  }, [persist])

  // 重置：二次确认 + 3s 撤回条（撤回条只做提示，不改原有语义）
  const handleReset = useCallback(() => {
    if (!session) return
    Taro.showModal({
      title: '重置比赛',
      content: '将清空当前比分与局数，确定重置？',
      confirmText: '重置',
      cancelText: '取消',
      success: (result) => {
        if (!result.confirm || !session) return
        const teams = session.teams.map((team) => ({...team, score: 0, games: 0}))
        persist({...session, teams, gameHistory: [], undoStack: [], matchOver: false})
        setResetBarVisible(true)
        if (resetTimer.current) clearTimeout(resetTimer.current)
        resetTimer.current = setTimeout(() => setResetBarVisible(false), RESET_BAR_MS)
      }
    })
  }, [session, persist])

  // 结束比赛：落 matchOver，页面弹结束面板
  const handleEnd = useCallback(() => {
    if (!session) return
    Taro.showModal({
      title: '结束比赛',
      content: '确定结束当前比赛？',
      confirmText: '结束',
      cancelText: '取消',
      success: (result) => {
        if (!result.confirm || !session) return
        persist({...session, matchOver: true})
      }
    })
  }, [session, persist])

  const handleSave = useCallback(() => {
    const current = sessionRef.current
    if (!current?.matchOver || saveState !== 'unsaved') return
    if (!accountId) {
      Taro.showToast({title: '登录账号后开始的比赛才能保存战绩', icon: 'none'})
      return
    }
    try {
      storeCompletedScoreboard(accountId, current)
      updateSaveState()
      Taro.showToast({title: '战绩已保存到本机', icon: 'success'})
    } catch {
      Taro.showToast({title: '战绩保存失败，请重试', icon: 'none'})
    }
  }, [accountId, saveState, updateSaveState])

  // 再来一局：清比分与局记录，模板与队伍名保留
  const handleRematch = useCallback(() => {
    const current = sessionRef.current
    if (!current?.matchOver) return
    persist(createRematch(current))
    setSaveState('unsaved')
  }, [persist])

  // 长按连加：点击交给 onClick（鼠标/触摸都可靠），touch 事件只驱动连加。
  // ⚠️ 计时器必须「同一时刻只有一路」：
  //    两个手指同时按红蓝队会各自 touchstart，如果共用一个 ref 互相覆盖，
  //    旧的那条 setTimeout/setInterval 就再也没人清 —— 连加停不下来，
  //    数字一直跳、手机马达一直响。这里每次 start 先掐掉上一路。
  const stopRepeat = useCallback(() => {
    const state = repeatRef.current
    if (state) {
      if (state.delay) clearTimeout(state.delay)
      if (state.tick) clearInterval(state.tick)
    }
    repeatRef.current = null
  }, [])

  const startRepeat = useCallback(
    (teamIndex: number) => {
      stopRepeat()
      const state: {team: number; delay: ReturnType<typeof setTimeout> | null; tick: ReturnType<typeof setInterval> | null} = {
        team: teamIndex,
        delay: null,
        tick: null
      }
      repeatRef.current = state
      state.delay = setTimeout(() => {
        // 期间被 stopRepeat 清掉过，就不再启动
        if (repeatRef.current !== state) return
        addScore(teamIndex, true)
        state.tick = setInterval(() => {
          // 比赛在连加过程中结束了：自己停掉，别留一条空转的计时器
          if (sessionRef.current?.matchOver) {
            stopRepeat()
            return
          }
          addScore(teamIndex, true)
        }, LONG_PRESS_INTERVAL)
      }, LONG_PRESS_DELAY)
    },
    [addScore, stopRepeat]
  )

  const endRepeat = useCallback(() => {
    const state = repeatRef.current
    if (!state) return
    // 真的连加过：随后补发的那次 tap 要吞掉，否则会多算一分
    if (state.tick) swallowTapTeam.current = state.team
    stopRepeat()
  }, [stopRepeat])

  const handleTap = useCallback(
    (teamIndex: number) => {
      if (swallowTapTeam.current === teamIndex) {
        swallowTapTeam.current = null
        return
      }
      addScore(teamIndex)
    },
    [addScore]
  )

  // 离开页面必须停掉连加计时器，否则会在已卸载页面上继续写 storage
  useEffect(() => stopRepeat, [stopRepeat])

  // 退出计分板：会话已落 storage，回来可继续
  const handleExit = useCallback(() => {
    Taro.navigateBack({
      fail: () => Taro.reLaunch({url: '/pages/home/index'})
    })
  }, [])

  // 分享
  useShareAppMessage(() => ({title: '帮记 · 计分板，聚会记分轻松无争议'}))
  useShareTimeline(() => ({title: '帮记 · 计分板，聚会记分轻松无争议'}))

  if (!ready) {
    return (
      <Screen>
        <Loading tip="正在读取计分板" />
      </Screen>
    )
  }

  // 直接分享/扫码进来时本地没有会话：给一个明确的出口，不要白屏
  if (!session) {
    return (
      <Screen>
        <PageHeader title="计分板" onBack={handleExit} />
        <EmptyState
          variant="centered"
          icon="empty-score"
          title="还没有进行中的比赛"
          desc="选一个运动模板，填上两队名字就能开始计分"
          action={
            <AppButton variant="primary" onClick={() => Taro.navigateTo({url: '/pages/scoreboard/select/index'})}>
              去选择运动
            </AppButton>
          }
        />
      </Screen>
    )
  }

  const {config, teams, gameHistory, matchOver, undoStack} = session
  const teamA = teams[0]
  const teamB = teams[1]
  const gameIndex = gameHistory.length
  const needed = gamesNeeded(config)
  const target = currentTarget(config, gameIndex)
  const decider = isDecidingGame(config, gameIndex)
  const serve = serveHint(config, session.template, teamA.score, teamB.score)
  const tpl = templateOf(session.template)
  const totalGames = config.bestOf === 0 ? config.raceTo : config.bestOf
  const currentRound = Math.max(1, Math.min(matchOver ? gameIndex : gameIndex + 1, totalGames))
  const rulesText = `${formatBestOf(config)}${target > 0 ? ` · 目标 ${target} 分` : ''}${decider ? ' · 决胜局' : ''}`

  const {a: resultA, b: resultB, winner: winnerIndex, unit: resultUnit} = matchResult(teams, gameHistory)
  const winnerTeam = winnerIndex == null ? null : teams[winnerIndex]
  const winnerPalette = winnerIndex == null ? null : PALETTE[winnerIndex === 0 ? 'a' : 'b']

  const landscapeStyle = landscape
    ? {
        width: '100vh',
        height: '100vw',
        transformOrigin: 'top left',
        transform: 'translateY(100vh) rotate(90deg)'
      }
    : undefined

  const dismissResetBar = () => {
    setResetBarVisible(false)
    if (resetTimer.current) clearTimeout(resetTimer.current)
  }

  return (
    <div className={landscape ? 'fixed inset-0 z-50' : 'contents'} style={landscapeStyle}>
      <Screen
        className={landscape ? 'h-full min-h-0' : undefined}
        safeTop={landscape ? 'status-bar' : true}
        footer={
          <div className="footbar">
            <div className="footbar__row">
              <AppButton
                variant="secondary"
                size="md"
                className="h-[48px] flex-1 rounded-[14px]"
                disabled={undoStack.length === 0}
                onClick={undo}>
                撤销
              </AppButton>
              <AppButton
                variant="ghost"
                size="md"
                className="h-[48px] flex-1 rounded-[14px]"
                onClick={handleReset}>
                重置
              </AppButton>
              <AppButton
                variant="primary"
                size="md"
                className="h-[48px] flex-1 rounded-[14px]"
                onClick={handleEnd}>
                结束
              </AppButton>
            </div>
          </div>
        }>
        {/* 顶部工具条：退出 32 / 模板名 14 + 规则 9 / 设置 32 */}
        <div className="flex shrink-0 items-center gap-[10px] pb-[12px] pt-[4px]">
          <Pressable className="icon-btn" hover="none" onClick={handleExit}>
            <Icon name="back" size={20} className="text-t2" />
          </Pressable>
          <div className="flex min-w-0 flex-1 flex-col gap-[4px]">
            <p className="ellipsis text-[14px] font-bold leading-[1.1] text-t1">{tpl.name}</p>
            <p className="num text-[9px] leading-none tracking-[1px] text-t4">{rulesText}</p>
          </div>
          <Pressable className="icon-btn" hover="none" onClick={() => setSettingsOpen(true)}>
            <Icon name="settings" size={20} className="text-t2" />
          </Pressable>
        </div>

        {/* 红队计分区 */}
        <TeamZone
          side="a"
          name={teamA.name}
          score={teamA.score}
          games={teamA.games}
          needed={needed}
          target={target}
          decider={decider}
          disabled={matchOver}
          compact={landscape}
          onTap={() => handleTap(0)}
          onMinus={() => subScore(0)}
          onPressStart={() => startRepeat(0)}
          onPressEnd={endRepeat}
        />

        {/* 中场条 44：第 N 局 / 发球提示 / 长按连加 */}
        <div className="flex h-[44px] shrink-0 items-center justify-between gap-[10px] px-[2px]">
          <p className="num text-[9px] leading-none tracking-[0.6px] text-t4">
            第 {currentRound} 局 · 共 {totalGames} 局
          </p>
          <p className="text-[10px] leading-none text-t2">{matchOver ? '比赛结束' : serve}</p>
          <p className="text-[9px] leading-none text-t5">长按连加</p>
        </div>

        {/* 蓝队计分区 */}
        <TeamZone
          side="b"
          name={teamB.name}
          score={teamB.score}
          games={teamB.games}
          needed={needed}
          target={target}
          decider={decider}
          disabled={matchOver}
          compact={landscape}
          onTap={() => handleTap(1)}
          onMinus={() => subScore(1)}
          onPressStart={() => startRepeat(1)}
          onPressEnd={endRepeat}
        />
      </Screen>

      {/* 重置撤回条：3s 内可确认已看到（语义与旧版一致） */}
      {resetBarVisible ? (
        <div className="an-fade fixed bottom-[96px] left-[20px] right-[20px] z-30 flex items-center justify-between gap-[10px] rounded-[14px] border border-line-strong bg-raised2 px-[14px] py-[11px]">
          <p className="text-[12px] text-t2">比分已重置</p>
          <Pressable
            className="flex h-[30px] items-center rounded-full bg-brand px-[12px]"
            hover="none"
            onClick={dismissResetBar}>
            <p className="text-[11px] font-bold leading-none text-brand-ink">知道了</p>
          </Pressable>
        </div>
      ) : null}

      {/* 设置：设计稿工具条只留一个入口，横屏 / 震动 / 换模板收进这里 */}
      <Sheet
        visible={settingsOpen}
        title="设置"
        subtitle="计分板显示与反馈"
        onClose={() => setSettingsOpen(false)}>
        <SwitchRow
          title="横屏显示"
          desc="把手机横过来，比分更大更好按"
          checked={landscape}
          onChange={setLandscape}
          className="rounded-[14px]"
        />
        <SwitchRow
          title="震动反馈"
          desc="每次加分轻震一下"
          checked={vibrateOn}
          onChange={setVibrateOn}
          className="rounded-[14px]"
        />
        <Pressable
          className="flex h-[52px] items-center justify-between rounded-[14px] border border-line bg-surface2 px-[14px]"
          hover="press"
          onClick={() => {
            setSettingsOpen(false)
            Taro.navigateTo({url: '/pages/scoreboard/select/index'})
          }}>
          <p className="text-[14px] font-bold text-t1">更换运动模板</p>
          <Icon name="chevron-right" size={16} className="text-t5" />
        </Pressable>
      </Sheet>

      {/* 比赛结束面板：保存战绩 / 再来一局 */}
      <Sheet
        visible={matchOver}
        title="比赛结束"
        subtitle={`${tpl.name} · ${formatBestOf(config)}`}
        maskClosable={false}
        showClose={false}
        footer={
          <>
            <AppButton variant="primary" disabled={saveState !== 'unsaved'} onClick={handleSave}>
              {saveState === 'pending' ? '已保存到本机 · 待同步' : saveState === 'synced' ? '已保存到战绩' : '保存到战绩'}
            </AppButton>
            <AppButton variant="secondary" onClick={handleRematch}>
              再来一局
            </AppButton>
          </>
        }>
        <div
          className={cx(
            'flex flex-col items-center gap-[10px] rounded-[16px] px-[16px] py-[18px]',
            winnerPalette ? winnerPalette.zone : 'bg-surface2'
          )}>
          <p className="sec__label">FINAL · 比赛结果</p>
          {winnerTeam && winnerPalette ? (
            <div className="flex items-center gap-[7px]">
              <div className={cx('h-[10px] w-[10px] rounded-full', winnerPalette.dot)} />
              <p className={cx('text-[17px] font-black leading-none', winnerPalette.score)}>
                {winnerTeam.name} 获胜
              </p>
            </div>
          ) : (
            <p className="text-[17px] font-black leading-none text-t1">平局 · 未分胜负</p>
          )}
          <p className="num text-stat-xl font-black leading-none text-t1">
            {resultA} : {resultB}
          </p>
          <p className="text-[10px] leading-none text-t4">
            {teamA.name} {resultA} {resultUnit} · {teamB.name} {resultB} {resultUnit}
          </p>
        </div>

        {gameHistory.length > 0 ? (
          <div className="flex flex-col">
            <SectionTitle label="GAMES · 逐局比分" aside={`${gameHistory.length} 局`} />
            <div className="mt-[6px]">
              {gameHistory.map((game, index) => (
                <div key={index} className="flow-row">
                  <p className="num text-[11px] text-t3">第 {index + 1} 局</p>
                  <p className="num text-[13px] font-bold text-t1">
                    {game.a} : {game.b}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : null}

        <Note tone="t5" className="text-center">
          保存后可在「计分历史」里回看这场比分
        </Note>
      </Sheet>
    </div>
  )
}
