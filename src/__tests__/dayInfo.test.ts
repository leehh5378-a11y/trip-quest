import { describe, expect, it } from 'vitest'
import { decodeLine, hoursLine, isOpenArea, lateBy, openState } from '../dayInfo'
import type { Hours } from '../ext'

// 2027-01-10 은 일요일(0), 01-13 은 수요일(3)
const h = (periods: Hours['periods'], extra: Partial<Hours> = {}): Hours => ({ id: 'x', status: 'OPERATIONAL', hours: [], periods, ...extra })
const daily = (o: number, c: number, skip = -1) =>
  [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== skip).map((d) => ({ o: [d, o, 0] as [number, number, number], c: [d, c, 0] as [number, number, number] }))

describe('openState', () => {
  it('모르면 null', () => {
    expect(openState(undefined, '2027-01-10', '12:00')).toBeNull()
    expect(openState(h([]), '2027-01-10', '12:00')).toBeNull()
  })
  it('그 요일에 여는 구간이 없으면 휴무', () => {
    expect(openState(h(daily(10, 20, 3)), '2027-01-13', '12:00')).toBe('closed')
    expect(openState(h(daily(10, 20, 3)), '2027-01-13')).toBe('closed')
  })
  it('여는 날이지만 그 시각엔 닫힘', () => {
    expect(openState(h(daily(10, 20)), '2027-01-10', '09:30')).toBe('outside')
    expect(openState(h(daily(10, 20)), '2027-01-10', '20:00')).toBe('outside')
    expect(openState(h(daily(10, 20)), '2027-01-10', '19:59')).toBe('open')
  })
  it('자정 넘겨 여는 곳(토 18시~일 2시)', () => {
    const bar = h([{ o: [6, 18, 0], c: [0, 2, 0] }])
    expect(openState(bar, '2027-01-10', '01:00')).toBe('open') // 일요일 새벽
    expect(openState(bar, '2027-01-10', '03:00')).toBe('outside')
  })
  it('24시간, 휴업·폐업', () => {
    expect(openState(h([{ o: [0, 0, 0], c: null }]), '2027-01-13', '03:00')).toBe('open')
    expect(openState(h(daily(10, 20), { status: 'CLOSED_TEMPORARILY' }), '2027-01-10', '12:00')).toBe('shut')
  })
})

describe('hoursLine', () => {
  it('그 날 요일 줄만, 요일 이름은 뗀다', () => {
    const x = h([], { hours: ['월요일: 오전 11:00~오후 10:00', '일요일: 휴무일'] })
    expect(hoursLine(x, '2027-01-11')).toBe('오전 11:00~오후 10:00')
    expect(hoursLine(x, '2027-01-10')).toBe('휴무일')
    expect(hoursLine(x, '2027-01-12')).toBe('')
  })
  it('자정(오전 12:00)은 자정으로 보여 준다', () => {
    const x = h([], { hours: ['일요일: 오전 11:30~오전 12:00'] })
    expect(hoursLine(x, '2027-01-10')).toBe('오전 11:30~자정')
  })
})

describe('decodeLine', () => {
  it('구글 문서 예시 경로선', () => {
    const pts = decodeLine('_p~iF~ps|U_ulLnnqC_mqNvxq`@')
    expect(pts).toEqual([
      [38.5, -120.2],
      [40.7, -120.95],
      [43.252, -126.453],
    ])
  })
})

describe('거리·해변 구분', () => {
  it('거리·상점가·해변은 영업 경고 대상이 아니다', () => {
    expect(isOpenArea({ name: '나하 국제거리 상점가' })).toBe(true)
    expect(isOpenArea({ name: '선셋비치' })).toBe(true)
    expect(isOpenArea({ name: '고쿠사이도리', localName: '国際通り' })).toBe(true)
    expect(isOpenArea({ name: '슈리성' })).toBe(false)
    expect(isOpenArea({ name: '이치란 라멘' })).toBe(false)
  })
})

describe('lateBy(이동 빠듯)', () => {
  it('앞 시작 + 체류 + 이동이 다음 시각을 5분 넘게 넘으면 늦는 분', () => {
    expect(lateBy('13:00', 60, 25, '14:00')).toBe(25)
    expect(lateBy('13:00', 60, 5, '14:00')).toBe(0)
    expect(lateBy('13:00', undefined, 20, '14:10')).toBe(10)
    expect(lateBy('13:00', 30, 10, '14:00')).toBe(0)
  })
  it('기본 체류로 볼 때는 10분까지 봐준다', () => {
    expect(lateBy('13:00', 60, 8, '14:00', 10)).toBe(0)
    expect(lateBy('13:00', 60, 15, '14:00', 10)).toBe(15)
  })
  it('시각을 모르거나 순서가 거꾸로면 0', () => {
    expect(lateBy('', 60, 30, '14:00')).toBe(0)
    expect(lateBy('13:00', 60, 30, '')).toBe(0)
    expect(lateBy('15:00', 60, 30, '14:00')).toBe(0)
  })
})
