import { describe, expect, it } from 'vitest'
import { normalizeTrip } from '../normalize'
import { sampleTrip } from '../sample'
import { mergeTrips } from '../store'
import type { Trip } from '../types'

const n = (t: Trip) => normalizeTrip(t, { positional: true })

describe('공유 여행 병합(새 ID 형식)', () => {
  it('서로 다른 장소·경비를 고치면 둘 다 남고, 경비 날짜가 맞다', () => {
    const base = n({ ...sampleTrip(), expenses: [{ id: 'e1', day: 1, title: '점심', amount: 1, cur: 'JPY', cat: 'food', payer: '', split: [], memo: '' }] })
    const ours = n({ ...base, days: base.days.map((d, i) => (i === 0 ? { ...d, places: d.places.map((p, j) => (j === 0 ? { ...p, done: true } : p)) } : d)) })
    // 상대: 서버에서 읽은 값 = ID 없음 → normalize
    const raw: Trip = JSON.parse(JSON.stringify(base))
    raw.days.forEach((d) => delete d.id)
    raw.expenses!.forEach((e) => delete e.dayId)
    raw.expenses![0].amount = 2
    const theirs = n(raw)
    const m = n(mergeTrips(base, ours, theirs))
    expect(m.days[0].places[0].done).toBe(true)
    expect(m.expenses![0]).toMatchObject({ amount: 2, day: 1, dayId: 'd2' })
  })
  it('같은 값끼리 합치면 바뀌지 않는다(ID 차이로 내 변경처럼 보이지 않음)', () => {
    const base = n(sampleTrip())
    const raw: Trip = JSON.parse(JSON.stringify(base))
    raw.days.forEach((d) => delete d.id)
    const j = (x: unknown) => JSON.parse(JSON.stringify(x))
    expect(j(n(mergeTrips(base, base, n(raw))))).toMatchObject(j(base))
  })
})

describe('도장 기록 합치기', () => {
  it('두 기기에서 찍은 도장은 둘 다 남고 같은 장소는 하나', () => {
    const base = n(sampleTrip())
    const st = (placeId: string) => ({ placeId, tripId: 't', name: placeId, kind: 'sight' as const, at: '2027-01-10T10:00:00Z', date: '2027-01-10' })
    const ours = { ...base, stamps: [st('a'), st('b')] }
    const theirs = { ...base, stamps: [st('b'), st('c')] }
    const m = mergeTrips(base, ours, theirs)
    expect(m.stamps?.map((x) => x.placeId).sort()).toEqual(['a', 'b', 'c'])
  })
})

describe('재시도·공동 편집 중복 방지(14)', () => {
  const ex = (id: string, amount = 1000) => ({ id, day: 1, title: id, amount, cur: 'JPY' as const, cat: 'food' as const, payer: '', split: [], memo: '' })
  it('같은 저장을 다시 보내도(상대가 이미 받은 값) 지출·준비물·예약이 두 번 생기지 않는다', () => {
    const base = n(sampleTrip())
    const ours = { ...base, expenses: [ex('e1')], checklist: [{ id: 'c1', group: '', text: '여권', done: false }], vouchers: [{ id: 'v1', kind: 'flight' as const, title: '항공', date: '', code: 'A', memo: '', link: '', file: '' }] }
    const m = mergeTrips(base, ours, ours)
    expect(m.expenses?.length).toBe(1)
    expect(m.checklist?.length).toBe(1)
    expect(m.vouchers?.length).toBe(1)
  })
  it('내가 지출을 더하고 상대가 준비물을 체크하면 둘 다 남는다', () => {
    const base = n({ ...sampleTrip(), checklist: [{ id: 'c1', group: '', text: '여권', done: false }] })
    const ours = { ...base, expenses: [...(base.expenses ?? []), ex('e9', 500)] }
    const theirs = { ...base, checklist: [{ id: 'c1', group: '', text: '여권', done: true }] }
    const m = mergeTrips(base, ours, theirs)
    expect(m.expenses?.some((e) => e.id === 'e9')).toBe(true)
    expect(m.checklist?.[0].done).toBe(true)
  })
  it('상대가 지운 예약을 내가 안 건드렸으면 다시 살아나지 않는다', () => {
    const v = { id: 'v1', kind: 'flight' as const, title: '항공', date: '', code: 'A', memo: '', link: '', file: '' }
    const base = n({ ...sampleTrip(), vouchers: [v] })
    const m = mergeTrips(base, base, { ...base, vouchers: [] })
    expect(m.vouchers?.length ?? 0).toBe(0)
  })
})
