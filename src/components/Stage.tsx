import { useMemo, useRef, useState } from 'react'
import { decodeLine, DEFAULT_STAY, hoursLine, isOpenArea, lateBy, LEG_ICON, LEG_KO, openState, useDayInfo, type MoveMode } from '../dayInfo'
import type { Leg } from '../ext'
import { useBackLayer, useScrollLock } from '../nav'
import type { TripStore } from '../store'
import { kindInfo, VOUCHER_KINDS, type Place, type Trip, type Voucher } from '../types'
import { hasPos, mapLink, routeLink, shortDate } from '../util'
import { newBadges, type Badge } from '../game'
import { VoucherFileView } from './Bag'
import MapView from './MapView'
import ReplaceSheet from './ReplaceSheet'
import { replacePlace, skipPlace } from '../recs/replace'
import { toggleStamp } from '../stamps'
import Photo from './Photo'
import SaveBadge from './SaveBadge'

/**
 * 내 일정(시안 H + A): 날짜 탭 → 날짜·하루 제목 → 지도(접기·확대) → 하루 전체 번호 타임라인.
 * 지도 핀 번호와 타임라인 번호는 같은 선택 상태(quest)다. 핀을 누르면 그 행이 펼쳐지고 스크롤, 행을 누르면 핀 강조.
 */
