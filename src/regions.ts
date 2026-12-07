/**
 * 표준 지역 ID. 초안·확정 여행이 지역 이름 대신 이 ID 를 기준으로 그림·추천을 고른다.
 * 앞의 여섯 곳은 기본 지원 여행지(전용 그림 세트 대상)다.
 */
export interface Region {
  id: string
  ko: string
  /** 기본 지원 여행지(홈·STEP 1 카드에 나오는 곳) */
  main?: boolean
}

export const REGION_LIST: Region[] = [
  { id: 'tokyo', ko: '도쿄', main: true },
  { id: 'osaka', ko: '오사카', main: true },
  { id: 'fukuoka', ko: '후쿠오카', main: true },
  { id: 'kyoto', ko: '교토', main: true },
  { id: 'sapporo', ko: '삿포로', main: true },
  { id: 'okinawa', ko: '오키나와', main: true },
  { id: 'nagoya', ko: '나고야' },
  { id: 'kobe', ko: '고베' },
  { id: 'nara', ko: '나라' },
  { id: 'yufuin', ko: '유후인' },
  { id: 'beppu', ko: '벳푸' },
  { id: 'nagasaki', ko: '나가사키' },
  { id: 'hiroshima', ko: '히로시마' },
  { id: 'kanazawa', ko: '가나자와' },
  { id: 'hakone', ko: '하코네' },
]

export const regionById = (id: string | undefined) => REGION_LIST.find((r) => r.id === id)

/** '오키나와 3박 4일'처럼 지역 이름이 들어간 글에서 표준 지역을 찾는다. 없으면 undefined. */
export function regionFromName(name: string | undefined): Region | undefined {
  if (!name) return undefined
  return REGION_LIST.find((r) => name.includes(r.ko))
}
