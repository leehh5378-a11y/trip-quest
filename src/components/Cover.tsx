import { useState } from 'react'
import type { TripStore } from '../store'
import type { LibraryStore } from '../useLibrary'
import type { Trip } from '../types'
import { dateRange, progress } from '../util'
import { earned, level, stats } from '../game'
import { placeKo } from '../libText'
import CityArt from './CityArt'
import LibrarySheet from './LibrarySheet'
import Photo from './Photo'
import SaveBadge from './SaveBadge'

export default function Cover({
  store,
  trip,
  lib,
  onPlay,
  onEdit,
  onRecs,
  onBook,
}: {
  store: TripStore
  trip: Trip
  lib: LibraryStore
  onPlay: () => void
  onEdit: () => void
  onRecs: () => void
  onBook: () => void
}) {
  const pr = progress(trip)
  const st = stats(trip)
  const lv = level(st)
  const nb = earned(st).length
  const started = pr.done > 0
  const [sheet, setSheet] = useState<'switch' | 'new' | null>(null)
  const many = lib.lib.trips.length + lib.drafts.length > 1
  const newTrip = () => (lib.drafts.length ? setSheet('new') : lib.startDraft())
  return (
    <main className="cover screen">
      <header className="pagehead cover-head">
        <div>
          <h1>여행 퀘스트</h1>
          <p className="pagehead-sub">여행하며 도장을 모아 나만의 도장책을 완성해요.</p>
        </div>
        <SaveBadge store={store} />
      </header>

      <div className="cover-art">
        {trip.cover.image ? (
          <Photo backend={store.backend} photoRef={trip.cover.image} className="cover-photo" />
        ) : (
          <CityArt regionId={trip.regionId} variant="cover" />
        )}
      </div>

      <section className="ticket cover-ticket">
        <h2>{trip.title || '새 여행'}</h2>
        <p className="meta num">{[dateRange(trip), trip.travelers].filter(Boolean).join(' · ')}</p>
        {trip.tagline && <p className="tagline">{trip.tagline}</p>}
        <p className="lib-line">
          <span className="chip chip-sm">{placeKo(store.meta)}</span>
          {many && (
            <button className="link-btn" onClick={() => setSheet('switch')}>
              여행 바꾸기 ›
            </button>
          )}
        </p>
        <div className="xp" aria-label={`모은 도장 ${pr.done}/${pr.total}`}>
          <div className="xp-row">
            <span>모은 도장</span>
            <b className="num">
              <em>{pr.done}</em> / {pr.total}
            </b>
          </div>
          <div className="bar">
            <i style={{ width: `${pr.pct}%` }} />
          </div>
          <button className="lv-line" onClick={onBook}>
            <span className="num">LV.{lv.lv}</span> {lv.name} · 배지 {nb}개 <span aria-hidden>›</span>
          </button>
        </div>
      </section>

      {trip.isSample && <p className="hint">예시 일정이에요. [추천 일정]으로 새로 짜거나 [일정 편집]에서 내 여행으로 바꿔 보세요.</p>}

      <div className="cover-actions">
        <button className="btn btn-coral btn-big" onClick={onPlay}>
          {started ? '내 일정 이어 보기' : '내 일정 열기'}
        </button>
        <div className="row-2btn">
          <button className="btn btn-line" onClick={onRecs}>
            추천 일정
          </button>
          <button className="btn btn-line" onClick={onEdit}>
            일정 편집
          </button>
        </div>
        <button className="btn btn-line" onClick={newTrip}>
          새 일정 만들기{lib.drafts.length ? ` · 초안 ${lib.drafts.length}개` : ''}
        </button>
      </div>
      {trip.cover.image && trip.cover.credit && <p className="credit">표지 사진 {trip.cover.credit}</p>}
      {sheet && <LibrarySheet lib={lib} currentId={store.meta.id} mode={sheet} onClose={() => setSheet(null)} />}
    </main>
  )
}