const WEEK = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일']
/** 종류별로 펼쳐 보여 줄 추가 정보 이름 */
const EXTRA: Record<Place['kind'], string> = {
  food: '메뉴·예약/대기',
  sight: '볼거리·입장권',
  shop: '살 것',
  flight: '예약·탑승',
  stay: '예약·체크인',
  train: '이동·승차권',
}
const MAP_KEY = 'tq.mapOpen'
const NO_PLACES: Place[] = []
/** 섬·시골은 차가 기본(렌터카), 나머지는 대중교통 */
const CAR_FIRST = new Set(['okinawa', 'ishigaki', 'miyakojima'])
const OPEN_KO = { closed: '이 날 휴무', outside: '영업시간 밖', shut: '휴업·폐업' } as const
const legText = (l: Leg) => `${LEG_ICON[l.mode]} ${l.alt ? '차로 ' : ''}${l.min}분${l.km >= 0.1 ? ` · ${l.km}km` : ''}`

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
  const places = d?.places ?? NO_PLACES
  const p = places[quest]
  const [openId, setOpenId] = useState<string>(p?.id ?? '')
  const [stamp, setStamp] = useState('')
  const [cleared, setCleared] = useState(false)
  const [badges, setBadges] = useState<Badge[]>([])
  const [mapOpen, setMapOpen] = useState(() => localStorage.getItem(MAP_KEY) !== '0')
  const [bigMap, setBigMap] = useState(false)
  const [voucher, setVoucher] = useState<Voucher | null>(null)
  const [replaceId, setReplaceId] = useState('')
  const [toast, setToast] = useState<{ text: string; t: number } | null>(null)
  const moveKey = `tq.move.${store.meta.id}`
  const [mode, setModeState] = useState<MoveMode>(() => {
    const v = localStorage.getItem(moveKey)
    return v === 'car' || v === 'transit' ? v : CAR_FIRST.has(trip.regionId ?? '') ? 'car' : 'transit'
  })
  const setMode = (m: MoveMode) => {
    localStorage.setItem(moveKey, m)
    setModeState(m)
  }
  const info = useDayInfo(places, mode)
  // 실제 길: 위치 있는 장소끼리, 구간마다 구글 경로선(없으면 그 구간만 직선)
  const route = useMemo(() => {
    const live = places.filter((x) => !x.skipped && hasPos(x))
    let real = false
    const out: [number, number][] = []
    live.forEach((x, i) => {
      const l = info.legTo.get(x.id)
      if (i > 0 && l?.line) {
        real = true
        out.push(...decodeLine(l.line))
      } else out.push([x.lat!, x.lng!])
    })
    return real ? out : undefined
  }, [places, info])
  const rows = useRef(new Map<string, HTMLLIElement>())
  const lastStamp = useRef({ id: '', t: 0 })
  useBackLayer(cleared, () => setCleared(false))
  useBackLayer(badges.length > 0 && !cleared, () => setBadges([]))
  useBackLayer(bigMap, () => setBigMap(false))

  // 지도 핀(또는 다른 화면)에서 장소를 고르면 그 행을 펼치고 보이게
  const pick = (i: number, scroll: boolean) => {
    const x = places[i]
    if (!x) return
    setQuest(i)
    setOpenId(x.id)
    if (scroll) window.setTimeout(() => rows.current.get(x.id)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60)
  }
  // 다른 화면에서 날짜·장소를 바꿔 들어오면 그 장소를 펼친다
  const curId = p?.id ?? ''
  const [seenId, setSeenId] = useState(curId)
  if (seenId !== curId) {
    setSeenId(curId)
    if (curId) setOpenId(curId)
  }

  const toggleMap = () => {
    localStorage.setItem(MAP_KEY, mapOpen ? '0' : '1')
    setMapOpen(!mapOpen)
  }

  const toggleDone = (x: Place, i: number) => {
    const next = !x.done
    // 연타 막기: 같은 장소를 0.8초 안에 다시 누르면 무시(찍자마자 취소되지 않게)
    const now = Date.now()
    if (lastStamp.current.id === x.id && now - lastStamp.current.t < 800) return
    lastStamp.current = { id: x.id, t: now }
    const mark = (t: Trip): Trip => toggleStamp(t, x.id, next, new Date(now), store.meta.id)
    store.update(mark)
    if (next) {
      const nb = newBadges(trip, mark(trip))
      if (nb.length) window.setTimeout(() => setBadges(nb), 800)
      setStamp(x.id)
      window.setTimeout(() => setStamp(''), 900)
      const allDone = places.every((y) => (y.id === x.id ? true : y.done || y.skipped))
      if (allDone) window.setTimeout(() => setCleared(true), 700)
      else {
        const n = places.findIndex((y, k) => k > i && !y.done && !y.skipped)
        if (n >= 0) window.setTimeout(() => pick(n, true), 700)
      }
    }
  }

  const say = (text: string) => {
    const t = Date.now()
    setToast({ text, t })
    window.setTimeout(() => setToast((x) => (x?.t === t ? null : x)), 9000)
  }
  const doReplace = (old: Place, np: Place) => {
    const { unlinked } = replacePlace(trip, day, old.id, np)
    store.update((t) => replacePlace(t, day, old.id, np).trip)
    setReplaceId('')
    setOpenId(np.id)
    say(`${old.name} → ${np.name}(으)로 바꿨어요.${unlinked.length ? ` 예약 ${unlinked.length}건 연결을 풀었어요.` : ''}`)
  }
  const doSkip = (x: Place, i: number) => {
    const on = !x.skipped
    store.update((t) => skipPlace(t, day, x.id, on))
    setReplaceId('')
    if (on) {
      say(`${x.name}을(를) 건너뛰었어요. 도장으로 세지 않아요.`)
      const n = places.findIndex((y, k) => k > i && !y.done && !y.skipped)
      if (n >= 0) pick(n, true)
    } else say(`${x.name} 건너뛰기를 취소했어요.`)
  }

  const linkVoucher = (vid: string, placeId: string | undefined) =>
    store.update((t) => ({ ...t, vouchers: (t.vouchers ?? []).map((v) => (v.id === vid ? { ...v, placeId } : v)) }))

  const doneCount = places.filter((x) => x.done).length
  const date = d?.date ? new Date(d.date + 'T12:00:00') : null
  const placeIds = new Set(trip.days.flatMap((x) => x.places.map((y) => y.id)))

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

      <nav className="it-days" aria-label="날짜">
        {trip.days.map((x, i) => {
          const all = x.places.length > 0 && x.places.every((y) => y.done || y.skipped)
          return (
            <button
              key={x.id ?? i}
              className={i === day ? 'is-on' : ''}
              onClick={() => {
                setDay(i)
                const f = x.places.findIndex((y) => !y.done && !y.skipped)
                setQuest(f >= 0 ? f : 0)
              }}
              aria-current={i === day}
            >
              {i + 1}일차
              {all && <em aria-label="모두 들름">★</em>}
            </button>
          )
        })}
      </nav>

      {d && (
        <div className="it-head">
          <p className="it-date">
            {date ? `${date.getMonth() + 1}.${date.getDate()} ${WEEK[date.getDay()]}` : '날짜 없음'}
            <span className="num">
              {doneCount}/{places.length} 방문
            </span>
          </p>
          <h2>{d.title || `${day + 1}일차`}</h2>
        </div>
      )}

      {places.length > 0 && (
        <div className="it-map">
          <div className="it-map-bar">
            <button className="link-btn" aria-expanded={mapOpen} onClick={toggleMap}>
              {mapOpen ? '지도 접기 ▴' : '지도 펼치기 ▾'}
            </button>
            <div className="it-mode" role="radiogroup" aria-label="이동 수단">
              {(['transit', 'car'] as const).map((m) => (
                <button key={m} role="radio" aria-checked={mode === m} className={mode === m ? 'is-on' : ''} onClick={() => setMode(m)}>
                  {m === 'car' ? '🚗 차' : '🚃 대중교통'}
                </button>
              ))}
            </div>
            {mapOpen && (
              <button className="btn btn-sm btn-paper2" onClick={() => setBigMap(true)} aria-label="지도 확대">
                ⛶
              </button>
            )}
          </div>
          {mapOpen && !bigMap && <MapView places={places} active={quest} onPick={(i) => pick(i, true)} example={trip.routeIsExample} route={route} />}
          {(info.status === 'error' || info.msg) && <p className="map-cap is-warn">이동 시간·영업시간: {info.msg}</p>}
          {info.status === 'loading' && <p className="map-cap">이동 시간·영업시간 불러오는 중…</p>}
        </div>
      )}

      {places.length ? (
        <ol className="it-tl">
          {places.map((x, i) => {
            const open = openId === x.id
            const k = kindInfo(x.kind)
            const next = places.slice(i + 1).find((y) => !y.skipped)
            const vs = (trip.vouchers ?? []).filter((v) => v.placeId === x.id)
            const free = (trip.vouchers ?? []).filter((v) => !v.placeId || !placeIds.has(v.placeId))
            const extra = x.details?.filter((t) => t.label || t.value) ?? []
            const leg = x.skipped ? undefined : info.legTo.get(x.id)
            const hrs = info.hours.get(x.id)
            const area = isOpenArea(x)
            const st = x.skipped || x.done || area ? null : openState(hrs, d?.date ?? '', x.time)
            const hl = hoursLine(hrs, d?.date ?? '')
            const prev = places.slice(0, i).reverse().find((y) => !y.skipped)
            const prevStay = prev ? (prev.stayMin ?? DEFAULT_STAY[prev.kind]) : 0
            const late = leg && prev && !x.done ? lateBy(prev.time, prevStay, leg.min, x.time, prev.stayMin != null ? 5 : 10) : 0
            const nextLeg = next ? info.legTo.get(next.id) : undefined
            return (
              <li
                key={x.id}
                ref={(el) => {
                  if (el) rows.current.set(x.id, el)
                  else rows.current.delete(x.id)
                }}
                className={`it-row k-${x.kind}${i === quest ? ' is-sel' : ''}${open ? ' is-open' : ''}${x.done ? ' is-done' : ''}${x.skipped ? ' is-skip' : ''}`}
              >
                <span className="it-no" aria-hidden>
                  {x.done ? '✓' : x.skipped ? '–' : i + 1}
                </span>
                <div className="it-body">
                  {leg && (
                    <p className={`it-leg${late ? ' is-late' : ''}`} title={leg.alt ? '대중교통 경로를 못 받아 차 기준 시간이에요' : `${LEG_KO[leg.mode]} 기준(구글)`}>
                      {legText(leg)}
                      {late > 0 && ` · ${late}분 늦을 수 있어요`}
                    </p>
                  )}
                  <button
                    className="it-line"
                    aria-expanded={open}
                    onClick={() => {
                      setQuest(i)
                      setOpenId(open ? '' : x.id)
                    }}
                  >
                    <span className="it-time num">{x.time || '시각 미정'}</span>
                    <span className="it-name">{x.name}</span>
                    <span className={`it-tag k-${x.kind}`}>{k.ko}</span>
                    {x.done && <span className="it-state">도장 받음</span>}
                    {x.skipped && <span className="it-state is-skip">건너뜀</span>}
                    {!hasPos(x) && <span className="it-state is-nopos">지도 위치 없음</span>}
                    {st && st !== 'open' && <span className={`it-state is-${st === 'outside' ? 'warn' : 'bad'}`}>{OPEN_KO[st]}</span>}
                    {late > 0 && <span className="it-state is-warn">이동 빠듯</span>}
                    <span className="it-chev" aria-hidden>
                      {open ? '▴' : '›'}
                    </span>
                  </button>
                  {open && (
                    <div className="it-card">
                      {x.stayMin != null && <p className="it-stay">🕒 예정 체류 {x.stayMin}분</p>}
                      {late > 0 && prev && (
                        <p className="it-hours is-warn">
                          앞 일정({prev.time} · {prev.stayMin != null ? '체류' : '체류 약'} {prevStay}분)이 끝나고 이동 {leg!.min}분이 걸려 {late}분쯤 늦을 수 있어요. 시각이나 체류를 조정해 보세요.
                        </p>
                      )}
                      {hl && area && <p className="it-hours">구글 등록 시간 {hl} · 거리·해변은 가게마다 달라요</p>}
                      {hl && !area && (
                        <p className={`it-hours${st === 'closed' || st === 'shut' ? ' is-bad' : st === 'outside' ? ' is-warn' : ''}`}>
                          영업 {hl}
                          {st === 'outside' && x.time ? ` · ${x.time} 도착이면 문 닫았을 수 있어요` : ''}
                        </p>
                      )}
                      {st === 'shut' && <p className="it-hours is-bad">구글에 휴업·폐업으로 나와요. 꼭 확인하세요.</p>}
                      {x.note && <p className="it-note">{x.note}</p>}
                      {x.photo && <Photo backend={store.backend} photoRef={x.photo} credit={x.photoCredit} className="quest-photo" alt={x.name} />}
                      {x.memo && (
                        <p className="it-memo">
                          <b>내 메모</b> {x.memo}
                        </p>
                      )}
                      {extra.length > 0 && (
                        <div className="it-extra">
                          <b>{EXTRA[x.kind]}</b>
                          <dl className="details">
                            {extra.map((t, j) => (
                              <div key={j}>
                                <dt>{t.label}</dt>
                                <dd>{t.value}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      )}
                      {vs.length > 0 && (
                        <div className="it-extra">
                          <b>예약·확인서</b>
                          {vs.map((v) => (
                            <div key={v.id} className="it-vouch">
                              <span>
                                {VOUCHER_KINDS.find((q) => q.id === v.kind)?.icon} {v.title}
                              </span>
                              <button className="btn btn-sm btn-gold" onClick={() => setVoucher(v)}>
                                확인서 보기
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                      {next && (
                        <p className="it-next">
                          다음 · {next.time && <b className="num">{next.time} </b>}
                          {next.name}
                          {nextLeg && <span className="it-next-leg"> · {legText(nextLeg)}</span>}
                          {hasPos(x) && hasPos(next) && (
                            <>
                              {' '}
                              ·{' '}
                              <a href={legLink(x, next)} target="_blank" rel="noopener noreferrer">
                                다음 길찾기
                              </a>
                            </>
                          )}
                        </p>
                      )}
                      <div className="it-acts">
                        <a className="btn btn-coral" href={routeLink(x)} target="_blank" rel="noopener noreferrer">
                          📍 길찾기
                        </a>
                        <button className={`btn ${x.done ? 'btn-mint' : 'btn-line'}`} onClick={() => toggleDone(x, i)} aria-pressed={!!x.done}>
                          {x.done ? '✓ 도장 받음' : '도장 찍기'}
                        </button>
                      </div>
                      {x.kind !== 'flight' && !x.done && (
                        <button className="link-btn it-change" onClick={() => setReplaceId(x.id)}>
                          {x.skipped ? '건너뛴 장소 · 되살리기·변경 ›' : '장소 변경 ›'}
                        </button>
                      )}
                      {stamp === x.id && (
                        <div className="stamp" aria-hidden>
                          도장 쾅!
                        </div>
                      )}
                      <details className="it-more">
                        <summary>정보·연결 더 보기</summary>
                        {x.localName && <p>현지어 이름 · {x.localName}</p>}
                        {x.address && <p>📍 {x.address}</p>}
                        {x.photoCredit && <p className="hint-sm">사진 출처 · {x.photoCredit}</p>}
                        <div className="links">
                          <a className="btn btn-sm btn-paper2" href={mapLink(x)} target="_blank" rel="noopener noreferrer">
                            🗺 지도
                          </a>
                          {x.naverUrl && (
                            <a className="btn btn-sm btn-paper2" href={x.naverUrl} target="_blank" rel="noopener noreferrer">
                              N 네이버
                            </a>
                          )}
                          <button className="btn btn-sm btn-paper2" onClick={() => onEdit(x.id)}>
                            ✎ 고치기
                          </button>
                        </div>
                        <div className="it-link">
                          <b>바우처 연결</b>
                          {vs.map((v) => (
                            <span key={v.id} className="it-vouch">
                              {v.title}
                              <button className="btn btn-sm btn-paper2" onClick={() => linkVoucher(v.id, undefined)}>
                                연결 해제
                              </button>
                            </span>
                          ))}
                          {free.length > 0 ? (
                            <select aria-label={`${x.name}에 바우처 연결`} value="" onChange={(e) => e.target.value && linkVoucher(e.target.value, x.id)}>
                              <option value="">가방의 예약 연결하기</option>
                              {free.map((v) => (
                                <option key={v.id} value={v.id}>
                                  {v.title}
                                  {v.date ? ` · ${shortDate(v.date)}` : ''}
                                </option>
                              ))}
                            </select>
                          ) : (
                            !vs.length && <small className="hint-sm">연결할 예약이 없어요. 가방 › 바우처에서 넣을 수 있어요.</small>
                          )}
                        </div>
                      </details>
                    </div>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      ) : (
        <div className="card empty">
          <p>이 날에는 아직 장소가 없어요.</p>
          <button className="btn btn-coral" onClick={() => onEdit()}>
            장소 추가하러 가기
          </button>
        </div>
      )}
      {trip.routeIsExample && <p className="hint-sm it-foot">예시로 짜 둔 일정이에요. 시간·순서는 편하게 바꿔 쓰세요.</p>}
      {info.legTo.size > 0 && <p className="attrib it-foot">이동 시간·영업시간: Google · 출발 시각·교통 상황에 따라 달라질 수 있어요</p>}

      {bigMap && (
        <div className="overlay it-bigmap" role="dialog" aria-modal="true" aria-label="지도 확대">
          <div className="it-bigmap-in">
            <div className="it-map-bar">
              <b>
                {day + 1}일차 지도{p ? ` · ${quest + 1}. ${p.name}` : ''}
              </b>
              <button className="btn btn-sm btn-paper2" onClick={() => setBigMap(false)}>
                닫기
              </button>
            </div>
            <MapView
              places={places}
              active={quest}
              className="map-big"
              example={trip.routeIsExample}
              route={route}
              onPick={(i) => {
                setBigMap(false)
                pick(i, true)
              }}
            />
          </div>
        </div>
      )}
      {replaceId && places.some((y) => y.id === replaceId) && (
        <ReplaceSheet
          trip={trip}
          dayIdx={day}
          place={places.find((y) => y.id === replaceId)!}
          onClose={() => setReplaceId('')}
          onPick={(np) => doReplace(places.find((y) => y.id === replaceId)!, np)}
          onSkip={() => {
            const k = places.findIndex((y) => y.id === replaceId)
            doSkip(places[k], k)
          }}
        />
      )}
      {toast && (
        <div className="it-toast" role="status">
          <span>{toast.text}</span>
          {store.canUndo && (
            <button
              className="link-btn"
              onClick={() => {
                store.undo()
                setToast(null)
              }}
            >
              되돌리기
            </button>
          )}
        </div>
      )}
      {voucher && <VoucherSheet store={store} v={voucher} onClose={() => setVoucher(null)} />}

      {cleared && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="하루 일정 완료" onClick={() => setCleared(false)}>
          <div className="clear-card">
            <p className="clear-small">{day + 1}일차</p>
            <p className="clear-big">오늘 일정 완료</p>
            <p>{d?.title || `${day + 1}일차`} 장소를 모두 들렀어요.</p>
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
                다음 날 일정 ▶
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
                여행 완주 · 도장책 보기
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
            <p>
              {badges.map((b) => b.desc).join(' · ')} · +{badges.length * 30}XP
            </p>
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
                📒 도장책
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  )
}

/** 이 장소 → 다음 장소 길찾기 */
function legLink(a: Place, b: Place) {
  return `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lng}&destination=${b.lat},${b.lng}&travelmode=transit`
}

/** 일정 행에서 여는 예약 확인서. 닫으면 같은 장소 그대로 */
function VoucherSheet({ store, v, onClose }: { store: TripStore; v: Voucher; onClose: () => void }) {
  useBackLayer(true, onClose)
  useScrollLock(true)
  const [copied, setCopied] = useState(false)
  const k = VOUCHER_KINDS.find((x) => x.id === v.kind)
  return (
    <div className="overlay sheet-wrap" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`${v.title} 확인서`} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <button type="button" className="btn btn-sm btn-paper2" onClick={onClose}>
            닫기
          </button>
          <b>
            {k?.icon} {v.title}
          </b>
          <span />
        </header>
        <div className="sheet-body">
          {v.date && <p className="num">{shortDate(v.date)}</p>}
          {v.code && (
            <div className="code-row">
              <span>예약 번호</span>
              <b className="code">{v.code}</b>
              <button
                className="btn btn-sm btn-paper2"
                onClick={() =>
                  void navigator.clipboard
                    ?.writeText(v.code)
                    .then(() => setCopied(true))
                    .catch(() => {})
                }
              >
                {copied ? '✓ 복사됨' : '복사'}
              </button>
            </div>
          )}
          {v.memo && <p className="memo">{v.memo}</p>}
          {v.file ? <VoucherFileView store={store} fileRef={v.file} /> : <p className="hint-sm">첨부 파일 없음</p>}
          {v.link && (
            <a className="btn btn-sm btn-paper2" href={v.link} target="_blank" rel="noopener noreferrer">
              🔗 예약 페이지
            </a>
          )}
        </div>
      </div>
    </div>
  )
}
