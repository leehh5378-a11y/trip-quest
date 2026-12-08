import { useCallback, useEffect, useRef, useState } from 'react'
import { pinInstallLink } from './installLink'
import { forgetDeployId, linkDeployId, rememberDeployId } from './api'
import {
  bootstrap, confirmDraft, LEGACY_LOCAL_KEY, newDraft, openDrafts, readLib, SAMPLE_ID, writeLib,
  type Active, type Draft, type Lib, type TripMeta,
} from './library'
import { plannedTimes } from './recs/schedule'
import { newId } from './types'

const ID_RE = /^[A-Za-z0-9_-]{20,120}$/

function save(lib: Lib) {
  try {
    writeLib(localStorage, lib)
  } catch {
    /* 공간 부족: 메모리에는 남는다 */
  }
}

/** 주소를 지금 여는 여행에 맞춘다. 공유 여행이면 #k=…, 아니면 해시 없음. 새로고침해도 같은 여행이 열린다. */
function syncUrl(meta: TripMeta | undefined) {
  const want = meta?.kind === 'shared' && meta.deployId ? `#k=${meta.deployId}` : ''
  if (location.hash !== want) history.replaceState(history.state, '', location.pathname + location.search + want)
  if (meta?.kind === 'shared' && meta.deployId) {
    rememberDeployId(meta.deployId)
    pinInstallLink(meta.deployId) // 아이폰 홈 화면에 추가해도 이 공유 여행으로 열리게
  }
}

/** 예전 'local' 자리가 예시만 띄우던 빈 자리인지: 저장본이 없고, 기기 캐시에 저장 대기 변경도 없다 */
function isEmptyLocal(): boolean {
  if (localStorage.getItem(LEGACY_LOCAL_KEY) !== null) return false
  try {
    const c = JSON.parse(localStorage.getItem('tq.cache.local') ?? 'null')
    return !c?.dirty
  } catch {
    return true
  }
}

function init(): Lib {
  const saved = localStorage.getItem('tq.deploy')
  const lib = bootstrap(readLib(localStorage), {
    linkDeployId: linkDeployId(),
    savedDeployId: saved && ID_RE.test(saved) ? saved : null,
    hasLegacyLocal: localStorage.getItem(LEGACY_LOCAL_KEY) !== null,
    emptyLocal: isEmptyLocal(),
    now: Date.now(),
  })
  save(lib)
  const a = lib.active
  if (a?.kind === 'trip') syncUrl(lib.trips.find((t) => t.id === a.id))
  return lib
}

const backTo = (l: Lib) => l.trips.find((t) => t.id === l.lastTrip) ?? l.trips[0]
const toActive = (m: TripMeta | undefined): Active | null => (m ? { kind: 'trip', id: m.id } : null)

/** 이 기기의 여행 목록·초안·지금 여는 것 */
export function useLibrary() {
  const [lib, setLib] = useState<Lib>(init)
  const libRef = useRef(lib)
  useEffect(() => {
    libRef.current = lib
  }, [lib])

  const apply = useCallback((fn: (l: Lib) => Lib) => {
    setLib((prev) => {
      const next = fn(prev)
      if (next !== prev) save(next)
      return next
    })
  }, [])

  const open = useCallback(
    (a: Active) =>
      apply((l) => {
        // 초안을 열 때는 해시를 비운다: 새로고침하면 공유 링크 대신 열던 초안이 다시 열린다
        syncUrl(a.kind === 'trip' ? l.trips.find((t) => t.id === a.id) : undefined)
        return { ...l, active: a, lastTrip: l.active?.kind === 'trip' ? l.active.id : l.lastTrip }
      }),
    [apply],
  )

  /** 새 초안을 만들고 연다 */
  const startDraft = useCallback(() => {
    const d = newDraft('dr' + newId().slice(1), Date.now())
    syncUrl(undefined)
    apply((l) => ({ ...l, drafts: [...l.drafts, d], active: { kind: 'draft', id: d.id }, lastTrip: l.active?.kind === 'trip' ? l.active.id : l.lastTrip }))
  }, [apply])

  const saveDraft = useCallback(
    (d: Draft) => apply((l) => ({ ...l, drafts: l.drafts.map((x) => (x.id === d.id ? { ...d, updatedAt: Date.now() } : x)) })),
    [apply],
  )

  /** 초안 지우기. 열려 있었으면 직전 여행(없으면 홈)으로 */
  const discardDraft = useCallback(
    (id: string) =>
      apply((l) => {
        const open = l.active?.kind === 'draft' && l.active.id === id
        const back = backTo(l)
        if (open) syncUrl(back)
        return { ...l, drafts: l.drafts.filter((x) => x.id !== id), active: open ? toActive(back) : l.active }
      }),
    [apply],
  )

  /** 초안 확정. 실패하면 오류 문구, 성공하면 ''. 여러 번 눌러도 여행은 하나(confirmDraft 가 같은 ID 를 쓴다) */
  const confirm = useCallback((draftId: string, times?: Map<string, string>): string => {
    try {
      const d = libRef.current.drafts.find((x) => x.id === draftId)
      const r = confirmDraft(libRef.current, draftId, localStorage, Date.now(), times ?? (d ? plannedTimes(d) : undefined))
      libRef.current = r.lib
      save(r.lib)
      syncUrl(r.lib.trips.find((t) => t.id === r.tripId))
      setLib(r.lib)
      return ''
    } catch (e) {
      return e instanceof Error ? e.message : String(e)
    }
  }, [])

  /** 이 기기에서 공유 여행 연결 끊기(시트 내용은 그대로) */
  const disconnect = useCallback(
    (id: string) =>
      apply((l) => {
        const meta = l.trips.find((t) => t.id === id)
        if (meta?.deployId && localStorage.getItem('tq.deploy') === meta.deployId) forgetDeployId()
        const trips = l.trips.filter((t) => t.id !== id)
        const next = bootstrap({ ...l, trips, active: null }, { linkDeployId: null, savedDeployId: null, hasLegacyLocal: false, now: Date.now() })
        const a = next.active
        if (a?.kind === 'trip') syncUrl(next.trips.find((t) => t.id === a.id))
        return next
      }),
    [apply],
  )

  /** 초안·예시에서 나가기: 직전에 보던 여행으로. 확정 여행이 없으면 홈(첫 방문 또는 초안만) */
  const leaveDraft = useCallback(
    () =>
      apply((l) => {
        const back = backTo(l)
        syncUrl(back)
        return { ...l, active: toActive(back) }
      }),
    [apply],
  )

  /** 예시 일정 둘러보기: 목록에 여행을 만들지 않고 예시만 연다 */
  const openSample = useCallback(() => {
    syncUrl(undefined)
    apply((l) => ({ ...l, active: { kind: 'sample', id: SAMPLE_ID }, lastTrip: l.active?.kind === 'trip' ? l.active.id : l.lastTrip }))
  }, [apply])

  return { lib, open, leaveDraft, openSample, startDraft, saveDraft, discardDraft, confirm, disconnect, drafts: openDrafts(lib) }
}

export type LibraryStore = ReturnType<typeof useLibrary>
