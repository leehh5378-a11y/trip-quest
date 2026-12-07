import { newId, type Day, type Place } from '../types'
import { FUKUOKA } from './fukuoka'
import type { Rec, Slot } from './types'

/** 지역 이름 → 추천 목록. 지역을 늘릴 때 여기에 더한다. */
export const REGIONS: Record<string, Rec[]> = { 후쿠오카: FUKUOKA }

export function recsFor(region: string): Rec[] | null {
  const key = Object.keys(REGIONS).find((k) => region.includes(k))
  return key ? REGIONS[key] : null
}

export const STYLES = ['맛집', '라멘', '쇼핑', '역사', '자연', '야경', '카페', '비 오는 날', '아이와'] as const
export type Pace = 'relaxed' | 'normal' | 'packed'

export interface PlanOptions {
  days: number
  styles: string[]
  pace: Pace
  dayTrips: boolean // 다자이후 등 근교 하루 코스
  arriveAfternoon: boolean
  leaveMorning: boolean
}

/** 하루 코스 묶음: 주 지역 + 저녁엔 시내로 돌아오기 */
const THEMES: { key: string; title: string; areas: string[]; dayTrip?: boolean }[] = [
  { key: 'center', title: '하카타·나카스', areas: ['하카타', '나카스'] },
  { key: 'dazaifu', title: '다자이후', areas: ['다자이후'], dayTrip: true },
  { key: 'west', title: '오호리·모모치', areas: ['오호리', '모모치'] },
  { key: 'tenjin', title: '텐진·다이묘', areas: ['텐진', '다이묘·야쿠인'] },
  { key: 'yanagawa', title: '야나가와', areas: ['야나가와'], dayTrip: true },
  { key: 'north', title: '우미노나카미치', areas: ['우미노나카미치'], dayTrip: true },
  { key: 'noko', title: '노코노시마', areas: ['노코노시마'], dayTrip: true },
  { key: 'sasaguri', title: '사사구리', areas: ['사사구리'], dayTrip: true },
  { key: 'itoshima', title: '이토시마', areas: ['이토시마'], dayTrip: true },
]
const CITY = ['하카타', '나카스', '텐진', '다이묘·야쿠인']

export type Step = { slot: Slot; time: string; kinds: Place['kind'][] }
export const STEPS: Record<string, Step> = {
  morning: { slot: 'morning', time: '09:30', kinds: ['sight', 'shop'] },
  lunch: { slot: 'lunch', time: '12:00', kinds: ['food'] },
  afternoon: { slot: 'afternoon', time: '14:00', kinds: ['sight', 'shop'] },
  afternoon2: { slot: 'afternoon', time: '16:00', kinds: ['sight', 'shop', 'food'] },
  dinner: { slot: 'dinner', time: '18:30', kinds: ['food'] },
  night: { slot: 'night', time: '20:30', kinds: ['food', 'shop', 'sight'] },
}
export const PACE: Record<Pace, string[]> = {
  relaxed: ['morning', 'lunch', 'afternoon', 'dinner'],
  normal: ['morning', 'lunch', 'afternoon', 'afternoon2', 'dinner'],
  packed: ['morning', 'lunch', 'afternoon', 'afternoon2', 'dinner', 'night'],
}

export const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const dx = (a.lng - b.lng) * 93 // 위도 33도 부근 경도 1도 ≈ 93km
  const dy = (a.lat - b.lat) * 111
  return Math.hypot(dx, dy)
}

