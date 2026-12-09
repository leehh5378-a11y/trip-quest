import { useEffect, useRef, useState } from 'react'
import { loadGoogleMaps, mapsFailed, mapsKey } from '../gmaps'
import type { Cat } from '../recs/cats'

/**
 * 장소 고르기용 구글 지도: 🏨 숙소, ①②③ 이 날 담은 곳(점선으로 순서대로), 지금 분류의 후보 핀.
 * 핀을 누르면 onPick(id). 구글 장소 정보는 구글 지도 위에서만 보여 줄 수 있어(약관) OpenStreetMap 으로 대신하지 않는다.
 * 구글 지도에 원래 있는 가게 아이콘은 눌리지 않게 꺼 둔다(눌러도 우리 카드가 뜨지 않아 헷갈림).
 */
export interface MapPin {
  id: string
  lat: number
  lng: number
  kind: 'home' | 'picked' | 'cand'
  /** 담은 곳 번호(1부터) */
  n?: number
  title: string
  cat?: Cat
  /** 이 날 넣기 어려운 후보(흐리게) */
  dim?: boolean
}

const CAT_ICON: Record<Cat, string> = { see: '🏞', food: '🍜', cafe: '☕', shop: '🛍' }

export default function PickMap({ pins, selected, onPick, fitKey }: { pins: MapPin[]; selected: string; onPick: (id: string) => void; fitKey: string }) {
  const [engine, setEngine] = useState<'wait' | 'google' | 'none'>(mapsFailed ? 'none' : 'wait')
  useEffect(() => {
    if (mapsFailed) return
    let live = true
    mapsKey()
      .then((k) => (k ? loadGoogleMaps(k).then(() => 'google' as const) : ('none' as const)))
      .catch(() => 'none' as const)
      .then((e) => live && setEngine(mapsFailed ? 'none' : e))
    const fail = () => setEngine('none')
    window.addEventListener('tq-maps-failed', fail)
    return () => {
      live = false
      window.removeEventListener('tq-maps-failed', fail)
    }
  }, [])

  if (engine === 'wait') return <div className="map pick-map map-empty">지도 펼치는 중…</div>
  if (engine === 'none')
    return (
      <div className="map pick-map map-empty">
        구글 지도를 불러오지 못했어요.
        <br />
        공유 링크(#k=…)로 연 앱에서 인터넷이 될 때 보여요. 목록으로 고를 수 있어요.
      </div>
    )
  return <GPickMap pins={pins} selected={selected} onPick={onPick} fitKey={fitKey} />
}

function GPickMap({ pins, selected, onPick, fitKey }: { pins: MapPin[]; selected: string; onPick: (id: string) => void; fitKey: string }) {
  const el = useRef<HTMLDivElement>(null)
  const map = useRef<google.maps.Map | null>(null)
  const markers = useRef<google.maps.marker.AdvancedMarkerElement[]>([])
  const line = useRef<google.maps.Polyline | null>(null)
  const pick = useRef(onPick)
  useEffect(() => {
    pick.current = onPick
  })

  useEffect(() => {
    if (!el.current || map.current) return
    map.current = new google.maps.Map(el.current, {
      mapId: 'DEMO_MAP_ID',
      center: { lat: 26.33, lng: 127.8 },
      zoom: 10,
      disableDefaultUI: true,
      zoomControl: true,
      gestureHandling: 'greedy',
      clickableIcons: false,
    })
    return () => {
      markers.current.forEach((x) => (x.map = null))
      line.current?.setMap(null)
    }
  }, [])

  // 핀 다시 그리기(고른 핀은 크게·맨 위)
  const drawKey = JSON.stringify(pins.map((p) => [p.id, p.lat, p.lng, p.kind, p.n, p.dim, p.cat])) + '|' + selected
  useEffect(() => {
    const m = map.current
    if (!m) return
    markers.current.forEach((x) => (x.map = null))
    markers.current = pins.map((p) => {
      const on = p.id === selected
      const div = document.createElement('div')
      div.className = `ppin ppin-${p.kind}${on ? ' is-on' : ''}${p.dim ? ' is-dim' : ''}`
      div.textContent = p.kind === 'home' ? '🏨' : p.kind === 'picked' ? String(p.n ?? '') : CAT_ICON[p.cat ?? 'see']
      const mk = new google.maps.marker.AdvancedMarkerElement({
        map: m,
        position: { lat: p.lat, lng: p.lng },
        content: div,
        title: p.title,
        zIndex: on ? 3000 : p.kind === 'home' ? 2000 : p.kind === 'picked' ? 1000 + (p.n ?? 0) : p.dim ? 0 : 10,
        gmpClickable: true,
      })
      mk.addEventListener('gmp-click', () => pick.current(p.id))
      return mk
    })
    line.current?.setMap(null)
    const route = pins.filter((p) => p.kind === 'picked').sort((a, b) => (a.n ?? 0) - (b.n ?? 0))
    line.current =
      route.length > 1
        ? new google.maps.Polyline({
            map: m,
            path: route.map((p) => ({ lat: p.lat, lng: p.lng })),
            strokeOpacity: 0,
            icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.9, strokeColor: '#C9452C', strokeWeight: 3, scale: 2 }, offset: '0', repeat: '12px' }],
          })
        : null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawKey])

  // 분류·날짜가 바뀌면 전체가 보이게(고른 핀이 바뀔 때는 화면 밖일 때만 옮김)
  useEffect(() => {
    const m = map.current
    if (!m || !pins.length) return
    if (pins.length === 1) {
      m.setCenter({ lat: pins[0].lat, lng: pins[0].lng })
      m.setZoom(14)
      return
    }
    const b = new google.maps.LatLngBounds()
    pins.forEach((p) => b.extend({ lat: p.lat, lng: p.lng }))
    m.fitBounds(b, 40)
    const once = m.addListener('idle', () => {
      if ((m.getZoom() ?? 0) > 15) m.setZoom(15)
      once.remove()
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey])

  const cur = pins.find((p) => p.id === selected)
  useEffect(() => {
    const m = map.current
    if (!m || !cur) return
    const pos = { lat: cur.lat, lng: cur.lng }
    const b = m.getBounds()
    if (b && !b.contains(pos)) m.panTo(pos)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur?.id])

  return <div ref={el} className="map gmap pick-map" />
}
