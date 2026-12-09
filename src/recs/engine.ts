import { areasFor, type Area, type Spot } from '../data/places'
import { areaKo, STATUS_KO, type ExtPlace } from '../ext'
import { draftWindows, type Draft, type DraftItem } from '../library'
import type { Kind } from '../types'
import { catOf, catOfTypes, defaultStay, kindOfCat, subOf, tagsOfTypes, type Cat } from './cats'

/**
 * 추천 후보 엔진(05단계). 화면과 상관없이 같은 입력이면 같은 결과.
 * - 출처를 섞지 않는다: 우리 자료(직접 고른 추천) / 구글(평점·리뷰 수) / 네이버(블로그 언급 수)는 따로 표시.
 * - 없는 숫자는 벌점이 아니라 '모름'(중간값)으로 둔다.
 * - 추천 이유는 취향·동네·거리·시간에서만 만든다(리뷰·블로그 수로 이유를 만들지 않는다).
 * - 이동시간은 경로 조회가 없으면 만들지 않는다. 직선거리 + '이동시간 확인 필요' + 지도 길찾기.
 *   하루에 들어가는지 가늠할 때만 이동 1구간 여유(내부값)를 잡고, 화면에 분으로 보여 주지 않는다.
 */
export interface Cand {
  /** 명소 ID: 우리 자료는 스팟 ID, 구글만 있는 곳은 'g:<placeId>' */
  id: string
  name: string
  ja?: string
  cat: Cat
  sub?: string
  kind: Kind
  tags: string[]
  /** 동네 이름(우리 자료 동네 또는 구글 주소의 구·시) */
  areaKo: string
  areaId?: string
  lat?: number
  lng?: number
  /** 머무는 시간(분, 대략) */
  stay: number
  /** 우리 자료에 적어 둔 구글 장소 ID(있으면 같은 곳 찾기에 씀) */
  gid?: string
  /** 우리 자료(직접 고른 추천) */
  ours?: { note: string; areaReason?: string }
  /** 구글 장소(그때그때 불러온 것. 저장하지 않는다) */
  google?: { placeId: string; rating: number | null; reviews: number; status: string; hours: string[]; mapsUri: string; address: string; mock?: boolean }
  /** 네이버 블로그 언급 수(모르면 undefined) */
  blog?: number | null
}

export const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const dx = (a.lng - b.lng) * 111 * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180))
  const dy = (a.lat - b.lat) * 111
  return Math.hypot(dx, dy)
}
const hasPos = (x: { lat?: number | null; lng?: number | null }): x is { lat: number; lng: number } => x.lat != null && x.lng != null

// ───────── 후보 만들기 ─────────
export function fromSpot(s: Spot, a: Area): Cand {
  const cat = catOf(s.kind, s.tags, s.ko) ?? 'see'
  return {
    id: s.id,
    name: s.ko,
    ja: s.ja,
    cat,
    sub: subOf(cat, s.tags, [], s.ko),
    kind: s.kind,
    tags: s.tags,
    areaKo: a.ko,
    areaId: a.id,
    lat: s.lat,
    lng: s.lng,
    stay: s.stay ?? defaultStay(cat),
    gid: s.googlePlaceId,
    ours: { note: s.note, areaReason: a.reason },
  }
}

export function oursFor(cityId: string): Cand[] {
  return areasFor(cityId).flatMap((a) => a.spots.map((s) => fromSpot(s, a)))
}

/** 우리 동네 중 1.5km 안에 있으면 그 동네로 묶는다 */
function nearArea(cityId: string, p: { lat: number; lng: number }): Area | undefined {
  let best: Area | undefined
  let bd = 1.5
  for (const a of areasFor(cityId)) {
    const d = km(a, p)
    if (d < bd) {
      bd = d
      best = a
    }
  }
  return best
}

export function fromExt(x: ExtPlace, cityId: string): Cand | null {
  if (STATUS_KO[x.status]) return null // 휴업·폐업
  const types = [x.type, ...x.types].filter(Boolean)
  const cat = catOfTypes(types)
  const tags = tagsOfTypes(types, x.name)
  const pos = x.lat != null && x.lng != null ? { lat: x.lat, lng: x.lng } : null
  const area = pos ? nearArea(cityId, pos) : undefined
  const sub = subOf(cat, tags, types, x.name)
  return {
    id: 'g:' + x.id,
    name: x.name,
    cat,
    sub,
    kind: kindOfCat(cat),
    tags,
    areaKo: area?.ko ?? (areaKo(x.area).split(' · ').pop() || ''),
    areaId: area?.id,
    lat: pos?.lat,
    lng: pos?.lng,
    stay: defaultStay(cat, sub),
    google: { placeId: x.id, rating: x.rating, reviews: x.reviews, status: x.status, hours: x.hours, mapsUri: x.mapsUri, address: x.address, mock: x.mock },
    blog: x.blog,
  }
}

