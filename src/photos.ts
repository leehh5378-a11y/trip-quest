import { useEffect, useState } from 'react'
import type { Backend } from './api'

/** 사진을 긴 변 maxSide 픽셀 JPEG 로 줄인다 (보통 150~300KB). */
export async function compressImage(file: File, maxSide = 1280, quality = 0.8): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('사진 파일만 올릴 수 있어요.')
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height))
  const w = Math.round(bmp.width * scale)
  const h = Math.round(bmp.height * scale)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  canvas.getContext('2d')!.drawImage(bmp, 0, 0, w, h)
  bmp.close()
  return canvas.toDataURL('image/jpeg', quality)
}

// ── 사진 캐시 (IndexedDB): 한 번 본 사진은 오프라인에서도 보이게 ──
const DB = 'tq-photos'
const STORE = 'p'
let dbp: Promise<IDBDatabase> | null = null
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore(STORE)
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  })
  return dbp
}
async function cacheGet(key: string): Promise<string | undefined> {
  try {
    const d = await db()
    return await new Promise((res) => {
      const q = d.transaction(STORE).objectStore(STORE).get(key)
      q.onsuccess = () => res(q.result as string | undefined)
      q.onerror = () => res(undefined)
    })
  } catch {
    return undefined
  }
}
async function cacheSet(key: string, val: string) {
  try {
    const d = await db()
    d.transaction(STORE, 'readwrite').objectStore(STORE).put(val, key)
  } catch {
    /* 캐시 실패는 무시 */
  }
}

const inflight = new Map<string, Promise<string>>()
export function loadPhoto(backend: Backend, ref: string): Promise<string> {
  if (!ref) return Promise.resolve('')
  if (ref.startsWith('data:')) return Promise.resolve(ref)
  let p = inflight.get(ref)
  if (!p) {
    p = (async () => {
      const hit = await cacheGet(ref)
      if (hit) return hit
      const data = await backend.getPhoto(ref)
      if (data) await cacheSet(ref, data)
      return data
    })().catch(() => '')
    // 실패(빈 값)는 기억하지 않는다 → 다시 시도할 수 있게
    void p.then((d) => !d && inflight.delete(ref))
    inflight.set(ref, p)
  }
  return p
}

export function rememberPhoto(ref: string, dataUrl: string) {
  if (ref && !ref.startsWith('data:')) void cacheSet(ref, dataUrl)
}

export function usePhoto(backend: Backend, ref: string | undefined) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let alive = true
    setSrc('')
    if (ref) void loadPhoto(backend, ref).then((s) => alive && setSrc(s))
    return () => {
      alive = false
    }
  }, [backend, ref])
  return src
}
