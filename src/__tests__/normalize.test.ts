import { describe, expect, it } from 'vitest'
import { NO_DAY, PRE, normalizeTrip, parseBackup, toBackup } from '../normalize'
import { sampleTrip } from '../sample'
import type { Expense, Trip } from '../types'

const exp = (id: string, day: number, extra: Partial<Expense> = {}): Expense => ({
  id, day, title: id, amount: 1000, cur: 'JPY', cat: 'food', payer: '나', split: [], memo: '', ...extra,
})
const legacy = (): Trip => ({ ...sampleTrip(), isSample: false, expenses: [exp('pre', -1), exp('a', 0), exp('b', 2), exp('far', 9)] })

describe.each([false, true])('normalizeTrip (positional=%s)', (positional) => {
  const opts = { positional }

  it('구형 경비의 숫자 날짜를 일차 ID 로 바꾼다', () => {
    const t = normalizeTrip(legacy(), opts)
    expect(t.days.map((d) => d.id)).toEqual(['d1', 'd2', 'd3', 'd4'])
    const by = Object.fromEntries(t.expenses!.map((e) => [e.id, e]))
    expect(by.pre).toMatchObject({ dayId: PRE, day: -1 })
    expect(by.a).toMatchObject({ dayId: 'd1', day: 0 })
    expect(by.b).toMatchObject({ dayId: 'd3', day: 2 })
    expect(by.far).toMatchObject({ dayId: '', day: NO_DAY })
    expect(t.regionId).toBe('fukuoka')
  })

  it('여러 번 돌려도 같다', () => {
    const once = normalizeTrip(legacy(), opts)
    expect(normalizeTrip(once, opts)).toEqual(once)
    expect(normalizeTrip(normalizeTrip(once, opts), opts)).toEqual(once)
  })

  it('첫날을 지우면 셋째 날 지출은 새 둘째 날로 따라가고, 지운 날 지출은 날짜 없음이 된다', () => {
    const t = normalizeTrip(legacy(), opts)
    const next = normalizeTrip({ ...t, days: t.days.slice(1) }, opts)
    const by = Object.fromEntries(next.expenses!.map((e) => [e.id, e]))
    expect(by.b.day).toBe(1)
    expect(next.days[by.b.day].date).toBe(t.days[2].date)
    expect(by.a).toMatchObject({ dayId: '', day: NO_DAY })
    expect(by.pre.day).toBe(-1)
  })

  it('날 순서를 바꿔도 지출은 원래 날에 남는다', () => {
    const t = normalizeTrip(legacy(), opts)
    const swapped = normalizeTrip({ ...t, days: [t.days[2], t.days[1], t.days[0], t.days[3]] }, opts)
    const b = swapped.expenses!.find((e) => e.id === 'b')!
    expect(swapped.days[b.day].title).toBe(t.days[2].title)
    const a = swapped.expenses!.find((e) => e.id === 'a')!
    expect(swapped.days[a.day].title).toBe(t.days[0].title)
  })
})

describe('normalizeTrip 고정 ID', () => {
  it('이 기기 여행은 일차 ID 를 유지하고, 새 날에는 겹치지 않는 ID 를 준다', () => {
    const t = normalizeTrip(legacy(), { positional: false })
    const removed = normalizeTrip({ ...t, days: t.days.slice(1) }, { positional: false })
    expect(removed.days.map((d) => d.id)).toEqual(['d2', 'd3', 'd4'])
    const added = normalizeTrip({ ...removed, days: [...removed.days, { date: '2027-01-14', title: '', places: [] }] }, { positional: false })
    expect(added.days.map((d) => d.id)).toEqual(['d2', 'd3', 'd4', 'd4-2'])
  })
})

describe('백업 파일', () => {
  it('구형(Trip 그대로) 파일을 읽는다', () => {
    const t = parseBackup(JSON.stringify(legacy()))
    expect(t.days).toHaveLength(4)
    expect(t.expenses).toHaveLength(4)
  })
  it('새 형식은 내보내고 다시 읽으면 같다', () => {
    const t = normalizeTrip({ ...legacy(), id: 't-x' }, { positional: false })
    const back = normalizeTrip(parseBackup(JSON.stringify(toBackup(t))), { positional: false })
    expect(back).toEqual(t)
  })
  it('잘못된 파일은 거절한다', () => {
    expect(() => parseBackup('nope')).toThrow()
    expect(() => parseBackup('{"title":"x"}')).toThrow()
    expect(() => parseBackup('{"days":[{"title":"x"}]}')).toThrow()
    expect(() => parseBackup(JSON.stringify({ format: 'trip-quest', version: 99, trip: legacy() }))).toThrow(/새 버전/)
  })
  it('표지 필드가 빠진 구형 파일도 기본값을 채운다', () => {
    const { cover: _c, ...rest } = legacy()
    void _c
    expect(parseBackup(JSON.stringify(rest)).cover).toEqual({ image: '', credit: '' })
  })
})
