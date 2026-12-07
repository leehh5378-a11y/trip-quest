import { readDeployId } from './api'
import { newId, type Kind, type Place } from './types'

/** 구글 장소 + 네이버 블로그 정보. 키는 Apps Script 쪽에만 있고, 앱은 배포 ID로 중계만 부탁한다. */
export interface ExtPlace {
  id: string
  name: string
  address: string
  lat: number | null
  lng: number | null
  rating: number | null
  reviews: number
  type: string
  typeKo: string
  types: string[]
  status: string // OPERATIONAL | CLOSED_TEMPORARILY | CLOSED_PERMANENTLY
  openNow: boolean | null
  hours: string[]
  mapsUri: string
  blog?: number | null
  /** 구글의 짧은 소개(있는 곳만) */
  summary?: string
  /** 현 · 시 · 구 */
  area?: string
  /** 네이버 블로그 맨 위 글 한 토막 */
  blogSnippet?: string
}

const base = () => {
  const id = readDeployId()
  return id ? `https://script.google.com/macros/s/${id}/exec` : null
}

async function get<T>(params: Record<string, string>): Promise<T> {
  const url = base()
  if (!url) throw new Error('구글 시트에 연결해야 쓸 수 있어요.')
  const res = await fetch(url + '?' + new URLSearchParams(params), { redirect: 'follow' })
  if (!res.ok) throw new Error(`서버 응답 ${res.status}`)
  const j = await res.json()
  if (j.error) throw new Error(j.error)
  return j as T
}

export const extReady = () => !!base()
export const extStatus = () => get<{ google: boolean; naver: boolean }>({ action: 'apis' })
export const popular = (region: string, cat: string) =>
  get<{ items: ExtPlace[]; naver: boolean }>({ action: 'popular', region, cat })
export const checkPlace = async (q: string) => (await get<{ place: ExtPlace | null }>({ action: 'check', q })).place

export const blogSearchUrl = (q: string) =>
  `https://search.naver.com/search.naver?ssc=tab.blog.all&query=${encodeURIComponent(q)}`

export function extKind(p: ExtPlace): Kind {
  const t = [p.type, ...p.types]
  if (t.some((x) => /lodging|hotel|ryokan/.test(x))) return 'stay'
  if (t.some((x) => /restaurant|cafe|food|bakery|bar|ramen|meal|coffee|dessert|izakaya/.test(x))) return 'food'
  if (t.some((x) => /store|shopping|market|mall/.test(x))) return 'shop'
  if (t.some((x) => /train_station|subway|transit/.test(x))) return 'train'
  return 'sight'
}

/** 리뷰 수·한국 블로그 언급·평점을 합친 점수 */
export function popScore(p: ExtPlace) {
  return Math.log10(p.reviews + 1) * 2 + (p.blog != null ? Math.log10(p.blog + 1) * 1.5 : 0) + (p.rating ? (p.rating - 4) * 2 : 0)
}

export const STATUS_KO: Record<string, string> = {
  CLOSED_TEMPORARILY: '임시 휴업',
  CLOSED_PERMANENTLY: '폐업',
}

/** 한 줄 소개: 구글 소개 → 없으면 '종류 · 동네' */
export function describe(p: ExtPlace) {
  return p.summary || [p.typeKo, p.area].filter(Boolean).join(' · ')
}

export function extToPlace(p: ExtPlace, region: string): Place {
  return {
    id: newId(),
    time: '',
    kind: extKind(p),
    name: p.name,
    localName: '',
    memo: [describe(p), p.rating ? `★${p.rating} (${p.reviews.toLocaleString()})` : ''].filter(Boolean).join(' · '),
    lat: p.lat,
    lng: p.lng,
    address: p.address,
    mapUrl: p.mapsUri,
    naverUrl: blogSearchUrl(`${p.name} ${region}`),
  }
}
