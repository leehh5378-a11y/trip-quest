import type { Kind } from '../types'

/**
 * 장소 고르기의 분류(시안 G): 관광·체험 / 맛집 / 카페 / 쇼핑 + 세부 분류.
 * 세부 분류의 q 는 구글에서 그 분류만 따로 찾을 때 쓰는 검색어(지역 이름 뒤에 붙음).
 * 저장값(Kind: sight·food·shop)과 왕복된다. 카페는 food 로 저장하고, 다시 읽을 때 태그·이름으로 카페로 되살린다.
 */
export type Cat = 'see' | 'food' | 'cafe' | 'shop'

export const CATS: { id: Cat; ko: string; query: string; subs: { id: string; ko: string; q: string }[] }[] = [
  {
    id: 'see',
    ko: '관광·체험',
    query: '',
    subs: [
      { id: 'history', ko: '역사·유적', q: '역사 유적 신사 절' },
      { id: 'theme', ko: '테마파크', q: '테마파크' },
      { id: 'nature', ko: '자연·해변', q: '자연 해변 공원' },
      { id: 'aquarium', ko: '수족관', q: '수족관' },
      { id: 'craft', ko: '공방·체험', q: '공방 체험' },
    ],
  },
  {
    id: 'food',
    ko: '맛집',
    query: '맛집',
    subs: [
      { id: 'local', ko: '현지 음식', q: '현지 음식 맛집' },
      { id: 'ramen', ko: '라멘·소바', q: '라멘 소바' },
      { id: 'sushi', ko: '스시·해산물', q: '스시 해산물' },
      { id: 'meat', ko: '고기', q: '야키니쿠 스테이크' },
    ],
  },
  {
    id: 'cafe',
    ko: '카페',
    query: '카페',
    subs: [
      { id: 'ocean', ko: '바다 전망', q: '바다 전망 카페' },
      { id: 'dessert', ko: '디저트', q: '디저트 카페' },
      { id: 'roaster', ko: '로스터리', q: '로스터리 카페' },
      { id: 'tea', ko: '전통 찻집', q: '전통 찻집 말차' },
    ],
  },
  {
    id: 'shop',
    ko: '쇼핑',
    query: '쇼핑',
    subs: [
      { id: 'market', ko: '시장', q: '시장' },
      { id: 'mall', ko: '쇼핑몰', q: '쇼핑몰 아울렛' },
      { id: 'souvenir', ko: '기념품', q: '기념품 가게' },
      { id: 'select', ko: '편집숍', q: '편집숍 잡화' },
    ],
  },
]

export const catKo = (c: Cat) => CATS.find((x) => x.id === c)?.ko ?? ''

/** 분류 → 저장값 */
export function kindOfCat(c: Cat): Kind {
  return c === 'see' ? 'sight' : c === 'shop' ? 'shop' : 'food'
}

const CAFE_RE = /카페|커피|coffee|cafe|café|카훼|喫茶|珈琲|찻집|디저트|베이커리|パン|甘味|茶房/i

/** 저장값(+태그·이름) → 분류. 항공·숙소·교통은 분류 없음 */
export function catOf(kind: Kind, tags: string[] = [], name = ''): Cat | null {
  if (kind === 'sight') return 'see'
  if (kind === 'shop') return 'shop'
  if (kind === 'food') return tags.includes('카페') || CAFE_RE.test(name) ? 'cafe' : 'food'
  return null
}

const has = (types: string[], re: RegExp) => types.some((t) => re.test(t))

/** 구글 장소 유형 → 분류 */
export function catOfTypes(types: string[]): Cat {
  if (has(types, /cafe|coffee|bakery|dessert|confectionery|tea_house|ice_cream/)) return 'cafe'
  if (has(types, /restaurant|food|meal|bar|izakaya|ramen|sushi/)) return 'food'
  if (has(types, /store|shopping|market|mall|department/)) return 'shop'
  return 'see'
}

/** 세부 분류(알 수 있을 때만). 태그·구글 유형·이름에서 */
export function subOf(cat: Cat, tags: string[], types: string[] = [], name = ''): string | undefined {
  const t = (re: RegExp) => has(types, re) || re.test(name)
  switch (cat) {
    case 'see':
      if (tags.includes('수족관') || t(/aquarium|수족관/)) return 'aquarium'
      if (tags.includes('공방') || t(/공방|체험|workshop/)) return 'craft'
      if (t(/amusement|theme_park|테마파크|랜드/)) return 'theme'
      if (tags.includes('역사') || t(/shrine|temple|castle|historical|monument|신사|절|성$|사$|궁/)) return 'history'
      if (tags.includes('바다') || tags.includes('자연') || t(/park|beach|garden|nature|hiking|해변|공원|비치/)) return 'nature'
      return undefined
    case 'food':
      if (tags.includes('라멘') || t(/ramen|라멘|소바|우동|noodle/)) return 'ramen'
      if (t(/sushi|seafood|스시|초밥|해산물|회/)) return 'sushi'
      if (t(/yakiniku|steak|barbecue|야키니쿠|고기|모츠|규카츠|돈카츠|스테이크/)) return 'meat'
      return 'local'
    case 'cafe':
      if (tags.includes('바다') || t(/오션|바다|ocean|beach/)) return 'ocean'
      if (t(/tea_house|찻집|말차|茶/)) return 'tea'
      if (t(/roast|로스터|coffee_roaster/)) return 'roaster'
      if (t(/dessert|bakery|디저트|케이크|파르페|베이커리|ice_cream/)) return 'dessert'
      return undefined
    case 'shop':
      if (tags.includes('시장 먹거리') || t(/market|시장|이치바/)) return 'market'
      if (t(/shopping_mall|department_store|몰|백화점|아울렛|outlet/)) return 'mall'
      if (t(/souvenir|gift|기념품|특산/)) return 'souvenir'
      if (t(/clothing|편집|boutique/)) return 'select'
      return undefined
  }
}

/** 구글 유형 → STEP 3 취향 태그(취향과 맞추는 데 씀) */
export function tagsOfTypes(types: string[], name = ''): string[] {
  const out = new Set<string>()
  const t = (re: RegExp) => has(types, re) || re.test(name)
  if (t(/ramen|라멘/)) out.add('라멘')
  if (t(/cafe|coffee|bakery|dessert|tea_house|카페/)) out.add('카페')
  if (t(/japanese_restaurant|restaurant|izakaya|sushi|meal/)) out.add('현지 음식')
  if (t(/market|시장/)) out.add('시장 먹거리')
  if (t(/beach|해변|비치/)) out.add('바다')
  if (t(/park|garden|nature|hiking|mountain|lake|island|공원/)) out.add('자연')
  if (t(/observation|tower|전망/)) out.add('야경')
  if (t(/shrine|temple|castle|historical|museum|monument|cultural|신사|성$/)) out.add('역사')
  if (t(/shopping|store|mall|department/)) out.add('쇼핑')
  if (t(/aquarium|수족관/)) out.add('수족관')
  if (t(/zoo|aquarium|amusement|theme_park|playground/)) out.add('아이와')
  if (t(/museum|aquarium|shopping_mall|department_store|art_gallery/)) out.add('비 오는 날')
  return [...out]
}

/** 분류별 기본 머무는 시간(분, 대략). 우리 자료에 적힌 값이 있으면 그쪽이 먼저 */
export function defaultStay(cat: Cat, sub?: string): number {
  if (sub === 'aquarium' || sub === 'theme') return 150
  return cat === 'see' ? 90 : cat === 'food' ? 70 : cat === 'cafe' ? 50 : 60
}
