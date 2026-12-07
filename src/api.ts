import { mockSheetBackend } from './devSheet'
import type { Trip } from './types'

/**
 * 저장소 연결.
 * - 구글 시트 모드: 앱 주소 끝의 #k=<Apps Script 배포 ID> 로 연결. ID는 이 기기에 기억.
 * - 이 기기 모드: 연결이 없으면 브라우저에만 저장.
 * 배포 ID만 받고 주소는 항상 script.google.com 으로 만들어서, 엉뚱한 서버로 데이터를 보내지 않게 한다.
 */
const KEY_DEPLOY = 'tq.deploy'
const ID_RE = /^[A-Za-z0-9_-]{20,120}$/

export function readDeployId(): string | null {
  const m = /[#&]k=([A-Za-z0-9_-]+)/.exec(location.hash)
  if (m && ID_RE.test(m[1])) {
    localStorage.setItem(KEY_DEPLOY, m[1])
    return m[1]
  }
  const saved = localStorage.getItem(KEY_DEPLOY)
  return saved && ID_RE.test(saved) ? saved : null
}

/** 지금 주소의 #k= 값만(기억된 값은 보지 않음) */
export function linkDeployId(): string | null {
  const m = /[#&]k=([A-Za-z0-9_-]+)/.exec(location.hash)
  return m && ID_RE.test(m[1]) ? m[1] : null
}

/** 다른 기능(인기 장소·지도 키 중계)이 쓸 배포 ID 를 기억 */
export function rememberDeployId(id: string) {
  localStorage.setItem(KEY_DEPLOY, id)
}

export function forgetDeployId() {
  localStorage.removeItem(KEY_DEPLOY)
}

export function shareUrl(deployId: string | null) {
  const base = location.origin + location.pathname
  return deployId ? `${base}#k=${deployId}` : base
}

export interface Backend {
  kind: 'sheet' | 'local'
  load(): Promise<{ trip: Trip | null; version: number }>
  version(): Promise<number>
  save(trip: Trip, baseVersion: number): Promise<{ ok: boolean; version: number; trip?: Trip }>
  uploadPhoto(dataUrl: string): Promise<string>
  getPhoto(ref: string): Promise<string>
}

class ApiError extends Error {}


export function sheetBackend(deployId: string): Backend {
  // 개발 서버에서만 가짜 시트(운영 빌드에서는 이 줄과 devSheet 가 빠진다)
  if (import.meta.env.DEV && deployId.startsWith('MOCK')) return mockSheetBackend(deployId)
  const url = `https://script.google.com/macros/s/${deployId}/exec`
  const get = async (params: Record<string, string>) => {
    const res = await fetch(url + '?' + new URLSearchParams(params), { redirect: 'follow' })
    if (!res.ok) throw new ApiError(`서버 응답 ${res.status}`)
    const j = await res.json()
    if (j.error) throw new ApiError(j.error)
    return j
  }
  const post = async (body: unknown) => {
    // text/plain 으로 보내야 브라우저 사전 확인(CORS preflight) 없이 Apps Script 로 간다
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
    })
    if (!res.ok) throw new ApiError(`서버 응답 ${res.status}`)
    const j = await res.json()
    if (j.error) throw new ApiError(j.error)
    return j
  }
  return {
    kind: 'sheet',
    load: () => get({ action: 'trip' }),
    version: async () => (await get({ action: 'version' })).version,
    save: (trip, baseVersion) => post({ action: 'save', trip, baseVersion }),
    uploadPhoto: async (dataUrl) => (await post({ action: 'upload', dataUrl })).ref,
    getPhoto: async (ref) => (await get({ action: 'photo', ref })).data,
  }
}

/** 이 기기 여행 저장소. key 는 여행마다 다르다(예전 여행은 'tq.local.trip'). */
export function localBackend(key = 'tq.local.trip'): Backend {
  return {
    kind: 'local',
    async load() {
      const raw = localStorage.getItem(key)
      return { trip: raw ? (JSON.parse(raw) as Trip) : null, version: 0 }
    },
    async version() {
      return 0
    },
    async save(trip) {
      try {
        localStorage.setItem(key, JSON.stringify(trip))
      } catch {
        throw new ApiError('이 기기 저장 공간이 부족해요. 사진을 줄이거나 구글 시트에 연결해 주세요.')
      }
      return { ok: true, version: 0 }
    },
    async uploadPhoto(dataUrl) {
      return dataUrl // 이 기기 모드: 사진을 일정 안에 그대로 넣음
    },
    async getPhoto(ref) {
      return ref.startsWith('data:') ? ref : ''
    },
  }
}
