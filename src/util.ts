import { stampBook } from './stamps'
import type { Place, Trip } from './types'

const WEEK = ['일', '월', '화', '수', '목', '금', '토']

export function parseDate(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}
export function toDateStr(d: Date) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
export function addDays(s: string, n: number) {
  const d = parseDate(s) ?? new Date()
  d.setDate(d.getDate() + n)
  return toDateStr(d)
}
/** 1/10 (일) */
export function shortDate(s: string) {
  const d = parseDate(s)
  return d ? `${d.getMonth() + 1}/${d.getDate()} (${WEEK[d.getDay()]})` : ''
}
export function dateRange(t: Trip) {
  if (!t.days.length) return ''
  const a = parseDate(t.days[0].date)
  const b = parseDate(t.days[t.days.length - 1].date)
  if (!a || !b) return ''
  const nights = t.days.length - 1
  const fmt = (d: Date) => `${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()}`
  return `${fmt(a)} – ${b.getMonth() + 1}.${b.getDate()} · ${nights ? `${nights}박 ` : ''}${t.days.length}일`
}
/** 첫날 기준으로 날짜를 하루씩 다시 매긴다. */
export function renumberDates(t: Trip, start = t.days[0]?.date): Trip {
  const s = start || toDateStr(new Date())
  return { ...t, days: t.days.map((d, i) => ({ ...d, date: addDays(s, i) })) }
}

/** 도장 진행(도장책과 같은 기준: 받은 도장 기록 + 지금 일정의 안 간 곳) */
export function progress(t: Trip) {
  const { got: done, total } = stampBook(t)
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 }
}

/** 오늘이 여행 기간이면 그날, 아니면 첫날. */
/** 오늘이 여행 중이면 그 날, 여행 전이면 첫날, 여행이 끝났으면 마지막 날 */
export function todayIndex(t: Trip, now = new Date()) {
  const today = toDateStr(now)
  const i = t.days.findIndex((d) => d.date === today)
  if (i >= 0) return i
  const dated = t.days.map((d, k) => ({ d: d.date, k })).filter((x) => x.d)
  if (dated.length && today > dated[dated.length - 1].d) return dated[dated.length - 1].k
  return 0
}

/** 그 날 처음 들를 곳: 도장 안 받았고 건너뛰지 않은 첫 장소. 다 끝났으면 마지막 */
export function firstOpen(places: Place[]) {
  const i = places.findIndex((p) => !p.done && !p.skipped)
  return i >= 0 ? i : Math.max(0, places.length - 1)
}

const hasPos = (p: Place) => p.lat != null && p.lng != null && !Number.isNaN(p.lat) && !Number.isNaN(p.lng)
export { hasPos }

export function mapLink(p: Place) {
  if (p.mapUrl) return p.mapUrl
  const q = hasPos(p) ? `${p.lat},${p.lng}` : [p.localName, p.name].filter(Boolean).join(' ')
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}
export function routeLink(p: Place) {
  const dest = hasPos(p) ? `${p.lat},${p.lng}` : p.localName || p.name
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`
}

export const byTime = (a: Place, b: Place) => (a.time || '99:99').localeCompare(b.time || '99:99')
