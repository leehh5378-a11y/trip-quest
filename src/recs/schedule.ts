import type { Draft, DraftItem } from '../library'
import { draftWindows } from '../library'
import { dayBudget, fmtMin, itemToCand, km } from './engine'
import { isOpenArea, openState } from '../dayInfo'
import type { Hours, Leg as RealLeg } from '../ext'

/**
 * 전체 일정 검토(07단계): 담은 순서·체류·시각으로 그 날 방문 시각 초안을 만든다.
 * - 사용자가 정한 시각(예약 등)은 고정, 나머지는 '예상'.
 * - 이동: 구글 실제 이동 시간(real)을 받았으면 그 값 + 여유 5분, 못 받았으면 직선거리로 잡은 '여유(추정)'.
 * - 영업시간(real.hours)을 받았으면 그 날 휴무·영업시간 밖 도착을 경고한다(거리·해변 같은 곳은 제외).
 * - error: 항공 시각처럼 확실한 정보와 부딪힘(확정 전에 고쳐야 함). warn: 추정 때문에 생긴 경고(그대로 확정 가능).
 */
export type Sev = 'error' | 'warn'
export interface Issue {
  sev: Sev
  text: string
}
export interface Leg {
  /** 직선거리(km), 실제 경로면 길 거리. 위치를 모르면 없음 */
  km?: number
  /** 일정 계산에 잡은 이동 여유(분) */
  min: number
  mode: string
  /** 구글 실제 이동 시간(분). 있으면 추정이 아님 */
  real?: number
}
/** 초안 항목 ID → 구글에서 받은 구간·영업시간 */
export interface RealInfo {
  legTo: Map<string, RealLeg>
  hours: Map<string, Hours>
}
const REAL_MODE: Record<RealLeg['mode'], string> = { walk: '도보', drive: '차', transit: '대중교통' }
export interface Row {
  item: DraftItem
  start: number
  end: number
  stay: number
  /** 사용자가 정한 시각 */
  fixed: boolean
  /** 앞 장소에서 오는 구간(첫 장소는 없음) */
  leg?: Leg
  issues: Issue[]
}
export interface DayPlan {
  start: number
  end: number
  /** 첫날 항공 도착(현지) */
  arrive?: { time: string; text: string }
  /** 마지막 날 공항으로 떠날 때와 귀국편 */
  depart?: { leave: string; time: string; text: string }
  rows: Row[]
  /** 날 전체에 대한 안내·경고 */
  issues: Issue[]
}

const toMin = (t?: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t ?? '')
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}
const r5 = (m: number) => Math.ceil(m / 5) * 5
const MODE = { transit: '대중교통·도보', car: '렌터카', undecided: '이동수단 미정' } as const

/** 직선거리로 잡는 이동 여유(분). 실제 시간이 아니라 일정이 넘치는지 가늠하는 값 */
export function legFor(a: DraftItem, b: DraftItem, transport: Draft['transport']): Leg {
  const t = (transport || 'undecided') as keyof typeof MODE
  const pa = itemToCand(a)
  const pb = itemToCand(b)
  if (pa.lat == null || pa.lng == null || pb.lat == null || pb.lng == null) {
    return { min: t === 'car' ? 25 : t === 'transit' ? 30 : 35, mode: MODE[t] }
  }
  const d = km({ lat: pa.lat, lng: pa.lng }, { lat: pb.lat, lng: pb.lng })
  if (d < 0.8 && t !== 'car') return { km: d, min: r5(Math.max(5, d * 15)), mode: '도보' }
  const min = t === 'car' ? 10 + d * 2 : t === 'transit' ? 15 + d * 4 : 20 + d * 4
  return { km: d, min: Math.min(180, r5(min)), mode: MODE[t] }
}

