import { useEffect, useMemo, useRef, useState } from 'react'
import { extReady, popular } from '../ext'
import { CATS, type Cat } from './cats'
import { fromExt, latestGate, type Cand } from './engine'

/**
 * 구글 장소 + 네이버 블로그 수를 '지금 고르는 분류'만 그때그때 불러온다(Apps Script 중계, 서버 6시간 캐시).
 * - 앱에는 저장하지 않고, 이 화면이 열려 있는 동안만 메모리에 둔다.
 * - 도시·분류를 바꾸면 이전 요청의 늦은 응답은 버린다.
 * - 연결 전·한도 초과·오류·오프라인이어도 우리 자료 추천과 직접 추가는 그대로 쓸 수 있다(호출하는 쪽에서 합침).
 */
export type ExtState =
  | { kind: 'off'; msg: string }
  | { kind: 'loading' }
  | { kind: 'ok'; items: Cand[]; naver: boolean; mock: boolean }
  | { kind: 'error'; msg: string }

const mem = new Map<string, { items: Cand[]; naver: boolean; mock: boolean }>()

export function useExtCands(cityId: string, cityKo: string, cat: Cat): ExtState {
  const gate = useRef(latestGate())
  const key = `${cityId}|${cat}`
  const ready = extReady()
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  const [res, setRes] = useState<{ key: string; state: ExtState } | null>(null)

  useEffect(() => {
    const ok = gate.current.next()
    if (!ready || offline || !cityKo || mem.has(key)) return
    const query = CATS.find((c) => c.id === cat)?.query ?? ''
    popular(cityKo, query).then(
      (r) => {
        const items = r.items.map((x) => fromExt(x, cityId)).filter((x): x is Cand => !!x)
        const v = { items, naver: r.naver, mock: r.items.some((x) => x.mock) }
        mem.set(key, v)
        if (ok()) setRes({ key, state: { kind: 'ok', ...v } })
      },
      (e: Error) => {
        if (ok()) setRes({ key, state: { kind: 'error', msg: e.message || '불러오지 못했어요.' } })
      },
    )
  }, [key, ready, offline, cityKo, cityId, cat])

  return useMemo<ExtState>(() => {
    if (!ready) return { kind: 'off', msg: '구글 시트에 연결하면 구글 장소·블로그 정보도 함께 보여요.' }
    if (offline) return { kind: 'off', msg: '오프라인이라 우리 추천만 보여요.' }
    const hit = mem.get(key)
    if (hit) return { kind: 'ok', ...hit }
    if (res?.key === key) return res.state
    return { kind: 'loading' }
  }, [ready, offline, key, res])
}

/** 이 도시에서 지금까지 불러온 구글 후보 전부(분류 상관없이, 이 화면이 열려 있는 동안만) */
export function loadedExt(cityId: string): Cand[] {
  return [...mem.entries()].filter(([k]) => k.startsWith(cityId + '|')).flatMap(([, v]) => v.items)
}

/** 이름 검색으로 받은 구글 후보도 '불러온 후보'에 넣어 둔다(담은 목록·다시 추천에서 이름·위치를 찾을 수 있게) */
export function rememberExt(cityId: string, q: string, items: Cand[]) {
  if (items.length) mem.set(`${cityId}|search:${q}`, { items, naver: false, mock: items.some((x) => x.google?.mock) })
}
