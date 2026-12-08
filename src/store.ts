import { readUndo, writeUndo } from './undoStore'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { localBackend, sheetBackend, type Backend } from './api'
import type { TripMeta } from './library'
import { normalizeTrip } from './normalize'
import { sampleTrip } from './sample'
import type { Day, Place, Stamp, Trip } from './types'

export type SaveState = 'loading' | 'saved' | 'saving' | 'pending' | 'offline' | 'error'

const SAVE_DELAY = 1200
const POLL_MS = 30_000
const UNDO_MAX = 50

interface Cache {
  trip: Trip
  base: Trip // 마지막으로 서버와 맞춘 상태 (합치기 기준)
  version: number
  dirty: boolean
}
function readCache(key: string): Cache | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as Cache) : null
  } catch {
    return null
  }
}
function writeCache(key: string, c: Cache) {
  try {
    localStorage.setItem(key, JSON.stringify(c))
  } catch {
    /* 공간 부족: 메모리에는 남아 있음 */
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/**
 * 세 갈래 합치기: base(공통 조상)에서 내가 바꾼 것은 내 것을, 아니면 상대 것을 쓴다.
 * 장소 단위로 합치므로 둘이 서로 다른 장소를 고치면 둘 다 살아남는다.
 */
/** id 목록 세 갈래 합치기: 내가 고친 항목은 내 것, 상대가 새로 넣은 건 더하고, 상대가 지운 건(내가 안 고쳤으면) 뺀다. */
export function mergeList<T extends { id: string }>(base: T[] = [], ours: T[] = [], theirs: T[] = []): T[] {
  const B = new Map(base.map((x) => [x.id, x]))
  const O = new Map(ours.map((x) => [x.id, x]))
  const T = new Map(theirs.map((x) => [x.id, x]))
  const out: T[] = []
  for (const o of ours) {
    const b = B.get(o.id)
    const t = T.get(o.id)
    const mine = !b || !same(o, b)
    if (!t && b && !mine) continue // 상대가 지움
    out.push(mine ? o : (t ?? o))
  }
  for (const t of theirs) if (!O.has(t.id) && !B.has(t.id)) out.push(t)
  return out
}

function mergeStamps(base: Stamp[] = [], ours: Stamp[] = [], theirs: Stamp[] = []): Stamp[] | undefined {
  const key = (l: Stamp[]) => l.map((x) => ({ ...x, id: x.placeId }))
  const out = mergeList(key(base), key(ours), key(theirs)).map(({ id: _id, ...x }) => x as Stamp)
  return out.length || ours.length || theirs.length ? out : undefined
}

export function mergeTrips(base: Trip, ours: Trip, theirs: Trip): Trip {
  const pick = <K extends keyof Trip>(k: K) => (same(ours[k], base[k]) ? theirs[k] : ours[k])
  const shape = (t: Trip) => t.days.map((d) => [d.date, d.title, d.places.map((p) => p.id)])
  const index = (t: Trip) => {
    const m = new Map<string, Place>()
    t.days.forEach((d) => d.places.forEach((p) => m.set(p.id, p)))
    return m
  }
  const B = index(base)
  const O = index(ours)
  const T = index(theirs)

  const useOurShape = !same(shape(ours), shape(base))
  const skeleton: Day[] = (useOurShape ? ours : theirs).days.map((d) => ({ ...d, places: [...d.places] }))

  if (useOurShape) {
    // 상대가 새로 넣은 장소는 같은 날에 붙이고, 상대가 지운 장소(내가 안 건드린)는 뺀다
    theirs.days.forEach((d, i) =>
      d.places.forEach((p) => {
        if (!B.has(p.id) && !O.has(p.id)) (skeleton[i] ?? skeleton[skeleton.length - 1])?.places.push(p)
      }),
    )
    for (const d of skeleton) {
      d.places = d.places.filter((p) => T.has(p.id) || !B.has(p.id) || !same(O.get(p.id), B.get(p.id)))
    }
  }

  const days = skeleton.map((d) => ({
    ...d,
    places: d.places.map((p) => {
      const o = O.get(p.id)
      const t = T.get(p.id)
      const b = B.get(p.id)
      if (o && (!b || !same(o, b))) return o
      return t ?? o ?? p
    }),
  }))

  return {
    id: ours.id ?? theirs.id,
    regionId: pick('regionId'),
    expenses: mergeList(base.expenses, ours.expenses, theirs.expenses),
    checklist: mergeList(base.checklist, ours.checklist, theirs.checklist),
    vouchers: mergeList(base.vouchers, ours.vouchers, theirs.vouchers),
    // 도장 기록은 방문 항목(placeId)마다 하나. 양쪽에서 찍은 도장은 둘 다 남는다
    stamps: mergeStamps(base.stamps, ours.stamps, theirs.stamps),
    rate: pick('rate'),
    budget: pick('budget'),
    title: pick('title'),
    tagline: pick('tagline'),
    travelers: pick('travelers'),
    region: pick('region'),
    isSample: pick('isSample'),
    routeIsExample: pick('routeIsExample'),
    cover: pick('cover'),
    days,
  }
}

/**
 * 여행 하나의 저장·동기화. 여행을 바꾸면 이 훅을 쓰는 컴포넌트를 key 로 새로 만든다.
 * 그래서 되돌리기 기록·저장 대기·버전 확인이 여행마다 따로이고,
 * 이전 여행의 늦은 응답은 이전 여행의 캐시에만 쓰인다.
 */
export function useTrip(meta: TripMeta) {
  const deployId = meta.kind === 'shared' ? (meta.deployId ?? null) : null
  const cacheKey = meta.cacheKey
  const backend: Backend = useMemo(
    () => (meta.kind === 'shared' && meta.deployId ? sheetBackend(meta.deployId) : localBackend(meta.storeKey)),
    [meta.kind, meta.deployId, meta.storeKey],
  )
  // 공유 여행: 서버가 일차 ID 를 저장하지 않으므로 순서대로 매긴다. 여행 ID 는 목록의 ID.
  const positional = meta.kind === 'shared'
  const norm = useCallback(
    (t: Trip): Trip => {
      const n = normalizeTrip(t, { positional })
      return n.id === meta.id ? n : { ...n, id: meta.id }
    },
    [positional, meta.id],
  )

  const [trip, setTripState] = useState<Trip | null>(null)
  const [state, setState] = useState<SaveState>('loading')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [undoCount, setUndoCount] = useState(0)

  const clearNotice = useCallback(() => setNotice(''), [])
  const ref = useRef<Cache | null>(null)
  const undo = useRef<Trip[]>([])
  /** 되돌리기 기록이 맞춰진 시트 버전(다른 사람이 고쳐 버전이 바뀌면 기록을 버린다) */
  const undoV = useRef<number | undefined>(undefined)
  const keepUndo = useCallback(() => writeUndo(cacheKey, undo.current, undoV.current), [cacheKey])
  const dropUndo = useCallback(() => {
    if (!undo.current.length) return
    undo.current = []
    setUndoCount(0)
    writeUndo(cacheKey, [])
  }, [cacheKey])
  const timer = useRef<number | undefined>(undefined)
  const busy = useRef(false)

  const commit = useCallback(
    (c0: Cache) => {
      const c = { ...c0, trip: norm(c0.trip), base: norm(c0.base) }
      ref.current = c
      writeCache(cacheKey, c)
      setTripState(c.trip)
    },
    [cacheKey, norm],
  )

  // ── 저장 ──
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current)
    const c = ref.current
    if (!c || !c.dirty || busy.current) return
    if (!navigator.onLine && backend.kind === 'sheet') {
      setState('offline')
      return
    }
    busy.current = true
    setState('saving')
    try {
      let cur = c
      for (let tries = 0; tries < 3; tries++) {
        const sending = cur.trip
        const r = await backend.save(sending, cur.version)
        if (r.ok) {
          const latest = ref.current!
          const stillDirty = !same(latest.trip, sending)
          commit({ trip: latest.trip, base: sending, version: r.version, dirty: stillDirty })
          undoV.current = r.version
          keepUndo()
          setState(stillDirty ? 'pending' : 'saved')
          setError('')
          if (stillDirty) timer.current = window.setTimeout(() => void flush(), 300)
          return
        }
        // 충돌: 다른 사람이 먼저 저장함 → 합쳐서 다시
        const theirs = r.trip ? norm(r.trip) : cur.base
        const merged = mergeTrips(cur.base, ref.current!.trip, theirs)
        cur = { trip: merged, base: theirs, version: r.version, dirty: true }
        commit(cur)
        dropUndo()
        setNotice('다른 사람이 고친 내용과 합쳤어요.')
      }
      throw new Error('저장이 계속 겹쳐요. 잠시 뒤 다시 시도해 주세요.')
    } catch (e) {
      setState(navigator.onLine ? 'error' : 'offline')
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      busy.current = false
    }
  }, [backend, commit, norm, keepUndo, dropUndo])

  const schedule = useCallback(() => {
    window.clearTimeout(timer.current)
    setState('pending')
    timer.current = window.setTimeout(() => void flush(), SAVE_DELAY)
  }, [flush])

  /** 일정 고치기. 고친 뒤 잠깐 기다렸다가 자동 저장. */
  const update = useCallback(
    (fn: (t: Trip) => Trip, opts: { undoable?: boolean } = {}) => {
      const c = ref.current
      if (!c) return
      const next = norm(fn(c.trip))
      if (same(next, c.trip)) return
      if (opts.undoable !== false) {
        undo.current.push(c.trip)
        if (undo.current.length > UNDO_MAX) undo.current.shift()
        setUndoCount(undo.current.length)
        undoV.current = c.version
        keepUndo()
      }
      commit({ ...c, trip: next, dirty: true })
      schedule()
    },
    [commit, schedule, norm, keepUndo],
  )

  const undoLast = useCallback(() => {
    const prev = undo.current.pop()
    setUndoCount(undo.current.length)
    keepUndo()
    if (prev && ref.current) {
      commit({ ...ref.current, trip: prev, dirty: true })
      schedule()
    }
  }, [commit, schedule, keepUndo])

  // ── 처음 불러오기 ──
  const pull = useCallback(
    async (quiet = false) => {
      try {
        const r = await backend.load()
        const c = ref.current
        if (c?.dirty) {
          // 저장 안 된 내 변경이 있으면 합친다
          if (r.trip) {
            const theirs = norm(r.trip)
            if (r.version !== c.version) dropUndo()
            commit({ ...c, trip: mergeTrips(c.base, c.trip, theirs), base: theirs, version: r.version })
          }
          void flush()
        } else {
          const t = r.trip ?? sampleTrip()
          if (r.version !== undoV.current) dropUndo()
          commit({ trip: t, base: r.trip ?? t, version: r.version, dirty: false })
          setState('saved')
        }
        setError('')
      } catch (e) {
        if (!ref.current) {
          // 연결 실패 + 캐시 없음 → 예시 일정으로 시작
          const t = sampleTrip()
          commit({ trip: t, base: t, version: 0, dirty: false })
        }
        if (!quiet) {
          setState(navigator.onLine ? 'error' : 'offline')
          setError(e instanceof Error ? e.message : String(e))
        }
      }
    },
    [backend, commit, flush, norm, dropUndo],
  )

  useEffect(() => {
    const cached = readCache(cacheKey)
    if (cached) {
      // 구형 캐시도 여기서 새 형식으로 맞춘다(저장 대기 중인 변경은 그대로 남는다)
      const c = { ...cached, trip: norm(cached.trip), base: norm(cached.base) }
      ref.current = c
      // 지난번에 남긴 되돌리기 기록(같은 버전에서 남긴 것만)
      const kept = readUndo<Trip>(cacheKey)
      if (kept.list.length && kept.v === c.version) {
        undo.current = kept.list
        undoV.current = kept.v
        setUndoCount(kept.list.length)
      }
      setTripState(c.trip)
      setState(c.dirty ? 'pending' : 'saved')
    }
    void pull()
  }, [cacheKey, pull, norm])

  // ── 다른 사람 변경 확인 (화면이 보일 때만) ──
  useEffect(() => {
    if (backend.kind !== 'sheet') return
    const tick = async () => {
      if (document.hidden || !navigator.onLine || busy.current) return
      const c = ref.current
      if (!c || c.dirty) return
      try {
        const v = await backend.version()
        if (v !== ref.current?.version) await pull(true)
      } catch {
        /* 다음에 다시 */
      }
    }
    const id = window.setInterval(() => void tick(), POLL_MS)
    const onVis = () => !document.hidden && void tick()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [backend, pull])

  // ── 온라인 복귀 시 저장, 닫기 전 경고 ──
  useEffect(() => {
    const onOnline = () => void flush()
    const onOffline = () => setState('offline')
    const onLeave = (e: BeforeUnloadEvent) => {
      if (ref.current?.dirty && backend.kind === 'sheet') e.preventDefault()
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    window.addEventListener('beforeunload', onLeave)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('beforeunload', onLeave)
    }
  }, [backend, flush])

  return {
    trip,
    state,
    error,
    notice,
    clearNotice,
    backend,
    deployId,
    meta,
    update,
    undo: undoLast,
    canUndo: undoCount > 0,
    retry: () => void flush(),
    replace: (t: Trip) => update(() => t),
  }
}

export type TripStore = ReturnType<typeof useTrip>
