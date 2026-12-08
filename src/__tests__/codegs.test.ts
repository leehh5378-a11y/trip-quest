// apps-script/Code.gs 를 가짜 스프레드시트 위에서 돌려 저장·재조회 왕복을 확인한다(실제 시트는 건드리지 않음).
import gsSource from '../../apps-script/Code.gs?raw'
import { describe, expect, it } from 'vitest'

type Cell = unknown
class FakeSheet {
  rows: Cell[][]
  constructor(rows: Cell[][] = []) {
    this.rows = rows
  }
  getLastRow() {
    return this.rows.length
  }
  getLastColumn() {
    return Math.max(0, ...this.rows.map((r) => r.length))
  }
  getDataRange() {
    return this.getRange(1, 1, Math.max(1, this.getLastRow()), Math.max(1, this.getLastColumn()))
  }
  clearContents() {
    this.rows = []
  }
  setFrozenRows() {}
  getRange(r: number, c: number, nr = 1, nc = 1) {
    const range = {
      getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => this.rows[r - 1 + i]?.[c - 1 + j] ?? '')),
      setValues: (vals: Cell[][]) => {
        vals.forEach((row, i) => {
          const at = r - 1 + i
          while (this.rows.length <= at) this.rows.push([])
          // 실제 시트처럼 undefined/null 은 빈 칸
          row.forEach((v, j) => (this.rows[at][c - 1 + j] = v == null ? '' : v))
        })
        return range
      },
      setNumberFormat: () => range,
      setFontWeight: () => range,
    }
    return range
  }
}

function loadGs(initial: Record<string, Cell[][]> = {}, extra: Record<string, unknown> = {}, propsInit: Record<string, string> = {}) {
  const sheets = new Map(Object.entries(initial).map(([k, v]) => [k, new FakeSheet(v)]))
  const props = new Map<string, string>(Object.entries(propsInit))
  const ss = {
    getSheetByName: (n: string) => sheets.get(n) ?? null,
    insertSheet: (n: string) => {
      const s = new FakeSheet()
      sheets.set(n, s)
      return s
    },
  }
  const env = {
    SpreadsheetApp: { getActive: () => ss },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => props.get(k) ?? null,
        setProperty: (k: string, v: string) => props.set(k, v),
        getKeys: () => [...props.keys()],
        deleteProperty: (k: string) => props.delete(k),
      }),
    },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    Utilities: { getUuid: () => 'abcdef1234567890', formatDate: () => '00:00' },
    Session: { getScriptTimeZone: () => 'Asia/Tokyo' },
    Logger: { log: () => {} },
    ...extra,
  }
  const fn = new Function(...Object.keys(env), `${gsSource}\nreturn { readTrip_, saveTrip_, getVersion_, upgradeSheets, dayInfo_, search_, popular_ };`)
  return { api: fn(...Object.values(env)), sheets }
}

const OLD_PLACE = ['ID', '날짜순서', '시간', '종류', '이름', '현지어', '메모', '위도', '경도', '주소', '상세', '지도링크', '네이버링크', '사진', '사진출처', '방문']
const oldSheet = () => ({
  설정: [['항목', '값'], ['제목', '후쿠오카'], ['지역', '후쿠오카'], ['샘플', false], ['예시경로', false], ['환율', 900], ['예산', 0]],
  날짜: [['순서', '날짜', '제목'], [1, '2027-01-10', '도착']],
  일정: [OLD_PLACE, ['p1', 1, '11:00', 'sight', '쇼후쿠지', '', '', 33.6, 130.4, '', '', '', '', '', '', true]],
  바우처: [['ID', '종류', '이름', '날짜', '예약번호', '메모', '링크', '파일'], ['v1', 'stay', '호텔', '2027-01-10', 'X1', '', '', '']],
})

