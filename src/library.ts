import { spotById } from './data/places'
import { regionById } from './regions'
import type { Pace } from './recs/plan'
import type { Place, Trip } from './types'
import { addDays, parseDate } from './util'

/**
 * 여행 목록(이 기기).
 * - 공유 여행: 구글 시트 하나 = 여행 하나. 기존 공유 링크(#k=…)가 가리키는 그대로.
 * - 이 기기 여행: localStorage 에만. 예전 '이 기기 모드' 여행(tq.local.trip)은 ID 'local' 로 그대로 쓴다.
 * - 초안: 새 일정 만들기 중인 것. 확정 여행과 따로 이 기기에만 저장된다. 공유되지 않는다.
 * 모든 ID 는 같은 입력이면 같은 값이 되게 만들어 마이그레이션을 몇 번 돌려도 중복이 생기지 않는다.
 */

export const KEY_LIB = 'tq.lib'
export const LEGACY_LOCAL_KEY = 'tq.local.trip'
export const LEGACY_LOCAL_ID = 'local'

export interface TripMeta {
  id: string
  kind: 'shared' | 'local'
  /** 공유 여행의 Apps Script 배포 ID */
  deployId?: string
  /** 이 기기 여행의 저장 키 */
  storeKey?: string
  /** 기기 캐시 키(저장 대기 중인 변경 포함) */
  cacheKey: string
  createdAt: number
  /** 이 초안을 확정해서 만든 여행 */
  fromDraft?: string
}

export type Transport = 'transit' | 'car' | 'undecided'
export interface DraftItem {
  /** 방문 항목 ID(이 날의 이 방문) */
  id: string
  /** 명소 자체 ID */
  venueId: string
  name: string
  stayMin?: number
  /** 장소 고르기 분류·세부 분류(src/recs/cats.ts) */
  cat?: 'see' | 'food' | 'cafe' | 'shop'
  sub?: string
  /** ours: 우리 장소 자료 / google: 구글 장소(venueId = 'g:<장소 ID>') / manual: 직접 추가 */
  src?: 'ours' | 'google' | 'manual'
  lat?: number
  lng?: number
  areaId?: string
  address?: string
  mapUrl?: string
  memo?: string
  /** 정해 둔 시각(예약 등, HH:MM). 있으면 다시 추천해도 남는다 */
  time?: string
  /** 고정: 다시 추천해도 남는다 */
  fixed?: boolean
}
export interface DraftDay {
  id: string
  date: string
  items: DraftItem[]
  /** 장소 없이 자유 일정으로 둔 날(전체 일정 검토에서 고름) */
  free?: boolean
}
export interface Draft {
  id: string
  createdAt: number
  updatedAt: number
  /** 마지막으로 보던 단계 1~4 */
  step: 1 | 2 | 3 | 4
  regionId: string
  regionName: string
  /** 일본 현지 기준 도착 */
  arrive: { date: string; time: string }
  /** 귀국편이 일본에서 출발하는 현지 일시 */
  depart: { date: string; time: string }
  transport: Transport | ''
  pace: Pace | ''
  prefs: string[]
  /** 별 준 취향(최우선). prefs 안에 있어야 한다 */
  topPref: string
  /** '꼭 가기'로 고정한 후보 */
  pinned: { venueId: string; name: string; regionId: string; areaId?: string }[]
  days: DraftDay[]
  activeDay: number
  /** 날짜를 줄이거나 도시를 바꿔서 일차에서 빠진 장소. 사용자가 다시 배치하거나 직접 정리한다 */
  orphans?: Orphan[]
  /** conditions: STEP 1~4 / places: 조건 저장 후 장소 고르기 */
  phase?: 'conditions' | 'places' | 'review'
  /** 확정해서 만든 여행 ID. 있으면 다시 확정해도 새로 만들지 않는다 */
  confirmedTripId?: string
  /** 숙소(선택). 장소 고르기에서 거리 기준이 되고, 확정하면 그 밤 일정 끝에 숙소로 들어간다(src/recs/stay.ts) */
  stays?: DraftStay[]
}
export interface DraftStay {
  id: string
  name: string
  /** 'g:<구글 장소 ID>' 또는 'm:<ID>' */
  venueId: string
  lat: number
  lng: number
  address?: string
  mapUrl?: string
  /** 묵는 밤: 일차 번호(0부터). n일차 밤 = n-1. 마지막 날은 밤이 없다 */
  nights: number[]
}

