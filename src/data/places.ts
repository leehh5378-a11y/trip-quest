import type { Kind } from '../types'
import fukuoka from './areas/fukuoka.json'
import kyoto from './areas/kyoto.json'
import okinawa from './areas/okinawa.json'
import osaka from './areas/osaka.json'
import sapporo from './areas/sapporo.json'
import tokyo from './areas/tokyo.json'

/**
 * 장소 사전(우리 자료). 도시 → 동네 → 대표 장소 + 취향 태그 + 고른 이유.
 * - 계속 늘려 가는 자료라 도시마다 JSON 파일 하나(src/data/areas/<도시ID>.json). 나중에 시트·DB 에서 만들어도 같은 형식.
 * - 구글 장소 정보(평점·사진·영업시간)는 여기 저장하지 않는다. 장소를 가리키는 googlePlaceId 만 붙일 수 있고, 내용은 쓸 때 그때그때 불러온다.
 * - 좌표는 우리가 적은 대략 위치(지도에서 동네를 묶는 용도).
 */

/** STEP 3 취향(태그 이름 그대로 저장한다) */
export const PREF_GROUPS: { id: string; ko: string; items: string[] }[] = [
  { id: 'food', ko: '먹거리', items: ['현지 음식', '라멘', '카페', '시장 먹거리'] },
  { id: 'view', ko: '풍경과 산책', items: ['바다', '노을', '골목 산책', '자연', '야경'] },
  { id: 'see', ko: '볼거리와 체험', items: ['역사', '쇼핑', '공방', '수족관'] },
  { id: 'with', ko: '함께 고려할 것', items: ['아이와', '비 오는 날'] },
]
export const PREF_TAGS = PREF_GROUPS.flatMap((g) => g.items)

export interface Spot {
  id: string
  ko: string
  ja?: string
  kind: Kind
  tags: string[]
  note: string
  lat: number
  lng: number
  /** 머무는 시간(분, 대략) */
  stay?: number
  /** 구글 장소 ID(있으면 상세를 그때그때 불러온다) */
  googlePlaceId?: string
}
export interface Area {
  id: string
  ko: string
  ja?: string
  lat: number
  lng: number
  tags: string[]
  /** 이 동네를 고르는 이유(한 줄) */
  reason: string
  spots: Spot[]
}
export interface CityPlaces {
  cityId: string
  updated: string
  /** 누가 어떻게 만들었는지 */
  basis: string
  sources: string[]
  areas: Area[]
}

const ALL: CityPlaces[] = [tokyo, osaka, fukuoka, kyoto, sapporo, okinawa] as CityPlaces[]
const BY_CITY = new Map(ALL.map((c) => [c.cityId, c]))

export const cityPlaces = (cityId: string | undefined) => (cityId ? BY_CITY.get(cityId) : undefined)
export const areasFor = (cityId: string | undefined) => cityPlaces(cityId)?.areas ?? []
export function spotById(id: string): { area: Area; spot: Spot; cityId: string } | undefined {
  for (const c of ALL) for (const a of c.areas) for (const s of a.spots) if (s.id === id) return { area: a, spot: s, cityId: c.cityId }
  return undefined
}

export interface AreaPick {
  area: Area
  /** 이 카드에 보여 줄 대표 장소 */
  spot: Spot
  /** 내 취향과 맞은 태그(★ 먼저) */
  matched: string[]
  score: number
}

const weight = (tags: string[], prefs: string[], top: string) => tags.reduce((s, t) => s + (t === top ? 3 : prefs.includes(t) ? 1 : 0), 0)

/**
 * 취향에 맞는 동네 + 대표 장소. ★ 취향은 3점, 나머지는 1점.
 * 취향을 안 골랐거나 맞는 곳이 없으면 일반 추천(사전에 적은 순서 = 많이 가는 순).
 */
export function pickAreas(cityId: string | undefined, prefs: string[], top: string, limit = 4): { picks: AreaPick[]; general: boolean } {
  const areas = areasFor(cityId)
  const scored = areas.map((area, i) => {
    const matched = area.tags.filter((t) => prefs.includes(t)).sort((a, b) => Number(b === top) - Number(a === top))
    const spot = [...area.spots].sort((a, b) => weight(b.tags, prefs, top) - weight(a.tags, prefs, top))[0]
    return { area, spot, matched, score: weight(area.tags, prefs, top), i }
  })
  const hit = scored.filter((x) => x.score > 0).sort((a, b) => b.score - a.score || a.i - b.i)
  const general = hit.length === 0
  return { picks: (general ? scored : hit).slice(0, limit).map(({ area, spot, matched, score }) => ({ area, spot, matched, score })), general }
}
