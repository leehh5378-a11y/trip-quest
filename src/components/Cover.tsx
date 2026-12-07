import type { TripStore } from '../store'
import type { Trip } from '../types'
import { dateRange, progress } from '../util'
import { earned, level, stats } from '../game'
import Photo from './Photo'
import SaveBadge from './SaveBadge'

export default function Cover({
  store,
  trip,
  onPlay,
  onEdit,
  onRecs,
  onBook,
  onBag,
}: {
  store: TripStore
  trip: Trip
  onPlay: () => void
  onEdit: () => void
  onRecs: () => void
  onBook: () => void
  onBag: () => void
}) {
  const pr = progress(trip)
  const st = stats(trip)
  const lv = level(st)
  const nb = earned(st).length
  const started = pr.done > 0
  return (
    <main className="cover screen">
      <div className="cover-art" aria-hidden>
        {trip.cover.image ? (
          <Photo backend={store.backend} photoRef={trip.cover.image} className="cover-photo" />
        ) : (
          <div className="scene">
            <span className="moon" />
            <span className="star s1" />
            <span className="star s2" />
            <span className="star s3" />
            <span className="hill h1" />
            <span className="hill h2" />
            <span className="torii" />
          </div>
        )}
      </div>

      <div className="cover-top">
        <SaveBadge store={store} />
      </div>

      <section className="cover-body">
        {trip.region && <span className="chip chip-gold">📍 {trip.region}</span>}
        <h1>{trip.title || '새 여행'}</h1>
        {trip.tagline && <p className="tagline">{trip.tagline}</p>}
        <p className="meta">
          {[dateRange(trip), trip.travelers].filter(Boolean).join(' · ')}
        </p>

        <div className="xp" aria-label={`도장 ${pr.done}/${pr.total}`}>
          <div className="xp-row">
            <b>도장</b>
            <span className="num">
              {pr.done} / {pr.total}
            </span>
          </div>
          <div className="bar">
            <i style={{ width: `${pr.pct}%` }} />
          </div>
          <button className="lv-line" onClick={onBook}>
            <span className="num">LV.{lv.lv}</span> {lv.name} · 배지 {nb}개 <span aria-hidden>📒 ›</span>
          </button>
        </div>

        {trip.isSample && (
          <p className="hint">예시 일정이에요. [추천 일정]으로 새로 짜거나 [일정 편집]에서 내 여행으로 바꿔 보세요.</p>
        )}

        <div className="cover-actions">
          <button className="btn btn-coral btn-big" onClick={onPlay}>
            {started ? '모험 이어 가기' : '모험 시작'} ▶
          </button>
          <div className="row-2btn">
            <button className="btn btn-gold" onClick={onRecs}>
              🎯 추천 일정
            </button>
            <button className="btn btn-paper" onClick={onEdit}>
              ✎ 일정 편집
            </button>
          </div>
          <button className="btn btn-paper2" onClick={onBook}>
            📒 도장 책 · 배지 · 결과 카드
          </button>
          <button className="btn btn-paper2" onClick={onBag}>
            🎒 여행 가방 (경비·준비물·바우처)
          </button>
        </div>
        {trip.cover.image && trip.cover.credit && <p className="credit">표지 사진 {trip.cover.credit}</p>}
      </section>
    </main>
  )
}