/** trip: 확정 여행 / draft: 작성 중인 초안 / sample: 예시 일정 둘러보기(목록에 넣지 않는다) */
export interface Orphan extends DraftItem {
  /** 원래 있던 날짜 */
  from: string
  regionId: string
  /** dates: 기간이 줄어서 / city: 도시를 바꿔서(새 도시에는 다시 넣을 수 없음) */
  why: 'dates' | 'city'
}

export type Active = { kind: 'trip' | 'draft' | 'sample'; id: string }

export interface Lib {
  v: 2
  trips: TripMeta[]
  drafts: Draft[]
  /** null 이면 홈(확정 여행 없음: 첫 방문 또는 초안만) */
  active: Active | null
  /** 초안을 열기 직전에 보던 여행(초안에서 나갈 때 돌아갈 곳) */
  lastTrip?: string
}

export const emptyLib = (): Lib => ({ v: 2, trips: [], drafts: [], active: null })

export const sharedId = (deployId: string) => `sheet:${deployId}`

export function readLib(storage: Storage): Lib {
  try {
    const raw = storage.getItem(KEY_LIB)
    const o = raw ? (JSON.parse(raw) as Lib) : null
    if (o && o.v === 2 && Array.isArray(o.trips) && Array.isArray(o.drafts)) return o
  } catch {
    /* 깨진 값이면 새로 */
  }
  return emptyLib()
}

export function writeLib(storage: Storage, lib: Lib) {
  storage.setItem(KEY_LIB, JSON.stringify(lib))
}

export function sharedMeta(deployId: string, now: number): TripMeta {
  return { id: sharedId(deployId), kind: 'shared', deployId, cacheKey: `tq.cache.${deployId}`, createdAt: now }
}
export function legacyLocalMeta(now: number): TripMeta {
  return { id: LEGACY_LOCAL_ID, kind: 'local', storeKey: LEGACY_LOCAL_KEY, cacheKey: 'tq.cache.local', createdAt: now }
}
/**
 * 예시 일정 보기 전용 자리. 여행 목록(trips)에 넣지 않아서, 예시를 보기만 해서는 확정 여행이 생기지 않는다.
 * 예시에서 찍은 도장은 이 자리에만 남는다.
 */
export const SAMPLE_ID = 'sample'
export const SAMPLE_META: TripMeta = { id: SAMPLE_ID, kind: 'local', storeKey: 'tq.sample.trip', cacheKey: 'tq.cache.sample', createdAt: 0 }

export function localMeta(id: string, now: number, fromDraft?: string): TripMeta {
  return { id, kind: 'local', storeKey: `tq.trip.${id}`, cacheKey: `tq.cache.local.${id}`, createdAt: now, fromDraft }
}

/**
 * 기존 데이터를 목록에 올린다. 몇 번을 실행해도 결과가 같다.
 * @param linkDeployId 이번에 연 주소의 #k= 값(있으면 그 공유 여행을 연다)
 * @param savedDeployId 예전에 이 기기에 기억한 배포 ID(tq.deploy)
 * @param hasLegacyLocal 예전 이 기기 여행(tq.local.trip)이 있는지
 * @param emptyLocal 'local' 자리가 예시만 띄우던 빈 자리인지(저장본·저장 대기 변경 없음). 그러면 목록에서 뺀다
 */
export function bootstrap(
  lib: Lib,
  o: { linkDeployId: string | null; savedDeployId: string | null; hasLegacyLocal: boolean; emptyLocal?: boolean; now: number },
): Lib {
  // 예전에는 여행이 없으면 빈 'local' 자리를 만들어 예시 일정을 띄웠다. 이제 그 자리는 첫 방문 홈으로 바뀐다
  const trips = lib.trips.filter((t) => !(o.emptyLocal && !o.hasLegacyLocal && t.id === LEGACY_LOCAL_ID))
  const has = (id: string) => trips.some((t) => t.id === id)
  for (const d of [o.savedDeployId, o.linkDeployId]) {
    if (d && !has(sharedId(d))) trips.push(sharedMeta(d, o.now))
  }
  if (o.hasLegacyLocal && !has(LEGACY_LOCAL_ID)) trips.push(legacyLocalMeta(o.now))

  let active = lib.active
  if (o.linkDeployId) active = { kind: 'trip', id: sharedId(o.linkDeployId) }
  const valid =
    active &&
    (active.kind === 'trip'
      ? trips.some((t) => t.id === active!.id)
      : active.kind === 'draft'
        ? lib.drafts.some((d) => d.id === active!.id && !d.confirmedTripId)
        : active.kind === 'sample')
  if (!valid) active = trips[0] ? { kind: 'trip', id: trips[0].id } : null
  const lastTrip = lib.lastTrip && trips.some((t) => t.id === lib.lastTrip) ? lib.lastTrip : undefined
  return { ...lib, trips, active, lastTrip }
}

