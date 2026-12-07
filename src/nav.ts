import { useEffect, useRef } from 'react'

/**
 * 브라우저 뒤로가기 = 화면 뒤로가기.
 * 열린 '층'(모달 → 하위 화면) 위에서부터 하나씩 닫는다. 탭 맨 위에서는 브라우저 기본 동작.
 * 층이 하나라도 열려 있으면 history 에 표시 항목 하나만 둔다(주소·#k= 는 그대로).
 * 같은 순간에 여러 번 열고 닫혀도(StrictMode 등) 한 박자 뒤에 맞추기 때문에 기록이 꼬이지 않는다.
 */
type Layer = { close: () => void }
const stack: Layer[] = []
let guard = false
let skip = 0
let timer = 0

function sync() {
  window.clearTimeout(timer)
  timer = window.setTimeout(() => {
    if (stack.length && !guard) {
      history.pushState({ tqLayer: true }, '', location.href)
      guard = true
    } else if (!stack.length && guard) {
      guard = false
      skip++
      history.back()
    }
  }, 0)
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    guard = false
    if (skip > 0) {
      skip--
      return
    }
    stack[stack.length - 1]?.close()
    sync()
  })
}

/** open 인 동안 뒤로가기로 close 가 불린다. 화면 버튼으로 닫으면 기록도 알아서 정리된다. */
export function useBackLayer(open: boolean, close: () => void) {
  const ref = useRef(close)
  useEffect(() => {
    ref.current = close
  })
  useEffect(() => {
    if (!open) return
    const layer: Layer = { close: () => ref.current() }
    stack.push(layer)
    sync()
    return () => {
      const i = stack.indexOf(layer)
      if (i >= 0) stack.splice(i, 1)
      sync()
    }
  }, [open])
}

/** 모달이 열려 있는 동안 뒤 화면 스크롤을 막고, 닫히면 같은 위치로 */
export function useScrollLock(open: boolean) {
  useEffect(() => {
    if (!open) return
    const y = window.scrollY
    const b = document.body.style
    const prev = { position: b.position, top: b.top, width: b.width }
    b.position = 'fixed'
    b.top = `-${y}px`
    b.width = '100%'
    return () => {
      Object.assign(b, prev)
      window.scrollTo(0, y)
    }
  }, [open])
}
