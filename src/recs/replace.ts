import type { Place, Trip, Voucher } from '../types'
import { catOf, type Cat } from './cats'
import { closedOn, km, type Cand } from './engine'

/**
 * 09 · 현지에서 장소 바꾸기·건너뛰기(순수 함수).
 * - 바꾸면 새 방문 항목(새 id)으로 넣는다. 예전 장소의 메모·사진·도장·예약 연결이 새 가게 것으로 둔갑하지 않게.
 * - 시각은 그대로 둔다(그 시간대에 갈 곳을 바꾸는 것).
 * - 건너뛰기는 방문(done)과 따로. 도장으로 세지 않는다.
 */

export type Transport = 'transit' | 'car' | 'undecided'
type Pos = { lat: number; lng: number }
export const posOf = (p: { lat?: number | null; lng?: number | null } | null | undefined): Pos | null =>
  p && p.lat != null && p.lng != null && !Number.isNaN(p.lat) && !Number.isNaN(p.lng) ? { lat: p.lat, lng: p.lng } : null

/** 일정 장소 → 장소 고르기 분류. 항공·숙소·교통은 관광으로 본다 */
export const catOfPlace = (p: Place): Cat => catOf(p.kind, [], p.name) ?? 'see'

export const toMin = (t?: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
const r5 = (m: number) => Math.ceil(m / 5) * 5

export interface LegEst {
  km: number
  /** 이동 여유(분, 직선거리로 잡은 추정) */
  min: number
  walk: boolean
}
/** 직선거리 이동 여유(추정). 07단계 검토 화면과 같은 기준. 위치를 모르면 null */
export function legEst(a: Pos | null, b: Pos | null, t: Transport): LegEst | null {
  if (!a || !b) return null
  const d = km(a, b)
  if (d < 0.8 && t !== 'car') return { km: d, min: r5(Math.max(5, d * 15)), walk: true }
  const min = t === 'car' ? 10 + d * 2 : t === 'transit' ? 15 + d * 4 : 20 + d * 4
  return { km: d, min: Math.min(180, r5(min)), walk: false }
}

export interface Compare {
  c: Cand
  sameCat: boolean
  /** 출발점 → 후보 */
  a: LegEst | null
  /** 후보 → 다음 장소(다음 장소가 없으면 null) */
  b: LegEst | null
  /** 이 날 휴무 true / 영업 false / 모름 null */
  closed: boolean | null
  /** 다음 일정 시각에 늦을 수 있음(추정). 계산할 수 없으면 null */
  late: boolean | null
}

/**
 * 후보 비교. 같은 분류 먼저, 휴무는 뒤로, 그 안에서는 출발점에서 가까운 순.
 * startMin: 출발 시각(분). 모르면 null → 늦음 판단 안 함
 */
export function compareCands(
  list: Cand[],
  o: { from: Pos | null; next: Place | null; cat: Cat; date: string; startMin: number | null; transport: Transport; exclude: Set<string>; excludePos?: Pos[] },
): Compare[] {
  const nextPos = posOf(o.next)
  const nextAt = toMin(o.next?.time)
  const rows = list
    .filter((c) => !o.exclude.has(c.id) && !o.exclude.has(c.name))
    // 이름이 조금 달라도 같은 자리(60m 안)면 이미 일정에 있는 곳으로 본다
    .filter((c) => {
      const cp = posOf(c)
      return !cp || !(o.excludePos ?? []).some((q) => km(q, cp) < 0.06)
    })
    .map((c): Compare => {
      const cp = posOf(c)
      const a = legEst(o.from, cp, o.transport)
      const b = o.next ? legEst(cp, nextPos, o.transport) : null
      const closed = c.google ? closedOn(c.google.hours, o.date) : null
      let late: boolean | null = null
      if (o.next && nextAt != null && o.startMin != null && a && b) late = o.startMin + a.min + c.stay + b.min > nextAt
      return { c, sameCat: c.cat === o.cat, a, b, closed, late }
    })
  const dist = (x: Compare) => x.a?.km ?? 999
  return rows.sort((x, y) => Number(y.sameCat) - Number(x.sameCat) || Number(x.closed === true) - Number(y.closed === true) || dist(x) - dist(y))
}

/** 후보 → 새 방문 항목. 시각만 이어받는다 */
export function candToPlace(c: Cand, id: string, time: string): Place {
  return {
    id,
    time,
    kind: c.kind,
    name: c.name,
    localName: c.ja,
    venueId: c.id,
    note: c.ours?.note,
    stayMin: c.stay,
    lat: c.lat ?? null,
    lng: c.lng ?? null,
    address: c.google?.address,
    mapUrl: c.google?.mapsUri,
  }
}

/** 장소 바꾸기. 예전 장소에 연결한 예약은 연결을 푼다(새 가게 예약으로 보이지 않게) */
export function replacePlace(t: Trip, dayIdx: number, placeId: string, next: Place): { trip: Trip; unlinked: Voucher[] } {
  const unlinked = (t.vouchers ?? []).filter((v) => v.placeId === placeId)
  const trip: Trip = {
    ...t,
    days: t.days.map((d, i) => (i !== dayIdx ? d : { ...d, places: d.places.map((p) => (p.id === placeId ? next : p)) })),
    vouchers: unlinked.length ? (t.vouchers ?? []).map((v) => (v.placeId === placeId ? { ...v, placeId: undefined } : v)) : t.vouchers,
  }
  return { trip, unlinked }
}

/** 이번 장소 건너뛰기(또는 되살리기). 도장 받은 곳은 건너뛸 수 없다 */
export function skipPlace(t: Trip, dayIdx: number, placeId: string, on: boolean): Trip {
  return {
    ...t,
    days: t.days.map((d, i) =>
      i !== dayIdx ? d : { ...d, places: d.places.map((p) => (p.id === placeId && !p.done ? { ...p, skipped: on || undefined } : p)) },
    ),
  }
}