export function recToPlace(r: Rec, time = ''): Place {
  return {
    id: newId(),
    time,
    kind: r.kind,
    name: r.name,
    localName: r.localName,
    memo: r.memo,
    lat: r.lat,
    lng: r.lng,
    mapUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(r.localName)}`,
  }
}

const AIRPORT = { lat: 33.585, lng: 130.45 }

/** 추천 목록으로 날짜별 일정을 만든다. 같은 입력이면 같은 결과(seed). */
export function buildPlan(recs: Rec[], o: PlanOptions, seed = 0): { title: string; places: Place[] }[] {
  const used = new Set<string>()
  const themes = THEMES.filter((t) => o.dayTrips || !t.dayTrip)
  const n = Math.max(1, o.days)
  // 첫날·마지막 날은 시내, 근교는 가운데 날에
  const order: typeof THEMES = []
  const city = themes.filter((t) => !t.dayTrip)
  const trips = themes.filter((t) => t.dayTrip)
  for (let i = 0; i < n; i++) {
    const edge = i === 0 || i === n - 1
    const pool = edge || i % 2 === 0 || !trips.length ? city : trips
    const pick = pool.find((t) => !order.includes(t)) ?? pool[(i + seed) % pool.length]
    order.push(pick)
  }

  const styleScore = (r: Rec) =>
    o.styles.reduce((s, st) => s + (r.tags.includes(st) || (st === '맛집' && r.kind === 'food') ? 2 : 0), 0)
  const jitter = (id: string) => {
    let h = seed * 31
    for (const c of id) h = (h * 33 + c.charCodeAt(0)) % 997
    return (h % 100) / 100
  }

  return order.map((theme, i) => {
    let steps = [...PACE[o.pace]]
    const places: Place[] = []
    if (i === 0 && o.arriveAfternoon) {
      steps = steps.filter((s) => s !== 'morning')
      places.push({ id: newId(), time: '11:00', kind: 'flight', name: '후쿠오카공항 도착', localName: '福岡空港 国際線', memo: '국제선은 버스·택시로 하카타역까지 약 20분 (국내선 터미널은 지하철 연결).', lat: AIRPORT.lat, lng: AIRPORT.lng })
    }
    if (i === n - 1 && o.leaveMorning) steps = steps.filter((s) => ['morning', 'lunch'].includes(s))

    let prev: { lat: number; lng: number } | null = null
    for (const key of steps) {
      const st = STEPS[key]
      const evening = st.slot === 'dinner' || st.slot === 'night'
      // 근교 날도 저녁은 시내에서
      const home = theme.dayTrip && evening ? CITY : theme.areas
      if (theme.dayTrip && evening) prev = null // 근교에서 시내로 돌아오는 길: 거리 감점 없음
      const cands = recs.filter((r) => !used.has(r.id) && st.kinds.includes(r.kind) && r.slots.includes(st.slot))
      if (!cands.length) continue
      const lastDay = i === n - 1
      const bonus = (r: Rec) =>
        (key === 'afternoon2' && r.tags.some((t) => ['야경', '노을', '전망'].includes(t)) ? 2 : 0) +
        (lastDay && r.tags.includes('기념품') ? 5 : 0)
      const score = (r: Rec) =>
        bonus(r) +
        (home.includes(r.area) ? 6 : CITY.includes(r.area) && !theme.dayTrip ? 2 : r.tags.includes('근교') ? -6 : 0) +
        styleScore(r) +
        jitter(r.id) -
        (prev ? Math.min(km(prev, r), 30) * 0.4 : 0)
      const best = cands.reduce((a, b) => (score(b) > score(a) ? b : a))
      if (score(best) < 0) continue
      used.add(best.id)
      places.push(recToPlace(best, i === 0 && o.arriveAfternoon && key === 'lunch' ? '13:00' : st.time))
      prev = best
    }

    if (i === n - 1 && o.leaveMorning) {
      places.push({ id: newId(), time: '14:00', kind: 'flight', name: '후쿠오카공항 출발', localName: '福岡空港 国際線', memo: '출발 2시간 전 도착 목표.', lat: AIRPORT.lat, lng: AIRPORT.lng })
    }
    return { title: i === 0 && o.arriveAfternoon ? `도착 · ${theme.title}` : i === n - 1 && o.leaveMorning ? '귀국일' : theme.title, places }
  })
}

/** 만든 일정을 여행에 넣는다: 날짜는 그대로, 부족한 날은 뒤에 붙인다. */
export function applyPlan(days: Day[], plan: { title: string; places: Place[] }[], mode: 'replace' | 'append', nextDate: (i: number) => string): Day[] {
  const out = days.map((d) => ({ ...d, places: [...d.places] }))
  plan.forEach((p, i) => {
    if (!out[i]) out.push({ date: nextDate(i), title: p.title, places: [] })
    if (mode === 'replace') out[i] = { ...out[i], title: p.title, places: p.places }
    else out[i] = { ...out[i], title: out[i].title || p.title, places: [...out[i].places, ...p.places] }
  })
  return out
}
