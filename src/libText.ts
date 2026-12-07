import { summarize, type Draft, type TripMeta } from './library'
import { regionById } from './regions'
import { shortDate } from './util'

/** 여행 목록·초안 한 줄 설명 */
const STEP_KO = ['', '여행지', '여행 일정', '여행 취향', '조건 확인']

export const placeKo = (m: TripMeta) => (m.kind === 'shared' ? '공유 중 · 구글 시트' : '이 기기에만 저장')

export function tripLine(m: TripMeta) {
  const s = summarize(m, localStorage)
  if (!s) return { title: m.kind === 'shared' ? '공유 여행' : '이 기기 여행', sub: placeKo(m) }
  const when = s.start ? `${shortDate(s.start)} – ${shortDate(s.end)}` : ''
  return { title: s.title || '새 여행', sub: [when, s.isSample ? '예시 일정' : '', placeKo(m)].filter(Boolean).join(' · ') }
}

export function draftLine(d: Draft) {
  const where = d.regionName || regionById(d.regionId)?.ko || '여행지 미정'
  const when = d.arrive.date ? `${shortDate(d.arrive.date)}${d.depart.date ? ` – ${shortDate(d.depart.date)}` : ''}` : ''
  return { title: `${where} 초안`, sub: [when, `${STEP_KO[d.step]}까지 작성`, '이 기기에만 저장'].filter(Boolean).join(' · ') }
}

