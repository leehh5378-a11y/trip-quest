import { describe, expect, it } from 'vitest'
import type { ExtPlace } from '../ext'
import { draftToTrip, newDraft, syncDraftDays, type Draft } from '../library'
import { catOf, catOfTypes, kindOfCat } from '../recs/cats'
import {
  candToItem, closedOn, dayBudget, fromExt, itemToCand, latestGate, mergeCands, oursFor, rank, type Cand, type RankCtx,
} from '../recs/engine'

const draft = (over: Partial<Draft> = {}): Draft => {
  let n = 0
  return syncDraftDays(
    {
      ...newDraft('e1', 1_800_000_000_000),
      regionId: 'okinawa',
      regionName: '오키나와',
      arrive: { date: '2027-01-10', time: '13:00' },
      depart: { date: '2027-01-13', time: '16:00' },
      pace: 'normal',
      transport: 'transit',
      prefs: ['바다', '노을', '카페'],
      topPref: '바다',
      ...over,
    },
    () => `d${++n}`,
  )
}

const ext = (over: Partial<ExtPlace>): ExtPlace => ({
  id: 'p1',
  name: '어딘가',
  address: '',
  lat: 26.3,
  lng: 127.75,
  rating: 4.2,
  reviews: 100,
  type: 'tourist_attraction',
  types: [],
  typeKo: '',
  status: 'OPERATIONAL',
  openNow: null,
  hours: [],
  mapsUri: '',
  ...over,
})

const ctx = (d: Draft, di: number, over: Partial<RankCtx> = {}): RankCtx => {
  const items = d.days[di].items.map(itemToCand)
  return {
    prefs: d.prefs,
    top: d.topPref,
    date: d.days[di].date,
    budget: dayBudget(d, di, items),
    dayItems: items,
    placed: new Map(),
    pinned: new Set(),
    ...over,
  }
}

describe('분류 왕복', () => {
  it('저장값 ↔ 분류가 바뀌지 않는다(카페는 food 로 저장, 태그·이름으로 되살림)', () => {
    for (const k of ['sight', 'food', 'shop'] as const) expect(kindOfCat(catOf(k)!)).toBe(k)
    expect(catOf('food', ['카페'])).toBe('cafe')
    expect(catOf('food', [], '블루보틀 커피')).toBe('cafe')
    expect(kindOfCat('cafe')).toBe('food')
    expect(catOf('flight')).toBeNull()
    expect(catOfTypes(['aquarium'])).toBe('see')
    expect(catOfTypes(['coffee_shop', 'cafe'])).toBe('cafe')
    expect(catOfTypes(['ramen_restaurant'])).toBe('food')
    expect(catOfTypes(['shopping_mall'])).toBe('shop')
  })
})

describe('합치기·중복', () => {
  const ours = oursFor('okinawa')
  const sunset = ours.find((c) => c.id === 'ok-sunset-beach')!
  it('이름이 같고 가까우면 우리 추천에 구글 정보를 붙인다', () => {
    const g = fromExt(ext({ id: 'gx', name: sunset.name, lat: sunset.lat! + 0.001, lng: sunset.lng! }), 'okinawa')!
    const out = mergeCands(ours, [g])
    expect(out).toHaveLength(ours.length)
    expect(out.find((c) => c.id === sunset.id)!.google?.placeId).toBe('gx')
  })
  it('같은 이름의 다른 지점(멀리)은 따로 둔다, 같은 구글 ID는 한 번만', () => {
    const a = fromExt(ext({ id: 'r1', name: '이치란 라멘', type: 'ramen_restaurant', lat: 26.21, lng: 127.68 }), 'okinawa')!
    const b = fromExt(ext({ id: 'r2', name: '이치란 라멘', type: 'ramen_restaurant', lat: 26.33, lng: 127.8 }), 'okinawa')!
    const out = mergeCands(ours, [a, b, { ...a }])
    expect(out.filter((c) => c.name === '이치란 라멘')).toHaveLength(2)
  })
  it('폐업·휴업은 후보에서 뺀다', () => {
    expect(fromExt(ext({ status: 'CLOSED_PERMANENTLY' }), 'okinawa')).toBeNull()
  })
})

describe('하루 예산', () => {
  it('첫날은 도착 후, 마지막 날은 귀국 전까지(추정), 가운데 날은 속도 기준', () => {
    const d = draft()
    const first = dayBudget(d, 0, [])
    expect(first.start).toBe(15 * 60)
    expect(first.edge).toBe('first')
    const last = dayBudget(d, 3, [])
    expect(last.end).toBe(13 * 60)
    const mid = dayBudget(d, 1, [])
    expect([mid.start, mid.end, mid.maxVisits]).toEqual([570, 1260, 4])
    expect(dayBudget(draft({ pace: 'packed' }), 1, []).maxVisits).toBe(6)
    expect(dayBudget(draft({ pace: 'relaxed' }), 1, []).maxVisits).toBe(3)
  })
  it('이른 귀국(09:00 전 공항)은 마지막 날 장소를 넣지 않는다', () => {
    const d = draft({ depart: { date: '2027-01-13', time: '10:00' } })
    expect(dayBudget(d, 3, []).maxVisits).toBe(0)
  })
})