describe('Code.gs 호환 업그레이드', () => {
  it('예전 시트(새 칸 없음)도 그대로 읽고, 새 칸은 붙지 않는다', () => {
    const { api } = loadGs(oldSheet())
    const t = api.readTrip_()
    expect(t.days[0].places[0]).toMatchObject({ id: 'p1', name: '쇼후쿠지', done: true })
    expect(t.days[0].places[0]).not.toHaveProperty('skipped')
    expect(t.days[0].places[0]).not.toHaveProperty('stayMin')
    expect(t.vouchers[0]).not.toHaveProperty('time')
    expect(t).not.toHaveProperty('stamps')
    expect(t).not.toHaveProperty('regionId')
  })

  it('upgradeSheets 는 예전 내용을 바꾸지 않는다(도장 탭만 생김)', () => {
    const { api, sheets } = loadGs(oldSheet())
    const before = JSON.stringify(api.readTrip_())
    api.upgradeSheets()
    expect(JSON.stringify(api.readTrip_())).toBe(before)
    expect(sheets.has('도장')).toBe(true)
  })

  it('새 칸(지역ID·체류·소개·건너뜀·명소ID·예약 시각/연결·도장)이 저장 후 다시 읽힌다', () => {
    const { api } = loadGs(oldSheet())
    const t = api.readTrip_()
    t.regionId = 'fukuoka'
    Object.assign(t.days[0].places[0], { stayMin: 45, note: '선종 첫 절', skipped: true, venueId: 'fukuoka-shofukuji' })
    Object.assign(t.vouchers[0], { time: '15:00', placeId: 'p1' })
    t.stamps = [{ placeId: 'p1', tripId: 'sheet:x', venueId: 'fukuoka-shofukuji', name: '쇼후쿠지', kind: 'sight', design: 'history', time: '11:00', at: '2027-01-10T02:10:00.000Z', date: '2027-01-10', dayId: 'd1' }]
    const res = api.saveTrip_(t, api.getVersion_())
    expect(res.ok).toBe(true)
    const back = api.readTrip_()
    expect(back.regionId).toBe('fukuoka')
    expect(back.days[0].places[0]).toMatchObject({ stayMin: 45, note: '선종 첫 절', skipped: true, venueId: 'fukuoka-shofukuji' })
    expect(back.vouchers[0]).toMatchObject({ time: '15:00', placeId: 'p1' })
    expect(back.stamps).toEqual(t.stamps)
  })

  it('이상한 값은 걸러진다(수식·잘못된 시각·날짜 없는 도장)', () => {
    const { api } = loadGs(oldSheet())
    const t = api.readTrip_()
    t.regionId = '=HACK()'
    Object.assign(t.vouchers[0], { time: '25시', placeId: 'bad id!' })
    t.stamps = [{ placeId: 'p1', name: 'x', kind: 'sight', at: 'yesterday', date: '' }]
    api.saveTrip_(t, api.getVersion_())
    const back = api.readTrip_()
    expect(back).not.toHaveProperty('regionId')
    expect(back.vouchers[0]).not.toHaveProperty('time')
    expect(back.vouchers[0]).not.toHaveProperty('placeId')
    expect(back).not.toHaveProperty('stamps')
  })
})

// ───────── 하루 정보(이동 시간·영업시간)와 이름 검색: 구글 응답을 흉내 내서 서버 쪽 처리만 본다 ─────────
type Call = { url: string; body: Record<string, unknown> | null }
function fakeGoogle(answer: (c: Call) => { code: number; json: unknown }) {
  const calls: Call[] = []
  const cache = new Map<string, string>()
  const env = {
    UrlFetchApp: {
      fetch: (url: string, o: { payload?: string }) => {
        const c = { url, body: o?.payload ? JSON.parse(o.payload) : null }
        calls.push(c)
        const a = answer(c)
        return { getResponseCode: () => a.code, getContentText: () => JSON.stringify(a.json) }
      },
    },
    CacheService: { getScriptCache: () => ({ get: (k: string) => cache.get(k) ?? null, put: (k: string, v: string) => cache.set(k, v), remove: (k: string) => cache.delete(k) }) },
    Utilities: {
      getUuid: () => 'abcdef1234567890',
      formatDate: () => '20270110',
      computeDigest: (_a: unknown, s: string) => Array.from(s).map((ch) => ch.charCodeAt(0) % 128),
      base64EncodeWebSafe: (b: number[]) => b.join('.'),
      DigestAlgorithm: { MD5: 'md5' },
      Charset: { UTF_8: 'utf8' },
    },
  }
  return { env, calls }
}
const KEYS = { GOOGLE_PLACES_KEY: 'test-key' }
const A = { n: '슈리성', lat: 26.217, lng: 127.719 }
const B = { n: '국제거리', lat: 26.215, lng: 127.689 } // A 와 약 3km
const C = { n: '옆 카페', lat: 26.2152, lng: 127.6895 } // B 와 100m 안

