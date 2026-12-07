import type { Place, Trip } from './types'
import { hasPos } from './util'
import { stampBook } from './stamps'

/** 게임 요소: 모두 일정 데이터(도장·시간·사진)에서 계산한다. 따로 저장하지 않는다. */
export interface Stats {
  stamps: number
  total: number
  food: number
  sight: number
  shop: number
  ramen: number
  cafe: number
  shrine: number
  photos: number
  night: number
  early: number
  perfectDays: number
  km: number
  allDone: boolean
}

const dist = (a: Place, b: Place) => {
  const dx = (a.lng! - b.lng!) * 111 * Math.cos(((a.lat! + b.lat!) / 2) * (Math.PI / 180))
  const dy = (a.lat! - b.lat!) * 111
  return Math.hypot(dx, dy)
}
const named = (p: Pick<Place, 'name' | 'localName' | 'memo'>, re: RegExp) => re.test(`${p.name} ${p.localName ?? ''} ${p.memo ?? ''}`)

/** 날인 시각(기기 시간) HH:MM. 예전 기록은 일정 시각 */
const hhmm = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 도장 기록(trip.stamps) 기준. 장소를 지우거나 바꿔도 받은 도장은 그대로 센다 */
export function stats(t: Trip): Stats {
  const book = stampBook(t)
  const got = book.entries.filter((e) => e.visited)
  const done = got.map((e) => ({ ...(e.place ?? {}), name: e.name, kind: e.kind, at: hhmm(e.at) || e.place?.time || '' }) as Place & { at: string })
  let km = 0
  t.days.forEach((d) => {
    const pts = d.places.filter((p) => p.done && hasPos(p) && p.kind !== 'flight')
    for (let i = 1; i < pts.length; i++) km += Math.min(dist(pts[i - 1], pts[i]), 60)
  })
  return {
    stamps: got.length,
    total: book.total,
    food: done.filter((p) => p.kind === 'food').length,
    sight: done.filter((p) => p.kind === 'sight').length,
    shop: done.filter((p) => p.kind === 'shop').length,
    ramen: done.filter((p) => named(p, /라멘|라면|ラーメン|拉麺|ramen/i)).length,
    cafe: done.filter((p) => named(p, /카페|커피|cafe|coffee|喫茶|珈琲/i)).length,
    shrine: done.filter((p) => named(p, /신사|신궁|텐만구|사원|神社|神宮|天満宮|寺/)).length,
    photos: done.filter((p) => p.photo).length,
    night: done.filter((p) => p.at >= '20:00' || (!!p.at && p.at < '04:00')).length,
    early: done.filter((p) => p.at >= '05:00' && p.at < '10:00' && p.kind !== 'flight').length,
    perfectDays: t.days.filter((d) => d.places.some((p) => p.done) && d.places.every((p) => p.done || p.skipped)).length,
    km: Math.round(km * 10) / 10,
    allDone: book.total > 0 && got.length === book.total,
  }
}

export interface Badge {
  id: string
  icon: string
  name: string
  desc: string
  goal: number
  value: (s: Stats) => number
}

export const BADGES: Badge[] = [
  { id: 'first', icon: '👣', name: '첫 발자국', desc: '첫 도장을 찍었어요', goal: 1, value: (s) => s.stamps },
  { id: 'stamp10', icon: '📮', name: '도장 수집가', desc: '도장 10개', goal: 10, value: (s) => s.stamps },
  { id: 'food5', icon: '🍱', name: '미식가', desc: '식당 5곳', goal: 5, value: (s) => s.food },
  { id: 'ramen3', icon: '🍜', name: '라멘 헌터', desc: '라멘집 3곳', goal: 3, value: (s) => s.ramen },
  { id: 'cafe3', icon: '☕', name: '카페 순례자', desc: '카페 3곳', goal: 3, value: (s) => s.cafe },
  { id: 'sight5', icon: '⛩', name: '관광 마스터', desc: '관광지 5곳', goal: 5, value: (s) => s.sight },
  { id: 'shrine3', icon: '🎐', name: '참배객', desc: '신사·절 3곳', goal: 3, value: (s) => s.shrine },
  { id: 'shop3', icon: '🛍', name: '쇼핑왕', desc: '쇼핑 3곳', goal: 3, value: (s) => s.shop },
  { id: 'photo5', icon: '📸', name: '사진가', desc: '사진 남긴 도장 5개', goal: 5, value: (s) => s.photos },
  { id: 'early', icon: '🐤', name: '얼리버드', desc: '오전 10시 전에 도장', goal: 1, value: (s) => s.early },
  { id: 'night', icon: '🦉', name: '올빼미', desc: '밤 8시 넘어 도장', goal: 1, value: (s) => s.night },
  { id: 'day', icon: '🌟', name: '완벽한 하루', desc: '하루 퀘스트 전부 클리어', goal: 1, value: (s) => s.perfectDays },
  { id: 'km10', icon: '🧭', name: '탐험가', desc: '도장 사이 10km 이동', goal: 10, value: (s) => s.km },
  { id: 'all', icon: '🏆', name: '여행 완주', desc: '모든 퀘스트 클리어', goal: 1, value: (s) => (s.allDone ? 1 : 0) },
]

export const earned = (s: Stats) => BADGES.filter((b) => b.value(s) >= b.goal)

const LEVELS = [
  { xp: 0, name: '초보 여행자' },
  { xp: 50, name: '길 찾는 여행자' },
  { xp: 150, name: '동네 탐험가' },
  { xp: 300, name: '노련한 모험가' },
  { xp: 500, name: '전설의 여행자' },
]

/** 도장 1개 10XP, 배지 1개 30XP */
export function level(s: Stats) {
  const xp = s.stamps * 10 + earned(s).length * 30
  let i = 0
  while (i < LEVELS.length - 1 && xp >= LEVELS[i + 1].xp) i++
  const next = LEVELS[i + 1]
  return {
    lv: i + 1,
    name: LEVELS[i].name,
    xp,
    next: next?.xp ?? null,
    pct: next ? Math.round(((xp - LEVELS[i].xp) / (next.xp - LEVELS[i].xp)) * 100) : 100,
  }
}

/** 도장을 찍기 전·후를 비교해 새로 얻은 배지 */
export const newBadges = (before: Trip, after: Trip) => {
  const had = new Set(earned(stats(before)).map((b) => b.id))
  return earned(stats(after)).filter((b) => !had.has(b.id))
}
