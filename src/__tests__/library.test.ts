import { describe, expect, it } from 'vitest'
import {
  LEGACY_LOCAL_ID, SAMPLE_ID, bootstrap, changeDraftCity, draftWindows, legacyLocalMeta, validStep, confirmDraft, draftToTrip, emptyLib, newDraft, openDrafts, readLib, sharedId,
  stepProblem, summarize, syncDraftDays, tripLength, writeLib, type Draft,
} from '../library'
import { memStorage } from './memStorage'
import { firstOpen, todayIndex } from '../util'
import { candToPlace, compareCands, replacePlace, skipPlace } from '../recs/replace'
import type { Cand } from '../recs/engine'
import { designOf, stampBook, toggleStamp } from '../stamps'
import { earned, newBadges, stats } from '../game'
import { budgetOf, checkMoneyInput, CHECK_TEMPLATE, settle, templateItems, voucherOrder } from '../bag'
import type { Place, Trip } from '../types'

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

describe('04단계 초안 규칙', () => {
  const withItems = () => {
    const d = filled()
    return { ...d, days: d.days.map((x, i) => (i === 3 ? { ...x, items: [{ id: 'v1', venueId: 'ok-sunset-beach', name: '선셋비치' }] } : x)) }
  }
  it('기간을 줄이면 빠진 날의 장소를 버리지 않고 orphans 로', () => {
    let n = 100
    const d = syncDraftDays({ ...withItems(), depart: { date: '2027-01-12', time: '16:00' } }, () => `x${++n}`)
    expect(d.days).toHaveLength(3)
    expect(d.orphans).toEqual([expect.objectContaining({ venueId: 'ok-sunset-beach', from: '2027-01-13', why: 'dates', regionId: 'okinawa' })])
  })
  it('도시를 바꾸면 이전 도시의 꼭 가기는 빼고, 담은 장소는 정리 대상으로', () => {
    const d = { ...withItems(), pinned: [{ venueId: 'ok-churaumi', name: '추라우미', regionId: 'okinawa' }] }
    const e = changeDraftCity(d, 'tokyo', '도쿄')
    expect(e.pinned).toEqual([])
    expect(e.days.every((x) => x.items.length === 0)).toBe(true)
    expect(e.orphans).toEqual([
      expect.objectContaining({ venueId: 'ok-sunset-beach', why: 'city' }),
      // 날짜에 넣지 않은 꼭 가기도 알림 목록에
      expect.objectContaining({ venueId: 'ok-churaumi', why: 'city', regionId: 'okinawa' }),
    ])
    expect(changeDraftCity(e, 'tokyo', '도쿄')).toBe(e)
  })
  it('재접속하면 직전 유효 단계로', () => {
    expect(validStep({ ...filled(), step: 4 })).toBe(4)
    expect(validStep({ ...filled(), step: 4, pace: '' })).toBe(2)
    expect(validStep({ ...newDraft('z', now), step: 3 })).toBe(1)
  })
  it('첫날·마지막 날 가용 시간(추정)', () => {
    const base = { arrive: { date: '2027-01-10', time: '13:00' }, depart: { date: '2027-01-13', time: '16:00' } }
    const t = draftWindows({ ...base, transport: 'transit' })
    expect(t.first).toMatchObject({ at: '15:00', kind: 'normal' })
    expect(t.last).toMatchObject({ at: '13:00', kind: 'normal' })
    expect(draftWindows({ ...base, transport: 'undecided' }).first?.at).toBe('15:30')
    expect(draftWindows({ ...base, arrive: { date: '2027-01-10', time: '21:30' }, transport: 'transit' }).first?.kind).toBe('late')
    expect(draftWindows({ ...base, arrive: { date: '2027-01-10', time: '00:40' }, transport: 'transit' }).first?.kind).toBe('dawn')
    expect(draftWindows({ ...base, depart: { date: '2027-01-13', time: '10:00' }, transport: 'transit' }).last?.kind).toBe('early')
    const same = draftWindows({ arrive: { date: '2027-01-10', time: '10:00' }, depart: { date: '2027-01-10', time: '15:00' }, transport: 'transit' })
    expect(same.sameDay).toBe(true)
    expect(same.last?.kind).toBe('tight')
  })
})

