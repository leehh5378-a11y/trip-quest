// 대상: src/recs/stay.ts(숙소 기준점) + rank 의 숙소 기준 + draftToTrip 의 숙소 넣기
import { describe, expect, it } from 'vitest'
import { draftToTrip, newDraft, type Draft, type DraftStay } from '../library'
import { rank, type Cand, type DayBudget } from '../recs/engine'
import { dropStay, freeNights, homeBand, putStay, stayFor } from '../recs/stay'

const day = (i: number) => ({ id: `d${i + 1}`, date: `2027-01-${10 + i}`, items: [] })
const draft = (n = 4): Draft => ({ ...newDraft('s1', 1_800_000_000_000), regionId: 'okinawa', regionName: '오키나와', days: Array.from({ length: n }, (_, i) => day(i)) })
const hotel = (id: string, nights: number[], lat = 26.21, lng = 127.68): DraftStay => ({ id, name: `호텔 ${id}`, venueId: `g:${id}`, lat, lng, nights })

describe('숙소 밤 나누기', () => {
  it('그날 밤 숙소, 마지막 날은 전날 밤 숙소', () => {
    const d = putStay(putStay(draft(), hotel('a', [0, 1])), hotel('b', [2]))
    expect(stayFor(d, 0)).toMatchObject({ stay: { id: 'a' }, tonight: true })
    expect(stayFor(d, 2)).toMatchObject({ stay: { id: 'b' }, tonight: true })
    expect(stayFor(d, 3)).toMatchObject({ stay: { id: 'b' }, tonight: false }) // 귀국일
    expect(stayFor(draft(), 0)).toBeNull()
  })
  it('같은 밤을 다른 숙소로 고르면 앞 숙소에서 빠지고, 밤이 없어진 숙소는 지운다', () => {
    let d = putStay(draft(), hotel('a', [0, 1, 2]))
    d = putStay(d, hotel('b', [1, 2, 3, 9])) // 3·9일차 밤은 없음(4일 여행은 밤 3개)
    expect(d.stays!.map((s) => [s.id, s.nights])).toEqual([['a', [0]], ['b', [1, 2]]])
    d = putStay(d, hotel('b', [0, 1, 2]))
    expect(d.stays!.map((s) => s.id)).toEqual(['b'])
    expect(freeNights(dropStay(d, 'b'))).toEqual([0, 1, 2])
  })
})

describe('숙소에서 대략 거리 구간', () => {
  it('직선거리를 분 대신 구간으로(차·대중교통·걷기)', () => {
    expect(homeBand(0.5, 'car').label).toBe('걸어서 가까움')
    expect(homeBand(5, 'car').label).toBe('15분 안쪽')
    expect(homeBand(15, 'car').label).toBe('30분권') // 나하 → 아메리칸 빌리지 쯤
    expect(homeBand(15, 'transit').label).toBe('1시간권')
    expect(homeBand(68, 'car').label).toBe('1시간 넘음') // 나하 → 츄라우미 쯤
  })
})

describe('추천: 담은 곳이 없는 날은 숙소 가까운 곳을 앞으로', () => {
  const cand = (id: string, lat: number): Cand =>
    ({ id, name: id, cat: 'see', sub: '', kind: 'sight', tags: [], stay: 60, lat, lng: 127.68, ours: false }) as unknown as Cand
  const budget: DayBudget = { start: 600, end: 1200, left: 600, count: 0, maxVisits: 4, leg: 20 } as DayBudget
  const ctx = { prefs: [], top: '', date: '2027-01-11', budget, dayItems: [], placed: new Map(), pinned: new Set<string>() }
  it('가까운 곳이 위, 먼 곳도 막지 않음', () => {
    const list = [cand('far', 26.69), cand('near', 26.22)]
    const r = rank(list, { ...ctx, home: { lat: 26.21, lng: 127.68 } })
    expect(r.fits.map((x) => x.c.id)).toEqual(['near', 'far'])
    expect(r.more).toHaveLength(0)
    expect(r.fits[0].dist).toBeUndefined() // '담은 곳에서' 거리는 담은 곳이 있을 때만
    // 숙소가 없으면 순서는 그대로(이름순)
    expect(rank(list, ctx).fits.map((x) => x.c.id)).toEqual(['far', 'near'])
  })
})

describe('확정하면 그날 밤 숙소가 일정 끝에 들어간다', () => {
  it('밤마다 숙소, 귀국일에는 없음', () => {
    const d = putStay(putStay(draft(3), hotel('a', [0])), hotel('b', [1]))
    const t = draftToTrip(d)
    expect(t.days.map((x) => x.places.filter((p) => p.kind === 'stay').map((p) => p.name))).toEqual([['호텔 a'], ['호텔 b'], []])
    expect(t.days[0].places.at(-1)).toMatchObject({ kind: 'stay', time: '', venueId: 'g:a', lat: 26.21 })
  })
})
