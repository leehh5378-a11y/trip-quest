import { useState } from 'react'
import type { TripStore } from '../store'
import type { LibraryStore } from '../useLibrary'
import { kindInfo, type Trip } from '../types'
import { progress, routeLink, toDateStr } from '../util'
import { dotRange, draftLine, latestDraft, placeKo } from '../libText'
import { SAMPLE_ID } from '../library'
import CityArt from './CityArt'
import HomeBrand from './HomeBrand'
import LibrarySheet from './LibrarySheet'
import Photo from './Photo'
import SaveBadge from './SaveBadge'

/**
 * 여행이 열려 있을 때의 홈(시안 B 오른쪽).
 * 표지(사진/지역 그림) · 제목 · 기간 · [내 일정 열기] · [새 일정 만들기].
 * - 여행 기간 중 오늘: 표지를 줄이고 오늘 다음 미방문 장소와 길찾기를 먼저.
 * - 작성 중인 초안이 함께 있으면 '초안 이어 쓰기' 줄.
 * - 여행·초안이 둘 이상이면 제목 옆 '여행 바꾸기'.
 * 도장책·가방·일정 편집은 하단 탭과 내 일정 제목 옆으로 옮겼다(홈에 중복 메뉴 없음).
 */
export default function Cover({
  store,
  trip,
  lib,
  onPlay,
  onOpenPlace,
}: {
  store: TripStore
  trip: Trip
  lib: LibraryStore
  onPlay: () => void
  onOpenPlace: (day: number, quest: number) => void
}) {
  const sample = store.meta.id === SAMPLE_ID
  const pr = progress(trip)
  const [sheet, setSheet] = useState<'switch' | 'new' | null>(null)
  const many = lib.lib.trips.length + lib.drafts.length > (sample ? 0 : 1)
  const newTrip = () => (lib.drafts.length ? setSheet('new') : lib.startDraft())
  const draft = latestDraft(lib.drafts)

  // 여행 중이면 오늘 다음 장소
  const ti = trip.days.findIndex((d) => d.date === toDateStr(new Date()))
  const today = !sample && ti >= 0 ? trip.days[ti] : undefined
  const qi = today ? today.places.findIndex((p) => !p.done) : -1
  const next = today && qi >= 0 ? today.places[qi] : undefined

  const first = trip.days[0]?.date ?? ''
  const last = trip.days[trip.days.length - 1]?.date ?? ''

  return (
    <main className={`home screen${today ? ' is-today' : ''}`}>
      <HomeBrand right={store.backend.kind === 'sheet' && !sample ? <SaveBadge store={store} /> : undefined} />

      <div className="home-art">
        {trip.cover.image ? (
          <Photo backend={store.backend} photoRef={trip.cover.image} className="cover-photo" />
        ) : (
          <CityArt regionId={trip.regionId} variant="cover" />
        )}
      </div>

      {today && (
        <section className="today-card ticket" aria-label="오늘 일정">
          <p className="home-label">
            오늘 · {ti + 1}일차{today.title ? ` · ${today.title}` : ''}
          </p>
          {next ? (
            <>
              <p className="today-next">
                <span className="today-time num">{next.time || '다음'}</span>
                <b>{next.name}</b>
                <small>{kindInfo(next.kind).ko}</small>
              </p>
              <div className="today-actions">
                <a className="btn btn-coral" href={routeLink(next)} target="_blank" rel="noreferrer">
                  길찾기
                </a>
                <button className="btn btn-line" onClick={() => onOpenPlace(ti, qi)}>
                  일정에서 보기
                </button>
              </div>
            </>
          ) : (
            <p className="today-done">{today.places.length ? '오늘 일정을 모두 방문했어요.' : '오늘은 정한 장소가 없어요.'}</p>
          )}
        </section>
      )}

      <section className="home-body">
        <p className="home-label">{sample ? '예시 일정' : '저장한 여행'}</p>
        <div className="home-title-row">
          <h2 className="home-title">{trip.title || '새 여행'}</h2>
          {many && (
            <button className="link-btn" onClick={() => setSheet('switch')}>
              여행 바꾸기
            </button>
          )}
        </div>
        <p className="home-meta num">{dotRange(first, last)}</p>
        {trip.tagline && !sample && <p className="home-tagline">{trip.tagline}</p>}
        <p className="home-sub">
          {sample ? (
            '둘러보기용 예시예요. 내 여행 목록에는 들어가지 않아요.'
          ) : (
            <>
              모은 도장 <b className="num">{pr.done}</b>/<span className="num">{pr.total}</span> · {placeKo(store.meta)}
            </>
          )}
        </p>

        <div className="home-actions">
          <button className="btn btn-coral btn-big" onClick={onPlay}>
            {sample ? '예시 일정 열기' : pr.done > 0 ? '내 일정 이어 보기' : '내 일정 열기'} <span aria-hidden>→</span>
          </button>
          <button className="btn btn-line btn-big" onClick={newTrip}>
            ＋ 새 일정 만들기
          </button>
        </div>

        {draft && (
          <button className="draft-row" onClick={() => lib.open({ kind: 'draft', id: draft.id })}>
            <span>
              <small>작성 중인 초안{lib.drafts.length > 1 ? ` · ${lib.drafts.length}개` : ''}</small>
              <b>{draftLine(draft).title}</b>
              <small>{draftLine(draft).sub}</small>
            </span>
            <em>
              이어 쓰기 <span aria-hidden>›</span>
            </em>
          </button>
        )}

        {sample && (
          <button className="home-link" onClick={lib.leaveDraft}>
            {lib.lib.trips.length ? '내 여행으로 돌아가기' : '처음 화면으로'} <span aria-hidden>›</span>
          </button>
        )}
      </section>

      {trip.cover.image && trip.cover.credit && <p className="credit">표지 사진 {trip.cover.credit}</p>}
      {sheet && <LibrarySheet lib={lib} currentId={store.meta.id} mode={sheet} onClose={() => setSheet(null)} />}
    </main>
  )
}
