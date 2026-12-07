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

// ── 경비 · 준비물 · 바우처 ──
export type ExpCat = 'food' | 'move' | 'stay' | 'shop' | 'ticket' | 'etc'
export const EXP_CATS: { id: ExpCat; ko: string; icon: string }[] = [
  { id: 'food', ko: '식비', icon: '🍜' },
  { id: 'move', ko: '교통', icon: '🚃' },
  { id: 'stay', ko: '숙소', icon: '🛏' },
  { id: 'shop', ko: '쇼핑', icon: '🛍' },
  { id: 'ticket', ko: '입장·체험', icon: '🎟' },
  { id: 'etc', ko: '기타', icon: '💡' },
]
export type Currency = 'JPY' | 'KRW'
export interface Expense {
  id: string
  /** 몇째 날(0부터). -1 = 여행 전(항공권·숙소 선결제 등) */
  day: number
  title: string
  amount: number
  cur: Currency
  cat: ExpCat
  /** 낸 사람 (여행자 이름) */
  payer: string
  /** 나눠 낼 사람들. 비어 있으면 모두 */
  split: string[]
  memo: string
}
export interface CheckItem {
  id: string
  group: string
  text: string
  done: boolean
}
export type VoucherKind = 'flight' | 'stay' | 'rail' | 'ticket' | 'etc'
export const VOUCHER_KINDS: { id: VoucherKind; ko: string; icon: string }[] = [
  { id: 'flight', ko: '항공', icon: '✈' },
  { id: 'stay', ko: '숙소', icon: '🛏' },
  { id: 'rail', ko: '교통 패스', icon: '🚄' },
  { id: 'ticket', ko: '입장권', icon: '🎟' },
  { id: 'etc', ko: '기타', icon: '📄' },
]
export interface Voucher {
  id: string
  kind: VoucherKind
  title: string
  date: string // YYYY-MM-DD 또는 ''
  code: string // 예약 번호
  memo: string
  link: string
  /** 'drive:파일ID' 또는 'data:...'(이 기기 모드). 사진 또는 PDF */
  file: string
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
  expenses?: Expense[]
  checklist?: CheckItem[]
  vouchers?: Voucher[]
  /** 100엔 = 몇 원 */
  rate?: number
  /** 예산(원). 0 = 없음 */
  budget?: number
}

export const newId = () => 'p' + Math.random().toString(36).slice(2, 10)
