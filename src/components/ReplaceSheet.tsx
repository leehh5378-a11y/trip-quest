import { useMemo, useState } from 'react'
import { useBackLayer, useScrollLock } from '../nav'
import { CATS, type Cat } from '../recs/cats'
import { directionsUrl, mergeCands, oursFor, type Cand } from '../recs/engine'
import { candToPlace, catOfPlace, compareCands, posOf, toMin, type Compare, type LegEst, type Transport } from '../recs/replace'
import { useExtCands } from '../recs/useCands'
import { regionById } from '../regions'
import { kindInfo, newId, type Place, type Trip } from '../types'

/**
 * 시안 I · 현지 장소 변경. 이전 일정 → 바꿀 장소 → 다음 일정 요약, 출발점(이전 일정/현재 위치),
 * 같은 목적 후보 먼저(다른 분류도 고를 수 있음), 후보마다 양쪽 직선거리·체류·영업 상태·다음 일정에 늦을지(추정).
 * 후보를 누르면 미리보기, '이 장소로 변경'에서만 바뀐다. 닫으면 원래 그대로.
 */
const fmtLeg = (l: LegEst | null) => (l ? `${l.walk ? '도보' : '직선'} ${l.km < 1 ? `${Math.round(l.km * 1000)}m` : `${l.km.toFixed(1)}km`} · 약 ${l.min}분(추정)` : '위치 몰라 계산 못 함')
const fmtT = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

