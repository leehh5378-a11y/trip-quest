import { useEffect, useState } from 'react'

/**
 * 되돌리기 기록을 기기에 남긴다(앱을 닫았다 열어도 되돌릴 수 있게).
 * - 최근 10개만, 7일 지나면 버린다. 저장 공간이 모자라면 오래된 것부터 줄여 다시 시도하고, 그래도 안 되면 남기지 않는다.
 * - v: 공유 여행의 시트 버전. 다른 사람이 고쳐 버전이 바뀌면 읽는 쪽에서 버린다(남의 변경을 되돌리지 않게).
 */
const PREFIX = 'tq.undo.v1.'
const KEEP = 10
const TTL = 7 * 24 * 3600 * 1000

export function readUndo<T>(key: string): { v?: number; list: T[] } {
  try {
    const x = JSON.parse(localStorage.getItem(PREFIX + key) || 'null') as { t: number; v?: number; list: T[] } | null
    if (!x || !Array.isArray(x.list) || Date.now() - x.t > TTL) return { list: [] }
    return { v: x.v, list: x.list }
  } catch {
    return { list: [] }
  }
}

export function writeUndo<T>(key: string, list: T[], v?: number) {
  try {
    if (!list.length) return void localStorage.removeItem(PREFIX + key)
    for (let n = Math.min(KEEP, list.length); n > 0; n = Math.floor(n / 2)) {
      try {
        localStorage.setItem(PREFIX + key, JSON.stringify({ t: Date.now(), v, list: list.slice(-n) }))
        return
      } catch {
        /* 공간 부족 → 더 적게 */
      }
    }
    localStorage.removeItem(PREFIX + key)
  } catch {
    /* 저장소를 못 쓰면 이번 실행 동안만 */
  }
}

/** 초안 화면용: useState 처럼 쓰고, 바뀔 때마다 기기에 남긴다 */
export function useUndoList<T>(key: string) {
  const [list, setList] = useState<T[]>(() => readUndo<T>(key).list)
  useEffect(() => writeUndo(key, list), [key, list])
  return [list, setList] as const
}