describe('08 내 일정 첫 진입·바우처 연결', () => {
  const pl = (id: string, o: Partial<Place> = {}): Place => ({ id, name: id, kind: 'sight', ...o }) as Place
  const trip = {
    title: 't',
    days: [
      { id: 'd1', date: '2027-01-10', title: '', places: [pl('a', { done: true }), pl('b')] },
      { id: 'd2', date: '2027-01-11', title: '', places: [pl('c', { skipped: true }), pl('d')] },
    ],
    vouchers: [{ id: 'v1', kind: 'hotel', title: '호텔', code: 'X', placeId: 'd' }],
  } as unknown as Trip
  it('여행 중이면 오늘, 여행 전이면 첫날, 끝났으면 마지막 날', () => {
    expect(todayIndex(trip, new Date('2027-01-11T10:00:00'))).toBe(1)
    expect(todayIndex(trip, new Date('2026-12-01T10:00:00'))).toBe(0)
    expect(todayIndex(trip, new Date('2027-02-01T10:00:00'))).toBe(1)
  })
  it('첫 장소는 도장 안 받고 건너뛰지 않은 곳', () => {
    expect(firstOpen(trip.days[0].places)).toBe(1)
    expect(firstOpen(trip.days[1].places)).toBe(1)
    expect(firstOpen([pl('x', { done: true })])).toBe(0)
  })
  it('장소를 고쳐도(같은 id) 바우처 연결은 그대로', () => {
    const edited = { ...trip, days: trip.days.map((d) => ({ ...d, places: d.places.map((p) => (p.id === 'd' ? { ...p, name: '새 이름', memo: 'm' } : p)) })) }
    const v = edited.vouchers![0]
    expect(edited.days.flatMap((d) => d.places).find((p) => p.id === v.placeId)?.name).toBe('새 이름')
  })
})

describe('09 장소 바꾸기·건너뛰기', () => {
  const base = {
    title: 't',
    days: [
      {
        id: 'd1',
        date: '2027-01-11',
        title: '',
        places: [
          { id: 'a', name: 'A', kind: 'sight', time: '10:00', stayMin: 60, lat: 26.3155, lng: 127.7539 },
          { id: 'b', name: '블루씰', kind: 'food', time: '12:00', memo: '내 메모', photo: 'data:x', done: false, lat: 26.3164, lng: 127.7576 },
          { id: 'c', name: 'C', kind: 'sight', time: '13:00', lat: 26.32, lng: 127.76 },
        ],
      },
    ],
    vouchers: [{ id: 'v', kind: 'etc', title: '예약', code: '', memo: '', link: '', file: '', date: '', placeId: 'b' }],
  } as unknown as Trip
  const cand = (id: string, o: Partial<Cand> = {}): Cand => ({ id, name: id, cat: 'food', kind: 'food', tags: [], areaKo: '', stay: 40, lat: 26.317, lng: 127.758, ...o })

  it('바꾸면 새 id·시각 유지, 예전 메모·사진·도장 안 넘어옴, 예약 연결 풀림', () => {
    const np = candToPlace(cand('g:x', { name: '새 가게' }), 'new1', '12:00')
    const { trip, unlinked } = replacePlace(base, 0, 'b', np)
    const p = trip.days[0].places[1]
    expect(p).toMatchObject({ id: 'new1', name: '새 가게', time: '12:00' })
    expect(p.memo).toBeUndefined()
    expect(p.photo).toBeUndefined()
    expect(p.done).toBeUndefined()
    expect(unlinked.map((v) => v.id)).toEqual(['v'])
    expect(trip.vouchers![0].placeId).toBeUndefined()
    expect(base.days[0].places[1].name).toBe('블루씰') // 원본 그대로(취소하면 원래대로)
  })
  it('건너뛰기는 방문과 따로. 도장 받은 곳은 건너뛸 수 없음', () => {
    const t = skipPlace(base, 0, 'b', true)
    expect(t.days[0].places[1]).toMatchObject({ skipped: true })
    expect(t.days[0].places[1].done).toBeFalsy()
    expect(firstOpen(t.days[0].places)).toBe(0)
    const done = { ...base, days: [{ ...base.days[0], places: base.days[0].places.map((p) => (p.id === 'a' ? { ...p, done: true } : p)) }] }
    expect(skipPlace(done, 0, 'a', true).days[0].places[0].skipped).toBeFalsy()
  })
  it('후보 비교: 같은 분류·영업 먼저, 다음 일정에 늦을지(추정), 위치 모르면 계산 안 함', () => {
    const next = base.days[0].places[2]
    const hours = ['월요일: 휴무', '화요일: 휴무']
    const rows = compareCands([cand('far', { lat: 26.69, lng: 127.88 }), cand('shop', { cat: 'shop', kind: 'shop' }), cand('near'), cand('closed', { google: { placeId: 'x', rating: 4, reviews: 1, status: 'OPERATIONAL', hours, mapsUri: '', address: '' } }), cand('nopos', { lat: undefined, lng: undefined }), cand('블루씰')], {
      from: { lat: 26.3155, lng: 127.7539 },
      next,
      cat: 'food',
      date: '2027-01-11', // 월요일
      startMin: 11 * 60,
      transport: 'transit',
      exclude: new Set(['블루씰']),
    })
    expect(rows.map((r) => r.c.id)).toEqual(['near', 'far', 'nopos', 'closed', 'shop'])
    expect(rows[0].late).toBe(false)
    expect(rows[1].late).toBe(true)
    expect(rows[2].a).toBeNull()
    expect(rows[2].late).toBeNull()
    expect(rows[3].closed).toBe(true)
    const same = compareCands([cand('오키나와 츄라우미', { lat: 26.3155, lng: 127.7539 }), cand('near')], {
      from: null, next: null, cat: 'food', date: '', startMin: null, transport: 'transit', exclude: new Set(), excludePos: [{ lat: 26.3155, lng: 127.7539 }],
    })
    expect(same.map((r) => r.c.id)).toEqual(['near'])
  })
})

