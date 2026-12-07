import { describe, expect, it } from 'vitest'
import { addItem, moveToDay, setFree, setStay, setTime } from '../draftOps'
import { confirmDraft, draftToTrip, emptyLib, newDraft, syncDraftDays, type Draft, type DraftItem } from '../library'
import { km } from '../recs/engine'
import { countIssues, planAll, planDay, plannedTimes } from '../recs/schedule'

const draft = (over: Partial<Draft> = {}): Draft => {
  let n = 0
  return syncDraftDays(
    {
      ...newDraft('s1', 1_800_000_000_000),
      regionId: 'okinawa',
      regionName: '오키나와',
      arrive: { date: '2027-01-10', time: '13:00' },
      depart: { date: '2027-01-13', time: '16:00' },
      pace: 'normal',
      transport: 'transit',
      prefs: ['바다'],
      topPref: '바다',
      ...over,
    },
    () => `d${++n}`,
  )
}
// 차탄(미하마) 근처 두 곳과 멀리 떨어진 곳(모토부)
const A: DraftItem = { id: 'a', venueId: 'va', name: '선셋비치', cat: 'see', stayMin: 90, lat: 26.3155, lng: 127.7539 }
const B: DraftItem = { id: 'b', venueId: 'vb', name: '아메리칸 빌리지', cat: 'shop', stayMin: 60, lat: 26.3164, lng: 127.7576 }
const FAR: DraftItem = { id: 'f', venueId: 'vf', name: '츄라우미 수족관', cat: 'see', stayMin: 150, lat: 26.6943, lng: 127.8779 }

describe('하루 시각 초안', () => {
  it('보통 속도 가운데 날: 09:30부터, 체류·이동 여유만큼 이어진다(예상)', () => {
    let d = addItem(draft(), 1, A)
    d = addItem(d, 1, B)
    const p = planDay(d, 1)
    expect(p.rows[0].start).toBe(9 * 60 + 30)
    expect(p.rows[0].fixed).toBe(false)
    // 0.4km → 도보, 여유 5~10분
    expect(p.rows[1].leg?.mode).toBe('도보')
    expect(p.rows[1].start).toBe(p.rows[0].end + p.rows[1].leg!.min)
    expect(countIssues([p], 'error')).toBe(0)
  })
  it('정한 시각은 그대로(고정). 앞 일정 때문에 늦으면 경고', () => {
    let d = addItem(draft(), 1, A)
    d = addItem(d, 1, { ...B, time: '10:00' })
    const p = planDay(d, 1)
    expect(p.rows[1].start).toBe(10 * 60)
    expect(p.rows[1].fixed).toBe(true)
    expect(p.rows[1].issues.some((x) => x.sev === 'warn' && x.text.includes('늦을 수'))).toBe(true)
  })
  it('첫날은 도착·입국 여유 뒤부터, 도착 전 시각은 오류', () => {
    let d = addItem(draft(), 0, A)
    expect(planDay(d, 0).rows[0].start).toBeGreaterThanOrEqual(15 * 60)
    d = setTime(d, 0, 'a', '11:00')
    const p = planDay(d, 0)
    expect(p.rows[0].issues[0]).toMatchObject({ sev: 'error' })
    expect(p.arrive?.time).toBe('13:00')
  })
  it('마지막 날 귀국편 뒤까지 이어지면 오류, 준비 시간과 겹치면 경고', () => {
    let d = addItem(draft(), 3, { ...A, time: '12:00' })
    let p = planDay(d, 3)
    expect(p.depart?.time).toBe('16:00')
    expect(p.rows[0].issues.some((x) => x.sev === 'warn')).toBe(true)
    d = setStay(d, 3, 'a', 300)
    p = planDay(d, 3)
    expect(p.rows[0].issues.some((x) => x.sev === 'error')).toBe(true)
  })
  it('멀리 떨어진 곳은 같은 날 어렵다고 경고 → 다른 날로 옮기면 사라지고 순서·시각이 다시 계산된다', () => {
    expect(km(A as { lat: number; lng: number }, FAR as { lat: number; lng: number })).toBeGreaterThan(25)
    let d = addItem(draft(), 1, A)
    d = addItem(d, 1, FAR)
    d = addItem(d, 1, B)
    let p = planDay(d, 1)
    expect(p.rows[1].issues.some((x) => x.text.includes('다른 날로'))).toBe(true)
    const bBefore = p.rows[2].start
    d = moveToDay(d, 1, 'f', 2)
    p = planDay(d, 1)
    expect(p.rows.map((r) => r.item.name)).toEqual(['선셋비치', '아메리칸 빌리지'])
    expect(p.rows[1].start).toBeLessThan(bBefore)
    expect(countIssues([p], 'warn')).toBe(0)
    expect(planDay(d, 2).rows.map((r) => r.item.name)).toEqual(['츄라우미 수족관'])
  })
  it('빈 날은 경고, 자유 일정으로 두면 경고 없음', () => {
    const d = draft()
    expect(planDay(d, 2).issues).toHaveLength(1)
    expect(planDay(setFree(d, 2, true), 2).issues).toHaveLength(0)
  })
})

describe('확정할 때 시각', () => {
  it('정한 시각은 그대로, 나머지는 예상 시각으로 저장. 다시 확정해도 여행은 하나', () => {
    let d = addItem(draft(), 1, A)
    d = addItem(d, 1, { ...B, time: '15:00' })
    const times = plannedTimes(d)
    const trip = draftToTrip(d, times)
    const day2 = trip.days[1].places
    expect(day2.map((x) => x.time)).toEqual(['09:30', '15:00'])
    expect(draftToTrip(setFree(draft(), 2, true)).days[2].title).toBe('자유 일정')

    const mem = new Map<string, string>()
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
      removeItem: (k: string) => void mem.delete(k),
      clear: () => mem.clear(),
      key: () => null,
      length: 0,
    } as Storage
    const lib = { ...emptyLib(), drafts: [d] }
    const r1 = confirmDraft(lib, d.id, storage, 1, times)
    const r2 = confirmDraft(r1.lib, d.id, storage, 2, times)
    expect(r2.tripId).toBe(r1.tripId)
    expect(r2.lib.trips).toHaveLength(1)
    expect(planAll(d)).toHaveLength(4)
  })
})
