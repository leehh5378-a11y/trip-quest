import { areasFor } from './data/places'
import type { ExtPlace } from './ext'
import { regionFromName } from './regions'

/**
 * 개발 전용 가짜 '구글 장소 + 네이버' 응답(배포 ID 가 MOCK 로 시작할 때만, npm run dev 에서만).
 * 숫자는 모두 지어낸 값이라 ExtPlace.mock = true 로 표시하고, 화면에 '개발용 예시'라고 보인다.
 * - 분류마다 응답 시간이 달라서(관광 0.9초, 맛집 0.3초…) 늦은 응답이 새 결과를 덮지 않는지 확인할 수 있다.
 * - localStorage 'tq.dev.extFail' = 'quota' | 'down' 이면 실패를 흉내 낸다.
 */
const DELAY: Record<string, number> = { '': 900, 맛집: 300, 카페: 500, 쇼핑: 700 }

const hash = (s: string) => {
  let h = 7
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 100_003
  return h
}

const WEEK = ['월요일', '화요일', '수요일', '목요일', '금요일', '토요일', '일요일']
const open = (closedDay = -1) => WEEK.map((w, i) => `${w}: ${i === closedDay ? '휴무일' : '오전 10:00~오후 8:00'}`)

export async function mockExt(params: Record<string, string>): Promise<unknown> {
  const fail = localStorage.getItem('tq.dev.extFail')
  const cat = params.cat ?? ''
  await new Promise((r) => setTimeout(r, DELAY[cat] ?? 400))
  if (fail === 'quota') throw new Error('오늘 구글 조회 한도(150)를 다 썼어요. 내일 다시 해 주세요.')
  if (fail === 'down') throw new Error('서버 응답 503')

  if (params.action === 'apis') return { google: true, naver: true, mapsKey: '' }
  if (params.action === 'check') {
    const q = (params.q ?? '').trim()
    const c = regionFromName(q)
    if (!c || q === c.ko) return { place: null }
    const name = q.replace(c.ko, '').trim()
    return {
      place: {
        id: 'mock-chk-' + hash(q), name, address: `${c.pref} (개발용 예시 주소)`, lat: c.lat + 0.003, lng: c.lng + 0.002, rating: null, reviews: 0,
        type: 'point_of_interest', types: [], typeKo: '', status: 'OPERATIONAL', openNow: null, hours: [],
        mapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`, area: '', mock: true,
      } satisfies ExtPlace,
    }
  }
  if (params.action === 'search') {
    // '오키나와 코우리' → 그 도시 근처에 이름이 들어간 가짜 후보 3곳
    const q = (params.q ?? '').trim()
    const c = regionFromName(q)
    const name = c ? q.replace(c.ko, '').trim() : q
    if (!c || !name) return { items: [] }
    return {
      items: ['', ' 전망대', ' 식당'].map((suf, i) => ({
        id: `mock-srch-${hash(q)}-${i}`, name: name + suf, address: `${c.pref} (개발용 예시 주소)`, lat: c.lat + 0.01 * (i + 1), lng: c.lng + 0.008 * (i + 1),
        rating: 4.1 + i / 10, reviews: 120 * (i + 1), type: i === 2 ? 'restaurant' : 'tourist_attraction', types: [], typeKo: i === 2 ? '음식점' : '관광 명소',
        status: 'OPERATIONAL', openNow: null, hours: open(i === 1 ? 2 : -1), area: '', mock: true,
        mapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name + suf)}`,
      }) satisfies ExtPlace),
    }
  }
  if (params.action === 'dayinfo') {
    // 이동: 직선거리로 지어낸 시간, 영업: 수요일 휴무 + 10~20시
    const pts = JSON.parse(params.pts || '[]') as { n: string; lat: number | null; lng: number | null }[]
    const car = params.mode === 'car'
    const legs = pts.slice(1).map((b, i) => {
      const a = pts[i]
      if (a.lat == null || b.lat == null || a.lng == null || b.lng == null) return null
      const km = Math.hypot((a.lat - b.lat) * 111, (a.lng - b.lng) * 91)
      const walk = km < 1
      return { min: Math.max(3, Math.round(walk ? km * 14 : car ? 6 + km * 2 : 12 + km * 4)), km: Math.round(km * 13) / 10, mode: walk ? 'walk' : car ? 'drive' : 'transit', line: '' }
    })
    const places = pts.map((p) =>
      p.lat == null || !p.n
        ? null
        : {
            id: 'mock-h-' + hash(p.n), status: 'OPERATIONAL', hours: open(hash(p.n) % 3 === 0 ? 2 : -1),
            periods: [0, 1, 2, 3, 4, 5, 6].filter((d) => !(hash(p.n) % 3 === 0 && d === 3)).map((d) => ({ o: [d, 10, 0], c: [d, 20, 0] })),
          },
    )
    return { legs, places, errors: {} }
  }
  if (params.action !== 'popular') throw new Error('개발용 가짜 서버: 모르는 요청')

  const city = regionFromName(params.region)
  // 세부 분류 검색어('라멘 소바', '바다 전망 카페'…)도 큰 분류로 묶어서 흉내 낸다
  const want = /카페|찻집/.test(cat) ? 'cafe' : /맛집|라멘|스시|야키니쿠|음식/.test(cat) ? 'food' : /쇼핑|시장|몰|기념품|편집숍/.test(cat) ? 'shop' : 'sight'
  const items: ExtPlace[] = []
  for (const a of areasFor(city?.id)) {
    for (const s of a.spots) {
      const isCafe = s.kind === 'food' && s.tags.includes('카페')
      if ((isCafe ? 'cafe' : s.kind) !== want) continue
      const h = hash(s.id)
      items.push({
        id: 'mock-' + s.id,
        name: s.ko,
        address: `${city?.pref ?? ''} ${a.ko}`,
        lat: s.lat + 0.0004,
        lng: s.lng - 0.0003,
        rating: Math.round((3.8 + (h % 12) / 10) * 10) / 10,
        reviews: 40 + (h % 4000),
        type: isCafe ? 'cafe' : s.kind === 'food' ? 'restaurant' : s.kind === 'shop' ? 'shopping_mall' : 'tourist_attraction',
        types: [],
        typeKo: '',
        status: 'OPERATIONAL',
        openNow: null,
        // 몇 곳은 영업시간 모름, 몇 곳은 수요일 휴무
        hours: h % 5 === 0 ? [] : open(h % 7 === 2 ? 2 : -1),
        mapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(s.ja || s.ko)}`,
        blog: h % 3 === 0 ? null : 20 + (h % 900),
        area: '',
        mock: true,
      })
    }
  }
  // 우리 자료에 없는 곳(구글에서만 나온 곳)과, 같은 이름의 다른 지점
  const c = city ? { lat: city.lat, lng: city.lng } : { lat: 35, lng: 135 }
  const extra: Pick<ExtPlace, 'id' | 'name' | 'type' | 'lat' | 'lng'>[] =
    want === 'food'
      ? [
          { id: 'mock-g1', name: '이치란 라멘', type: 'ramen_restaurant', lat: c.lat + 0.004, lng: c.lng + 0.003 },
          { id: 'mock-g2', name: '이치란 라멘', type: 'ramen_restaurant', lat: c.lat + 0.09, lng: c.lng - 0.08 },
        ]
      : want === 'cafe'
        ? [{ id: 'mock-g3', name: '블루보틀 커피', type: 'cafe', lat: c.lat - 0.003, lng: c.lng + 0.002 }]
        : want === 'shop'
          ? [{ id: 'mock-g4', name: '돈키호테', type: 'department_store', lat: c.lat + 0.002, lng: c.lng - 0.002 }]
          : [{ id: 'mock-g5', name: '시립 미술관', type: 'museum', lat: c.lat + 0.006, lng: c.lng + 0.001 }]
  for (const e of extra) {
    const h = hash(e.id)
    items.push({
      ...e,
      address: city?.pref ?? '',
      rating: Math.round((4 + (h % 8) / 10) * 10) / 10,
      reviews: 500 + (h % 9000),
      types: [],
      typeKo: '',
      status: 'OPERATIONAL',
      openNow: null,
      hours: [],
      mapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(e.name)}`,
      blog: 100 + (h % 2000),
      area: '',
      mock: true,
    })
  }
  // 세부 분류 검색은 뒤섞어 다른 결과처럼, 쪽마다 8곳씩(더 보기 확인용, 최대 3쪽)
  const pool = cat === '' || cat === '맛집' || cat === '카페' || cat === '쇼핑' ? items : [...items].sort((a, b) => hash(a.id + cat) - hash(b.id + cat))
  const page = Math.min(3, Math.max(1, Number(params.page) || 1))
  const size = pool === items ? 20 : 8
  return { items: pool.slice((page - 1) * size, page * size), naver: true, more: page < 3 && pool.length > page * size }
}
