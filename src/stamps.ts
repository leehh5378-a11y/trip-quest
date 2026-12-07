import type { Kind, Place, Stamp, Trip } from './types'
import { toDateStr } from './util'

/**
 * 10 · 도장(방문 기록).
 * - 일정 장소의 done 은 화면 표시용. 도장책·배지는 trip.stamps 기록을 기준으로 센다.
 * - 한 방문 항목(Place.id)에 도장은 하나. 다시 눌러도 기록이 늘지 않는다(이중 보상 없음).
 * - 찍은 뒤 장소를 지우거나 바꿔도 기록은 남는다. 사용자가 '도장 받음'을 직접 취소할 때만 지운다.
 * - 예전 여행(done=true 인데 기록 없음)은 받은 것으로 보되 날짜를 지어내지 않는다.
 */

export type Design = 'flight' | 'train' | 'stay' | 'ramen' | 'food' | 'cafe' | 'nature' | 'history' | 'experience' | 'shop' | 'sight'

export const DESIGN: Record<Design, { ko: string; en: string; ink: string }> = {
  flight: { ko: '항공', en: 'FLIGHT', ink: '#c9452c' },
  train: { ko: '교통', en: 'RAIL', ink: '#2d5aa8' },
  stay: { ko: '숙소', en: 'STAY', ink: '#6b4fa0' },
  ramen: { ko: '라멘', en: 'RAMEN', ink: '#0f5e4e' },
  food: { ko: '음식', en: 'FOOD', ink: '#c9452c' },
  cafe: { ko: '카페', en: 'CAFE', ink: '#8a5a2b' },
  nature: { ko: '자연', en: 'NATURE', ink: '#1f6b6b' },
  history: { ko: '역사', en: 'HISTORY', ink: '#a83820' },
  experience: { ko: '체험', en: 'PLAY', ink: '#2d5aa8' },
  shop: { ko: '쇼핑', en: 'SHOP', ink: '#b8862b' },
  sight: { ko: '관광', en: 'SIGHT', ink: '#0f5e4e' },
}

const has = (s: string, re: RegExp) => re.test(s)
/** 장소 이름·종류 → 기본 도안 */
export function designOf(p: { kind: Kind; name: string; localName?: string }): Design {
  const s = `${p.name} ${p.localName ?? ''}`.trim()
  if (p.kind === 'flight') return 'flight'
  if (p.kind === 'train') return 'train'
  if (p.kind === 'stay') return 'stay'
  if (p.kind === 'food') {
    if (has(s, /라멘|라면|ラーメン|拉麺|ramen|소바|そば|우동|うどん/i)) return 'ramen'
    if (has(s, /카페|커피|cafe|coffee|café|喫茶|珈琲|디저트|베이커리|아이스|블루씰|젤라또/i)) return 'cafe'
    return 'food'
  }
  if (p.kind === 'shop') return 'shop'
  if (has(s, /신사|신궁|텐만구|사원|절|성\b|성터|성$|구스쿠|城|神社|神宮|寺|박물관|미술관|기념관|유적|사적/)) return 'history'
  if (has(s, /해변|비치|바다|공원|산|섬|폭포|숲|정원|곶|전망|beach|park|海|浜|岬|山|島|園|ビーチ/i)) return 'nature'
  if (has(s, /수족관|체험|테마|월드|랜드|온천|스파|水族館|体験/)) return 'experience'
  return 'sight'
}

export interface StampEntry {
  /** 기록 또는 장소 ID */
  key: string
  placeId: string
  name: string
  kind: Kind
  design: Design
  visited: boolean
  /** 예전 여행: 받은 것으로 보지만 실제 날인 날짜·시각 없음 */
  legacy?: boolean
  /** 현지 날짜(YYYY-MM-DD) */
  date?: string
  /** 날인 시각(ISO) */
  at?: string
  /** 일정 시각 */
  time?: string
  /** 지금 일정에서의 위치. 지운·바꾼 장소면 없음 */
  day?: number
  index?: number
  place?: Place
}

const locate = (t: Trip) => {
  const m = new Map<string, { day: number; index: number; place: Place }>()
  t.days.forEach((d, day) => d.places.forEach((place, index) => m.set(place.id, { day, index, place })))
  return m
}

/**
 * 도장책 칸 목록: 받은 도장(기록 순) → 기록 없는 예전 방문 → 아직 안 간 곳(일정 순, 건너뛴 곳 제외).
 * 분모 = 받은 도장(중복 없는 기록 + 예전 방문) + 지금 일정의 안 간 곳.
 */
export function stampBook(t: Trip): { entries: StampEntry[]; got: number; total: number } {
  const where = locate(t)
  const seen = new Set<string>()
  const entries: StampEntry[] = []
  for (const s of t.stamps ?? []) {
    if (seen.has(s.placeId)) continue
    seen.add(s.placeId)
    const w = where.get(s.placeId)
    entries.push({
      key: 's:' + s.placeId,
      placeId: s.placeId,
      name: s.name,
      kind: s.kind,
      design: (s.design as Design) || designOf(s),
      visited: true,
      date: s.date,
      at: s.at,
      time: s.time,
      day: w?.day,
      index: w?.index,
      place: w?.place,
    })
  }
  const legacy: StampEntry[] = []
  const todo: StampEntry[] = []
  t.days.forEach((d, day) =>
    d.places.forEach((p, index) => {
      if (seen.has(p.id)) return
      const e: StampEntry = { key: 'p:' + p.id, placeId: p.id, name: p.name, kind: p.kind, design: designOf(p), visited: !!p.done, time: p.time, day, index, place: p }
      if (p.done) legacy.push({ ...e, legacy: true })
      else if (!p.skipped) todo.push(e)
    }),
  )
  const got = entries.length + legacy.length
  return { entries: [...entries, ...legacy, ...todo], got, total: got + todo.length }
}

/** 도장 찍기/취소. 기록은 방문 항목마다 하나 */
export function toggleStamp(t: Trip, placeId: string, on: boolean, now = new Date(), tripId = t.id ?? ''): Trip {
  const w = locate(t).get(placeId)
  if (!w) return t
  const days = t.days.map((d, i) =>
    i !== w.day ? d : { ...d, places: d.places.map((p) => (p.id === placeId ? { ...p, done: on, skipped: on ? undefined : p.skipped } : p)) },
  )
  const list = t.stamps ?? []
  let stamps = list
  if (on && !list.some((s) => s.placeId === placeId)) {
    const p = w.place
    const rec: Stamp = {
      placeId,
      tripId,
      venueId: p.venueId,
      name: p.name,
      kind: p.kind,
      design: designOf(p),
      time: p.time || undefined,
      at: now.toISOString(),
      date: toDateStr(now),
      dayId: t.days[w.day].id,
    }
    stamps = [...list, rec]
  } else if (!on) stamps = list.filter((s) => s.placeId !== placeId)
  return { ...t, days, stamps }
}

/** 도장 칸에 쓸 날짜 'M.D' */
export const stampDate = (e: StampEntry) => (e.date ? `${Number(e.date.slice(5, 7))}.${Number(e.date.slice(8, 10))}` : '')
