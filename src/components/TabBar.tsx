import { useEffect } from 'react'

export type TabId = 'trip' | 'plan' | 'book' | 'bag'

/** 시안 A 아이콘: 산/여행, 달력, 고무도장, 여행 가방 */
const ICONS: Record<TabId, React.ReactNode> = {
  trip: <path d="M3 19 9.5 8l3.5 6 2.5-4L21 19Z M7.6 11.3l1.9 1.4 1.9-1.4" />,
  plan: (
    <>
      <rect x="3.5" y="5" width="17" height="15" rx="2" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4" />
      <path d="M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01" strokeWidth="2.4" />
    </>
  ),
  book: <path d="M9.5 9.5a2.5 2.5 0 1 1 5 0c0 1.3-.9 2-1 3.5h-3c-.1-1.5-1-2.2-1-3.5ZM5 15.5c0-1.4 1.1-2.5 2.5-2.5h9c1.4 0 2.5 1.1 2.5 2.5V17H5ZM4 20h16" />,
  bag: (
    <>
      <rect x="4" y="7" width="16" height="13" rx="2.5" />
      <path d="M9 7V4.8c0-.4.4-.8.8-.8h4.4c.4 0 .8.4.8.8V7M9 7v13M15 7v13" />
    </>
  ),
}
const LABEL: Record<TabId, string> = { trip: '여행', plan: '일정', book: '도장책', bag: '가방' }
const ORDER: TabId[] = ['trip', 'plan', 'book', 'bag']

/**
 * 공통 하단 탭(시안 A). 앱 셸에 한 번만 그린다.
 * 소프트 키보드가 올라오면 입력칸을 가리지 않게 숨긴다(html.kb-open).
 * - 화면 위에 자판이 덮이는 브라우저: 보이는 높이(visualViewport)가 줄어든 것으로 안다.
 * - 화면 자체가 줄어드는 브라우저(카톡 안 브라우저 등): 터치 기기에서 글자 입력칸에 커서가 있으면 자판이 뜬 것으로 본다.
 * - 검색칸(data-kb-top)은 자판이 뜨면 화면 위쪽으로 올려 결과 목록이 보이게 한다.
 */
export default function TabBar({ tab, onTab }: { tab: TabId; onTab: (t: TabId) => void }) {
  useEffect(() => {
    const vv = window.visualViewport
    const coarse = () => window.matchMedia?.('(pointer: coarse)').matches ?? false
    const check = () => {
      const typing = coarse() && isTextField(document.activeElement)
      const covered = !!vv && window.innerHeight - vv.height > 140
      document.documentElement.classList.toggle('kb-open', typing || covered)
    }
    let t = 0
    const onIn = (e: FocusEvent) => {
      check()
      const el = e.target as HTMLElement | null
      if (coarse() && el?.matches?.('[data-kb-top]')) {
        window.clearTimeout(t)
        t = window.setTimeout(() => el.scrollIntoView({ block: 'start' }), 300)
      }
    }
    const onOut = () => window.setTimeout(check, 0)
    vv?.addEventListener('resize', check)
    document.addEventListener('focusin', onIn)
    document.addEventListener('focusout', onOut)
    return () => {
      vv?.removeEventListener('resize', check)
      document.removeEventListener('focusin', onIn)
      document.removeEventListener('focusout', onOut)
      window.clearTimeout(t)
    }
  }, [])
  return (
    <nav className="tabbar" aria-label="주요 화면">
      {ORDER.map((id) => (
        <button key={id} className={`tabbar-btn${tab === id ? ' is-on' : ''}`} aria-current={tab === id ? 'page' : undefined} onClick={() => onTab(id)}>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {ICONS[id]}
          </svg>
          <span>{LABEL[id]}</span>
        </button>
      ))}
    </nav>
  )
}

const TEXT_TYPES = new Set(['text', 'search', 'email', 'url', 'tel', 'number', 'password'])
/** 자판이 뜨는 입력칸인지(날짜·체크박스 같은 건 제외) */
function isTextField(el: Element | null): boolean {
  if (!el) return false
  if (el instanceof HTMLTextAreaElement) return !el.readOnly
  if (el instanceof HTMLInputElement) return TEXT_TYPES.has(el.type) && !el.readOnly
  return (el as HTMLElement).isContentEditable === true
}
