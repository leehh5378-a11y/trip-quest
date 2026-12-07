import { readDeployId } from './api'

/**
 * 구글 지도 불러오기.
 * 지도 키는 '브라우저용'(이 사이트 주소로만 쓰이게 제한한 키)이라 화면에 내려와도 되고,
 * 저장소에는 넣지 않고 시트의 Apps Script(스크립트 속성 MAPS_BROWSER_KEY)에서 받아 온다.
 */
const KEY_CACHE = 'tq.mapsKey'
const KEY_RE = /^[A-Za-z0-9_-]{20,60}$/

let keyPromise: Promise<string | null> | null = null
export function mapsKey(): Promise<string | null> {
  if (keyPromise) return keyPromise
  const cached = localStorage.getItem(KEY_CACHE)
  const id = readDeployId()
  keyPromise = (async () => {
    if (!id) return null
    try {
      const res = await fetch(`https://script.google.com/macros/s/${id}/exec?action=apis`, { redirect: 'follow' })
      const j = await res.json()
      const k = typeof j.mapsKey === 'string' && KEY_RE.test(j.mapsKey) ? j.mapsKey : null
      if (k) localStorage.setItem(KEY_CACHE, k)
      else localStorage.removeItem(KEY_CACHE)
      return k
    } catch {
      return cached && KEY_RE.test(cached) ? cached : null // 오프라인이면 기억해 둔 키
    }
  })()
  return keyPromise
}

export let mapsFailed = false
let loader: Promise<void> | null = null
export function loadGoogleMaps(key: string): Promise<void> {
  if (loader) return loader
  loader = new Promise<void>((resolve, reject) => {
    const cb = '__tqMapsReady'
    const w = window as unknown as Record<string, unknown>
    w[cb] = () => resolve()
    // 키가 틀리거나 이 사이트 주소가 허용되지 않으면 구글이 이 함수를 부른다
    w.gm_authFailure = () => {
      mapsFailed = true
      window.dispatchEvent(new Event('tq-maps-failed'))
    }
    const s = document.createElement('script')
    s.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({
      key,
      v: 'weekly',
      language: 'ko',
      region: 'JP',
      libraries: 'marker',
      loading: 'async',
      callback: cb,
    })}`
    s.async = true
    s.onerror = () => {
      loader = null
      reject(new Error('구글 지도를 불러오지 못했어요.'))
    }
    document.head.appendChild(s)
  })
  return loader
}
