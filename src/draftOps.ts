import type { Draft, DraftItem } from './library'
import { candToItem, dayBudget, itemToCand, rank, type Cand, type Ranked } from './recs/engine'

/**
 * 장소 고르기(06단계)의 초안 고치기. 모두 순수 함수: 같은 입력이면 같은 결과, 다른 날·다른 초안은 건드리지 않는다.
 * 저장된(확정) 여행은 여기서 바꾸지 않는다.
 */
const withDay = (d: Draft, di: number, f: (items: DraftItem[]) => DraftItem[]): Draft => ({
  ...d,
  days: d.days.map((x, i) => (i === di ? { ...x, items: f(x.items) } : x)),
})

/** 이 날에 담기. 같은 날 같은 장소는 한 번만(연타·중복 탭). 다른 날에 있는 곳은 의도한 재방문으로 보고 허용 */
export function addItem(d: Draft, di: number, item: DraftItem): Draft {
  if (!d.days[di] || d.days[di].items.some((x) => x.venueId === item.venueId)) return d
  return withDay(d, di, (items) => [...items, item])
}

export function removeItem(d: Draft, di: number, id: string): Draft {
  return withDay(d, di, (items) => items.filter((x) => x.id !== id))
}

/** 같은 날 안에서 한 칸 위(-1)·아래(+1) */
export function moveInDay(d: Draft, di: number, id: string, dir: -1 | 1): Draft {
  return withDay(d, di, (items) => {
    const i = items.findIndex((x) => x.id === id)
    const j = i + dir
    if (i < 0 || j < 0 || j >= items.length) return items
    const out = [...items]
    ;[out[i], out[j]] = [out[j], out[i]]
    return out
  })
}

/** 다른 날로 옮기기(그 날 맨 뒤). 그 날에 같은 장소가 이미 있으면 옮기지 않는다 */
export function moveToDay(d: Draft, from: number, id: string, to: number): Draft {
  const it = d.days[from]?.items.find((x) => x.id === id)
  if (!it || from === to || !d.days[to]) return d
  if (d.days[to].items.some((x) => x.venueId === it.venueId)) return d
  return withDay(withDay(d, from, (items) => items.filter((x) => x.id !== id)), to, (items) => [...items, it])
}

/** 고정/해제: 고정한 장소와 시각을 정한 장소는 다시 추천해도 남는다 */
export function toggleFixed(d: Draft, di: number, id: string): Draft {
  return withDay(d, di, (items) => items.map((x) => (x.id === id ? { ...x, fixed: !x.fixed } : x)))
}

/** 시각 정하기(예약 등). 빈 값이면 예상 시각으로 돌아간다 */
export function setTime(d: Draft, di: number, id: string, time: string): Draft {
  return withDay(d, di, (items) => items.map((x) => (x.id === id ? { ...x, time: time || undefined } : x)))
}

/** 체류 시간(분) */
export function setStay(d: Draft, di: number, id: string, min: number): Draft {
  return withDay(d, di, (items) => items.map((x) => (x.id === id ? { ...x, stayMin: Math.max(10, Math.min(600, Math.round(min))) } : x)))
}

/** 빈 날을 자유 일정으로 두기/해제 */
export function setFree(d: Draft, di: number, free: boolean): Draft {
  return { ...d, days: d.days.map((x, i) => (i === di ? { ...x, free: free || undefined } : x)) }
}

export const keepOnRefresh = (x: DraftItem) => !!x.fixed || !!x.time

export interface DayPlanPreview {
  /** 적용하면 이 날이 이렇게 된다 */
  next: DraftItem[]
  /** 그대로 남는 곳(고정·시각, 또는 다시 뽑힌 곳) */
  kept: DraftItem[]
  removed: DraftItem[]
  added: DraftItem[]
}

/**
 * 이 날만 다시 추천(미리보기). 고정·시각 정한 장소는 그대로 두고, 나머지 자리를 후보에서 채운다.
 * - 이 날 남은 시간·방문 수·휴무·거리 규칙(엔진)을 그대로 쓴다.
 * - 같은 분류만 몰리지 않게 이미 고른 분류는 덜 뽑는다.
 * - 다른 날에 담은 곳은 뽑지 않는다.
 */
export function previewDayRefresh(d: Draft, di: number, cands: Cand[], mkId: () => string): DayPlanPreview {
  const day = d.days[di]
  const fixed = day.items.filter(keepOnRefresh)
  const old = day.items.filter((x) => !keepOnRefresh(x))
  const elsewhere = new Set(d.days.flatMap((x, i) => (i === di ? [] : x.items.map((it) => it.venueId))))
  const pool = cands.filter((c) => !elsewhere.has(c.id))
  const pinned = new Set(d.pinned.map((p) => p.venueId))
  const next: DraftItem[] = [...fixed]
  for (let guard = 0; guard < 8; guard++) {
    const items = next.map(itemToCand)
    const { fits } = rank(pool, { prefs: d.prefs, top: d.topPref, date: day.date, budget: dayBudget(d, di, items), dayItems: items, placed: new Map(), pinned })
    const count = (r: Ranked) => next.filter((x) => x.cat === r.c.cat).length
    const adj = (r: Ranked) => r.score - 1.5 * count(r)
    const best = fits.reduce<Ranked | undefined>((a, r) => (!a || adj(r) > adj(a) ? r : a), undefined)
    if (!best) break
    // 예전에 있던 곳이 다시 뽑히면 그 항목 그대로(메모 등 유지)
    next.push(old.find((x) => x.venueId === best.c.id) ?? candToItem(best.c, mkId()))
  }
  const oldIds = new Set(old.map((x) => x.id))
  const nextIds = new Set(next.map((x) => x.id))
  return {
    next,
    kept: next.filter((x) => !keepOnRefresh(x) ? oldIds.has(x.id) : true),
    removed: old.filter((x) => !nextIds.has(x.id)),
    added: next.filter((x) => !keepOnRefresh(x) && !oldIds.has(x.id)),
  }
}

export function applyDayRefresh(d: Draft, di: number, p: DayPlanPreview): Draft {
  return withDay(d, di, () => p.next)
}
