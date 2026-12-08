import { registerSW } from 'virtual:pwa-register'

/**
 * 새 버전 바꾸기(서비스워커, autoUpdate).
 * - 예전에는 새 버전을 받아 두기만 해서, 한 번 더 새로고침할 때까지 예전 화면이 남았다.
 *   예전 화면에서 저장하면 새 칸(도장·건너뜀 등)이 빠질 수 있어 위험하다.
 * - 이제는 앱을 열 때, 그리고 다른 앱을 보다가 돌아올 때 새 버전을 확인하고,
 *   새 버전이 자리 잡으면 화면을 한 번 새로 불러온다(registerSW 의 autoUpdate 동작).
 *   쓰는 도중(앱을 보고 있는 동안)에는 확인하지 않아서 입력하던 화면이 갑자기 바뀌지 않는다.
 * - 고친 내용은 기기에 먼저 남기므로(store 캐시) 새로 불러와도 저장 대기분은 그대로 이어서 보낸다.
 */
export function startUpdates() {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return
  registerSW({
    immediate: true,
    onRegisteredSW(_url, r) {
      if (!r) return
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void r.update().catch(() => {})
      })
    },
  })
}
