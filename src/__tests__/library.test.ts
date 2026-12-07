import { describe, expect, it } from 'vitest'
import {
  LEGACY_LOCAL_ID, SAMPLE_ID, bootstrap, legacyLocalMeta, confirmDraft, draftToTrip, emptyLib, newDraft, openDrafts, readLib, sharedId,
  stepProblem, summarize, syncDraftDays, tripLength, writeLib, type Draft,
} from '../library'
import { memStorage } from './memStorage'

const DEP = 'AKfycbTEST_deploy_id_0123456789'
const now = 1_800_000_000_000

const filled = (id = 'dr1'): Draft => {
  let n = 0
  return syncDraftDays(
    { ...newDraft(id, now), regionId: 'okinawa', regionName: '오키나와', arrive: { date: '2027-01-10', time: '13:00' }, depart: { date: '2027-01-13', time: '16:00' }, pace: 'normal', step: 2 },
    () => `dd${++n}`,
  )
}

describe('bootstrap', () => {
  it('구형 공유 링크와 이 기기 여행을 목록에 올리고, 여러 번 돌려도 중복이 없다', () => {
    const o = { linkDeployId: null, savedDeployId: DEP, hasLegacyLocal: true, now }
    const a = bootstrap(emptyLib(), o)
    expect(a.trips.map((t) => t.id)).toEqual([sharedId(DEP), LEGACY_LOCAL_ID])
    expect(a.trips[0].cacheKey).toBe(`tq.cache.${DEP}`) // 예전 캐시(저장 대기 변경 포함)를 그대로 쓴다
    expect(a.trips[1]).toMatchObject({ storeKey: 'tq.local.trip', cacheKey: 'tq.cache.local' })
    expect(a.active).toEqual({ kind: 'trip', id: sharedId(DEP) })
    expect(bootstrap(bootstrap(a, o), o)).toEqual(a)
  })
  it('아무것도 없으면 여행을 만들지 않고 홈(첫 방문)', () => {
    const a = bootstrap(emptyLib(), { linkDeployId: null, savedDeployId: null, hasLegacyLocal: false, now })
    expect(a.trips).toEqual([])
    expect(a.active).toBeNull()
  })
  it('예전 빈 자리(예시만 띄우던 local)는 빼고, 저장본이 있으면 그대로 둔다', () => {
    const old = { ...emptyLib(), trips: [legacyLocalMeta(now)], active: { kind: 'trip' as const, id: LEGACY_LOCAL_ID } }
    const a = bootstrap(old, { linkDeployId: null, savedDeployId: null, hasLegacyLocal: false, emptyLocal: true, now })
    expect(a.trips).toEqual([])
    expect(a.active).toBeNull()
    const b = bootstrap(old, { linkDeployId: null, savedDeployId: null, hasLegacyLocal: false, emptyLocal: false, now })
    expect(b.trips.map((t) => t.id)).toEqual([LEGACY_LOCAL_ID])
  })
  it('예시 보기는 목록에 여행을 넣지 않는다', () => {
    const a = bootstrap({ ...emptyLib(), active: { kind: 'sample', id: SAMPLE_ID } }, { linkDeployId: null, savedDeployId: null, hasLegacyLocal: false, now })
    expect(a.trips).toEqual([])
    expect(a.active).toEqual({ kind: 'sample', id: SAMPLE_ID })
  })
  it('초안만 있고 초안을 닫았으면 홈(초안만)', () => {
    const a = bootstrap({ ...emptyLib(), drafts: [filled()], active: null }, { linkDeployId: null, savedDeployId: null, hasLegacyLocal: false, now })
    expect(a.active).toBeNull()
  })
  it('공유 링크로 열면 그 여행을 연다. 다른 여행을 열어 두었어도', () => {
    const a = { ...bootstrap(emptyLib(), { linkDeployId: null, savedDeployId: null, hasLegacyLocal: true, now }) }
    const b = bootstrap(a, { linkDeployId: DEP, savedDeployId: DEP, hasLegacyLocal: true, now })
    expect(b.active).toEqual({ kind: 'trip', id: sharedId(DEP) })
    expect(b.trips).toHaveLength(2)
  })
  it('열려 있던 초안을 기억한다. 확정된 초안이면 여행으로', () => {
    const base = bootstrap(emptyLib(), { linkDeployId: null, savedDeployId: null, hasLegacyLocal: true, now })
    const withDraft = { ...base, drafts: [filled()], active: { kind: 'draft' as const, id: 'dr1' } }
    expect(bootstrap(withDraft, { linkDeployId: null, savedDeployId: null, hasLegacyLocal: true, now }).active).toEqual({ kind: 'draft', id: 'dr1' })
    const confirmed = { ...withDraft, drafts: [{ ...filled(), confirmedTripId: 't-dr1' }] }
    expect(bootstrap(confirmed, { linkDeployId: null, savedDeployId: null, hasLegacyLocal: true, now }).active?.kind).toBe('trip')
  })
  it('깨진 저장값은 빈 목록으로', () => {
    const s = memStorage()
    s.setItem('tq.lib', '{oops')
    expect(readLib(s)).toEqual(emptyLib())
  })
})

