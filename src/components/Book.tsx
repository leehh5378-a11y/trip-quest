import { useEffect, useMemo, useState } from 'react'
import { drawCard } from '../card'
import { BADGES, earned, level, stats } from '../game'
import type { TripStore } from '../store'
import { kindInfo, type Trip } from '../types'
import { shortDate } from '../util'
import Photo from './Photo'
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
  const fileName = `${trip.title || '여행'}-모험기록.png`.replace(/[\\/:*?"<>|]/g, '')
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
        <p className="hint-sm">도장 1개 10XP · 배지 1개 30XP</p>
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
                  {on ? b.icon : '🔒'}
                </span>
                <b>{b.name}</b>
                <small>{b.desc}</small>
                {!on && b.goal > 1 && (
                  <small className="num">
                    {Math.floor(v * 10) / 10}/{b.goal}
                  </small>
                )}
              </li>
            )
          })}
        </ul>
      </section>

      <section className="card panel">
        <h2>여행 결과 카드</h2>
        <p className="hint-sm">레벨·배지·찍은 도장을 한 장 이미지로 만들어요. 사진은 들어가지 않아요.</p>
        {!card ? (
          <button className="btn btn-gold btn-big wide-in" onClick={makeCard} disabled={busy}>
            {busy ? '그리는 중…' : '🏆 결과 카드 만들기'}
          </button>
        ) : (
          <>
            <img className="result-card" src={card.url} alt="여행 결과 카드" />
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
          </>
        )}
        {err && <p className="hint err">⚠ {err}</p>}
      </section>

      {trip.days.map((d, di) => (
        <section className="card panel" key={di}>
          <div className="day-head">
            <span className="stage-label">
              STAGE {di + 1} <small>{shortDate(d.date)}</small>
            </span>
            <b>{d.title}</b>
          </div>
          {d.places.length ? (
            <ul className="stamps">
              {d.places.map((p, pi) => (
                <li key={p.id}>
                  <button
                    className={`stamp-cell k-${p.kind}${p.done ? ' is-done' : ''}`}
                    onClick={() => onOpen(di, pi)}
                    aria-label={`${p.name} ${p.done ? '도장 받음' : '아직'}`}
                  >
                    {p.done && p.photo ? (
                      <Photo backend={store.backend} photoRef={p.photo} className="stamp-photo" alt="" />
                    ) : (
                      <span className="stamp-mark" aria-hidden>
                        {p.done ? kindInfo(p.kind).icon : '?'}
                      </span>
                    )}
                    <span className="stamp-name">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint-sm">퀘스트가 없어요.</p>
          )}
        </section>
      ))}
    </main>
  )
}