export default function ReplaceSheet({
  trip,
  dayIdx,
  place,
  transport = 'transit',
  onPick,
  onSkip,
  onClose,
}: {
  trip: Trip
  dayIdx: number
  place: Place
  transport?: Transport
  onPick: (p: Place) => void
  onSkip: () => void
  onClose: () => void
}) {
  useBackLayer(true, onClose)
  useScrollLock(true)
  const day = trip.days[dayIdx]
  const i = day.places.findIndex((p) => p.id === place.id)
  const prev = day.places.slice(0, i).reverse().find((p) => !p.skipped) ?? null
  const next = day.places.slice(i + 1).find((p) => !p.skipped) ?? null
  const regionId = trip.regionId ?? ''
  const cityKo = regionById(regionId)?.ko ?? trip.region ?? ''

  const [cat, setCat] = useState<Cat>(() => catOfPlace(place))
  const [here, setHere] = useState<{ lat: number; lng: number; at: number } | null>(null)
  const [geo, setGeo] = useState<'' | 'wait' | 'fail'>('')
  const [sel, setSel] = useState<Cand | null>(null)

  const ext = useExtCands(regionId, cityKo, cat)
  const ours = useMemo(() => oursFor(regionId), [regionId])
  const all = useMemo(() => mergeCands(ours, ext.kind === 'ok' ? ext.items : []), [ours, ext])

  // 출발점: 현재 위치(요청했을 때만) → 이전 일정 → 바꿀 장소 자리
  const fromPrev = posOf(prev)
  const placePos = posOf(place)
  const fk = here ? `h${here.lat},${here.lng}` : fromPrev ? `p${fromPrev.lat},${fromPrev.lng}` : placePos ? `s${placePos.lat},${placePos.lng}` : ''
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const from = useMemo(() => (here ? { lat: here.lat, lng: here.lng } : (fromPrev ?? placePos)), [fk])
  const fromLabel = here ? '현재 위치' : prev && fromPrev ? `이전 일정(${prev.name})` : posOf(place) ? `바꿀 장소 자리(${place.name})` : '출발점 모름'
  // 출발 시각: 현재 위치면 지금, 아니면 이전 일정 끝(시각+체류) 또는 바꿀 장소 시각
  const startMin = here
    ? here.at
    : prev && toMin(prev.time) != null
      ? toMin(prev.time)! + (prev.stayMin ?? 60)
      : toMin(place.time)

  const exclude = useMemo(() => new Set(trip.days.flatMap((d) => d.places.flatMap((p) => [p.venueId ?? '', p.name]))), [trip])
  const excludePos = useMemo(() => trip.days.flatMap((d) => d.places.map(posOf)).filter((x): x is { lat: number; lng: number } => !!x), [trip])
  const rows = useMemo(
    () => compareCands(all.filter((c) => c.cat === cat), { from, next, cat: catOfPlace(place), date: day.date, startMin, transport, exclude, excludePos }).slice(0, 12),
    [all, cat, from, next, place, day.date, startMin, transport, exclude, excludePos],
  )
  const vouchers = (trip.vouchers ?? []).filter((v) => v.placeId === place.id)

  const askHere = () => {
    if (!navigator.geolocation) return setGeo('fail')
    setGeo('wait')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const now = new Date()
        setHere({ lat: p.coords.latitude, lng: p.coords.longitude, at: now.getHours() * 60 + now.getMinutes() })
        setGeo('')
      },
      () => setGeo('fail'),
      { timeout: 8000, maximumAge: 60000 },
    )
  }

  const selRow = sel ? rows.find((r) => r.c.id === sel.id) : undefined

  return (
    <div className="overlay sheet-wrap" onClick={onClose}>
      <div className="sheet rp-sheet" role="dialog" aria-modal="true" aria-label="장소 변경" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <button type="button" className="btn btn-sm btn-paper2" onClick={onClose}>
            닫기
          </button>
          <b>장소 변경</b>
          <span />
        </header>
        <div className="sheet-body rp">
          <ol className="rp-flow" aria-label="일정 흐름">
            <li>
              <small>이전</small>
              {prev ? (
                <span>
                  {prev.time && <b className="num">{prev.time}</b>} {prev.name}
                </span>
              ) : (
                <span className="hint-sm">이 날 첫 장소</span>
              )}
            </li>
            <li className="is-now">
              <small>바꿀 장소</small>
              <span>
                {place.time && <b className="num">{place.time}</b>} {place.name}
              </span>
            </li>
            <li>
              <small>다음</small>
              {next ? (
                <span>
                  {next.time && <b className="num">{next.time}</b>} {next.name}
                </span>
              ) : (
                <span className="hint-sm">이 날 마지막 장소</span>
              )}
            </li>
          </ol>

          {vouchers.length > 0 && (
            <p className="rp-warn" role="note">
              ⚠ 이 장소에 연결된 예약({vouchers.map((v) => v.title).join(', ')})이 있어요. 바꾸면 연결이 풀려요. 예약 취소·변경은 예약처에서 직접 하세요.
            </p>
          )}

          <div className="rp-from">
            <span>
              출발점 · <b>{fromLabel}</b>
            </span>
            {here ? (
              <button className="link-btn" onClick={() => setHere(null)}>
                이전 일정 기준으로
              </button>
            ) : (
              <button className="btn btn-sm btn-paper2" onClick={askHere} disabled={geo === 'wait'}>
                {geo === 'wait' ? '위치 확인 중…' : '📍 현재 위치에서 출발'}
              </button>
            )}
          </div>
          {geo === 'fail' && <p className="hint-sm">현재 위치를 받지 못했어요(권한 거절 또는 실패). {fromLabel} 기준으로 계산해요.</p>}

          <div className="pp-seg" role="tablist" aria-label="분류">
            {CATS.map((c) => (
              <button
                key={c.id}
                role="tab"
                aria-selected={cat === c.id}
                className={cat === c.id ? 'is-on' : ''}
                onClick={() => {
                  setCat(c.id)
                  setSel(null)
                }}
              >
                {c.ko}
                {c.id === catOfPlace(place) ? ' ·같은 목적' : ''}
              </button>
            ))}
          </div>
          {ext.kind === 'loading' && <p className="hint-sm">구글 장소 불러오는 중… 우리 추천은 바로 볼 수 있어요.</p>}
          {(ext.kind === 'off' || ext.kind === 'error') && <p className="hint-sm">{ext.msg}</p>}

          {rows.length ? (
            <ul className="rp-list">
              {rows.map((r) => (
                <li key={r.c.id} className={`rp-cand${sel?.id === r.c.id ? ' is-on' : ''}${r.closed ? ' is-closed' : ''}`}>
                  {candBody(r, sel?.id === r.c.id, () => setSel(sel?.id === r.c.id ? null : r.c))}
                </li>
              ))}
            </ul>
          ) : (
            <p className="note">
              이 분류에 고를 만한 곳이 없어요{!regionId ? '(이 여행은 도시 정보가 없어 추천을 못 해요)' : ''}. 다른 분류를 보거나 편집에서 직접 추가할 수 있어요.
            </p>
          )}

          {!place.done && (
            <button className="btn btn-line btn-wide rp-skip" onClick={onSkip}>
              {place.skipped ? '건너뛰기 취소' : '이번 장소 건너뛰기'}
            </button>
          )}
        </div>
        {sel && (
          <div className="rp-bottom">
            <p>
              <b>{place.name}</b> → <b>{sel.name}</b>
              {place.time && ` · ${place.time} 그대로`}
              {selRow?.late && next?.time && <span className="rp-late"> · 다음 일정({next.time})에 늦을 수 있어요(추정)</span>}
            </p>
            <div className="row-2btn">
              <button className="btn btn-paper2" onClick={() => setSel(null)}>
                취소
              </button>
              <button className="btn btn-coral" onClick={() => onPick(candToPlace(sel, newId(), place.time))}>
                이 장소로 변경
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )

  function candBody(r: Compare, on: boolean, onTap: () => void) {
    const arrive = startMin != null && r.a ? startMin + r.a.min : null
    return (
      <>
        <button className="rp-cand-main" aria-pressed={on} onClick={onTap}>
          <span className="rp-cand-top">
            <b>{r.c.name}</b>
            <span className={`it-tag k-${r.c.kind}`}>{kindInfo(r.c.kind).ko}</span>
            {r.c.ours && <span className="src src-ours">우리 추천</span>}
            {r.c.google?.rating != null && <span className="num">★{r.c.google.rating.toFixed(1)}</span>}
          </span>
          {r.c.ours?.note && <span className="rp-note">{r.c.ours.note}</span>}
          <span className="rp-leg">출발 → 여기 · {fmtLeg(r.a)}</span>
          {next && (
            <span className="rp-leg">
              여기 → {next.name} · {fmtLeg(r.b)}
            </span>
          )}
          <span className="rp-meta">
            체류 약 {r.c.stay}분{arrive != null && ` · 도착 약 ${fmtT(arrive)}(추정)`} ·{' '}
            {r.closed === true ? <b className="rp-bad">이 날 휴무</b> : r.closed === false ? '이 날 영업(시간은 확인)' : '영업 미확인'}
          </span>
          {r.late === true && <span className="rp-late">⚠ 다음 일정({next?.time})에 늦을 수 있어요(추정)</span>}
          {r.late === false && <span className="rp-ok">✓ 다음 일정 시각 안에 들어와요(추정)</span>}
        </button>
        {on && (
          <a className="link-btn rp-dir" href={directionsUrl(from, r.c, transport)} target="_blank" rel="noopener noreferrer">
            실제 이동 시간 길찾기로 보기 ↗
          </a>
        )}
      </>
    )
  }
}
