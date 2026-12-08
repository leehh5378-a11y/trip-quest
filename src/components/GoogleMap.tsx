import { useEffect, useRef } from 'react'
import type { Place } from '../types'

/** 구글 지도 위에 번호 핀 + 점선 경로. 크기 맞추기는 Leaflet 버전과 같은 규칙. */
export default function GoogleMap({
  pts,
  active,
  onPick,
  className = '',
  route,
}: {
  pts: { p: Place; i: number }[]
  active: number
  onPick: (i: number) => void
  className?: string
  /** 실제 길(있으면 직선 대신) */
  route?: [number, number][]
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<google.maps.Map | null>(null)
  const markers = useRef<google.maps.marker.AdvancedMarkerElement[]>([])
  const line = useRef<google.maps.Polyline | null>(null)
  const shown = useRef('') // 지금 그려진 장소 묶음 (바뀔 때만 핀이 떨어지는 애니메이션)
  const pick = useRef(onPick)
  useEffect(() => {
    pick.current = onPick
  })

  // 지도는 한 번만 만든다
  useEffect(() => {
    if (!el.current || map.current) return
    map.current = new google.maps.Map(el.current, {
      mapId: 'DEMO_MAP_ID', // 사용자 핀(AdvancedMarker)에 필요한 지도 ID
      center: { lat: 33.59, lng: 130.4 },
      zoom: 13,
      disableDefaultUI: true,
      gestureHandling: 'greedy',
      clickableIcons: false,
    })
  }, [])

  // 핀·경로 다시 그리기
  const key = JSON.stringify(pts.map(({ p, i }) => [p.id, p.lat, p.lng, p.kind, !!p.done, !!p.skipped, i === active])) + (route?.length ?? 0)
  useEffect(() => {
    const m = map.current
    if (!m) return
    markers.current.forEach((x) => (x.map = null))
    const ids = pts.map(({ p }) => p.id).join(',')
    const drop = ids !== shown.current
    shown.current = ids
    markers.current = pts.map(({ p, i }, n) => {
      const div = document.createElement('div')
      div.className = `pin k-${p.kind}${i === active ? ' is-active' : ''}${p.done ? ' is-done' : ''}${p.skipped ? ' is-skip' : ''}${drop ? ' drop' : ''}`
      if (drop) div.style.setProperty('--d', `${n * 90}ms`)
      div.textContent = p.done ? '✓' : p.skipped ? '–' : String(i + 1)
      const mk = new google.maps.marker.AdvancedMarkerElement({
        map: m,
        position: { lat: p.lat!, lng: p.lng! },
        content: div,
        title: p.name,
        zIndex: i === active ? 1000 : i,
        gmpClickable: true,
      })
      mk.addListener('gmp-click', () => pick.current(i))
      return mk
    })
    line.current?.setMap(null)
    line.current = new google.maps.Polyline({
      map: m,
      path: route?.length ? route.map(([lat, lng]) => ({ lat, lng })) : pts.map(({ p }) => ({ lat: p.lat!, lng: p.lng! })),
      strokeOpacity: 0,
      icons: routeIcons(0),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // 경로 점선이 다음 장소 쪽으로 흐르고, 화살표가 길을 따라 움직인다
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let raf = 0
    let last = 0
    const t0 = performance.now()
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      if (now - last < 50 || document.hidden) return // 20fps면 충분 (배터리)
      last = now
      line.current?.set('icons', routeIcons((now - t0) / 1000))
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // 일정이 바뀌면 전체가 보이게
  const fitKey = JSON.stringify(pts.map(({ p }) => [p.lat, p.lng]))
  useEffect(() => {
    const m = map.current
    if (!m || !pts.length) return
    if (pts.length === 1) {
      m.setCenter({ lat: pts[0].p.lat!, lng: pts[0].p.lng! })
      m.setZoom(15)
      return
    }
    const b = new google.maps.LatLngBounds()
    pts.forEach(({ p }) => b.extend({ lat: p.lat!, lng: p.lng! }))
    m.fitBounds(b, 36)
    const once = m.addListener('idle', () => {
      if ((m.getZoom() ?? 0) > 15) m.setZoom(15)
      once.remove()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])

  // 고른 장소가 화면 밖이면 옮긴다
  const cur = pts.find(({ i }) => i === active)?.p
  useEffect(() => {
    const m = map.current
    if (!m || !cur) return
    const b = m.getBounds()
    const pos = { lat: cur.lat!, lng: cur.lng! }
    if (b && !b.contains(pos)) m.panTo(pos) // 화면 밖일 때만 부드럽게 옮겨 가기 (전체 동선은 그대로 보이게)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id])

  useEffect(
    () => () => {
      markers.current.forEach((x) => (x.map = null))
      line.current?.setMap(null)
    },
    [],
  )

  return <div ref={el} className={`map gmap ${className}`} />
}

/** 흐르는 점선 + 길 따라 움직이는 화살표. sec = 시작부터 지난 초 */
function routeIcons(sec: number): google.maps.IconSequence[] {
  return [
    {
      icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#1B1640', strokeWeight: 4, scale: 2 },
      offset: `${(sec * 14) % 14}px`,
      repeat: '14px',
    },
    {
      icon: { path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW, scale: 4, strokeColor: '#1B1640', strokeWeight: 2, fillColor: '#FF6B4A', fillOpacity: 1 },
      offset: `${((sec / 6) % 1) * 100}%`,
    },
  ]
}
