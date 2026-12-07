import { useEffect, useRef } from 'react'
import type { Place } from '../types'

/** 구글 지도 위에 번호 핀 + 점선 경로. 크기 맞추기는 Leaflet 버전과 같은 규칙. */
export default function GoogleMap({
  pts,
  active,
  onPick,
}: {
  pts: { p: Place; i: number }[]
  active: number
  onPick: (i: number) => void
}) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<google.maps.Map | null>(null)
  const markers = useRef<google.maps.marker.AdvancedMarkerElement[]>([])
  const line = useRef<google.maps.Polyline | null>(null)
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
  const key = JSON.stringify(pts.map(({ p, i }) => [p.id, p.lat, p.lng, p.kind, !!p.done, i === active]))
  useEffect(() => {
    const m = map.current
    if (!m) return
    markers.current.forEach((x) => (x.map = null))
    markers.current = pts.map(({ p, i }) => {
      const div = document.createElement('div')
      div.className = `pin k-${p.kind}${i === active ? ' is-active' : ''}${p.done ? ' is-done' : ''}`
      div.textContent = p.done ? '✓' : String(i + 1)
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
      path: pts.map(({ p }) => ({ lat: p.lat!, lng: p.lng! })),
      strokeOpacity: 0,
      icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, strokeColor: '#1B1640', strokeWeight: 4, scale: 2 }, offset: '0', repeat: '14px' }],
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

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
    if (b && !b.contains(pos)) m.panTo(pos)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id])

  useEffect(
    () => () => {
      markers.current.forEach((x) => (x.map = null))
      line.current?.setMap(null)
    },
    [],
  )

  return <div ref={el} className="map gmap" />
}