describe('10 도장 기록·배지', () => {
  const mk = (): Trip =>
    ({
      id: 't1',
      title: 't',
      days: [
        { id: 'd1', date: '2027-01-10', title: '', places: [
          { id: 'a', name: '나하 공항', kind: 'flight', time: '13:00' },
          { id: 'b', name: '류야 라멘', kind: 'food', time: '18:00' },
        ] },
        { id: 'd2', date: '2027-01-11', title: '', places: [{ id: 'c', name: '국제거리', kind: 'shop', time: '10:00' }, { id: 'e', name: '선셋비치', kind: 'sight', time: '' }] },
      ],
    }) as unknown as Trip
  const at = new Date('2027-01-10T19:30:00')
  it('0 → 1 → 3개, 같은 장소를 다시 찍어도 기록 하나(이중 보상 없음)', () => {
    let t = mk()
    expect(stampBook(t)).toMatchObject({ got: 0, total: 4 })
    const before = t
    t = toggleStamp(t, 'b', true, at)
    expect(newBadges(before, t).map((b) => b.id)).toContain('first')
    const again = toggleStamp(t, 'b', true, at)
    expect(again.stamps).toHaveLength(1)
    expect(newBadges(t, again)).toHaveLength(0)
    t = toggleStamp(toggleStamp(t, 'a', true, at), 'c', true, at)
    const b = stampBook(t)
    expect(b).toMatchObject({ got: 3, total: 4 })
    expect(b.entries[0]).toMatchObject({ name: '류야 라멘', design: 'ramen', date: '2027-01-10', visited: true })
    expect(stats(t).stamps).toBe(3)
  })
  it('찍은 장소를 지우거나 바꿔도 도장은 남고, 안 간 곳을 바꾸면 빈 칸만 바뀜', () => {
    let t = toggleStamp(mk(), 'b', true, at)
    t = { ...t, days: t.days.map((d) => ({ ...d, places: d.places.filter((p) => p.id !== 'b') })) }
    let b = stampBook(t)
    expect(b.got).toBe(1)
    expect(b.entries[0]).toMatchObject({ name: '류야 라멘', day: undefined })
    t = { ...t, days: t.days.map((d) => ({ ...d, places: d.places.map((p) => (p.id === 'e' ? { ...p, id: 'e2', name: '만좌모' } : p)) })) }
    b = stampBook(t)
    expect(b.total).toBe(4)
    expect(b.entries.map((e) => e.name)).toContain('만좌모')
    expect(b.entries.map((e) => e.name)).not.toContain('선셋비치')
  })
  it('예전 done 은 받은 것으로 보되 날짜를 만들지 않음. 건너뛴 곳은 분모에서 빠짐', () => {
    const t = mk()
    t.days[0].places[1].done = true
    t.days[1].places[1].skipped = true
    const b = stampBook(t)
    expect(b).toMatchObject({ got: 1, total: 3 })
    expect(b.entries.find((e) => e.legacy)?.date).toBeUndefined()
  })
  it('시간 배지는 날인 시각 기준, 도장 취소하면 기록도 빠짐', () => {
    let t = toggleStamp(mk(), 'b', true, new Date('2027-01-10T21:00:00'))
    expect(earned(stats(t)).map((x) => x.id)).toContain('night')
    t = toggleStamp(t, 'b', false)
    expect(t.stamps).toHaveLength(0)
    expect(stats(t).stamps).toBe(0)
  })
  it('기본 도안', () => {
    expect(designOf({ kind: 'sight', name: '슈리성' })).toBe('history')
    expect(designOf({ kind: 'sight', name: '선셋비치' })).toBe('nature')
    expect(designOf({ kind: 'food', name: '블루씰 아이스크림' })).toBe('cafe')
    expect(designOf({ kind: 'stay', name: '호텔' })).toBe('stay')
  })
})

