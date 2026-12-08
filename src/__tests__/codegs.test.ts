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

function loadGs(initial: Record<string, Cell[][]> = {}) {
  const sheets = new Map(Object.entries(initial).map(([k, v]) => [k, new FakeSheet(v)]))
  const props = new Map<string, string>()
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
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k: string) => props.get(k) ?? null, setProperty: (k: string, v: string) => props.set(k, v) }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, waitLock: () => {}, releaseLock: () => {} }) },
    Utilities: { getUuid: () => 'abcdef1234567890', formatDate: () => '00:00' },
    Session: { getScriptTimeZone: () => 'Asia/Tokyo' },
    Logger: { log: () => {} },
  }
  const fn = new Function(...Object.keys(env), `${gsSource}\nreturn { readTrip_, saveTrip_, getVersion_, upgradeSheets };`)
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
