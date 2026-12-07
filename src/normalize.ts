import { regionFromName } from './regions'
import { sampleTrip } from './sample'
import type { Expense, Trip } from './types'

/** 경비 dayId: 여행 전 */
export const PRE = 'pre'
/** 경비 day 숫자: 날짜 없음(지운 날). Apps Script 의 MAX_DAYS 와 같아 서버를 왕복해도 남는다. */
export const NO_DAY = 60

export interface NormalizeOpts {
  /**
   * 일차 ID 를 순서대로(d1, d2…) 다시 매긴다. 공유 여행용.
   * 지금 서버(Apps Script)는 일차 ID 를 저장하지 않아서, 모든 기기가 같은 규칙으로 매겨야 병합이 맞는다.
   */
  positional: boolean
}

/**
 * 여행을 현재 형식으로 맞춘다. 몇 번을 다시 돌려도 결과가 같다.
 * - 일차 ID 부여
 * - 경비의 날짜 기준을 숫자 순서에서 일차 ID 로 바꾸고, 숫자(day)는 ID 에서 다시 계산
 *   → 날을 옮기거나 지워도 다른 날 지출로 바뀌지 않는다. 지운 날의 지출은 '날짜 없음'으로 남는다.
 * - 지역 ID
 */
export function normalizeTrip(t: Trip, opts: NormalizeOpts): Trip {
  const oldIds = t.days.map((d) => d.id)
  const used = new Set<string>()
  const newIds = t.days.map((d, i) => {
    let id: string
    if (opts.positional) id = `d${i + 1}`
    else if (d.id && !used.has(d.id)) id = d.id
    else {
      id = `d${i + 1}`
      for (let k = 2; used.has(id) || oldIds.includes(id); k++) id = `d${i + 1}-${k}`
    }
    used.add(id)
    return id
  })

  const fix = (e: Expense): Expense => {
    let dayId: string
    if (e.dayId === undefined) {
      // 구형: 숫자 순서 → 지금 그 자리의 날
      const n = Math.floor(Number(e.day))
      dayId = n === -1 ? PRE : n >= 0 && n < newIds.length ? newIds[n] : ''
    } else if (e.dayId === PRE || e.dayId === '') {
      dayId = e.dayId
    } else {
      const at = oldIds.indexOf(e.dayId)
      dayId = at >= 0 ? newIds[at] : ''
    }
    const day = dayId === PRE ? -1 : dayId === '' ? NO_DAY : newIds.indexOf(dayId)
    return e.dayId === dayId && e.day === day ? e : { ...e, dayId, day }
  }

  const days = t.days.map((d, i) => (d.id === newIds[i] ? d : { ...d, id: newIds[i] }))
  const expenses = t.expenses?.map(fix)
  const regionId = t.regionId || regionFromName(t.region)?.id
  const out: Trip = { ...t, days }
  if (expenses) out.expenses = expenses
  if (regionId) out.regionId = regionId
  return out
}

/** Bag 등에서 일차 숫자로 고를 때 쓰는 dayId */
export function dayIdAt(t: Trip, index: number): string {
  if (index === -1) return PRE
  return t.days[index]?.id ?? ''
}

// ── 백업 파일 ──

export const BACKUP_FORMAT = 'trip-quest'
export const BACKUP_VERSION = 2

export interface BackupV2 {
  format: typeof BACKUP_FORMAT
  version: number
  exportedAt: string
  trip: Trip
}

export function toBackup(t: Trip, now = new Date()): BackupV2 {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: now.toISOString(), trip: t }
}

/**
 * 백업 파일 읽기. 구형(Trip 그대로)과 새 형식({format, version, trip}) 둘 다 받는다.
 * 잘못된 파일이면 Error. 반환값은 아직 normalize 전이다.
 */
export function parseBackup(text: string): Trip {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('JSON 파일이 아니에요.')
  }
  if (!raw || typeof raw !== 'object') throw new Error('여행 퀘스트 파일이 아니에요.')
  const o = raw as Record<string, unknown>
  let t: unknown = o
  if (o.format === BACKUP_FORMAT) {
    if (typeof o.version !== 'number' || o.version > BACKUP_VERSION) throw new Error('더 새 버전 앱에서 만든 파일이에요. 앱을 새로고침해 주세요.')
    t = o.trip
  }
  const trip = t as Partial<Trip> | null
  if (!trip || typeof trip !== 'object' || !Array.isArray(trip.days)) throw new Error('여행 퀘스트에서 내보낸 파일이 아니에요.')
  for (const d of trip.days) {
    if (!d || typeof d !== 'object' || !Array.isArray(d.places)) throw new Error('일정 형식이 맞지 않아요.')
  }
  const base = sampleTrip()
  return {
    ...base,
    ...trip,
    cover: { ...base.cover, ...(trip.cover ?? {}) },
    days: trip.days,
  } as Trip
}
