import { useEffect, useRef, useState } from 'react'
import { useBackLayer } from '../nav'
import type { TripStore } from '../store'
import { kindInfo, type Trip } from '../types'
import { mapLink, routeLink, shortDate } from '../util'
import { newBadges, type Badge } from '../game'
import MapView from './MapView'
import Photo from './Photo'
import SaveBadge from './SaveBadge'

export default function Stage({
  store,
  trip,
  day,
  quest,
  setDay,
  setQuest,
  onBack,
  onEdit,
  onBook,
}: {
  store: TripStore
  trip: Trip
  day: number
  quest: number
  setDay: (i: number) => void
  setQuest: (i: number) => void
  /** 없으면(탭 맨 위) 뒤로 버튼을 숨긴다 */
  onBack?: () => void
  onEdit: (placeId?: string) => void
  onBook: () => void
}) {
  const d = trip.days[day]
  const places = d?.places ?? []
  const p = places[quest]
  const [stamp, setStamp] = useState(false)
  const [cleared, setCleared] = useState(false)
  const [badges, setBadges] = useState<Badge[]>([])
  const stripRef = useRef<HTMLDivElement>(null)
  useBackLayer(cleared, () => setCleared(false))
  useBackLayer(badges.length > 0 && !cleared, () => setBadges([]))

  useEffect(() => {
    stripRef.current?.querySelector('.is-active')?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [quest, day])

  const toggleDone = () => {
    if (!p) return
    const next = !p.done
    const mark = (t: Trip): Trip => ({
      ...t,
      days: t.days.map((x, i) =>
        i !== day ? x : { ...x, places: x.places.map((y) => (y.id === p.id ? { ...y, done: next } : y)) },
      ),
    })
    store.update(mark)
    if (next) {
      const nb = newBadges(trip, mark(trip))
      if (nb.length) window.setTimeout(() => setBadges(nb), 800)
      setStamp(true)
      window.setTimeout(() => setStamp(false), 900)
      const allDone = places.every((y) => (y.id === p.id ? true : y.done))
      if (allDone) window.setTimeout(() => setCleared(true), 700)
      else if (quest < places.length - 1) window.setTimeout(() => setQuest(quest + 1), 700)
    }
  }

  const k = p ? kindInfo(p.kind) : null
  const doneCount = places.filter((x) => x.done).length

  return (
    <main className="stage screen">
      <header className="topbar">
        {onBack && (
          <button className="icon-btn" onClick={onBack} aria-label="뒤로">
          ←
          </button>
        )}
        <div className="topbar-title">
          <b>{trip.title}</b>
        </div>
        <button className="topbar-edit" onClick={() => onEdit()} aria-label="일정 편집">
          <svg viewBox="0 0 24 24" aria-hidden>
            <path d="M4 20h4L19 9l-4-4L4 16v4Z M13.5 6.5l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
          </svg>
          편집
        </button>
        <SaveBadge store={store} />
      </header>

      <nav className="tabs" aria-label="날짜">
        {trip.days.map((x, i) => {
          const all = x.places.length > 0 && x.places.every((y) => y.done)
          return (
            <button
              key={i}
              className={`tab${i === day ? ' is-active' : ''}${all ? ' is-clear' : ''}`}
              onClick={() => {
                setDay(i)
                setQuest(0)
              }}
              aria-current={i === day}
            >
              <small>{i + 1}일차</small>
              <span>{shortDate(x.date) || x.title}</span>
              {all && <em aria-label="모두 방문">★</em>}
            </button>
          )
        })}
      </nav>

      {d && (
        <div className="stage-head">
          <h2>{d.title || `${day + 1}일차`}</h2>
          <span className="num">
            {doneCount}/{places.length} 방문
          </span>
        </div>
      )}

      <MapView places={places} active={quest} onPick={setQuest} />

      <div className="strip" ref={stripRef} role="tablist" aria-label="장소">
        {places.map((x, i) => (
          <button
            key={x.id}
            role="tab"
            aria-selected={i === quest}
            className={`dot k-${x.kind}${i === quest ? ' is-active' : ''}${x.done ? ' is-done' : ''}`}
            onClick={() => setQuest(i)}
            title={x.name}
          >
            {x.done ? '✓' : i + 1}
          </button>
        ))}
      </div>

      {p && k ? (
        <article className={`card quest k-${p.kind}${p.done ? ' is-done' : ''}`} key={p.id}>
          <div className="quest-top">
            <span className={`chip k-${p.kind}`}>
              {k.icon} {k.ko}
            </span>
            <span className="quest-no">
              {quest + 1}번째 장소
              {p.time && <> · {p.time}</>}
            </span>
          </div>
          <h3>{p.name}</h3>
          {p.localName && <p className="local">{p.localName}</p>}
          <Photo backend={store.backend} photoRef={p.photo} credit={p.photoCredit} className="quest-photo" alt={p.name} />
          {p.memo && <p className="memo">{p.memo}</p>}
          {!!p.details?.length && (
            <dl className="details">
              {p.details.map((x, i) => (
                <div key={i}>
                  <dt>{x.label}</dt>
                  <dd>{x.value}</dd>
                </div>
              ))}
            </dl>
          )}
          {p.address && <p className="addr">📍 {p.address}</p>}
          <div className="links">
            <a className="btn btn-sm btn-paper2" href={mapLink(p)} target="_blank" rel="noopener noreferrer">
              🗺 지도
            </a>
            <a className="btn btn-sm btn-paper2" href={routeLink(p)} target="_blank" rel="noopener noreferrer">
              🧭 길찾기
            </a>
            {p.naverUrl && (
              <a className="btn btn-sm btn-paper2" href={p.naverUrl} target="_blank" rel="noopener noreferrer">
                N 네이버
              </a>
            )}
            <button className="btn btn-sm btn-paper2" onClick={() => onEdit(p.id)}>
              ✎ 고치기
            </button>
          </div>
          {trip.routeIsExample && <p className="hint-sm">예시 동선이에요. 실제 이동 시간은 지도에서 확인하세요.</p>}
          {stamp && (
            <div className="stamp" aria-hidden>
              도장 쾅!
            </div>
          )}
        </article>
      ) : (
        <div className="card empty">
          <p>이 날에는 아직 장소가 없어요.</p>
          <button className="btn btn-coral" onClick={() => onEdit()}>
            장소 추가하러 가기
          </button>
        </div>
      )}

      {p && (
        <footer className="bottombar">
          <button className="btn btn-ink" disabled={quest === 0} onClick={() => setQuest(quest - 1)} aria-label="이전 장소">
            ◀
          </button>
          <button className={`btn btn-big ${p.done ? 'btn-mint' : 'btn-coral'}`} onClick={toggleDone}>
            {p.done ? '✓ 도장 받음' : '도장 찍기'}
          </button>
          <button
            className="btn btn-ink"
            disabled={quest >= places.length - 1}
            onClick={() => setQuest(quest + 1)}
            aria-label="다음 장소"
          >
            ▶
          </button>
        </footer>
      )}

      {cleared && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="하루 일정 완료" onClick={() => setCleared(false)}>
          <div className="clear-card">
            <p className="clear-small">{day + 1}일차</p>
            <p className="clear-big">오늘 일정 완료</p>
            <p>{d?.title} 장소를 모두 들렀어요.</p>
            {day < trip.days.length - 1 ? (
              <button
                className="btn btn-coral btn-big"
                onClick={(e) => {
                  e.stopPropagation()
                  setCleared(false)
                  setDay(day + 1)
                  setQuest(0)
                }}
              >
                다음 스테이지 ▶
              </button>
            ) : (
              <button
                className="btn btn-gold btn-big"
                onClick={(e) => {
                  e.stopPropagation()
                  setCleared(false)
                  onBook()
                }}
              >
                모험 완료 🎉 도장 책 보기
              </button>
            )}
          </div>
        </div>
      )}
      {badges.length > 0 && !cleared && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="배지 획득" onClick={() => setBadges([])}>
          <div className="clear-card badge-pop">
            <p className="clear-small">NEW BADGE</p>
            <div className="badge-pop-icons" aria-hidden>
              {badges.map((b) => (
                <span key={b.id}>{b.icon}</span>
              ))}
            </div>
            <p className="clear-big">{badges.map((b) => b.name).join(' · ')}</p>
            <p>{badges.map((b) => b.desc).join(' · ')} · +{badges.length * 30}XP</p>
            <div className="row-2btn">
              <button className="btn btn-gold" onClick={() => setBadges([])}>
                좋아요!
              </button>
              <button
                className="btn btn-paper"
                onClick={(e) => {
                  e.stopPropagation()
                  setBadges([])
                  onBook()
                }}
              >
                📒 도장 책
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}