/** 이름 비교용: 괄호·공백·지점 표시를 지운다 */
export const normName = (s = '') =>
  s
    .toLowerCase()
    .replace(/\(.*?\)|（.*?）|\[.*?\]/g, '')
    .replace(/[\s·・\-_'"]/g, '')
    .replace(/(본점|지점|점)$/, '')

/**
 * 합치기·중복 정리.
 * 1) 구글 장소 ID가 같으면 같은 곳 2) 이름이 같고 0.5km 안이면 같은 곳(우리 자료에 구글 정보를 붙임)
 * 이름만 같고 멀리 떨어진 곳(다른 지점)은 따로 둔다.
 */
export function mergeCands(ours: Cand[], ext: Cand[]): Cand[] {
  const out = ours.map((c) => ({ ...c }))
  const byPlace = new Map<string, Cand>()
  for (const c of out) if (c.gid) byPlace.set(c.gid, c)
  for (const e of ext) {
    const pid = e.google!.placeId
    let hit = byPlace.get(pid)
    if (!hit) {
      const n = normName(e.name)
      hit = out.find((c) => (normName(c.name) === n || (!!c.ja && normName(c.ja) === n)) && (!hasPos(c) || !hasPos(e) || km(c, e) < 0.5))
    }
    if (hit) {
      if (!hit.google) {
        hit.google = e.google
        hit.blog = e.blog
        if (hit.lat == null && e.lat != null) Object.assign(hit, { lat: e.lat, lng: e.lng })
      }
      byPlace.set(pid, hit)
      continue
    }
    byPlace.set(pid, e)
    out.push(e)
  }
  return out
}

// ───────── 하루 예산 ─────────
const toMin = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
export const fmtMin = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

const PACE_RULE = {
  relaxed: { max: 3, buf: 30, start: 10 * 60, end: 20 * 60 },
  normal: { max: 4, buf: 20, start: 9 * 60 + 30, end: 21 * 60 },
  packed: { max: 6, buf: 10, start: 9 * 60, end: 22 * 60 },
} as const
/** 구간 하나 이동 여유(분). 하루에 들어가는지 가늠할 때만 쓰고 화면에는 쓰지 않는다 */
const LEG = { transit: 30, car: 25, undecided: 35 } as const

export interface DayBudget {
  /** 쓸 수 있는 시간(현지, 분) */
  start: number
  end: number
  /** 첫날·마지막 날 공항 시간 때문에 바뀌었는지 */
  edge: '' | 'first' | 'last' | 'both'
  maxVisits: number
  used: number
  count: number
  left: number
  leg: number
  note: string
}

export function dayBudget(d: Pick<Draft, 'arrive' | 'depart' | 'transport' | 'pace' | 'days'>, di: number, items: { stay: number }[]): DayBudget {
  const rule = PACE_RULE[(d.pace || 'normal') as keyof typeof PACE_RULE]
  const leg = LEG[(d.transport || 'undecided') as keyof typeof LEG]
  const w = draftWindows(d)
  const n = d.days.length
  let start: number = rule.start
  let end: number = rule.end
  let edge: DayBudget['edge'] = ''
  const notes: string[] = []
  if (di === 0 && w.first) {
    start = Math.max(start, toMin(w.first.at) ?? start)
    edge = 'first'
    notes.push(w.first.text)
  }
  if (di === n - 1 && w.last) {
    end = Math.min(end, toMin(w.last.at) ?? end)
    edge = edge ? 'both' : 'last'
    notes.push(w.last.text)
  }
  const span = Math.max(0, end - start)
  const used = items.reduce((s, x, i) => s + x.stay + rule.buf + (i ? leg : 0), 0)
  // 시간이 짧은 날은 방문 수도 줄인다(대략 1시간 50분에 1곳)
  const maxVisits = span < 60 ? 0 : Math.min(rule.max, Math.floor(span / 110) + 1)
  return { start, end, edge, maxVisits, used, count: items.length, left: span - used, leg, note: notes.join(' ') }
}

/** 노을 시각(대략, 일본 중부 기준 월별). 오키나와·홋카이도는 ±40분쯤 차이 */
export function sunsetMin(date: string): number {
  const m = Number(date.slice(5, 7)) || 6
  const T = [0, 1040, 1070, 1090, 1110, 1130, 1140, 1140, 1120, 1080, 1045, 1010, 1010]
  return T[m]
}

const WD = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']
const WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** 구글 요일별 영업시간에서 그 날 휴무인지. 모르면 null */
export function closedOn(hours: string[] | undefined, date: string): boolean | null {
  if (!hours?.length || !date) return null
  const day = new Date(date + 'T12:00:00').getDay()
  const line = hours.find((h) => h.startsWith(WD[day]) || h.startsWith(WD_EN[day]))
  if (!line) return null
  return /휴무|Closed/i.test(line)
}

// ───────── 점수·이유 ─────────
export interface Ranked {
  c: Cand
  score: number
  /** 화면에 보이는 이유(취향·동네·거리·시간) */
  reasons: string[]
  /** 이 날 담은 곳들의 가운데에서 직선거리(km) */
  dist?: number
  /** 이 날에 넣기 어려운 이유(있으면 '더 보기'로) */
  blocked?: string
  /** 확인이 필요한 것(영업시간 등) */
  checks: string[]
  /** 다른 날에 이미 담은 일차(1부터) */
  otherDays: number[]
}

export interface RankCtx {
  prefs: string[]
  top: string
  /** 이 일차 날짜 YYYY-MM-DD */
  date: string
  budget: DayBudget
  /** 이 날 담은 장소(좌표가 있는 것만 동선 기준) */
  dayItems: Pick<Cand, 'id' | 'lat' | 'lng' | 'areaId'>[]
  /** venueId → 담은 일차들(1부터, 이 날 제외) */
  placed: Map<string, number[]>
  pinned: Set<string>
  /** 이 날 숙소 위치(선택). 담은 곳이 없을 때만 동선 기준으로 쓰고, 멀다고 막지는 않는다(먼 명소가 그날 첫 목적지일 수 있음) */
  home?: { lat: number; lng: number }
}

/** 같은 목록 안에서 리뷰·블로그 수를 0~1로. 모르는 곳은 중간값 0.5(벌점 아님) */
function popFn(list: Cand[]) {
  const g = list.filter((c) => c.google && c.google.reviews > 0).map((c) => Math.log10(c.google!.reviews + 1))
  const b = list.filter((c) => c.blog != null).map((c) => Math.log10((c.blog ?? 0) + 1))
  const norm = (arr: number[]) => {
    const lo = Math.min(...arr)
    const hi = Math.max(...arr)
    return (v: number) => (hi > lo ? (v - lo) / (hi - lo) : 0.5)
  }
  const gn = g.length ? norm(g) : null
  const bn = b.length ? norm(b) : null
  return (c: Cand) => {
    const gv = c.google && c.google.reviews > 0 && gn ? gn(Math.log10(c.google.reviews + 1)) : 0.5
    const bv = c.blog != null && bn ? bn(Math.log10(c.blog + 1)) : 0.5
    return (gv + bv) / 2
  }
}

/**
 * 이 날 기준 정렬. fits = 남은 시간·방문 수·영업 안에서 다닐 수 있는 곳, more = 비교용으로 더 보기.
 * 별(★)은 우선순위일 뿐이라 다른 유형도 목록에 남는다.
 */
export function rank(list: Cand[], ctx: RankCtx): { fits: Ranked[]; more: Ranked[] } {
  const pop = popFn(list)
  const anchors = ctx.dayItems.filter((x): x is typeof x & { lat: number; lng: number } => hasPos(x))
  const center = anchors.length
    ? { lat: anchors.reduce((s, a) => s + a.lat, 0) / anchors.length, lng: anchors.reduce((s, a) => s + a.lng, 0) / anchors.length }
    : null
  const dayAreas = new Set(ctx.dayItems.map((x) => x.areaId).filter(Boolean))
  const inDay = new Set(ctx.dayItems.map((x) => x.id))
  const sunset = sunsetMin(ctx.date)
  const b = ctx.budget

  const rows: Ranked[] = list
    .filter((c) => !inDay.has(c.id))
    .map((c) => {
      const reasons: string[] = []
      const checks: string[] = []
      let score = 0
      let blocked: string | undefined

      // 취향: ★ 3점, 나머지 1점. 이유는 ★ 먼저
      const hit = c.tags.filter((t) => ctx.prefs.includes(t)).sort((x, y) => Number(y === ctx.top) - Number(x === ctx.top))
      score += hit.reduce((s, t) => s + (t === ctx.top ? 3 : 1), 0)
      if (hit.length) reasons.push(`${hit.map((t) => (t === ctx.top ? `★${t}` : t)).join('·')} 취향`)

      if (ctx.pinned.has(c.id)) {
        score += 4
        reasons.unshift('꼭 가기로 고른 곳')
      }
      if (c.ours) score += 1 // 직접 고른 추천

      // 동선: 이 날 담은 곳과 같은 동네면 가산, 멀면 감산(직선거리만 쓰고 분으로 바꾸지 않는다)
      let dist: number | undefined
      if (center && hasPos(c)) {
        dist = km(center, c)
        score -= Math.min(dist, 30) * 0.25
        if (c.areaId && dayAreas.has(c.areaId)) {
          score += 1.5
          reasons.push(`이 날 담은 ${c.areaKo} 근처`)
        } else if (dist < 2) reasons.push(`담은 곳에서 직선 ${dist.toFixed(1)}km`)
        if (dist > 25) blocked = `담은 곳에서 직선 ${Math.round(dist)}km — 같은 날이면 이동시간 확인 필요`
      } else if (ctx.home && hasPos(c)) {
        // 담은 곳이 없는 날: 숙소에서 가까운 곳을 조금 앞으로(감점은 담은 곳 기준보다 약하게).
        // 숙소 거리는 카드의 거리 줄에 따로 보이므로 이유로는 쓰지 않는다
        score -= Math.min(km(ctx.home, c), 40) * 0.12
      }

      // 노을 취향: 그 날 일정이 노을 무렵까지 있는지
      if (c.tags.includes('노을') && ctx.prefs.includes('노을')) {
        if (b.end >= sunset) {
          score += 1
          reasons.push(`노을(${fmtMin(sunset)}쯤)까지 일정이 있는 날`)
        } else {
          score -= 1
          checks.push(`이 날은 노을(${fmtMin(sunset)}쯤) 전에 일정이 끝나요`)
        }
      }

      // 영업
      const closed = c.google ? closedOn(c.google.hours, ctx.date) : null
      if (closed) blocked = blocked ?? '이 날은 휴무예요'
      else if (closed === null && c.cat !== 'see') checks.push('영업시간 확인 필요')

      // 남은 시간·방문 수
      if (!blocked) {
        const need = c.stay + (b.count ? b.leg : 0)
        if (b.maxVisits === 0) blocked = '이 날은 공항 이동 위주라 장소를 넣기 어려워요'
        else if (b.count >= b.maxVisits) blocked = `이 날은 이미 ${b.count}곳이에요(속도 기준 ${b.maxVisits}곳)`
        else if (need > b.left) blocked = b.left <= 0 ? '이 날 쓸 수 있는 시간이 다 찼어요' : `남은 시간(약 ${Math.max(0.5, Math.round(b.left / 30) / 2)}시간)보다 오래 머물러요`
      }

      score += pop(c) * 0.8 // 인기도는 보조 점수(이유로는 쓰지 않는다)
      const otherDays = ctx.placed.get(c.id) ?? []
      if (otherDays.length) score -= 2

      return { c, score, reasons, dist, blocked, checks, otherDays }
    })
    .sort((x, y) => y.score - x.score || x.c.name.localeCompare(y.c.name, 'ko'))

  return { fits: rows.filter((r) => !r.blocked), more: rows.filter((r) => r.blocked) }
}

// ───────── 저장 ─────────
/** 후보 → 이 날 담기. 구글 장소는 장소 ID·위치·지도 링크만 담는다(평점·리뷰·블로그 수는 저장하지 않음) */
export function candToItem(c: Cand, id: string): DraftItem {
  return {
    id,
    venueId: c.id,
    name: c.name,
    stayMin: c.stay,
    cat: c.cat,
    sub: c.sub,
    src: c.ours ? 'ours' : 'google',
    lat: c.lat,
    lng: c.lng,
    areaId: c.areaId,
    address: c.google?.address,
    mapUrl: c.google?.mapsUri,
  }
}

/** 담은 항목 → 동선 계산용 모양 */
export function itemToCand(it: DraftItem): Pick<Cand, 'id' | 'lat' | 'lng' | 'areaId' | 'stay'> {
  return { id: it.venueId, lat: it.lat, lng: it.lng, areaId: it.areaId, stay: it.stayMin ?? 60 }
}

/** 지도 길찾기(이동시간은 구글 지도에서 확인) */
export function directionsUrl(from: { lat: number; lng: number } | null, to: Pick<Cand, 'lat' | 'lng' | 'name' | 'ja' | 'google'>, mode: Draft['transport']): string {
  const dest = hasPos(to) ? `${to.lat},${to.lng}` : to.ja || to.name
  const travel = mode === 'car' ? 'driving' : 'transit'
  return (
    `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat},${from.lng}` : ''}` +
    `&destination=${encodeURIComponent(dest)}${to.google ? `&destination_place_id=${to.google.placeId}` : ''}&travelmode=${travel}`
  )
}

/**
 * 늦은 응답 막기: 마지막으로 시작한 요청만 결과를 쓴다.
 * const ok = gate.next(); const r = await fetch…; if (ok()) setState(r)
 */
export function latestGate() {
  let n = 0
  return {
    next() {
      const id = ++n
      return () => id === n
    },
  }
}