describe('Code.gs 하루 정보·검색', () => {
  it('구간마다 거리에 맞는 수단: 1km 안은 걷기, 그 밖은 고른 수단', () => {
    const { env, calls } = fakeGoogle((c) =>
      c.url.includes('routes')
        ? { code: 200, json: { routes: [{ duration: '754s', distanceMeters: 3120, polyline: { encodedPolyline: 'abc' } }] } }
        : { code: 200, json: { places: [] } },
    )
    const { api } = loadGs({}, env, KEYS)
    const r = api.dayInfo_(JSON.stringify([A, B, C]), 'car')
    const modes = calls.filter((c) => c.url.includes('routes')).map((c) => c.body!.travelMode)
    expect(modes).toEqual(['DRIVE', 'WALK'])
    expect(r.legs[0]).toEqual({ min: 13, km: 3.1, mode: 'drive', line: 'abc' })
    expect(r.legs).toHaveLength(2)
    expect(r.places).toHaveLength(3)
  })

  it('대중교통 경로가 없으면 차 기준으로라도 알려 주고 alt 표시', () => {
    const { env, calls } = fakeGoogle((c) =>
      c.url.includes('routes')
        ? c.body!.travelMode === 'TRANSIT'
          ? { code: 200, json: {} }
          : { code: 200, json: { routes: [{ duration: '600s', distanceMeters: 3000 }] } }
        : { code: 200, json: { places: [] } },
    )
    const { api } = loadGs({}, env, KEYS)
    const r = api.dayInfo_(JSON.stringify([A, B]), 'transit')
    expect(calls.filter((c) => c.url.includes('routes')).map((c) => c.body!.travelMode)).toEqual(['TRANSIT', 'DRIVE'])
    expect(r.legs[0]).toMatchObject({ min: 10, mode: 'drive', alt: 'drive' })
  })

  it('Routes API 가 꺼져 있으면(403) 구간은 비우고 이유를 알려 준다', () => {
    const { env } = fakeGoogle((c) => (c.url.includes('routes') ? { code: 403, json: {} } : { code: 200, json: { places: [] } }))
    const { api } = loadGs({}, env, KEYS)
    const r = api.dayInfo_(JSON.stringify([A, B]), 'car')
    expect(r.legs).toEqual([null])
    expect(r.errors.route).toContain('Routes API')
  })

  it('영업시간: 구글 ID 는 상세 조회, 이름은 근처 검색(1km 넘게 먼 곳은 버림)', () => {
    const periods = [{ open: { day: 1, hour: 11, minute: 0 }, close: { day: 1, hour: 22, minute: 0 } }]
    const { env, calls } = fakeGoogle((c) => {
      if (c.url.includes('places/ChIJabcdefghij')) return { code: 200, json: { id: 'ChIJabcdefghij', businessStatus: 'OPERATIONAL', regularOpeningHours: { periods, weekdayDescriptions: ['월요일: 오전 11:00~오후 10:00'] } } }
      if (c.url.includes('searchText')) {
        const far = (c.body!.textQuery as string) === '국제거리'
        return { code: 200, json: { places: [{ id: 'S1', location: far ? { latitude: 35.6, longitude: 139.7 } : { latitude: 26.2171, longitude: 127.7191 }, regularOpeningHours: { periods } }] } }
      }
      return { code: 200, json: { routes: [] } }
    })
    const { api } = loadGs({}, env, KEYS)
    const r = api.dayInfo_(JSON.stringify([{ ...A, g: 'ChIJabcdefghij' }, B, { n: '없는 위치' }]), 'car')
    expect(r.places[0]).toEqual({ id: 'ChIJabcdefghij', status: 'OPERATIONAL', hours: ['월요일: 오전 11:00~오후 10:00'], periods: [{ o: [1, 11, 0], c: [1, 22, 0] }] })
    expect(r.places[1]).toBeNull() // 도쿄에 있는 같은 이름은 버림
    expect(r.places[2]).toBeNull() // 위치·ID 없음 → 조회 안 함
    expect(calls.filter((c) => c.url.includes('searchText')).map((c) => c.body!.textQuery)).toEqual(['국제거리'])
  })

  it('이상한 입력은 걸러 낸다(15곳까지, 일본 밖 좌표·수식 같은 ID 무시)', () => {
    const { env, calls } = fakeGoogle(() => ({ code: 200, json: { routes: [], places: [] } }))
    const { api } = loadGs({}, env, KEYS)
    const many = Array.from({ length: 20 }, (_, i) => ({ n: `곳${i}`, lat: 10, lng: 10, g: '=IMPORTXML()' }))
    const r = api.dayInfo_(JSON.stringify(many), 'car')
    expect(r.places).toHaveLength(15)
    expect(calls).toHaveLength(0)
    expect(() => api.dayInfo_('not json', 'car')).toThrow()
  })

  it('이름 검색은 최대 10곳, 일본 밖은 뺀다', () => {
    const { env, calls } = fakeGoogle(() => ({
      code: 200,
      json: { places: [{ id: 'a', displayName: { text: '코우리 대교' }, location: { latitude: 26.69, longitude: 128.02 } }, { id: 'b', displayName: { text: '하와이' }, location: { latitude: 21.3, longitude: -157.8 } }] },
    }))
    const { api } = loadGs({}, env, KEYS)
    const items = api.search_('오키나와 코우리섬')
    expect(items.map((x: { name: string }) => x.name)).toEqual(['코우리 대교'])
    expect(calls[0].body).toMatchObject({ textQuery: '오키나와 코우리섬', pageSize: 10 })
  })
  it('인기 장소: 세부 분류 검색어로 찾고, 더 보기는 다음 쪽 토큰으로 3쪽까지', () => {
    const pl = (id: string) => ({ id, displayName: { text: id }, location: { latitude: 26.2, longitude: 127.7 } })
    const { env, calls } = fakeGoogle((c) => {
      const t = c.body?.pageToken
      if (!t) return { code: 200, json: { places: [pl('p1')], nextPageToken: 'T2' } }
      if (t === 'T2') return { code: 200, json: { places: [pl('p2')], nextPageToken: 'T3' } }
      return { code: 200, json: { places: [pl('p3')], nextPageToken: 'T4' } }
    })
    const { api } = loadGs({}, env, KEYS)
    const r1 = api.popular_('오키나와', '라멘 소바')
    expect(r1).toEqual({ items: [expect.objectContaining({ id: 'p1' })], naver: false, more: true })
    expect(r1).not.toHaveProperty('tok')
    expect(calls[0].body).toMatchObject({ textQuery: '오키나와 라멘 소바', pageSize: 20 })
    expect(calls[0].body).not.toHaveProperty('pageToken')
    const r3 = api.popular_('오키나와', '라멘 소바', '3')
    expect(r3.items[0].id).toBe('p3')
    expect(r3.more).toBe(false) // 3쪽이 끝
    expect(calls.map((c) => c.body?.pageToken ?? '')).toEqual(['', 'T2', 'T3']) // 1쪽은 캐시, 2쪽은 이어 받음
    expect(api.popular_('오키나와', '라멘 소바', 9).items[0].id).toBe('p3') // 쪽 번호는 3까지
    expect(calls).toHaveLength(3)
  })

  it('인기 장소: 다음 쪽이 없으면 more=false, 토큰 실패 땐 앞 쪽 캐시를 비워 다시 받게 한다', () => {
    let fail = true
    const { env, calls } = fakeGoogle((c) => {
      if (c.body?.pageToken) return fail ? { code: 400, json: {} } : { code: 200, json: { places: [] } }
      return { code: 200, json: { places: [], nextPageToken: 'T2' } }
    })
    const { api } = loadGs({}, env, KEYS)
    expect(api.popular_('후쿠오카', '').more).toBe(true)
    expect(calls[0].body!.textQuery).toBe('후쿠오카 가볼 만한 곳')
    expect(() => api.popular_('후쿠오카', '', 2)).toThrow('한 번 더')
    fail = false
    expect(api.popular_('후쿠오카', '', 2)).toEqual({ items: [], naver: false, more: false })
    expect(calls.map((c) => c.body?.pageToken ?? '')).toEqual(['', 'T2', '', 'T2']) // 1쪽을 새로 받음
  })
})
