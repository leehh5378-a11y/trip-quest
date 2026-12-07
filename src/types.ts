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
  /** 명소 자체의 ID(공급자 ID 등). 같은 명소를 여러 날 방문해도 같다. Place.id 는 날짜별 방문 항목 ID. */
  venueId?: string
  /** 예정 체류(분). 일정 만들기에서 확정한 여행에만 있다 */
  stayMin?: number
  /** 장소 소개 한 줄(우리 자료). 사용자 메모(memo)와 따로 둔다 */
  note?: string
  /** 현지에서 '이번 장소 건너뛰기'. 방문(done)과 따로 */
  skipped?: boolean
}

export interface Day {
  /** 일차 ID. 이 기기 여행은 고정, 공유 여행은 서버가 아직 저장하지 않아 순서로 매긴다(d1, d2…). */
  id?: string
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
  /**
   * 몇째 날(0부터). -1 = 여행 전, 60 = 날짜 없음(지운 날).
   * 화면과 서버 호환용 값이고, 기준은 dayId 다. normalizeTrip 이 dayId 에서 다시 계산한다.
   */
  day: number
  /** 'pre' = 여행 전, '' = 날짜 없음, 그 밖 = Day.id. 없으면(구형) day 숫자에서 만든다. */
  dayId?: string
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
  /** 선택 시각(HH:MM). 예전 예약은 없음 */
  time?: string
  code: string // 예약 번호
  memo: string
  link: string
  /** 'drive:파일ID' 또는 'data:...'(이 기기 모드). 사진 또는 PDF */
  file: string
  /** 연결한 일정 장소(Place.id). 사용자가 지정·해제한다 */
  placeId?: string
}

/**
 * 도장(방문 기록). 장소를 나중에 지우거나 바꿔도 남는다.
 * 일정 장소(Place)의 done 은 화면 표시용이고, 도장책·배지는 이 기록을 기준으로 센다.
 */
export interface Stamp {
  /** 방문 항목 ID(Place.id). 한 항목에 도장은 하나 */
  placeId: string
  tripId: string
  venueId?: string
  /** 찍을 당시 이름·종류·일정 시각 */
  name: string
  kind: Kind
  /** 도안: 종류보다 자세한 모양(cafe·nature·history·experience 등). 없으면 kind */
  design?: string
  time?: string
  /** 날인 시각(ISO) */
  at: string
  /** 현지 날짜(YYYY-MM-DD, 기기 시간 기준) */
  date: string
  dayId?: string
}

export interface Trip {
  /** 여행 ID. 공유 여행은 서버가 저장하지 않으므로 'sheet:<배포ID>'로 매번 붙인다. */
  id?: string
  /** 표준 지역 ID (regions.ts). 없으면 region 이름에서 찾는다. */
  regionId?: string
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
  /** 도장 기록 */
  stamps?: Stamp[]
}

export const newId = () => 'p' + Math.random().toString(36).slice(2, 10)
