import type { Backend } from './api'
import type { Trip } from './types'

/**
 * 개발 전용 가짜 구글 시트(배포 ID 가 MOCK 로 시작할 때만, npm run dev 에서만).
 * 운영 시트를 건드리지 않고 공유 여행·충돌 병합·오프라인 재전송을 확인하려고 쓴다.
 * Apps Script 처럼 저장할 때 서버가 모르는 필드(여행·일차 ID, 경비 dayId, venueId)를 버리고 버전을 올린다.
 */
const key = (id: string) => `tq.mock.sheet.${id}`
const offline = () => localStorage.getItem('tq.mock.offline') === '1'

function strip(t: Trip): Trip {
  const c: Trip = JSON.parse(JSON.stringify(t))
  delete c.id
  delete c.regionId
  c.days.forEach((d) => {
    delete d.id
    d.places.forEach((p) => delete p.venueId)
  })
  c.expenses?.forEach((e) => delete e.dayId)
  return c
}

export function mockSheetBackend(deployId: string): Backend {
  const read = (): { version: number; trip: Trip | null } => JSON.parse(localStorage.getItem(key(deployId)) ?? '{"version":1,"trip":null}')
  const net = async () => {
    await new Promise((r) => setTimeout(r, 150))
    if (offline()) throw new Error('Failed to fetch')
  }
  return {
    kind: 'sheet',
    async load() {
      await net()
      return read()
    },
    async version() {
      await net()
      return read().version
    },
    async save(trip, baseVersion) {
      await net()
      const cur = read()
      if (baseVersion !== cur.version) return { ok: false, version: cur.version, trip: cur.trip ?? undefined }
      const next = { version: cur.version + 1, trip: strip(trip) }
      localStorage.setItem(key(deployId), JSON.stringify(next))
      return { ok: true, version: next.version }
    },
    async uploadPhoto(dataUrl) {
      return dataUrl
    },
    async getPhoto(ref) {
      return ref
    },
  }
}
