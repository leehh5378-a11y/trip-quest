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
}
export interface DraftDay {
  id: string
  date: string
  items: DraftItem[]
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
  pinned: { venueId: string; name: string; regionId: string }[]
  days: DraftDay[]
  activeDay: number
  /** 확정해서 만든 여행 ID. 있으면 다시 확정해도 새로 만들지 않는다 */
  confirmedTripId?: string
}

/** trip: 확정 여행 / draft: 작성 중인 초안 / sample: 예시 일정 둘러보기(목록에 넣지 않는다) */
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

/** 날짜가 바뀌면 일차를 다시 만든다. 같은 날짜의 담은 장소는 그대로 둔다. */
export function syncDraftDays(d: Draft, mkId: () => string): Draft {
  const len = tripLength(d)
  if (!len) return d
  const days: DraftDay[] = []
  for (let i = 0; i < len.days; i++) {
    const date = addDays(d.arrive.date, i)
    days.push(d.days.find((x) => x.date === date) ?? { id: mkId(), date, items: [] })
  }
  const same = days.length === d.days.length && days.every((x, i) => x === d.days[i])
  return same ? d : { ...d, days, activeDay: Math.min(d.activeDay, days.length - 1) }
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
export function draftToTrip(d: Draft): Trip {
  const len = tripLength(d)
  const n = len?.days ?? 1
  const name = d.regionName || regionById(d.regionId)?.ko || '새 여행'
  const days = (d.days.length ? d.days : [{ id: 'd1', date: d.arrive.date, items: [] }]).map((day, i) => {
    const places: Place[] = day.items.map((it) => ({ id: it.id, venueId: it.venueId, time: '', kind: 'sight', name: it.name }))
    if (i === 0 && d.arrive.time)
      places.unshift({ id: `${day.id}-arrive`, time: d.arrive.time, kind: 'flight', name: `${name} 도착` })
    if (i === n - 1 && d.depart.time)
      places.push({ id: `${day.id}-depart`, time: d.depart.time, kind: 'flight', name: `${name} 출발` })
    return { id: day.id, date: day.date, title: i === 0 ? '도착일' : i === n - 1 && n > 1 ? '귀국일' : '', places }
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
export function confirmDraft(lib: Lib, draftId: string, storage: Storage, now: number): { lib: Lib; tripId: string } {
  const d = lib.drafts.find((x) => x.id === draftId)
  if (!d) throw new Error('초안을 찾지 못했어요.')
  const tripId = d.confirmedTripId ?? confirmedTripId(d.id)
  const exists = lib.trips.find((t) => t.id === tripId)
  if (exists && storage.getItem(exists.storeKey!) !== null) {
    return { lib: { ...lib, drafts: lib.drafts.map((x) => (x.id === draftId ? { ...x, confirmedTripId: tripId } : x)), active: { kind: 'trip', id: tripId } }, tripId }
  }
  const meta = exists ?? localMeta(tripId, now, d.id)
  try {
    storage.setItem(meta.storeKey!, JSON.stringify(draftToTrip(d)))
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
