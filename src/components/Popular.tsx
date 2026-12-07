import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { about, areaKo, blogSearchUrl, extKind, extReady, extStatus, extToPlace, popScore, popular, STATUS_KO, type ExtPlace } from '../ext'
import type { TripStore } from '../store'
import { kindInfo, type Trip } from '../types'

export const REGIONS = ['후쿠오카', '오사카', '교토', '도쿄', '삿포로', '오키나와', '나고야', '고베', '나라', '유후인', '벳푸', '나가사키', '히로시마', '가나자와', '하코네']
const CATS = ['', '맛집', '라멘', '스시', '카페', '쇼핑', '야경', '온천', '신사', '아이와 가볼 곳']
const SORTS = [
  { id: 'all', ko: '종합' },
  { id: 'blog', ko: '한국 블로그' },
  { id: 'reviews', ko: '리뷰 수' },
  { id: 'rating', ko: '평점' },
] as const
type Sort = (typeof SORTS)[number]['id']

export default function Popular({
  store,
  trip,
  day,
  flash,
  daySelect,
}: {
  store: TripStore
  trip: Trip
  day: number
  flash: (s: string) => void
  daySelect?: ReactNode
}) {
  const [region, setRegion] = useState(trip.region || '후쿠오카')
  const [cat, setCat] = useState('')
  const [sort, setSort] = useState<Sort>('all')
  const [items, setItems] = useState<ExtPlace[] | null>(null)
  const [naver, setNaver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [apis, setApis] = useState<{ google: boolean; naver: boolean } | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const ready = extReady()

  useEffect(() => {
    if (!ready) return
    extStatus()
      .then(setApis)
      .catch(() => setApis({ google: false, naver: false }))
  }, [ready])

  const search = async () => {
    if (!region.trim()) return
    setBusy(true)
    setErr('')
    try {
      const r = await popular(region.trim(), cat)
      setItems(r.items)
      setNaver(r.naver)
      setSort('all')
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const sorted = useMemo(() => {
    if (!items) return []
    const key: Record<Sort, (p: ExtPlace) => number> = {
      all: popScore,
      blog: (p) => p.blog ?? -1,
      reviews: (p) => p.reviews,
      rating: (p) => (p.reviews >= 30 ? (p.rating ?? 0) : 0),
    }
    const v = (p: ExtPlace) => key[sort](p) - (STATUS_KO[p.status] ? 1e9 : 0) // 휴업·폐업은 맨 뒤로
    return [...items].sort((a, b) => v(b) - v(a))
  }, [items, sort])

  const inTrip = useMemo(() => new Set(trip.days.flatMap((d) => d.places.map((p) => p.mapUrl))), [trip])

  const add = (p: ExtPlace) => {
    if (!trip.days.length) return
    store.update((t) => ({
      ...t,
      days: t.days.map((d, i) => (i === day ? { ...d, places: [...d.places, extToPlace(p, region)] } : d)),
    }))
    flash(`${day + 1}일차에 '${p.name}'을(를) 넣었어요. 시간은 편집에서 정해 주세요.`)
  }

  if (!ready)
    return (
      <section className="card panel">
        <h2>구글 시트 연결이 필요해요</h2>
        <p>인기 장소 검색은 공유 링크(#k=…)로 연 앱에서만 쓸 수 있어요. 검색 키를 시트 쪽에 안전하게 두기 때문이에요.</p>
      </section>
    )

  const notReady = !!apis && !apis.google

  return (
    <>
      <section className="filters">
        {daySelect}
        <div className="pop-search">
          <input
            className="search"
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="지역 (예: 오사카)"
            aria-label="지역"
            onKeyDown={(e) => e.key === 'Enter' && search()}
          />
          <button className="btn btn-coral" onClick={search} disabled={busy || !region.trim() || notReady}>
            {busy ? '찾는 중…' : '🔥 찾기'}
          </button>
        </div>
        <div className="chips-scroll">
          {REGIONS.map((r) => (
            <button key={r} className={`chip${region === r ? ' is-on k-gold' : ''}`} onClick={() => setRegion(r)}>
              {r}
            </button>
          ))}
        </div>
        <div className="chips-scroll">
          {CATS.map((c) => (
            <button key={c || 'all'} className={`chip${cat === c ? ' is-on k-gold' : ''}`} onClick={() => setCat(c)}>
              {c || '가볼 만한 곳'}
            </button>
          ))}
        </div>
        {items && items.length > 0 && (
          <div className="chips-scroll" role="radiogroup" aria-label="정렬">
            {SORTS.map((s) => (
              <button
                key={s.id}
                role="radio"
                aria-checked={sort === s.id}
                className={`chip${sort === s.id ? ' is-on k-gold' : ''}`}
                onClick={() => setSort(s.id)}
                disabled={s.id === 'blog' && !naver}
              >
                {s.ko} 순
              </button>
            ))}
          </div>
        )}
      </section>

      {notReady && (
        <section className="card panel">
          <h2>검색 키를 기다리는 중</h2>
          <p>시트의 Apps Script에 구글 장소 키를 넣으면 바로 켜져요. (README의 ‘인기 장소 켜기’ 참고)</p>
        </section>
      )}
      {apis?.google && !apis.naver && <p className="note">네이버 키가 아직 없어서 한국 블로그 언급 수는 빠져요.</p>}
      {err && <p className="note err">⚠ {err}</p>}
      {busy && <p className="note">리뷰 수와 한국 블로그 언급을 모으는 중이에요…</p>}

      {sorted.map((p, i) => {
        const kind = extKind(p)
        const k = kindInfo(kind)
        const closed = STATUS_KO[p.status]
        return (
          <article key={p.id} className={`card rec k-${kind}${closed ? ' is-closed' : ''}`}>
            <div className="quest-top">
              <span className={`chip k-${kind}`}>
                {k.icon} {p.typeKo || k.ko}
              </span>
              <span className="quest-no">#{i + 1}</span>
            </div>
            <h3>
              {p.name} {closed && <span className="badge-closed">{closed}</span>}
            </h3>
            <ExtStats p={p} />
            <PlaceAbout p={p} />
            {p.hours.length > 0 && (
              <button className="link-btn" onClick={() => setOpen(open === p.id ? null : p.id)} aria-expanded={open === p.id}>
                🕒 영업시간 {open === p.id ? '접기' : '보기'}
              </button>
            )}
            {open === p.id && <Hours hours={p.hours} />}
            <div className="links">
              <a className="btn btn-sm btn-paper2" href={p.mapsUri} target="_blank" rel="noopener noreferrer">
                🗺 Google 지도
              </a>
              <a className="btn btn-sm btn-paper2" href={blogSearchUrl(`${p.name} ${region}`)} target="_blank" rel="noopener noreferrer">
                📝 블로그
              </a>
              <button className="btn btn-sm btn-coral" onClick={() => add(p)} disabled={!trip.days.length}>
                {inTrip.has(p.mapsUri) ? '✓ 있음 · 또 넣기' : `+ ${day + 1}일차`}
              </button>
            </div>
          </article>
        )
      })}
      {items && !items.length && <p className="note">결과가 없어요. 지역 이름을 바꿔 보세요.</p>}
      {items && items.length > 0 && (
        <p className="note attribution">
          장소·평점·영업시간: Google Maps{naver ? ' · 블로그 수: 네이버 검색' : ''} · 6시간마다 새로 가져와요
        </p>
      )}
    </>
  )
}

/** 어떤 곳인지·어디인지 짧게 */
export function PlaceAbout({ p }: { p: ExtPlace }) {
  const a = about(p)
  return (
    <div className="about">
      {a.from === 'google' && <p className="about-sum">{a.text}</p>}
      {a.from === 'blog' && <p className="about-blog">📝 블로그 한 줄: “{a.text}”</p>}
      <p className="about-where">
        📍 {areaKo(p.area) || p.address.replace(/^일본\s*/, '')}
      </p>
    </div>
  )
}

export function ExtStats({ p }: { p: ExtPlace }) {
  return (
    <div className="pop-stats num">
      {p.rating != null && (
        <span>
          ⭐ {p.rating.toFixed(1)} <small>({p.reviews.toLocaleString()})</small>
        </span>
      )}
      {p.blog != null && <span>📝 한국 블로그 {p.blog.toLocaleString()}건</span>}
      {p.openNow != null && <span className={p.openNow ? 'open' : 'shut'}>{p.openNow ? '지금 영업 중' : '지금 영업 안 함'}</span>}
    </div>
  )
}

export function Hours({ hours }: { hours: string[] }) {
  return (
    <ul className="hours">
      {hours.map((h) => (
        <li key={h}>{h}</li>
      ))}
    </ul>
  )
}
