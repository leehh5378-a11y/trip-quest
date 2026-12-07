import type { Kind } from '../types'

export type Slot = 'morning' | 'lunch' | 'afternoon' | 'dinner' | 'night'

/** 추천 장소 한 곳 */
export interface Rec {
  id: string
  area: string
  kind: Kind
  name: string
  localName: string
  lat: number
  lng: number
  /** 가기 좋은 때 */
  slots: Slot[]
  tags: string[]
  /** 머무는 시간(분, 대략) */
  stay: number
  memo: string
}
