import { useEffect, useMemo, useState } from 'react'
import { extReady, fetchDayInfo, type DayInfoRes, type DayPt, type Hours, type Leg } from './ext'
import type { Place } from './types'
import { hasPos } from './util'

/**
 * 내 일정의 '하루 정보': 장소 사이 실제 이동 시간(구글 Routes)과 장소별 영업시간(구글 Places).
 * - 건너뛴 장소는 빼고 이어지는 순서로 구간을 잡는다.
 * - 받은 값은 기기에 3일 보관(여행 중 오프라인이어도 보이게). 서버 오류가 섞이면 10분만 보관.
 * - 연결 전·오프라인이면 아무것도 부르지 않고 직선거리 표시로 남는다.
 */
export type MoveMode = 'car' | 'transit'
const KEY = 'tq.dayinfo.v1.'
const TTL = 3 * 24 * 3600 * 1000
const TTL_ERR = 10 * 60 * 1000

export interface DayInfo {
  status: 'off' | 'loading' | 'ok' | 'error'
  msg?: string
  /** 장소 ID → 그 장소로 오는 구간 */
  legTo: Map<string, Leg>
  /** 장소 ID → 영업시간 */
  hours: Map<string, Hours>
}

/** 영업시간을 볼 종류(항공·이동·숙소는 이름·ID 를 보내지 않아 영업시간을 묻지 않는다) */
const HOURS_KINDS = new Set<Place['kind']>(['food', 'sight', 'shop'])
export const ptOf = (p: Place): DayPt => {
  const ask = HOURS_KINDS.has(p.kind)
  return {
    n: ask ? p.name : '',
    lat: hasPos(p) ? p.lat! : null,
    lng: hasPos(p) ? p.lng! : null,
    ...(ask && p.venueId?.startsWith('g:') ? { g: p.venueId.slice(2) } : {}),
  }
}

