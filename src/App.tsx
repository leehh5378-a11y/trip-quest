import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Bag, { type BagTab } from './components/Bag'
import Book from './components/Book'
import Cover from './components/Cover'
import DraftFlow from './components/DraftFlow'
import Editor from './components/Editor'
import EntryGuide from './components/EntryGuide'
import Recs from './components/Recs'
import Stage from './components/Stage'
import TabBar, { type TabId } from './components/TabBar'
import Welcome from './components/Welcome'
import { SAMPLE_META, type TripMeta } from './library'
import { latestDraft } from './libText'
import { useBackLayer } from './nav'
import { useTrip } from './store'
import { useLibrary, type LibraryStore } from './useLibrary'
import { firstOpen, todayIndex } from './util'

const TAB_KEY = 'tq.tab'
const readTab = (): TabId => {
  const t = sessionStorage.getItem(TAB_KEY)
  return t === 'plan' || t === 'book' || t === 'bag' ? t : 'trip'
}

/**
 * 앱 껍데기: 하단 탭 네 개(여행·일정·도장책·가방)를 한 번만 그린다.
 * 지금 여는 것이 초안이면 여행 탭은 새 일정 만들기, 나머지 탭은 진입 안내.
 * 여행·초안마다 key 로 새로 만들어서 되돌리기·저장 대기·화면 상태가 다른 여행과 섞이지 않게 한다.
 */
export default function App() {
  const lib = useLibrary()
  const [tab, setTabState] = useState<TabId>(readTab)
  const setTab = useCallback((t: TabId) => {
    sessionStorage.setItem(TAB_KEY, t)
    setTabState(t)
  }, [])

  const a = lib.lib.active
  const draft = a?.kind === 'draft' ? lib.lib.drafts.find((x) => x.id === a.id) : undefined
  // 지금 여는 여행: 확정 여행 또는 예시. 둘 다 아니면 홈(첫 방문·초안만)
  const meta = a?.kind === 'sample' ? SAMPLE_META : a?.kind === 'trip' ? lib.lib.trips.find((t) => t.id === a.id) : undefined

  // 초안을 새로 열면 여행 탭으로
  useEffect(() => {
    if (draft) setTab('trip')
  }, [draft?.id, setTab]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      {draft ? (
        <ScrollKeeper key={`${draft.id}:${tab}`} id={`${draft.id}:${tab}`}>
          {tab === 'trip' ? <DraftFlow key={draft.id} draft={draft} lib={lib} /> : <EntryGuide tab={tab} lib={lib} draft={draft} onTrip={() => setTab('trip')} />}
        </ScrollKeeper>
      ) : meta ? (
        <TripApp key={meta.id} meta={meta} lib={lib} tab={tab} setTab={setTab} />
      ) : (
        <ScrollKeeper key={`home:${tab}`} id={`home:${tab}`}>
          {tab === 'trip' ? <Welcome lib={lib} /> : <EntryGuide tab={tab} lib={lib} draft={latestDraft(lib.drafts)} onTrip={(d) => d && lib.open({ kind: 'draft', id: d.id })} />}
        </ScrollKeeper>
      )}
      <TabBar tab={tab} onTab={setTab} />
    </>
  )
}

/**
 * 탭·화면마다 스크롤 위치를 기억했다가 돌아오면 그 자리로.
 * 스크롤 이벤트는 백그라운드·절전 상태에서 늦거나 빠질 수 있어서,
 * 화면을 바꾸는 누름(클릭·뒤로가기) 직전에도 지금 위치를 한 번 더 적어 둔다.
 */
const scrolls = new Map<string, number>()
function ScrollKeeper({ id, children }: { id: string; children: React.ReactNode }) {
  const idRef = useRef(id)
  useLayoutEffect(() => {
    idRef.current = id
    window.scrollTo(0, scrolls.get(id) ?? 0)
    const save = () => scrolls.set(idRef.current, window.scrollY)
    window.addEventListener('scroll', save, { passive: true })
    document.addEventListener('click', save, true)
    window.addEventListener('pagehide', save)
    window.addEventListener('popstate', save)
    return () => {
      window.removeEventListener('scroll', save)
      document.removeEventListener('click', save, true)
      window.removeEventListener('pagehide', save)
      window.removeEventListener('popstate', save)
    }
  }, [id])
  return <>{children}</>
}