export const openDrafts = (lib: Lib) => lib.drafts.filter((d) => !d.confirmedTripId)

export function newDraft(id: string, now: number): Draft {
  return {
    id,
    createdAt: now,
    updatedAt: now,
    step: 1,
    regionId: '',
    regionName: '',
    arrive: { date: '', time: '' },
    depart: { date: '', time: '' },
    transport: '',
    pace: '',
    prefs: [],
    topPref: '',
    pinned: [],
    days: [],
    activeDay: 0,
  }
}

/** 박·일수. 날짜가 없거나 귀국이 도착보다 빠르면 null */
export function tripLength(d: Pick<Draft, 'arrive' | 'depart'>): { nights: number; days: number } | null {
  const a = parseDate(d.arrive.date)
  const b = parseDate(d.depart.date)
  if (!a || !b) return null
  const nights = Math.round((b.getTime() - a.getTime()) / 86_400_000)
  if (nights < 0) return null
  if (nights === 0 && d.arrive.time && d.depart.time && d.depart.time <= d.arrive.time) return null
  return { nights, days: nights + 1 }
}

/**
 * 날짜가 바뀌면 일차를 다시 만든다. 같은 날짜의 담은 장소는 그대로 둔다.
 * 기간 밖으로 빠진 날에 담아 둔 장소는 버리지 않고 orphans 로 옮긴다(STEP 4 에서 알리고 사용자가 정리).
 */
export function syncDraftDays(d: Draft, mkId: () => string): Draft {
  const len = tripLength(d)
  if (!len) return d
  const days: DraftDay[] = []
  for (let i = 0; i < len.days; i++) {
    const date = addDays(d.arrive.date, i)
    days.push(d.days.find((x) => x.date === date) ?? { id: mkId(), date, items: [] })
  }
  const same = days.length === d.days.length && days.every((x, i) => x === d.days[i])
  if (same) return d
  const dropped: Orphan[] = d.days
    .filter((x) => !days.includes(x))
    .flatMap((x) => x.items.map((it) => ({ ...it, from: x.date, regionId: d.regionId, why: 'dates' as const })))
  return {
    ...d,
    days,
    activeDay: Math.min(d.activeDay, days.length - 1),
    orphans: dropped.length ? [...(d.orphans ?? []), ...dropped] : d.orphans,
  }
}

/**
 * 도시를 바꾼다. 이전 도시의 '꼭 가기'는 적용하지 않고, 일차에 담아 둔 장소는 orphans(why: city)로 옮겨 알린다.
 */
export function changeDraftCity(d: Draft, regionId: string, regionName: string): Draft {
  if (d.regionId === regionId) return d
  const moved: Orphan[] = d.days.flatMap((x) => x.items.map((it) => ({ ...it, from: x.date, regionId: d.regionId, why: 'city' as const })))
  // 예전 도시의 '꼭 가기'도 알림 목록으로(날짜에 넣은 적 없는 곳만)
  const placed = new Set(moved.map((m) => m.venueId))
  const droppedPins: Orphan[] = d.pinned
    .filter((x) => x.regionId !== regionId && !placed.has(x.venueId))
    .map((x) => ({ id: `pin-${x.venueId}`, venueId: x.venueId, name: x.name, from: '', regionId: x.regionId, why: 'city' as const }))
  return {
    ...d,
    regionId,
    regionName,
    pinned: d.pinned.filter((x) => x.regionId === regionId),
    days: d.days.map((x) => (x.items.length ? { ...x, items: [] } : x)),
    // 예전 도시의 '기간' 미정리 항목도 새 도시에는 다시 넣을 수 없다
    orphans: [...(d.orphans ?? []).map((o) => (o.regionId !== regionId ? { ...o, why: 'city' as const } : o)), ...moved, ...droppedPins],
  }
}

/** 지금 값으로 갈 수 있는 가장 먼 단계(저장된 단계보다 앞으로는 안 감). 새로고침·재접속 때 직전 유효 단계로 돌아온다 */
export function validStep(d: Draft): Draft['step'] {
  let s: Draft['step'] = 1
  for (const n of [2, 3, 4] as const) if (n <= d.step && !stepProblem(d, n - 1)) s = n
  return s
}

