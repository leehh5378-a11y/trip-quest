import { useEffect, useMemo } from 'react'
import { MapContainer, Marker, Polyline, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import type { Place } from '../types'
import { hasPos } from '../util'

const icon = (n: number, kind: string, active: boolean, done: boolean) =>
  L.divIcon({
    className: '',
    html: `<div class="pin k-${kind}${active ? ' is-active' : ''}${done ? ' is-done' : ''}">${done ? '✓' : n}</div>`,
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
}: {
  places: Place[]
  active: number
  onPick: (i: number) => void
}) {
  const pts = useMemo(() => places.map((p, i) => ({ p, i })).filter(({ p }) => hasPos(p)), [places])
  const line = pts.map(({ p }) => [p.lat!, p.lng!] as [number, number])
  const cur = places[active]
  const focus = cur && hasPos(cur) ? ([cur.lat!, cur.lng!] as [number, number]) : null

  if (!pts.length)
    return (
      <div className="map map-empty">
        이 스테이지엔 위치가 있는 장소가 없어요.
        <br />
        편집에서 [위치 찾기]로 넣을 수 있어요.
      </div>
    )

  return (
    <MapContainer className="map" center={line[0]} zoom={13} zoomControl={false}>
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
      />
      <Polyline positions={line} pathOptions={{ color: '#1B1640', weight: 4, dashArray: '2 10', lineCap: 'round' }} />
      {pts.map(({ p, i }) => (
        <Marker
          key={p.id}
          position={[p.lat!, p.lng!]}
          icon={icon(i + 1, p.kind, i === active, !!p.done)}
          zIndexOffset={i === active ? 1000 : 0}
          eventHandlers={{ click: () => onPick(i) }}
          title={p.name}
        />
      ))}
      <Fit points={line} focus={focus} />
    </MapContainer>
  )
}
