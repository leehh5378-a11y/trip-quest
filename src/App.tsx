import { useEffect, useState } from 'react'
import Bag from './components/Bag'
import Book from './components/Book'
import Cover from './components/Cover'
import DraftFlow from './components/DraftFlow'
import Editor from './components/Editor'
import Recs from './components/Recs'
import Stage from './components/Stage'
import type { TripMeta } from './library'
import { useTrip } from './store'
import { useLibrary, type LibraryStore } from './useLibrary'
import { todayIndex } from './util'

type Screen =
  | { name: 'cover' }
  | { name: 'play' }
  | { name: 'edit'; focus?: string }
  | { name: 'recs'; day?: number; from: 'cover' | 'edit' }
  | { name: 'book'; from: 'cover' | 'play' }
  | { name: 'bag' }

/**
 * 앱 껍데기: 지금 여는 것이 초안이면 새 일정 만들기, 여행이면 그 여행 화면.
 * key 로 여행·초안마다 새로 만들어서 되돌리기·저장 대기·화면 상태가 섞이지 않게 한다.
 */
export default function App() {
  const lib = useLibrary()
  const a = lib.lib.active
  if (a?.kind === 'draft') {
    const d = lib.lib.drafts.find((x) => x.id === a.id)
    if (d) return <DraftFlow key={d.id} draft={d} lib={lib} />
  }
  const meta = lib.lib.trips.find((t) => t.id === a?.id) ?? lib.lib.trips[0]
  return <TripApp key={meta.id} meta={meta} lib={lib} />
}

function TripApp({ meta, lib }: { meta: TripMeta; lib: LibraryStore }) {
  const store = useTrip(meta)
  const { trip } = store
  const [screen, setScreen] = useState<Screen>({ name: 'cover' })
  const [day, setDay] = useState(-1)
  const [quest, setQuest] = useState(0)

  // 첫 진입: 오늘이 여행 중이면 그날, 그 날의 첫 미완료 퀘스트
  useEffect(() => {
    if (!trip || day >= 0) return
    const d = todayIndex(trip)
    setDay(d)
    const q = trip.days[d]?.places.findIndex((p) => !p.done) ?? 0
    setQuest(Math.max(0, q))
  }, [trip, day])

  // 일정이 바뀌어 범위를 벗어나면 맞춘다
  useEffect(() => {
    if (!trip) return
    if (day >= trip.days.length) setDay(Math.max(0, trip.days.length - 1))
    const n = trip.days[Math.max(0, day)]?.places.length ?? 0
    if (quest >= n) setQuest(Math.max(0, n - 1))
  }, [trip, day, quest])

  const { notice, clearNotice } = store
  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(clearNotice, 3000)
    return () => window.clearTimeout(t)
  }, [notice, clearNotice])

  useEffect(() => {
    if (trip?.title) document.title = `${trip.title} · 여행 퀘스트`
  }, [trip?.title])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [screen.name])

  if (!trip)
    return (
      <div className="loading screen">
        <div className="spinner" aria-hidden />
        <p>모험 지도 펼치는 중…</p>
      </div>
    )

  const d = Math.max(0, Math.min(day, trip.days.length - 1))

  return (
    <>
      {screen.name === 'cover' && (
        <Cover
          store={store}
          trip={trip}
          lib={lib}
          onPlay={() => setScreen({ name: 'play' })}
          onEdit={() => setScreen({ name: 'edit' })}
          onRecs={() => setScreen({ name: 'recs', from: 'cover' })}
          onBook={() => setScreen({ name: 'book', from: 'cover' })}
          onBag={() => setScreen({ name: 'bag' })}
        />
      )}
      {screen.name === 'play' && (
        <Stage
          store={store}
          trip={trip}
          day={d}
          quest={quest}
          setDay={setDay}
          setQuest={setQuest}
          onBack={() => setScreen({ name: 'cover' })}
          onEdit={(focus) => setScreen({ name: 'edit', focus })}
          onBook={() => setScreen({ name: 'book', from: 'play' })}
        />
      )}
      {screen.name === 'edit' && (
        <Editor
          store={store}
          trip={trip}
          focusId={screen.focus}
          onBack={() => setScreen(screen.focus ? { name: 'play' } : { name: 'cover' })}
          onRecs={(day) => setScreen({ name: 'recs', day, from: 'edit' })}
          onDisconnect={() => lib.disconnect(meta.id)}
        />
      )}
      {screen.name === 'recs' && (
        <Recs
          store={store}
          trip={trip}
          initialDay={screen.day}
          onBack={() => setScreen(screen.from === 'edit' ? { name: 'edit' } : { name: 'cover' })}
          onApplied={() => {
            setDay(0)
            setQuest(0)
            setScreen({ name: 'play' })
          }}
        />
      )}
      {screen.name === 'bag' && <Bag store={store} trip={trip} onBack={() => setScreen({ name: 'cover' })} />}
      {screen.name === 'book' && (
        <Book
          store={store}
          trip={trip}
          onBack={() => setScreen(screen.from === 'play' ? { name: 'play' } : { name: 'cover' })}
          onOpen={(d, q) => {
            setDay(d)
            setQuest(q)
            setScreen({ name: 'play' })
          }}
        />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  )
}
