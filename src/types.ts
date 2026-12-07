export type Kind = 'flight' | 'train' | 'stay' | 'food' | 'sight' | 'shop'

export const KINDS: { id: Kind; ko: string; icon: string }[] = [
  { id: 'flight', ko: '항공', icon: '✈' },
  { id: 'train', ko: '이동', icon: '🚃' },
  { id: 'stay', ko: '숙소', icon: '🛏' },
  { id: 'food', ko: '식사', icon: '🍜' },
  { id: 'sight', ko: '관광', icon: '⛩' },
  { id: 'shop', ko: '쇼핑', icon: '🛍' },
]

export const kindInfo = (k: Kind) => KINDS.find((x) => x.id === k) ?? KINDS[4]

export interface Detail {
  label: string
  value: string
}

export interface Place {
  id: string
  time: string
  kind: Kind
  name: string
  localName?: string
  memo?: string
  lat?: number | null
  lng?: number | null
  address?: string
  details?: Detail[]
  mapUrl?: string
  naverUrl?: string
  /** 'drive:파일ID'(구글 드라이브) 또는 'data:image/...'(이 기기에만 저장) */
  photo?: string
  photoCredit?: string
  done?: boolean
}

export interface Day {
  date: string // YYYY-MM-DD
  title: string
  places: Place[]
}

export interface Trip {
  title: string
  tagline: string
  travelers: string
  region: string
  isSample: boolean
  routeIsExample: boolean
  cover: { image: string; credit: string }
  days: Day[]
}

export const newId = () => 'p' + Math.random().toString(36).slice(2, 10)