describe('정렬·이유', () => {
  const d = draft()
  const ours = oursFor('okinawa')
  it('★바다가 맞는 곳이 먼저, 이유는 취향·동네에서만(리뷰·블로그 수로 이유를 만들지 않는다)', () => {
    const { fits } = rank(ours.filter((c) => c.cat === 'see'), ctx(d, 1))
    expect(fits[0].c.tags).toContain('바다')
    expect(fits[0].reasons[0]).toMatch(/★바다/)
    for (const r of fits) expect(r.reasons.join(' ')).not.toMatch(/리뷰|블로그|평점/)
  })
  it('★가 없는 다른 유형도 목록에 남는다', () => {
    const { fits } = rank(ours.filter((c) => c.cat === 'see'), ctx(d, 1))
    expect(fits.some((r) => !r.c.tags.includes('바다'))).toBe(true)
  })
  it('없는 숫자는 벌점이 아니다(모름 = 중간)', () => {
    const base: Cand = { ...ours[0], id: 'x1', tags: [], ours: undefined, areaId: undefined }
    const known: Cand = { ...base, id: 'x2', name: '가', google: { placeId: 'a', rating: 4, reviews: 10, status: '', hours: [], mapsUri: '', address: '' }, blog: 1 }
    const big: Cand = { ...base, id: 'x3', name: '나', google: { placeId: 'b', rating: 4, reviews: 9000, status: '', hours: [], mapsUri: '', address: '' }, blog: 900 }
    const unknown: Cand = { ...base, id: 'x4', name: '다' }
    const { fits } = rank([known, big, unknown], ctx(d, 1))
    expect(fits.map((r) => r.c.id)).toEqual(['x3', 'x4', 'x2'])
  })
  it('노을: 저녁까지 있는 날은 이유, 낮에 끝나는 마지막 날은 확인 문구', () => {
    const s = ours.filter((c) => c.tags.includes('노을'))
    const mid = rank(s, ctx(d, 1)).fits[0]
    expect(mid.reasons.join(' ')).toMatch(/노을\(17:20쯤\)/)
    const last = rank(s, ctx(d, 3))
    expect([...last.fits, ...last.more][0].checks.join(' ')).toMatch(/노을.*전에 일정이 끝나요/)
  })
  it('담은 곳과 같은 동네는 가산·이유, 아주 먼 곳은 더 보기로', () => {
    const chatan = ours.filter((c) => c.areaId === 'ok-chatan')
    const dd = { ...d, days: d.days.map((x, i) => (i === 1 ? { ...x, items: [candToItem(chatan[0], 'v1')] } : x)) }
    const { fits, more } = rank(ours, ctx(dd, 1))
    expect(fits[0].c.areaId).toBe('ok-chatan')
    expect(fits[0].reasons.join(' ')).toMatch(/근처/)
    expect(more.some((r) => /직선 \d+km/.test(r.blocked ?? ''))).toBe(true)
  })
  it('방문 수가 차면 더 보기로, 휴무일은 이 날 제외', () => {
    const four = ours.slice(0, 4).map((c, i) => candToItem(c, 'v' + i))
    const dd = { ...d, days: d.days.map((x, i) => (i === 1 ? { ...x, items: four } : x)) }
    const r = rank(ours.slice(4), ctx(dd, 1))
    expect(r.fits).toEqual([])
    expect(r.more[0].blocked).toMatch(/이미 4곳/)
    // 2027-01-11 은 월요일
    expect(closedOn(['월요일: 휴무일', '화요일: 오전 10:00~오후 8:00'], '2027-01-11')).toBe(true)
    expect(closedOn([], '2027-01-11')).toBeNull()
    const closed: Cand = { ...ours[0], id: 'c1', google: { placeId: 'c', rating: null, reviews: 0, status: '', hours: ['월요일: 휴무일'], mapsUri: '', address: '' } }
    expect(rank([closed], ctx(d, 1)).more[0].blocked).toBe('이 날은 휴무예요')
  })
  it('다른 날에 담은 곳은 표시만 하고 다시 담을 수 있다', () => {
    const r = rank([ours[0]], ctx(d, 1, { placed: new Map([[ours[0].id, [3]]]) }))
    expect(r.fits[0].otherDays).toEqual([3])
  })
})

describe('저장·늦은 응답', () => {
  it('구글 장소를 담을 때 평점·리뷰·블로그 수는 저장하지 않는다', () => {
    const g = fromExt(ext({ id: 'gp', name: '미술관', type: 'museum', rating: 4.8, reviews: 999, blog: 50, mapsUri: 'https://maps.google.com/?cid=1' }), 'okinawa')!
    const it = candToItem(g, 'v1')
    expect(it).toMatchObject({ venueId: 'g:gp', src: 'google', cat: 'see', mapUrl: 'https://maps.google.com/?cid=1' })
    expect(JSON.stringify(it)).not.toMatch(/999|4\.8|rating|reviews|blog/)
    const d = draft()
    const t = draftToTrip({ ...d, days: d.days.map((x, i) => (i === 1 ? { ...x, items: [it] } : x)) })
    expect(t.days[1].places.find((p) => p.venueId === 'g:gp')).toMatchObject({ kind: 'sight', lat: 26.3, lng: 127.75 })
  })
  it('나중에 시작한 요청만 결과를 쓴다', async () => {
    const gate = latestGate()
    const got: string[] = []
    const run = (v: string, ms: number) => {
      const ok = gate.next()
      return new Promise<void>((r) => setTimeout(() => (ok() && got.push(v), r()), ms))
    }
    await Promise.all([run('관광(느림)', 30), run('맛집(빠름)', 5)])
    expect(got).toEqual(['맛집(빠름)'])
  })
})