/** HH:MM ↔ 분 */
const toMin = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
const fmt = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const roundUp30 = (m: number) => Math.ceil(m / 30) * 30
const roundDown30 = (m: number) => Math.floor(m / 30) * 30

/**
 * 첫날·마지막 날 일정에 쓸 수 있는 시간(추정).
 * - 첫날: 도착 + 입국·짐 찾기 1시간 + 시내 이동 1시간(이동수단 미정이면 1~1.5시간으로 넓게)
 * - 마지막 날: 출발 2시간 전 공항 도착 + 공항 이동 1시간(렌터카는 반납 포함 1.5시간, 미정이면 1.5시간)
 * 실제 이동시간이 아니라 기본값이라 화면에 '추정'으로 표시한다.
 */
export interface DayWindow {
  /** 이 시각부터(첫날) 또는 이 시각까지(마지막 날) */
  at: string
  text: string
  kind: 'normal' | 'late' | 'dawn' | 'early' | 'tight'
}
export function draftWindows(d: Pick<Draft, 'arrive' | 'depart' | 'transport'>): { first?: DayWindow; last?: DayWindow; sameDay: boolean; estimate: string } {
  const len = tripLength(d)
  const sameDay = len?.nights === 0
  const undecided = !d.transport || d.transport === 'undecided'
  const inBuf = undecided ? 150 : 120
  const outBuf = d.transport === 'transit' ? 180 : 210
  const estimate = undecided
    ? '이동수단이 미정이라 공항 이동을 넉넉히 잡은 추정치예요. 정하면 다시 계산해요.'
    : `입국·공항 이동 ${inBuf / 60}시간, 귀국 전 ${outBuf / 60}시간을 잡은 추정치예요.`
  const a = toMin(d.arrive.time)
  const b = toMin(d.depart.time)
  let first: DayWindow | undefined
  let last: DayWindow | undefined
  if (a != null) {
    const from = roundUp30(a + inBuf)
    if (a < 5 * 60) first = { at: fmt(Math.max(from, 8 * 60)), text: '새벽 도착이라 숙소 체크인 전이에요. 짐 보관 후 아침부터 가볍게.', kind: 'dawn' }
    else if (from >= 20 * 60) first = { at: fmt(Math.min(from, 23 * 60 + 30)), text: '늦은 도착이라 첫날은 숙소 이동과 저녁 정도만.', kind: 'late' }
    else first = { at: fmt(from), text: `도착 후 입국·공항 이동을 고려해 ${fmt(from)}쯤부터`, kind: 'normal' }
  }
  if (b != null) {
    const until = roundDown30(b - outBuf)
    if (until <= 9 * 60) last = { at: fmt(Math.max(until, 0)), text: '이른 귀국이라 마지막 날은 공항 이동만.', kind: 'early' }
    else last = { at: fmt(until), text: `귀국편 탑승 준비를 고려해 ${fmt(until)}쯤까지`, kind: 'normal' }
  }
  if (sameDay && a != null && b != null && roundDown30(b - outBuf) - roundUp30(a + inBuf) < 120) {
    last = { at: last?.at ?? '', text: '같은 날 귀국이라 시내에서 쓸 시간이 2시간도 안 돼요.', kind: 'tight' }
  }
  return { first, last, sameDay, estimate }
}

/** 다음 단계로 갈 수 있는지. 문제가 있으면 그 이유 */
export function stepProblem(d: Draft, step: number): string {
  if (step >= 1 && !d.regionId) return '여행지를 골라 주세요.'
  if (step >= 2) {
    if (!d.arrive.date || !d.depart.date) return '도착·귀국 날짜를 넣어 주세요.'
    if (!tripLength(d)) return '귀국편이 도착보다 늦어야 해요.'
    if (!d.pace) return '여행 속도를 골라 주세요.'
  }
  return ''
}

export const confirmedTripId = (draftId: string) => `t-${draftId}`

