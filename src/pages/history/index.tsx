// @title 历史房间
import {useCallback, useEffect, useRef, useState} from 'react'
import Taro, {useDidShow} from '@tarojs/taro'

import {useAuth} from '@/contexts/AuthContext'
import {getHistoryRooms, type HistoryRoom} from '@/db/api'
import {errorMessage} from '@/client/bangji'
import {cx} from '@/utils/cx'
import {formatRoomCode, formatScore, scoreTone} from '@/utils/format'

import {Screen} from '@/components/layout/Screen'
import {AppButton} from '@/components/ui/AppButton'
import {Card} from '@/components/ui/Card'
import {EmptyState} from '@/components/ui/EmptyState'
import {Pill} from '@/components/ui/Labels'
import {Loading} from '@/components/ui/Loading'
import {PageHeader} from '@/components/ui/PageHeader'
import type {NumTone} from '@/components/ui/Typography'

/** 净额语义色（03-pages §0.3：正=红涨、负=绿跌、零=灰） */
const TONE_TEXT: Record<NumTone, string> = {
  plain: 'text-t1',
  gold: 'text-gold',
  pos: 'text-win',
  neg: 'text-loss',
  zero: 'text-zero',
  brand: 'text-brand'
}

type RoomFilter = 'all' | 'zjh' | 'billiards8' | 'cardbook'

const FILTERS: Array<{value: RoomFilter; label: string}> = [
  {value: 'all', label: '全部'},
  {value: 'zjh', label: '炸金花'},
  {value: 'billiards8', label: '台球'},
  {value: 'cardbook', label: '记账'}
]

export default function History() {
  const {user, loading: authLoading} = useAuth()
  const userId = user?.id
  const [items, setItems] = useState<HistoryRoom[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [moreBusy, setMoreBusy] = useState(false)
  const sequence = useRef(0)
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<RoomFilter>('all')

  const load = useCallback(async () => {
    if (authLoading) return
    if (!userId) {
      setLoading(false)
      return
    }
    const requestNo = ++sequence.current
    setLoading(true)
    try {
      const result = await getHistoryRooms(filter === 'all' ? undefined : filter)
      if (requestNo !== sequence.current) return
      setItems(result.items)
      setTotal(result.total)
      setPage(1)
    } catch (error) {
      if (requestNo !== sequence.current) return
      setItems([])
      setTotal(0)
      Taro.showToast({title: errorMessage(error), icon: 'none'})
    } finally {
      if (requestNo === sequence.current) setLoading(false)
    }
  }, [userId, filter, authLoading])

  const loadMore = useCallback(async () => {
    if (moreBusy) return
    const requestNo = sequence.current
    setMoreBusy(true)
    try {
      const result = await getHistoryRooms(filter === 'all' ? undefined : filter, page + 1)
      if (requestNo !== sequence.current) return
      setItems((previous) => [...previous, ...result.items.filter((item) => !previous.some((row) => row.id === item.id))])
      setTotal(result.total)
      setPage(result.page)
    } catch (error) {
      if (requestNo === sequence.current) Taro.showToast({title: errorMessage(error), icon: 'none'})
    } finally {
      setMoreBusy(false)
    }
  }, [filter, page, moreBusy])

  useEffect(() => {void load()}, [load])
  useDidShow(() => {void load()})

  if (loading) {
    return (
      <Screen>
        <PageHeader title="历史房间" titleClassName="text-h1" onBack={() => Taro.navigateBack()} />
        <Loading tip="正在读取历史房间" />
      </Screen>
    )
  }

  return (
    <Screen>
      <PageHeader
        title="历史房间"
        titleClassName="text-h1"
        meta={`共 ${total} 个房间`}
        onBack={() => Taro.navigateBack()}
      />

      {/* S24：空态时仍保留页头返回，不做成死页面 */}
      {items.length === 0 ? (
        <EmptyState
          variant="centered"
          icon="empty-history"
          title="还没有房间记录"
          desc="创建一个房间或用房间码加入后，这里会保留每一局的完整回放"
          action={
            <AppButton variant="primary" onClick={() => Taro.navigateTo({url: '/pages/room-create/index'})}>
              去创建第一个房间
            </AppButton>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap gap-[8px] pb-[14px]">
            {FILTERS.map((option) => (
              <Pill
                key={option.value}
                active={filter === option.value}
                onClick={() => setFilter(option.value)}>
                {option.label}
              </Pill>
            ))}
          </div>

          <div className="flex flex-col gap-[10px]">
            {items.map((room) => {
              const unit = room.gameType === 'cardbook' ? '笔' : '局'
              const status = room.leftAt ? '离房回放' : room.status === 'archived' ? '已归档' : '进行中'
              return (
                <Card
                  key={room.id}
                  className="flex items-center gap-[12px] p-[14px]"
                  onClick={() => Taro.navigateTo({url: `/pages/history-detail/index?id=${room.id}`})}>
                  <div className="flex min-w-0 flex-1 flex-col gap-[5px]">
                    <p className="ellipsis text-[14px] font-bold leading-[1.2] text-t1">{room.name}</p>
                    <p className="num text-[10px] leading-[1.3] text-t4">
                      NO. {formatRoomCode(room.roomCode)} · {status}
                      {room.playedCount === null ? '' : ` · ${room.playedCount} ${unit}`}
                    </p>
                  </div>
                  {room.myScore === null ? null : (
                    <div className="flex shrink-0 flex-col items-end gap-[3px]">
                      <p className={cx('num text-[18px] font-black leading-none', TONE_TEXT[scoreTone(room.myScore)])}>
                        {formatScore(room.myScore)}
                      </p>
                      <p className="text-[9px] leading-none text-t5">我的净额</p>
                    </div>
                  )}
                </Card>
              )
            })}
          </div>

          {items.length < total ? (
            <AppButton variant="secondary" loading={moreBusy} onClick={loadMore}>加载更多</AppButton>
          ) : null}
          {items.length === 0 ? (
            <p className="py-[28px] text-center text-[11px] text-t5">这个玩法还没有记录，换个筛选看看</p>
          ) : null}

          <div className="spacer" />
          <p className="pb-[21px] pt-[12px] text-center text-[10px] leading-[1.5] text-t5">
            共 {items.length} 个房间 · 点按查看回放
          </p>
        </>
      )}
    </Screen>
  )
}
