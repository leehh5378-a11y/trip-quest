import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { extReady, popular } from '../ext'
import { CATS, type Cat } from './cats'
import { fromExt, type Cand } from './engine'

/**
 * 구글 장소 + 네이버 블로그 수를 '지금 고르는 분류'만 그때그때 불러온다(Apps Script 중계, 서버 6시간 캐시).
 * - 세부 분류(라멘·수족관…)를 고르면 그 검색어로 따로 한 번 더 찾는다(분류마다 20곳).
 * - 'loadMore' 로 지금 보는 검색의 다음 쪽(서버가 more 를 줄 때만, 최대 60곳)을 이어 받는다.
 * - 앱에는 저장하지 않고, 이 화면이 열려 있는 동안만 메모리에 둔다. 늦게 온 응답은 자기 검색 칸에만 들어간다.
 * - 연결 전·한도 초과·오류·오프라인이어도 우리 자료 추천과 직접 추가는 그대로 쓸 수 있다(호출하는 쪽에서 합침).
 */
export type ExtState =
  | { kind: 'off'; msg: string }
  | { kind: 'loading' }
  | {
      kind: 'ok'
      items: Cand[]
      naver: boolean
      mock: boolean
      /** 지금 보는 검색(세부 분류 또는 분류)에 다음 쪽이 있음 */
      more: boolean
      /** 세부 분류 검색이나 다음 쪽을 받는 중 */
      busy: boolean
      /** 세부 분류 검색·다음 쪽 실패 문구(분류 기본 목록은 그대로 보임) */
      err: string
      loadMore: () => void
    }
  | { kind: 'error'; msg: string }

type Entry = { items: Cand[]; naver: boolean; mock: boolean; page: number; more: boolean }
/** 키: 도시|분류|세부 분류(분류 기본 검색은 빈칸) */
const mem = new Map<string, Entry>()
const pending = new Set<string>()
const failed = new Map<string, { msg: string; at: number }>()
const RETRY_MS = 30_000

export function useExtCands(cityId: string, cityKo: string, cat: Cat, sub = ''): ExtState {
  const catDef = CATS.find((c) => c.id === cat)
  const subDef = catDef?.subs.find((s) => s.id === sub)
  const baseKey = `${cityId}|${cat}|`
  const subKey = subDef ? baseKey + subDef.id : ''
  const activeKey = subKey || baseKey
  const ready = extReady()
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  const [tick, setTick] = useState(0)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const load = useCallback(
    (key: string, query: string, page: number, forceSub: string) => {
      const pk = key + '#' + page
      if (pending.has(pk)) return
      pending.add(pk)
      failed.delete(key)
      popular(cityKo, query, page)
        .then(
          (r) => {
            let items = r.items.map((x) => fromExt(x, cityId)).filter((x): x is Cand => !!x)
            // 세부 분류로 찾은 곳은 같은 큰 분류면 그 세부 분류에 넣는다(구글 종류만으로는 못 가를 때가 많음)
            if (forceSub) items = items.map((c) => (c.cat === cat ? { ...c, sub: forceSub } : c))
            const prev = page > 1 ? mem.get(key) : undefined
            const seen = new Set(prev?.items.map((c) => c.id))
            mem.set(key, {
              items: [...(prev?.items ?? []), ...items.filter((c) => !seen.has(c.id))],
              naver: r.naver || !!prev?.naver,
              mock: r.items.some((x) => x.mock) || !!prev?.mock,
              page,
              more: !!r.more,
            })
          },
          (e: Error) => failed.set(key, { msg: e.message || '불러오지 못했어요.', at: Date.now() }),
        )
        .finally(() => {
          pending.delete(pk)
          if (alive.current) setTick((t) => t + 1)
        })
    },
    [cityKo, cityId, cat],
  )

  useEffect(() => {
    if (!ready || offline || !cityKo) return
    const fresh = (k: string) => !mem.has(k) && !(Date.now() - (failed.get(k)?.at ?? 0) < RETRY_MS)
    if (fresh(baseKey)) load(baseKey, catDef?.query ?? '', 1, '')
    if (subKey && subDef && fresh(subKey)) load(subKey, subDef.q, 1, subDef.id)
  }, [baseKey, subKey, ready, offline, cityKo, load, catDef, subDef])

  return useMemo<ExtState>(() => {
    void tick
    if (!ready) return { kind: 'off', msg: '구글 시트에 연결하면 구글 장소·블로그 정보도 함께 보여요.' }
    if (offline) return { kind: 'off', msg: '오프라인이라 우리 추천만 보여요.' }
    const base = mem.get(baseKey)
    if (!base) {
      const f = failed.get(baseKey)
      return f && !pending.has(baseKey + '#1') ? { kind: 'error', msg: f.msg } : { kind: 'loading' }
    }
    // 지금 보는 검색을 앞에, 이 분류에서 이미 받은 다른 세부 분류 결과도 함께(같은 곳은 한 번만)
    const active = mem.get(activeKey)
    const entries = [active, base, ...[...mem.entries()].filter(([k]) => k.startsWith(baseKey) && k !== activeKey && k !== baseKey).map(([, v]) => v)]
    const seen = new Set<string>()
    const items: Cand[] = []
    for (const e of entries)
      for (const c of e?.items ?? []) {
        if (seen.has(c.id)) continue
        seen.add(c.id)
        items.push(c)
      }
    // 세부 분류 첫 검색은 effect 에서 시작되므로, 아직 결과·실패가 없으면 찾는 중으로 본다
    const busy = [...pending].some((k) => k.startsWith(activeKey + '#')) || (!active && !failed.has(activeKey))
    const loadMore = () => {
      const a = mem.get(activeKey)
      if (a?.more) load(activeKey, subDef ? subDef.q : (catDef?.query ?? ''), a.page + 1, subDef?.id ?? '')
      setTick((t) => t + 1)
    }
    return {
      kind: 'ok',
      items,
      naver: entries.some((e) => e?.naver),
      mock: entries.some((e) => e?.mock),
      more: !!active?.more,
      busy,
      err: failed.get(activeKey)?.msg ?? '',
      loadMore,
    }
  }, [tick, ready, offline, baseKey, activeKey, load, catDef, subDef])
}

/** 이 도시에서 지금까지 불러온 구글 후보 전부(분류 상관없이, 이 화면이 열려 있는 동안만) */
export function loadedExt(cityId: string): Cand[] {
  return [...mem.entries()].filter(([k]) => k.startsWith(cityId + '|')).flatMap(([, v]) => v.items)
}

/** 이름 검색으로 받은 구글 후보도 '불러온 후보'에 넣어 둔다(담은 목록·다시 추천에서 이름·위치를 찾을 수 있게) */
export function rememberExt(cityId: string, q: string, items: Cand[]) {
  if (items.length) mem.set(`${cityId}|search:${q}`, { items, naver: false, mock: items.some((x) => x.google?.mock), page: 1, more: false })
}
