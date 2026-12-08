import japanPoster from './assets/art/japan/poster.webp'
import okiGate from './assets/art/okinawa/gate.webp'
import okiRoof from './assets/art/okinawa/roof.webp'
import okiShisa from './assets/art/okinawa/shisa.webp'
import okiWallet from './assets/art/okinawa/wallet.webp'

/**
 * 지역별 그림 모음(한 곳에서 관리).
 * - cover: 홈 포스터·티켓 / card: 도시 카드·축소 그림 / deco: 화면 머리 장식(오른쪽) / decoLeft: 왼쪽 장식
 * - stamp: 지역 도장(도장책 머리·여행 카드 소인) / wallet: 가방 경비 삽화
 * 없는 칸은 일본 공통 그림(CityArt 의 기본 그림)을 쓴다. 특정 도시 그림을 다른 지역에 쓰지 않는다.
 * source 에 출처·사용 범위를 적는다. 표지는 src/assets/art/<지역ID>/cover.webp 를 넣으면 자동 등록, 장식은 DECOR 에 등록한다.
 */
export interface ArtSet {
  cover?: string
  card?: string
  deco?: string
  decoLeft?: string
  wallet?: string
  stamp?: string
  source: string
}

/**
 * 지역 표지 그림 56곳: src/assets/art/<지역ID>/cover.webp (사용자 제공 'TripQuest_56_Region_Covers', 2026-12-08).
 * 폴더 이름이 곧 지역 ID(src/data/cities.ts 의 id). 새 지역은 폴더만 추가하면 자동 등록된다.
 */
const COVERS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/art/*/cover.webp', { eager: true, import: 'default' })).map(([path, url]) => [
    path.split('/')[3],
    url,
  ]),
)

/** 지역 도장 56곳: src/assets/art/<지역ID>/stamp.png (사용자 제공 'TripQuest_56_Stamps', 2026-12-08). 투명 배경 붉은 도장 */
const STAMPS: Record<string, string> = Object.fromEntries(
  Object.entries(import.meta.glob<string>('./assets/art/*/stamp.png', { eager: true, import: 'default' })).map(([path, url]) => [
    path.split('/')[3],
    url,
  ]),
)

/** 표지 말고 따로 있는 장식 그림(지역별) */
const DECOR: Record<string, Omit<ArtSet, 'cover' | 'card' | 'source'>> = {
  okinawa: { deco: okiGate, decoLeft: okiShisa, wallet: okiWallet },
}

export const ART: Record<string, ArtSet> = Object.fromEntries(
  [...new Set([...Object.keys(COVERS), ...Object.keys(STAMPS)])].map((id) => [
    id,
    {
      cover: COVERS[id],
      card: COVERS[id],
      stamp: STAMPS[id],
      ...DECOR[id],
      source: '표지·도장: 사용자 제공 지역 그림(2026-12-08)' + (DECOR[id] ? ' / 장식: 사용자 제공 시안(design-refs A·H·K)에서 잘라 임시 사용' : ''),
    },
  ]),
)
/**
 * 첫 방문 홈 포스터(시안 B 왼쪽). 특정 여행지가 정해지기 전에만 쓴다.
 * 출처: 사용자 제공 시안 design-refs/B_home.png 에서 UI 글자 없는 그림 부분만 잘라 임시 사용. 원본 받으면 교체.
 * 후지산이 보이므로 특정 도시 여행의 대체 그림으로는 쓰지 않는다(그때는 CityArt 공통 그림).
 */
export const JAPAN_POSTER = japanPoster

/** 지붕 장식처럼 한 지역에만 있는 보조 그림 */
export const EXTRA = { okinawaRoof: okiRoof }

export type ArtSlot = Exclude<keyof ArtSet, 'source'>
/** 지역 그림. 없으면 undefined(→ 공통 그림) */
export const artFor = (regionId: string | undefined, slot: ArtSlot): string | undefined => (regionId ? ART[regionId]?.[slot] : undefined)

/** 그림을 아직 못 구한 기본 지원 여행지(완료 보고용) */
export const MISSING_ART = ['tokyo', 'osaka', 'fukuoka', 'kyoto', 'sapporo', 'okinawa'].filter((id) => !ART[id]?.cover)