export function planDay(d: Draft, di: number, real?: RealInfo): DayPlan {
  const day = d.days[di]
  const n = d.days.length
  const b = dayBudget(d, di, day.items.map(itemToCand))
  const w = draftWindows(d)
  const issues: Issue[] = []
  const arriveAt = di === 0 ? toMin(d.arrive.time) : null
  const departAt = di === n - 1 ? toMin(d.depart.time) : null
  const plan: DayPlan = { start: b.start, end: b.end, rows: [], issues }
  if (di === 0 && d.arrive.time) plan.arrive = { time: d.arrive.time, text: w.first?.text ?? '' }
  if (di === n - 1 && d.depart.time) plan.depart = { leave: w.last?.at ?? d.depart.time, time: d.depart.time, text: w.last?.text ?? '' }

  let t = b.start
  day.items.forEach((it, i) => {
    const rowIssues: Issue[] = []
    const stay = it.stayMin ?? 60
    const rl = i ? real?.legTo.get(it.id) : undefined
    const leg: Leg | undefined = !i
      ? undefined
      : rl
        ? { km: rl.km, min: r5(rl.min + 5), mode: (rl.alt ? '차' : REAL_MODE[rl.mode]) + '(구글)', real: rl.min }
        : legFor(day.items[i - 1], it, d.transport)
    const earliest = leg ? t + leg.min : t
    const fixedAt = toMin(it.time)
    let start = earliest
    if (fixedAt != null) {
      start = fixedAt
      if (arriveAt != null && fixedAt < arriveAt) rowIssues.push({ sev: 'error', text: `항공 도착(${d.arrive.time}) 전 시각이에요.` })
      else if (di === 0 && fixedAt < b.start) rowIssues.push({ sev: 'warn', text: `입국·공항 이동 여유(${fmtMin(b.start)}까지) 안쪽이에요.` })
      if (i && earliest > fixedAt + 5)
        rowIssues.push({ sev: 'warn', text: `앞 일정이 ${fmtMin(earliest)}쯤 끝나 정한 시각(${it.time})에 늦을 수 있어요. 순서나 체류를 바꿔 보세요.` })
    } else start = r5(earliest)
    const end = start + stay
    if (departAt != null && end > departAt) rowIssues.push({ sev: 'error', text: `귀국편 출발(${d.depart.time}) 뒤까지 이어져요.` })
    else if (end > b.end + 5)
      rowIssues.push({
        sev: 'warn',
        text: di === n - 1 && w.last ? `귀국 준비 시간(${fmtMin(b.end)}쯤)과 겹쳐요. (추정)` : `하루 끝(${fmtMin(b.end)})을 넘겨요. (추정)`,
      })
    const hrs = real?.hours.get(it.id)
    if (hrs && !isOpenArea(it)) {
      const st = openState(hrs, day.date, fmtMin(start))
      if (st === 'shut') rowIssues.push({ sev: 'warn', text: '구글에 휴업·폐업으로 나와요. 다른 곳을 권해요.' })
      else if (st === 'closed') rowIssues.push({ sev: 'warn', text: '구글에 이 날 휴무로 나와요. 다른 날로 옮기는 걸 권해요.' })
      else if (st === 'outside') rowIssues.push({ sev: 'warn', text: `${fmtMin(start)} 도착이면 영업시간 밖일 수 있어요.` })
    }
    if (leg?.real != null) {
      if (leg.real > 90) rowIssues.push({ sev: 'warn', text: `앞 장소에서 이동 ${leg.real}분(구글)이라 같은 날 다니기 어려워요. 다른 날로 옮기는 걸 권해요.` })
    } else if (leg?.km != null && leg.km > 25) rowIssues.push({ sev: 'warn', text: `앞 장소와 직선 ${Math.round(leg.km)}km라 같은 날 다니기 어려워요. 다른 날로 옮기는 걸 권해요.` })
    else if (leg?.km != null && leg.km > 12) rowIssues.push({ sev: 'warn', text: `앞 장소와 직선 ${Math.round(leg.km)}km예요. 이동시간을 길찾기로 확인해 주세요.` })
    plan.rows.push({ item: it, start, end, stay, fixed: fixedAt != null, leg, issues: rowIssues })
    t = Math.max(t, end)
  })

  if (!day.items.length && !day.free && b.end - b.start >= 60) {
    issues.push({ sev: 'warn', text: '담은 장소가 없어요. 장소를 더하거나 자유 일정으로 둘 수 있어요.' })
  }
  if (day.items.length && di === 0 && w.first?.kind === 'late') issues.push({ sev: 'warn', text: '늦은 도착이라 첫날은 숙소 이동 위주가 좋아요.' })
  if (day.items.length && di === n - 1 && w.last?.kind === 'early') issues.push({ sev: 'warn', text: '이른 귀국이라 마지막 날은 공항 이동 위주가 좋아요.' })
  if (b.maxVisits > 0 && day.items.length > b.maxVisits) issues.push({ sev: 'warn', text: `이 날 속도 기준(${b.maxVisits}곳)보다 많아요.` })
  return plan
}

export function planAll(d: Draft, real?: RealInfo): DayPlan[] {
  return d.days.map((_, i) => planDay(d, i, real))
}

export const issuesOf = (p: DayPlan) => [...p.issues, ...p.rows.flatMap((r) => r.issues)]
export const countIssues = (plans: DayPlan[], sev: Sev) => plans.reduce((s, p) => s + issuesOf(p).filter((x) => x.sev === sev).length, 0)

/** 확정할 때 쓸 방문 시각: 정한 시각은 그대로, 나머지는 예상 시각 */
export function plannedTimes(d: Draft, real?: RealInfo): Map<string, string> {
  const out = new Map<string, string>()
  planAll(d, real).forEach((p) => p.rows.forEach((r) => out.set(r.item.id, r.item.time || fmtMin(r.start))))
  return out
}
