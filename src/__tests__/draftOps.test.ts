import { describe, expect, it } from 'vitest'
import { addItem, applyDayRefresh, moveInDay, moveToDay, previewDayRefresh, removeItem, toggleFixed } from '../draftOps'
import { newDraft, syncDraftDays, type Draft, type DraftItem } from '../library'
import { candToItem, oursFor } from '../recs/engine'

const draft = (): Draft => {
  let n = 0
  return syncDraftDays(
    {
      ...newDraft('o1', 1_800_000_000_000),
      regionId: 'okinawa',
      regionName: '오키나와',
      arrive: { date: '2027-01-10', time: '13:00' },
      depart: { date: '2027-01-13', time: '16:00' },
      pace: 'normal',
      transport: 'transit',
      prefs: ['바다', '노을', '카페'],
      topPref: '바다',
    },
    () => `d${++n}`,
  )
}
const item = (id: string, over: Partial<DraftItem> = {}): DraftItem => ({ id, venueId: 'v-' + id, name: id, ...over })
const names = (d: Draft, di: number) => d.days[di].items.map((x) => x.name)

describe('장소 담기·옮기기', () => {
  it('같은 날 같은 장소는 한 번만(연타)', () => {
    const d = addItem(draft(), 1, item('a'))
    const same = addItem(d, 1, { ...item('a2'), venueId: 'v-a' })
    expect(same).toBe(d)
    expect(names(d, 1)).toEqual(['a'])
  })
  it('다른 날에 있는 곳도 일부러 다시 담을 수 있다(재방문)', () => {
    let d = addItem(draft(), 1, item('a'))
    d = addItem(d, 2, { ...item('a3'), venueId: 'v-a' })
    expect(d.days[1].items).toHaveLength(1)
    expect(d.days[2].items).toHaveLength(1)
  })
  it('2일차 두 곳 중 하나를 3일차로: 개수·순서', () => {
    let d = draft()
    d = addItem(d, 1, item('선셋비치'))
    d = addItem(d, 1, item('아메리칸빌리지'))
    d = addItem(d, 2, item('츄라우미'))
    d = moveToDay(d, 1, '선셋비치', 2)
    expect(names(d, 1)).toEqual(['아메리칸빌리지'])
    expect(names(d, 2)).toEqual(['츄라우미', '선셋비치'])
    expect(d.days[0].items).toHaveLength(0)
    const back = JSON.parse(JSON.stringify(d)) as Draft
    expect(names(back, 2)).toEqual(['츄라우미', '선셋비치'])
  })
  it('옮길 날에 같은 장소가 있으면 옮기지 않는다', () => {
    let d = addItem(draft(), 1, item('a'))
    d = addItem(d, 2, { ...item('b'), venueId: 'v-a' })
    expect(moveToDay(d, 1, 'a', 2)).toBe(d)
  })
  it('순서 바꾸기·빼기·고정', () => {
    let d = draft()
    for (const x of ['a', 'b', 'c']) d = addItem(d, 1, item(x))
    d = moveInDay(d, 1, 'c', -1)
    expect(names(d, 1)).toEqual(['a', 'c', 'b'])
    expect(names(moveInDay(d, 1, 'a', -1), 1)).toEqual(['a', 'c', 'b'])
    d = removeItem(d, 1, 'c')
    expect(names(d, 1)).toEqual(['a', 'b'])
    d = toggleFixed(d, 1, 'b')
    expect(d.days[1].items[1].fixed).toBe(true)
    d = toggleFixed(d, 1, 'b')
    expect(d.days[1].items[1].fixed).toBe(false)
  })
})

describe('이 날만 다시 추천', () => {
  const cands = oursFor('okinawa')
  let n = 0
  const mk = () => `new${++n}`

  it('고정·시각 정한 장소는 남고, 다른 날은 그대로', () => {
    let d = draft()
    const [c1, c2, c3] = cands
    d = addItem(d, 1, { ...candToItem(c1, 'k1'), fixed: true })
    d = addItem(d, 1, { ...candToItem(c2, 'k2'), time: '18:00' })
    d = addItem(d, 1, item('free'))
    d = addItem(d, 2, candToItem(c3, 'k3'))
    const p = previewDayRefresh(d, 1, cands, mk)
    expect(p.next.slice(0, 2).map((x) => x.id)).toEqual(['k1', 'k2'])
    expect(p.kept.map((x) => x.id)).toEqual(expect.arrayContaining(['k1', 'k2']))
    expect(p.removed.map((x) => x.id)).toContain('free')
    expect(p.next.some((x) => x.venueId === c3.id)).toBe(false)
    const after = applyDayRefresh(d, 1, p)
    expect(after.days[2]).toBe(d.days[2])
    expect(after.days[0]).toBe(d.days[0])
    expect(after.days[1].items).toEqual(p.next)
  })
  it('미리보기만으로는 초안이 바뀌지 않는다', () => {
    const d = addItem(draft(), 1, item('free'))
    const snap = JSON.stringify(d)
    previewDayRefresh(d, 1, cands, mk)
    expect(JSON.stringify(d)).toBe(snap)
  })
  it('하루 방문 수를 넘기지 않고 같은 장소를 두 번 넣지 않는다', () => {
    const p = previewDayRefresh(draft(), 1, cands, mk)
    expect(p.next.length).toBeGreaterThan(0)
    expect(p.next.length).toBeLessThanOrEqual(4)
    expect(new Set(p.next.map((x) => x.venueId)).size).toBe(p.next.length)
  })
})