/** 초안 → 확정 여행 내용. 같은 초안이면 같은 결과 */
/** times: 확정할 때 계산한 방문 시각(항목 ID → HH:MM). 없으면 정한 시각만 */
export function draftToTrip(d: Draft, times?: Map<string, string>): Trip {
  const len = tripLength(d)
  const n = len?.days ?? 1
  const name = d.regionName || regionById(d.regionId)?.ko || '새 여행'
  const days = (d.days.length ? d.days : [{ id: 'd1', date: d.arrive.date, items: [] }]).map((day, i) => {
    // 장소 사전에 있는 곳이면 종류·대략 위치·메모를 함께(우리 자료)
    const places: Place[] = day.items.map((it) => {
      const s = spotById(it.venueId)?.spot
      const kind: Place['kind'] = s?.kind ?? (it.cat === 'shop' ? 'shop' : it.cat === 'food' || it.cat === 'cafe' ? 'food' : 'sight')
      return {
        id: it.id,
        venueId: it.venueId,
        time: it.time || times?.get(it.id) || '',
        kind,
        name: it.name,
        localName: s?.ja,
        memo: it.memo,
        note: s?.note,
        stayMin: it.stayMin,
        lat: s?.lat ?? it.lat,
        lng: s?.lng ?? it.lng,
        address: it.address,
        mapUrl: it.mapUrl,
      }
    })
    if (i === 0 && d.arrive.time)
      places.unshift({ id: `${day.id}-arrive`, time: d.arrive.time, kind: 'flight', name: `${name} 도착` })
    if (i === n - 1 && d.depart.time)
      places.push({ id: `${day.id}-depart`, time: d.depart.time, kind: 'flight', name: `${name} 출발` })
    // 그날 밤 묵는 숙소를 일정 끝에(시각 없음 → 시간순 정렬에서도 맨 뒤)
    const st = i < d.days.length - 1 ? d.stays?.find((s) => s.nights.includes(i)) : undefined
    if (st)
      places.push({ id: `${day.id}-stay`, venueId: st.venueId, time: '', kind: 'stay', name: st.name, lat: st.lat, lng: st.lng, address: st.address, mapUrl: st.mapUrl })
    return { id: day.id, date: day.date, title: i === 0 ? '도착일' : i === n - 1 && n > 1 ? '귀국일' : day.free && !day.items.length ? '자유 일정' : '', places }
  })
  return {
    id: confirmedTripId(d.id),
    regionId: d.regionId,
    title: n > 1 ? `${name} ${n - 1}박 ${n}일` : `${name} 당일치기`,
    tagline: `${name}에서 도장 모으는 여행`,
    travelers: '',
    region: name,
    isSample: false,
    routeIsExample: false,
    cover: { image: '', credit: '' },
    days,
    expenses: [],
    checklist: [],
    vouchers: [],
  }
}

/**
 * 초안을 확정한다. 이미 확정한 초안이면 기존 여행을 그대로 돌려준다(중복 없음).
 * 저장에 실패하면 Error 를 던지고 목록·초안은 바뀌지 않는다.
 */
export function confirmDraft(lib: Lib, draftId: string, storage: Storage, now: number, times?: Map<string, string>): { lib: Lib; tripId: string } {
  const d = lib.drafts.find((x) => x.id === draftId)
  if (!d) throw new Error('초안을 찾지 못했어요.')
  const tripId = d.confirmedTripId ?? confirmedTripId(d.id)
  const exists = lib.trips.find((t) => t.id === tripId)
  if (exists && storage.getItem(exists.storeKey!) !== null) {
    return { lib: { ...lib, drafts: lib.drafts.map((x) => (x.id === draftId ? { ...x, confirmedTripId: tripId } : x)), active: { kind: 'trip', id: tripId } }, tripId }
  }
  const meta = exists ?? localMeta(tripId, now, d.id)
  try {
    storage.setItem(meta.storeKey!, JSON.stringify(draftToTrip(d, times)))
  } catch {
    throw new Error('이 기기 저장 공간이 부족해서 확정하지 못했어요. 초안은 그대로 있어요.')
  }
  return {
    lib: {
      ...lib,
      trips: exists ? lib.trips : [...lib.trips, meta],
      drafts: lib.drafts.map((x) => (x.id === draftId ? { ...x, confirmedTripId: tripId, updatedAt: now } : x)),
      active: { kind: 'trip', id: tripId },
    },
    tripId,
  }
}

/** 목록에 보여 줄 요약. 기기 캐시나 저장본에서 읽는다 */
export interface TripSummary {
  title: string
  region: string
  start: string
  end: string
  isSample: boolean
}
export function summarize(meta: TripMeta, storage: Storage): TripSummary | null {
  const read = (k?: string) => {
    if (!k) return null
    try {
      const raw = storage.getItem(k)
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }
  const c = read(meta.cacheKey)
  const t: Trip | null = c?.trip ?? read(meta.storeKey)
  if (!t || !Array.isArray(t.days)) return null
  return {
    title: t.title,
    region: t.region,
    start: t.days[0]?.date ?? '',
    end: t.days[t.days.length - 1]?.date ?? '',
    isSample: !!t.isSample,
  }
}
