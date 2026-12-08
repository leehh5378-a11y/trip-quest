import { useEffect, useMemo, useState } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Place } from '../types'
import { hasPos } from '../util'
import { loadGoogleMaps, mapsFailed, mapsKey } from '../gmaps'
import GoogleMap from './GoogleMap'

const icon = (n: number, kind: string, active: boolean, done: boolean, skip = false) =>
  L.divIcon({
    className: '',
    html: `<div class="pin k-${kind}${active ? ' is-active' : ''}${done ? ' is-done' : ''}${skip ? ' is-skip' : ''}">${done ? '✓' : skip ? '–' : n}</div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  })

function Fit({ points, focus }: { points: [number, number][]; focus: [number, number] | null }) {
  const map = useMap()
  const key = JSON.stringify(points)
  useEffect(() => {
    if (!points.length) return
    const fit = () => {
      map.invalidateSize()
      if (points.length === 1) map.setView(points[0], 15, { animate: false })
      else map.fitBounds(L.latLngBounds(points), { padding: [36, 36], maxZoom: 15, animate: false })
    }
    fit()
    const t = window.setTimeout(fit, 120) // 화면 전환 애니메이션 뒤 크기가 정해지면 한 번 더
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map])
  const fkey = focus?.join(',')
  useEffect(() => {
    // 선택한 장소가 화면 밖일 때만 옮긴다
    if (focus && !map.getBounds().pad(-0.1).contains(focus)) map.panTo(focus, { animate: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fkey, map])
  return null
}

export default function MapView({
  places,
  active,
  onPick,
  className = '',
  example = false,
  route,
}: {
  places: Place[]
  active: number
  onPick: (i: number) => void
  className?: string
  /** 예시 일정(실제 동선 아님) */
  example?: boolean
  /** 실제 길(구글 경로선). 있으면 직선 대신 이 선을 그린다 */
  route?: [number, number][]
}) {
  const pts = useMemo(() => places.map((p, i) => ({ p, i })).filter(({ p }) => hasPos(p)), [places])
  const line = pts.map(({ p }) => [p.lat!, p.lng!] as [number, number])
  const cur = places[active]
  const focus = cur && hasPos(cur) ? ([cur.lat!, cur.lng!] as [number, number]) : null

  // 구글 지도 키가 있으면 구글 지도, 없거나 실패하면 OpenStreetMap
  const [engine, setEngine] = useState<'wait' | 'google' | 'osm'>(mapsFailed ? 'osm' : 'wait')
  useEffect(() => {
    if (mapsFailed) return
    let live = true
    mapsKey()
      .then((k) => (k ? loadGoogleMaps(k).then(() => 'google' as const) : ('osm' as const)))
      .catch(() => 'osm' as const)
      .then((e) => live && setEngine(mapsFailed ? 'osm' : e))
    const fail = () => setEngine('osm')
    window.addEventListener('tq-maps-failed', fail)
    return () => {
      live = false
      window.removeEventListener('tq-maps-failed', fail)
    }
  }, [])

  if (!pts.length)
    return (
      <div className={`map map-empty ${className}`}>
        이 날엔 위치가 있는 장소가 없어요. 아래 일정에는 그대로 있어요.
        <br />
        편집에서 [위치 찾기]로 넣을 수 있어요.
      </div>
    )

  const missing = places.length - pts.length
  const caption = (
    <p className="map-cap">
      {engine === 'google' ? '지도: Google' : engine === 'osm' ? '지도: OpenStreetMap' : ''} ·{' '}
      {route?.length ? '선은 구글 경로(실제 길)예요' : `선은 순서대로 직선으로 이은 ${example ? '예시 동선' : '동선'}이에요(실제 길 아님)`}
      {missing > 0 && ` · 위치 없는 ${missing}곳은 지도에 없어요`}
    </p>
  )
  if (engine === 'wait') return <div className={`map map-empty ${className}`}>지도 펼치는 중…</div>
  if (engine === 'google')
    return (
      <>
        <GoogleMap pts={pts} active={active} onPick={onPick} className={className} route={route} />
        {caption}
      </>
    )

  return (
    <>
    <MapContainer className={`map ${className}`} center={line[0]} zoom={13} zoomControl={false}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <Polyline positions={route?.length ? route : line} pathOptions={{ color: '#1B1640', weight: 4, dashArray: '2 10', lineCap: 'round', className: 'route-flow' }} />
      {pts.map(({ p, i }) => (
        <Marker
          key={p.id}
          position={[p.lat!, p.lng!]}
          icon={icon(i + 1, p.kind, i === active, !!p.done, !!p.skipped)}
          zIndexOffset={i === active ? 1000 : 0}
          eventHandlers={{ click: () => onPick(i) }}
          title={p.name}
        />
      ))}
      <Fit points={line} focus={focus} />
    </MapContainer>
    {caption}
    </>
  )
}
