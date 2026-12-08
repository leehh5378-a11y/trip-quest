import { useEffect, useMemo, useState } from 'react'
import { drawCard } from '../card'
import { BADGES, earned, level, stats } from '../game'
import type { TripStore } from '../store'
import type { Trip } from '../types'
import { dateRange, shortDate } from '../util'
import { regionById } from '../regions'
import { DESIGN, stampBook, stampDate, type StampEntry } from '../stamps'
import { stampUrl } from '../stampArt'
import { artFor } from '../art'
import CityArt from './CityArt'
import SaveBadge from './SaveBadge'

/** 도장 책: 레벨, 배지, 날짜별 도장, 여행 결과 카드 */
export default function Book({ store, trip, onBack, onOpen }: { store: TripStore; trip: Trip; onBack?: () => void; onOpen: (day: number, quest: number) => void }) {
  const s = useMemo(() => stats(trip), [trip])
  const lv = level(s)
  const got = new Set(earned(s).map((b) => b.id))
  const [card, setCard] = useState<{ url: string; blob: Blob } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  useEffect(
    () => () => {
      if (card) URL.revokeObjectURL(card.url)
    },
    [card],
  )

  const makeCard = async () => {
    setBusy(true)
    setErr('')
    try {
      const blob = await drawCard(trip)
      setCard({ url: URL.createObjectURL(blob), blob })
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const fileName = `${trip.title || '여행'}-여행카드.png`.replace(/[\\/:*?"<>|]/g, '')
  const file = card ? new File([card.blob], fileName, { type: 'image/png' }) : null
  const canShare = !!file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
  const share = async () => {
    if (!file) return
    try {
      await navigator.share({ files: [file], title: trip.title })
    } catch {
      /* 사용자가 취소 */
    }
  }

  const book = useMemo(() => stampBook(trip), [trip])
  const region = regionById(trip.regionId)
  const cityStamp = artFor(trip.regionId, 'stamp')
  const [tab, setTab] = useState<BookTab>(() => (sessionStorage.getItem(TAB_KEY) as BookTab) || 'stamp')
  const pickTab = (t: BookTab) => {
    sessionStorage.setItem(TAB_KEY, t)
    setTab(t)
  }
  const [rec, setRec] = useState<StampEntry | null>(null)
  const recent = earned(s).slice(-1)[0]
  const firstOpen = book.entries.find((e) => !e.visited && e.day != null)

  return (
    <main className="book screen">
      <header className="topbar">
        {onBack && (
          <button className="icon-btn" onClick={onBack} aria-label="돌아가기">
            ←
          </button>
        )}
        <div className="topbar-title">
          <b>나의 도장책</b>
        </div>
        <SaveBadge store={store} />
      </header>

      <div className="bk-head">
        <CityArt regionId={trip.regionId} variant="deco" className="bk-deco" />
        {cityStamp && (
          <img
            className={`bk-city-stamp${book.got > 0 ? ' is-on' : ''}`}
            src={cityStamp}
            alt={`${region?.ko ?? ''} 지역 도장${book.got > 0 ? '' : ' (첫 도장을 찍으면 진해져요)'}`}
          />
        )}
        <h2>{trip.title || '나의 여행'}</h2>
        <p className="num">{dateRange(trip)}</p>
      </div>

      <div className="bk-tabs" role="tablist" aria-label="도장책">
        {(
          [
            ['stamp', '장소 도장'],
            ['badge', '배지'],
            ['card', '여행 카드'],
          ] as const
        ).map(([id, ko]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => pickTab(id)}>
            {ko}
          </button>
        ))}
      </div>

      {tab === 'stamp' && (
        <section className="bk-stamps">
          <p className="bk-count">
            모은 도장 <b className="num">{book.got}</b> / <span className="num">{book.total}</span>
          </p>
          {book.got === 0 && book.total > 0 && <p className="bk-guide">방문한 장소에서 첫 도장을 찍어보세요.</p>}
          {book.total === 0 && <p className="bk-guide">일정에 장소가 없어요. 편집에서 장소를 넣으면 도장 칸이 생겨요.</p>}
          <ul className="bk-grid">
            {book.entries.map((e) => (
              <li key={e.key}>
                <button
                  className={`bk-cell${e.visited ? ' is-on' : ''}`}
                  onClick={() => (e.day != null && e.index != null ? onOpen(e.day, e.index) : setRec(e))}
                  aria-label={`${e.name} ${e.visited ? `도장 받음${e.date ? ` ${stampDate(e)}` : ''}` : '아직 안 감'}`}
                >
                  <img
                    className="bk-art"
                    src={stampUrl(e.design, e.visited, e.design === 'flight' ? region?.en : undefined)}
                    alt=""
                    style={e.visited ? { transform: `rotate(${(hash(e.placeId) % 13) - 6}deg)` } : undefined}
                  />
                  <span className="bk-name">{e.name}</span>
                  <small className="num">{e.visited ? (e.date ? stampDate(e) : '날짜 기록 없음') : DESIGN[e.design].ko}</small>
                  {e.visited && e.day == null && <small className="bk-gone">일정에서 빠진 곳</small>}
                </button>
              </li>
            ))}
          </ul>
          {book.got === 0 ? (
            firstOpen && (
              <button className="btn btn-teal btn-big btn-wide" onClick={() => onOpen(firstOpen.day!, firstOpen.index!)}>
                내 일정 열기 ›
              </button>
            )
          ) : (
            <>
              {recent && (
                <button className="bk-recent" onClick={() => pickTab('badge')}>
                  <span aria-hidden>{recent.icon}</span>
                  <span>
                    <b>{recent.name}</b>
                    <small>{recent.desc}</small>
                  </span>
                </button>
              )}
              <button className="btn btn-teal btn-big btn-wide" onClick={() => pickTab('card')}>
                여행 카드 보기 ›
              </button>
            </>
          )}
        </section>
      )}

      {tab === 'badge' && (
        <>
          <section className="card panel lv-card">
            <div className="lv-top">
              <span className="lv-badge num">LV.{lv.lv}</span>
              <div>
                <b>{lv.name}</b>
                <small className="num">
                  {lv.xp} XP{lv.next != null && ` · 다음 레벨까지 ${lv.next - lv.xp} XP`}
                </small>
              </div>
            </div>
            <div className="bar">
              <i style={{ width: `${lv.pct}%` }} />
            </div>
            <div className="lv-stats num">
              <span>
                <b>{s.stamps}</b>/{s.total}
                <small>도장</small>
              </span>
              <span>
                <b>{s.km}</b>km
                <small>도장 사이 이동</small>
              </span>
              <span>
                <b>{got.size}</b>/{BADGES.length}
                <small>배지</small>
              </span>
            </div>
            <p className="hint-sm">도장 1개 10XP · 배지 1개 30XP. 도장 기록 기준이라 장소를 바꾸거나 지워도 받은 도장은 그대로예요.</p>
          </section>
          <section className="card panel">
            <h2>배지</h2>
            <ul className="gbadges">
              {BADGES.map((b) => {
                const on = got.has(b.id)
                const v = Math.min(b.value(s), b.goal)
                return (
                  <li key={b.id} className={`gbadge${on ? ' is-on' : ''}`}>
                    <span className="gbadge-icon" aria-hidden>
                      {on ? b.icon : '·'}
                    </span>
                    <b>{b.name}</b>
                    <small>{b.desc}</small>
                    {!on && (
                      <small className="num">
                        {Math.floor(v * 10) / 10}/{b.goal}
                      </small>
                    )}
                    {on && <small className="gbadge-on">✓ 받음</small>}
                  </li>
                )
              })}
            </ul>
          </section>
          <section className="card panel">
            <h2>날짜별 기록</h2>
            <ul className="bk-days">
              {trip.days.map((d, di) => {
                const n = d.places.filter((p) => p.done).length
                const all = d.places.length > 0 && d.places.every((p) => p.done || p.skipped) && n > 0
                return (
                  <li key={d.id ?? di}>
                    <span className="num">
                      {di + 1}일차 · {shortDate(d.date)}
                    </span>
                    <span>{d.title}</span>
                    <b className="num">
                      {n}/{d.places.length}
                      {all && ' ★'}
                    </b>
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}

      {tab === 'card' && (
        <section className="card panel">
          <h2>여행 카드</h2>
          <p className="hint-sm">모은 도장·도시·날짜·성과를 엽서 한 장으로 만들어요. 사진은 들어가지 않아요.</p>
          {!card ? (
            <button className="btn btn-coral btn-big wide-in" onClick={makeCard} disabled={busy}>
              {busy ? '그리는 중…' : '여행 카드 만들기'}
            </button>
          ) : (
            <>
              <img className="result-card" src={card.url} alt="여행 카드" />
              <div className="links">
                <a className="btn btn-sm btn-coral" href={card.url} download={fileName}>
                  ⬇ 이미지 저장
                </a>
                {canShare && (
                  <button className="btn btn-sm btn-paper2" onClick={share}>
                    ↗ 공유
                  </button>
                )}
                <button className="btn btn-sm btn-paper2" onClick={makeCard}>
                  ↻ 다시 그리기
                </button>
              </div>
              {!canShare && <p className="hint-sm">이 기기는 바로 공유가 안 돼요. 저장한 뒤 사진 앱에서 보내 주세요.</p>}
            </>
          )}
          {err && <p className="hint err">⚠ {err}</p>}
        </section>
      )}

      {rec && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label={`${rec.name} 도장 기록`} onClick={() => setRec(null)}>
          <div className="clear-card bk-rec" onClick={(e) => e.stopPropagation()}>
            <img className="bk-art" src={stampUrl(rec.design, true, rec.design === 'flight' ? region?.en : undefined)} alt="" />
            <p className="clear-big">{rec.name}</p>
            <p className="num">
              {rec.date ? `${rec.date} 날인` : '날짜 기록 없음'}
              {rec.time ? ` · 일정 ${rec.time}` : ''}
            </p>
            <p className="hint-sm">일정에서 빠지거나 바뀐 장소예요. 받은 도장은 그대로 남아요.</p>
            <button className="btn btn-paper2" onClick={() => setRec(null)}>
              닫기
            </button>
          </div>
        </div>
      )}
    </main>
  )
}

const TAB_KEY = 'tq.bookTab'
type BookTab = 'stamp' | 'badge' | 'card'
const hash = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
