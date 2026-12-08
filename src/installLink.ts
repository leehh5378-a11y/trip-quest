/**
 * 홈 화면 앱(설치한 앱)에서도 공유 여행 연결(#k=)이 이어지게 한다.
 * - 안드로이드 크롬: 설치한 앱이 크롬과 저장 공간을 같이 써서 따로 할 일이 없다(앱 정체성이 바뀌지 않게 건드리지 않음).
 * - 아이폰: 홈 화면 앱은 사파리와 저장 공간이 따로라 기억해 둔 연결을 못 본다.
 *   그래서 공유 여행을 열면 앱 설명서(manifest)의 시작 주소에 #k= 를 넣어 둔다.
 *   설명서를 못 읽는 경우에도 아이폰은 지금 주소(#k= 포함)를 시작 주소로 쓴다.
 * - 그래도 연결 없이 열리면 홈에서 공유 링크를 붙여 넣어 연결할 수 있다(parseShareLink).
 */
const ID_RE = /^[A-Za-z0-9_-]{20,120}$/

/** 붙여 넣은 공유 링크(또는 배포 ID만)에서 배포 ID 를 꺼낸다. */
export function parseShareLink(text: string): string | null {
  const s = text.trim()
  const m = /[#&?]k=([A-Za-z0-9_-]+)/.exec(s) ?? /\/macros\/s\/([A-Za-z0-9_-]+)/.exec(s)
  const id = m ? m[1] : s
  return ID_RE.test(id) ? id : null
}

const isIos = () => typeof navigator !== 'undefined' && 'standalone' in navigator

/** 설치한 앱(홈 화면)으로 열렸는지 */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (navigator as Navigator & { standalone?: boolean }).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true
}

let base: Promise<Record<string, unknown> | null> | null = null
let pinned = ''

/** 아이폰에서만: 홈 화면에 추가할 때 시작 주소가 이 공유 여행(#k=)이 되게 한다. */
export function pinInstallLink(deployId: string) {
  if (!isIos() || pinned === deployId || !ID_RE.test(deployId)) return
  const link = document.querySelector<HTMLLinkElement>('link[rel="manifest"]')
  if (!link) return
  pinned = deployId
  const href = link.href
  base ??= fetch(href)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
  void base.then((m) => {
    if (!m || pinned !== deployId) return
    const root = /^https?:/.test(href) ? href : location.href
    const abs = (u: unknown) => new URL(String(u), root).href
    const start = location.origin + location.pathname + '#k=' + deployId
    const next = {
      ...m,
      id: abs(m.id ?? m.start_url ?? '.'),
      start_url: start,
      scope: abs(m.scope ?? '.'),
      icons: Array.isArray(m.icons) ? m.icons.map((i: Record<string, unknown>) => ({ ...i, src: abs(i.src) })) : m.icons,
    }
    link.href = 'data:application/manifest+json,' + encodeURIComponent(JSON.stringify(next))
  }).catch(() => {
    /* 설명서를 못 바꿔도 아이폰은 지금 주소(#k= 포함)로 추가된다 */
  })
}