type PlanScreen = { name: 'play' } | { name: 'edit'; focus?: string; from: TabId } | { name: 'recs'; day?: number; from: TabId | 'edit' }

function TripApp({ meta, lib, tab, setTab }: { meta: TripMeta; lib: LibraryStore; tab: TabId; setTab: (t: TabId) => void }) {
  const store = useTrip(meta)
  const { trip } = store
  // 탭마다 보던 화면을 따로 기억한다(탭을 오가도 유지)
  const [plan, setPlan] = useState<PlanScreen>({ name: 'play' })
  const [bagTab, setBagTab] = useState<BagTab>('money')
  // 사용자가 고른 날짜·장소는 이 탭(세션) 동안 기억한다(새로고침해도 그 자리)
  const posKey = `tq.pos.${meta.id}`
  const saved = (() => {
    try {
      return JSON.parse(sessionStorage.getItem(posKey) || 'null') as { day: number; quest: number } | null
    } catch {
      return null
    }
  })()
  const [day, setDay] = useState(saved?.day ?? -1)
  const [quest, setQuest] = useState(saved?.quest ?? 0)
  useEffect(() => {
    if (day >= 0) sessionStorage.setItem(posKey, JSON.stringify({ day, quest }))
  }, [posKey, day, quest])

  // 첫 진입: 오늘이 여행 중이면 그날의 첫 미완료 장소, 여행 전이면 첫날, 끝났으면 마지막 날
  useEffect(() => {
    if (!trip || day >= 0) return
    const d = todayIndex(trip)
    setDay(d)
    setQuest(firstOpen(trip.days[d]?.places ?? []))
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

  // 일정 탭의 하위 화면(편집·추천)은 뒤로가기로 닫힌다. 다른 탭에서 열었으면 그 탭으로 돌아간다
  const closePlan = useCallback(() => {
    if (plan.name === 'recs' && plan.from === 'edit') return setPlan({ name: 'edit', from: 'plan' })
    if (plan.name !== 'play' && plan.from !== 'plan' && plan.from !== 'edit') setTab(plan.from)
    setPlan({ name: 'play' })
  }, [plan, setTab])
  useBackLayer(tab === 'plan' && plan.name !== 'play', closePlan)

  if (!trip)
    return (
      <div className="loading screen">
        <div className="spinner" aria-hidden />
        <p>일정 펼치는 중…</p>
      </div>
    )

  const d = Math.max(0, Math.min(day, trip.days.length - 1))
  const openPlan = (s: PlanScreen) => {
    setPlan(s)
    setTab('plan')
  }

  return (
    <ScrollKeeper id={`${meta.id}:${tab}:${tab === 'plan' ? plan.name : tab === 'bag' ? bagTab : ''}`}>
      {tab === 'trip' && (
        <Cover
          store={store}
          trip={trip}
          lib={lib}
          onPlay={() => openPlan({ name: 'play' })}
          onOpenPlace={(d, q) => {
            setDay(d)
            setQuest(q)
            openPlan({ name: 'play' })
          }}
        />
      )}
      {tab === 'plan' && plan.name === 'play' && (
        <Stage
          store={store}
          trip={trip}
          day={d}
          quest={quest}
          setDay={setDay}
          setQuest={setQuest}
          onEdit={(focus) => setPlan({ name: 'edit', focus, from: 'plan' })}
          onBook={() => setTab('book')}
        />
      )}
      {tab === 'plan' && plan.name === 'edit' && (
        <Editor
          store={store}
          trip={trip}
          focusId={plan.focus}
          onBack={closePlan}
          onRecs={(day) => setPlan({ name: 'recs', day, from: 'edit' })}
          onDisconnect={() => lib.disconnect(meta.id)}
        />
      )}
      {tab === 'plan' && plan.name === 'recs' && (
        <Recs
          store={store}
          trip={trip}
          initialDay={plan.day}
          onBack={closePlan}
          onApplied={() => {
            setDay(0)
            setQuest(0)
            setPlan({ name: 'play' })
          }}
        />
      )}
      {tab === 'book' && (
        <Book
          store={store}
          trip={trip}
          onOpen={(d, q) => {
            setDay(d)
            setQuest(q)
            openPlan({ name: 'play' })
          }}
        />
      )}
      {tab === 'bag' && <Bag store={store} trip={trip} tab={bagTab} onTab={setBagTab} />}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </ScrollKeeper>
  )
}