describe('초안', () => {
  it('박·일수와 같은 날 여행', () => {
    expect(tripLength(filled())).toEqual({ nights: 3, days: 4 })
    const sameDay = { arrive: { date: '2027-01-10', time: '09:00' }, depart: { date: '2027-01-10', time: '21:00' } }
    expect(tripLength(sameDay)).toEqual({ nights: 0, days: 1 })
    expect(tripLength({ ...sameDay, depart: { date: '2027-01-10', time: '08:00' } })).toBeNull()
    expect(tripLength({ ...sameDay, depart: { date: '2027-01-09', time: '21:00' } })).toBeNull()
  })
  it('날짜를 줄여도 남는 날의 담은 장소는 그대로', () => {
    const d = filled()
    const withItem = { ...d, days: d.days.map((x, i) => (i === 1 ? { ...x, items: [{ id: 'v1', venueId: 'g:1', name: '선셋비치' }] } : x)) }
    let n = 100
    const shorter = syncDraftDays({ ...withItem, depart: { date: '2027-01-12', time: '16:00' } }, () => `dd${++n}`)
    expect(shorter.days).toHaveLength(3)
    expect(shorter.days[1].items[0].name).toBe('선셋비치')
    expect(shorter.days[1].id).toBe(withItem.days[1].id)
  })
  it('단계별 필수값', () => {
    expect(stepProblem(newDraft('x', now), 1)).toMatch(/여행지/)
    expect(stepProblem({ ...filled(), pace: '' }, 2)).toMatch(/속도/)
    expect(stepProblem(filled(), 2)).toBe('')
  })
  it('확정 내용: 도착·출발 항공, 일차 ID 유지', () => {
    const t = draftToTrip(filled())
    expect(t.title).toBe('오키나와 3박 4일')
    expect(t.regionId).toBe('okinawa')
    expect(t.days.map((d) => d.date)).toEqual(['2027-01-10', '2027-01-11', '2027-01-12', '2027-01-13'])
    expect(t.days[0].places[0]).toMatchObject({ kind: 'flight', time: '13:00' })
    expect(t.days[3].places.at(-1)).toMatchObject({ kind: 'flight', time: '16:00' })
    expect(t.days.map((d) => d.id)).toEqual(filled().days.map((d) => d.id))
  })
})

describe('confirmDraft', () => {
  const setup = () => {
    const s = memStorage()
    const lib = { ...bootstrap(emptyLib(), { linkDeployId: null, savedDeployId: DEP, hasLegacyLocal: false, now }), drafts: [filled('a'), filled('b')] }
    return { s, lib }
  }
  it('두 번 눌러도 여행은 하나', () => {
    const { s, lib } = setup()
    const one = confirmDraft(lib, 'a', s, now)
    const two = confirmDraft(one.lib, 'a', s, now + 1)
    expect(two.tripId).toBe(one.tripId)
    expect(two.lib.trips.filter((t) => t.id === one.tripId)).toHaveLength(1)
    expect(openDrafts(two.lib).map((d) => d.id)).toEqual(['b'])
  })
  it('두 여행을 차례로 확정해도 기존 공유 여행과 첫 여행이 그대로', () => {
    const { s, lib } = setup()
    const one = confirmDraft(lib, 'a', s, now)
    const firstSaved = s.getItem('tq.trip.t-a')
    const two = confirmDraft(one.lib, 'b', s, now)
    expect(two.lib.trips.map((t) => t.id)).toEqual([sharedId(DEP), 't-a', 't-b'])
    expect(s.getItem('tq.trip.t-a')).toBe(firstSaved)
    expect(two.lib.active).toEqual({ kind: 'trip', id: 't-b' })
    expect(summarize(two.lib.trips[1], s)).toMatchObject({ title: '오키나와 3박 4일', start: '2027-01-10' })
  })
  it('저장 실패 시 목록·초안이 그대로이고 다시 시도할 수 있다', () => {
    const { lib } = setup()
    const tiny = memStorage(10)
    expect(() => confirmDraft(lib, 'a', tiny, now)).toThrow(/초안은 그대로/)
    expect(lib.drafts[0].confirmedTripId).toBeUndefined()
    const ok = confirmDraft(lib, 'a', memStorage(), now)
    expect(ok.tripId).toBe('t-a')
  })
  it('목록은 저장·복원해도 같다', () => {
    const { s, lib } = setup()
    const one = confirmDraft(lib, 'a', s, now)
    writeLib(s, one.lib)
    expect(readLib(s)).toEqual(one.lib)
  })
})
