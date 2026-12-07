import { summarize, type Draft, type TripMeta } from './library'
import { regionById } from './regions'

/** 여행 목록·초안 한 줄 설명 */
const STEP_KO = ['', '여행지', '여행 일정', '여행 취향', '조건 확인']

export const placeKo = (m: TripMeta) => (m.kind === 'shared' ? '공유 중 · 구글 시트' : '이 기기에만 저장')

export function tripLine(m: TripMeta) {
  const s = summarize(m, localStorage)
  if (!s) return { title: m.kind === 'shared' ? '공유 여행' : '이 기기 여행', sub: placeKo(m) }
  const when = dotRange(s.start, s.end)
  return { title: s.title || '새 여행', sub: [when, s.isSample ? '예시 일정' : '', placeKo(m)].filter(Boolean).join(' · ') }
}

export function draftLine(d: Draft) {
  const where = d.regionName || regionById(d.regionId)?.ko || '여행지 미정'
  const when = dotRange(d.arrive.date, d.depart.date)
  return { title: `${where} 초안`, sub: [when, `${STEP_KO[d.step]}까지 작성`, '이 기기에만 저장'].filter(Boolean).join(' · ') }
}


/** 가장 최근에 고친 초안 */
export const latestDraft = (drafts: Draft[]) => drafts.reduce<Draft | undefined>((a, d) => (!a || d.updatedAt > a.updatedAt ? d : a), undefined)

/** 2027. 1. 10 – 1. 13 (해가 바뀌면 뒤에도 연도) */
export function dotRange(start: string, end: string) {
  const a = /^(\d{4})-(\d{2})-(\d{2})$/.exec(start)
  const b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(end)
  if (!a) return ''
  const f = (m: RegExpExecArray, y: boolean) => `${y ? `${m[1]}. ` : ''}${+m[2]}. ${+m[3]}`
  if (!b || end === start) return f(a, true)
  return `${f(a, true)} – ${f(b, a[1] !== b[1])}`
}
