import { afterEach, describe, expect, it, vi } from 'vitest'
import { readUndo, writeUndo } from '../undoStore'
import { memStorage } from './memStorage'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('되돌리기 기록 보관', () => {
  it('최근 10개만 남기고 버전과 함께 읽는다', () => {
    vi.stubGlobal('localStorage', memStorage())
    writeUndo('t1', Array.from({ length: 15 }, (_, i) => i), 7)
    const r = readUndo<number>('t1')
    expect(r.v).toBe(7)
    expect(r.list).toEqual([5, 6, 7, 8, 9, 10, 11, 12, 13, 14])
  })
  it('빈 목록이면 지우고, 7일 지나면 버린다', () => {
    const s = memStorage()
    vi.stubGlobal('localStorage', s)
    writeUndo('t1', [1], 1)
    writeUndo('t1', [], 1)
    expect(s.data.size).toBe(0)
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2027-01-01T00:00:00Z'))
    writeUndo('t2', [1, 2], 1)
    vi.setSystemTime(new Date('2027-01-09T00:00:00Z'))
    expect(readUndo('t2').list).toEqual([])
  })
  it('공간이 모자라면 오래된 것부터 줄여서라도 남긴다', () => {
    vi.stubGlobal('localStorage', memStorage(120))
    const big = Array.from({ length: 10 }, (_, i) => 'x'.repeat(20) + i)
    writeUndo('t1', big)
    const r = readUndo<string>('t1')
    expect(r.list.length).toBeGreaterThan(0)
    expect(r.list.length).toBeLessThan(10)
    expect(r.list[r.list.length - 1]).toBe(big[9])
  })
  it('저장소가 망가져 있어도 빈 목록', () => {
    const s = memStorage()
    s.setItem('tq.undo.v1.t1', '{망가짐')
    vi.stubGlobal('localStorage', s)
    expect(readUndo('t1').list).toEqual([])
  })
})
