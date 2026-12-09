import type { Draft, DraftStay, Transport } from '../library'
import { km } from './engine'

/**
 * 숙소 기준점(선택). 장소 고르기에서 '숙소에서 얼마나 먼지'를 보여 주고, 이 날 담은 곳이 없을 때 추천 기준이 된다.
 * 거리는 직선거리로만 대략 잡는다(후보 수십 곳을 실제 경로로 묻지 않음). 그래서 분 단위 대신 구간으로 보여 준다.
 */

/** 묵는 밤 수(마지막 날은 밤이 없다) */
export const nightCount = (d: Pick<Draft, 'days'>) => Math.max(0, d.days.length - 1)

/** 이 날의 숙소: 그날 밤 묵는 곳, 없으면 전날 밤 묵은 곳(체크아웃 날) */
export function stayFor(d: Pick<Draft, 'days' | 'stays'>, di: number): { stay: DraftStay; tonight: boolean } | null {
  const list = d.stays ?? []
  const n = nightCount(d)
  const tonight = di < n ? list.find((s) => s.nights.includes(di)) : undefined
  if (tonight) return { stay: tonight, tonight: true }
  const prev = di > 0 ? list.find((s) => s.nights.includes(di - 1) && di - 1 < n) : undefined
  return prev ? { stay: prev, tonight: false } : null
}

/** 숙소를 넣거나 바꾼다. 고른 밤은 다른 숙소에서 빠지고, 밤이 하나도 없는 숙소는 지운다. */
export function putStay(d: Draft, stay: DraftStay): Draft {
  const n = nightCount(d)
  const nights = [...new Set(stay.nights)].filter((x) => x >= 0 && x < n).sort((a, b) => a - b)
  const others = (d.stays ?? [])
    .filter((s) => s.id !== stay.id)
    .map((s) => ({ ...s, nights: s.nights.filter((x) => !nights.includes(x)) }))
  const next = [...others, { ...stay, nights }].filter((s) => s.nights.length > 0)
  return { ...d, stays: next }
}

export function dropStay(d: Draft, id: string): Draft {
  return { ...d, stays: (d.stays ?? []).filter((s) => s.id !== id) }
}

/** 아직 숙소가 정해지지 않은 밤 */
export function freeNights(d: Draft, exceptId = ''): number[] {
  const taken = new Set((d.stays ?? []).filter((s) => s.id !== exceptId).flatMap((s) => s.nights))
  return Array.from({ length: nightCount(d) }, (_, i) => i).filter((i) => !taken.has(i))
}

export interface Band {
  km: number
  /** 대략 걸리는 분(직선 × 도로 보정 ÷ 평균 속도) */
  min: number
  label: string
  mode: string
}

/**
 * 직선거리 → 대략 이동 구간. 섬·다리·고속도로 때문에 2배까지 틀릴 수 있어 숫자 대신 구간으로 쓴다.
 * 차: 도로 1.3배 ÷ 시속 40km + 5분, 대중교통: 1.3배 ÷ 시속 22km + 10분(기다림), 1km 안은 걷기.
 */
export function homeBand(dist: number, transport: Transport | ''): Band {
  if (dist < 1) return { km: dist, min: Math.max(1, Math.round(dist * 15)), label: '걸어서 가까움', mode: '걷기' }
  const transit = transport === 'transit'
  const min = Math.round(((dist * 1.3) / (transit ? 22 : 40)) * 60 + (transit ? 10 : 5))
  const label = min <= 15 ? '15분 안쪽' : min <= 35 ? '30분권' : min <= 70 ? '1시간권' : '1시간 넘음'
  return { km: dist, min, label, mode: transit ? '대중교통' : '차' }
}

export const stayDist = (stay: Pick<DraftStay, 'lat' | 'lng'>, p: { lat?: number | null; lng?: number | null }) =>
  p.lat != null && p.lng != null ? km(stay, { lat: p.lat, lng: p.lng }) : null