describe('11 경비·동행 정산', () => {
  const ex = (id: string, amount: number, o: Record<string, unknown> = {}) => ({ id, day: 0, title: id, amount, cur: 'KRW', cat: 'food', payer: '', split: [], memo: '', ...o })
  const trip = (expenses: unknown[], o: Record<string, unknown> = {}) => ({ title: 't', days: [], travelers: '나', expenses, ...o }) as unknown as Trip
  it('예산 500,000 − 지출 112,000 = 388,000, 약 22%', () => {
    const b = budgetOf(trip([ex('라멘', 12000), ex('숙소', 100000, { day: -1, cat: 'stay' })], { budget: 500000 }))
    expect(b).toMatchObject({ spent: 112000, left: 388000, pct: 22, state: 'ok' })
  })
  it('예산 없음·지출 0·초과 구분, 엔은 환율로', () => {
    expect(budgetOf(trip([ex('a', 1000)])).state).toBe('nobudget')
    expect(budgetOf(trip([], { budget: 100000 })).state).toBe('empty')
    expect(budgetOf(trip([ex('a', 200000)], { budget: 100000 }))).toMatchObject({ state: 'over', left: -100000 })
    expect(budgetOf(trip([ex('a', 1000, { cur: 'JPY' })], { rate: 950 })).spent).toBe(9500)
  })
  it('입력 확인', () => {
    expect(checkMoneyInput('rate', 'abc').ok).toBe(false)
    expect(checkMoneyInput('rate', '90').ok).toBe(false)
    expect(checkMoneyInput('rate', '912.5')).toEqual({ ok: true, value: 912.5 })
    expect(checkMoneyInput('budget', '500,000원')).toEqual({ ok: true, value: 500000 })
    expect(checkMoneyInput('budget', '')).toEqual({ ok: true, value: 0 })
  })
  it('정수 원 반올림 후에도 낸 돈 합 = 부담액 합, 공동 지갑은 제외, 일부만 분담', () => {
    const t = trip([ex('a', 10000, { payer: '엄마' }), ex('b', 1000, { payer: '아빠', split: ['아빠', '나'] }), ex('c', 5000)], { travelers: '엄마, 아빠, 나' })
    const r = settle(t)
    const sum = (k: 'paid' | 'owe') => r.rows.reduce((a, x) => a + x[k], 0)
    expect(sum('paid')).toBe(11000)
    expect(sum('owe')).toBe(11000)
    expect(r.rows.find((x) => x.name === '엄마')).toMatchObject({ paid: 10000, owe: 3334 })
    expect(r.pool).toBe(5000)
    expect(r.moves.reduce((a, m) => a + m.amount, 0)).toBe(r.rows.filter((x) => x.diff > 0).reduce((a, x) => a + x.diff, 0))
    const one = settle(trip([ex('a', 1000, { payer: '나' })]))
    expect(one.moves).toHaveLength(0)
  })
})

describe('12 준비물', () => {
  it('기본 목록은 반복해 넣어도 중복 없음, 사용자 항목은 그대로', () => {
    const mine = [{ id: 'u', group: '내 묶음', text: '선크림', done: true }]
    const first = [...mine, ...templateItems(mine)]
    const n = Object.values(CHECK_TEMPLATE).flat().length
    expect(first).toHaveLength(n + 1)
    expect(templateItems(first)).toHaveLength(0)
    expect(first[0]).toEqual(mine[0])
  })
  it('7개 중 3개 완료면 약 43%, 남은 것 4개', () => {
    const l = Array.from({ length: 7 }, (_, i) => ({ id: String(i), group: 'g', text: String(i), done: i < 3 }))
    expect(Math.round((l.filter((x) => x.done).length / l.length) * 100)).toBe(43)
    expect(l.filter((x) => !x.done)).toHaveLength(4)
  })
})

describe('예약 보관함 순서(13)', () => {
  const v = (id: string, date: string, time?: string) => ({ id, kind: 'etc' as const, title: id, date, time, code: '', memo: '', link: '', file: '' })
  it('오늘 → 다가오는(날짜·시각 순) → 지난(최근 먼저) → 날짜 없음', () => {
    const list = [v('past1', '2026-12-01'), v('none', ''), v('fut2', '2026-12-20'), v('today-late', '2026-12-08', '18:00'), v('fut1', '2026-12-10'), v('today-early', '2026-12-08', '09:00'), v('past2', '2026-12-05')]
    expect(voucherOrder(list, '2026-12-08').map((x) => x.id)).toEqual(['today-early', 'today-late', 'fut1', 'fut2', 'past2', 'past1', 'none'])
  })
  it('원본 배열은 바꾸지 않는다', () => {
    const list = [v('b', '2026-12-09'), v('a', '2026-12-08')]
    voucherOrder(list, '2026-12-08')
    expect(list[0].id).toBe('b')
  })
})