const hash = (s: string) => {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

function readCache(k: string): DayInfoRes | null {
  try {
    const v = JSON.parse(localStorage.getItem(KEY + k) || 'null') as { t: number; ttl: number; r: DayInfoRes } | null
    return v && Date.now() - v.t < v.ttl ? v.r : null
  } catch {
    return null
  }
}
function writeCache(k: string, r: DayInfoRes) {
  try {
    const bad = !!(r.errors.route || r.errors.hours)
    localStorage.setItem(KEY + k, JSON.stringify({ t: Date.now(), ttl: bad ? TTL_ERR : TTL, r }))
    // 오래된 것 정리(30개 넘으면 오래된 것부터)
    const keys = Object.keys(localStorage).filter((x) => x.startsWith(KEY))
    if (keys.length > 30) {
      const aged = keys.map((x) => ({ x, t: (JSON.parse(localStorage.getItem(x) || '{}') as { t?: number }).t ?? 0 })).sort((a, b) => a.t - b.t)
      aged.slice(0, keys.length - 30).forEach((a) => localStorage.removeItem(a.x))
    }
  } catch {
    /* 저장 공간이 차면 기기 보관만 건너뛴다 */
  }
}

/** 하루 묶음: 장소 ID 와 보낼 점(순서 같음) */
export interface DayGroup {
  ids: string[]
  pts: DayPt[]
}

function build(ids: string[], got: { r?: DayInfoRes; err?: string } | undefined, ready: boolean, empty: boolean): DayInfo {
  const legTo = new Map<string, Leg>()
  const hours = new Map<string, Hours>()
  if (!ready || empty) return { status: 'off', legTo, hours }
  if (!got) return { status: 'loading', legTo, hours }
  if (got.err) return { status: 'error', msg: got.err, legTo, hours }
  const r = got.r!
  ids.forEach((id, i) => {
    const h = r.places[i]
    if (h) hours.set(id, h)
    const l = i > 0 ? r.legs[i - 1] : null
    if (l) legTo.set(id, l)
  })
  return { status: 'ok', msg: r.errors.route || r.errors.hours, legTo, hours }
}

/** 여러 날을 한 번에(초안 전체 검토용). 날마다 따로 부르고 따로 보관한다 */
export function useDaysInfo(groups: DayGroup[], mode: MoveMode): DayInfo[] {
  const keys = groups.map((g) => (g.pts.length ? hash(mode + JSON.stringify(g.pts)) : ''))
  const sig = keys.join('|')
  const ready = extReady()
  const [got, setGot] = useState<Record<string, { r?: DayInfoRes; err?: string }>>({})

  useEffect(() => {
    if (!ready) return
    let alive = true
    groups.forEach((g, i) => {
      const k = keys[i]
      if (!k || got[k]) return
      const hit = readCache(k)
      if (hit) return void setGot((s) => ({ ...s, [k]: { r: hit } }))
      if (!navigator.onLine) return
      fetchDayInfo(g.pts, mode).then(
        (r) => {
          writeCache(k, r)
          if (alive) setGot((s) => ({ ...s, [k]: { r } }))
        },
        (e: Error) => alive && setGot((s) => ({ ...s, [k]: { err: e.message || '불러오지 못했어요.' } })),
      )
    })
    return () => {
      alive = false
    }
  }, [sig, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  return useMemo(
    () => groups.map((g, i) => build(g.ids, got[keys[i]], ready, !keys[i])),
    [sig, got, ready], // eslint-disable-line react-hooks/exhaustive-deps
  )
}

export function useDayInfo(places: Place[], mode: MoveMode): DayInfo {
  const groups = useMemo(() => {
    const live = places.filter((p) => !p.skipped)
    return [{ ids: live.map((p) => p.id), pts: live.map(ptOf) }]
  }, [places])
  return useDaysInfo(groups, mode)[0]
}

/**
 * 거리·상점가·해변처럼 '문 여는 시간'이 따로 없는 곳.
 * 구글에 적힌 시간이 상인회 사무소나 일부 가게 기준일 때가 많아(예: 국제거리 '토·일 휴무') 휴무·영업 경고를 하지 않는다.
 */
const OPEN_AREA = /(거리|상점가|골목|해변|비치|해수욕장|산책로|공원|通り|商店街|横丁|ビーチ|海岸|海浜)/
export const isOpenArea = (p: { name: string; localName?: string }) => OPEN_AREA.test(`${p.name} ${p.localName ?? ''}`)

/** 'HH:MM' → 분 */
export const hm = (t?: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
/** 체류를 정하지 않았을 때 종류별로 보는 시간(분). 항공은 입국·짐 찾기, 기차는 내려서 나오기 */
export const DEFAULT_STAY: Record<Place['kind'], number> = { flight: 30, train: 10, stay: 20, food: 60, sight: 60, shop: 45 }
/**
 * 앞 장소 시작 시각 + 체류 + 실제 이동 시간이 이번 장소 시각을 넘는 분. slack(기본 5분) 이하·모르면 0.
 * 체류를 직접 정하지 않아 기본값으로 볼 때는 화면에서 slack 10분으로 너그럽게 본다.
 * (체류를 모르면 60분으로 본다 — 화면에서는 DEFAULT_STAY 로 종류별 값을 넘긴다)
 */
export function lateBy(prevTime: string | undefined, prevStay: number | undefined, legMin: number, time: string | undefined, slack = 5): number {
  const a = hm(prevTime)
  const b = hm(time)
  if (a == null || b == null || b < a) return 0
  const late = a + (prevStay ?? 60) + legMin - b
  return late > slack ? late : 0
}

// ───────── 영업 상태 ─────────
export type OpenState = 'open' | 'outside' | 'closed' | 'shut' | null
const WEEK = 7 * 1440

/** 그 날짜·시각에 열려 있는지. closed = 그 날 휴무, outside = 그 날 열지만 그 시각엔 아님, shut = 휴업·폐업 */
export function openState(h: Hours | null | undefined, date: string, time = ''): OpenState {
  if (!h) return null
  if (h.status === 'CLOSED_PERMANENTLY' || h.status === 'CLOSED_TEMPORARILY') return 'shut'
  const ps = h.periods ?? []
  if (!ps.length || !date) return null
  if (ps.length === 1 && ps[0].o && !ps[0].c) return 'open' // 24시간
  const day = new Date(date + 'T12:00:00').getDay()
  const spans = ps
    .filter((p) => p.o && p.c)
    .map((p) => {
      const o = p.o![0] * 1440 + p.o![1] * 60 + p.o![2]
      let c = p.c![0] * 1440 + p.c![1] * 60 + p.c![2]
      if (c <= o) c += WEEK
      return [o, c] as const
    })
  const inSpan = (t: number) => spans.some(([o, c]) => (o <= t && t < c) || (o <= t + WEEK && t + WEEK < c))
  // 그 날 하루 중 한 번이라도 열려 있는지(30분 간격으로 본다)
  let anyOpen = false
  for (let m = 0; m < 1440 && !anyOpen; m += 30) anyOpen = inSpan(day * 1440 + m)
  if (!anyOpen) return 'closed'
  const tm = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!tm) return 'open'
  return inSpan(day * 1440 + Number(tm[1]) * 60 + Number(tm[2])) ? 'open' : 'outside'
}

const WD = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']
const WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
/** 그 날 요일의 영업시간 글(예: '오전 11:00~오후 10:00'). 모르면 '' */
export function hoursLine(h: Hours | null | undefined, date: string): string {
  if (!h?.hours?.length || !date) return ''
  const d = new Date(date + 'T12:00:00').getDay()
  const line = h.hours.find((x) => x.startsWith(WD[d]) || x.startsWith(WD_EN[d]))
  // 구글 문구의 '오전 12:00'(자정)은 헷갈려서 '자정'으로 바꿔 보여 준다
  return line ? line.replace(/^[^:：]+[:：]\s*/, '').replace(/오전 12:00/g, '자정').replace(/12:00\s*AM/gi, 'midnight') : ''
}

export const LEG_ICON: Record<Leg['mode'], string> = { walk: '🚶', drive: '🚗', transit: '🚃' }
export const LEG_KO: Record<Leg['mode'], string> = { walk: '도보', drive: '차', transit: '대중교통' }

/** 구글 인코딩 경로선 → [위도, 경도] 목록 */
export function decodeLine(enc: string): [number, number][] {
  const out: [number, number][] = []
  let i = 0
  let lat = 0
  let lng = 0
  while (i < enc.length) {
    for (const which of [0, 1]) {
      let shift = 0
      let result = 0
      let b: number
      do {
        b = enc.charCodeAt(i++) - 63
        result |= (b & 0x1f) << shift
        shift += 5
      } while (b >= 0x20 && i < enc.length)
      const v = result & 1 ? ~(result >> 1) : result >> 1
      if (which === 0) lat += v
      else lng += v
    }
    out.push([lat / 1e5, lng / 1e5])
  }
  return out
}
