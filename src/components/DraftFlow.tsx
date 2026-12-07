import { useEffect, useMemo, useRef, useState } from 'react'
import { PREF_GROUPS, pickAreas, spotById, type AreaPick } from '../data/places'
import {
  changeDraftCity, draftWindows, stepProblem, syncDraftDays, tripLength, validStep,
  type Draft, type DraftItem, type Orphan, type Transport,
} from '../library'
import { useBackLayer } from '../nav'
import { blogSearchUrl } from '../ext'
import { CATS, catKo, type Cat } from '../recs/cats'
import { candToItem, dayBudget, directionsUrl, fmtMin, itemToCand, mergeCands, oursFor, rank, type Cand, type Ranked } from '../recs/engine'
import { useExtCands } from '../recs/useCands'
import { REGION_LIST, regionById, searchCities, type Region } from '../regions'
import type { Pace } from '../recs/plan'
import { newId } from '../types'
import type { LibraryStore } from '../useLibrary'
import { shortDate } from '../util'
import CityArt from './CityArt'

/**
 * 새 일정 만들기(초안, 시안 C~F). 고칠 때마다 이 기기에 바로 저장된다.
 * STEP 1 여행지 → 2 여행 일정 → 3 여행 취향 → 4 조건 확인 → [조건 저장하고 장소 고르기].
 * 이 버튼은 확정 여행을 만들지 않는다. 확정은 장소 고르기 화면에서 따로 한다.
 */
const STEPS = ['여행지', '여행 일정', '여행 취향', '조건 확인'] as const
const PACES: { id: Pace; ko: string }[] = [
  { id: 'relaxed', ko: '여유롭게' },
  { id: 'normal', ko: '보통' },
  { id: 'packed', ko: '알차게' },
]
const TRANSPORTS: { id: Transport; ko: string }[] = [
  { id: 'transit', ko: '대중교통·도보' },
  { id: 'car', ko: '렌터카' },
  { id: 'undecided', ko: '아직 미정' },
]
const MAIN = REGION_LIST.filter((r) => r.main)
const mkId = () => 'dd' + newId().slice(1)
type Step = Draft['step']

export default function DraftFlow({ draft, lib }: { draft: Draft; lib: LibraryStore }) {
  // 재접속하면 직전 유효 단계로(값이 빠진 단계로는 열지 않는다)
  const [d, setD] = useState<Draft>(() => {
    const s = validStep(draft)
    return s === draft.step ? draft : { ...draft, step: s }
  })
  const [err, setErr] = useState('')
  /** STEP 4 의 '수정'으로 왔으면 4로 돌아갈 수 있게 */
  const [returnTo, setReturnTo] = useState<Step | null>(null)

  useEffect(() => {
    if (d !== draft) lib.saveDraft(d)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const put = (next: Draft) => {
    const synced = syncDraftDays(next, mkId)
    setD(synced)
    lib.saveDraft(synced)
  }
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => put({ ...d, [k]: v })
  const go = (step: Step) => {
    const p = stepProblem(d, step - 1)
    if (step > d.step && p) return setErr(p)
    setErr('')
    if (step === 4) setReturnTo(null)
    put({ ...d, step })
    window.scrollTo(0, 0)
  }
  const edit = (step: Step) => {
    setReturnTo(4)
    go(step)
  }
  // 휴대폰 뒤로가기: 이전 단계로
  useBackLayer(d.phase !== 'places' && d.step > 1, () => go((d.step - 1) as Step))

  if (d.phase === 'places') return <DraftPlaces d={d} put={put} lib={lib} onBack={() => put({ ...d, phase: 'conditions', step: 4 })} />

  const problem = stepProblem(d, d.step)
  const next = () => (returnTo && !problem ? go(returnTo) : go((d.step + 1) as Step))

  return (
    <main className="screen draft2">
      <header className="topbar">
        <button className="icon-btn" onClick={lib.leaveDraft} aria-label="나가기">
          ←
        </button>
        <b className="topbar-title">새 일정 만들기</b>
        <span className="save-badge" title="초안은 이 기기에만 저장돼요">
          ✓ 초안 저장됨
        </span>
      </header>

      <nav className="d2-steps" aria-label="단계">
        {STEPS.map((s, i) => {
          const n = (i + 1) as Step
          const reachable = !stepProblem(d, n - 1)
          const on = d.step === n
          return (
            <button key={s} className={`d2-step${on ? ' is-on' : ''}`} aria-current={on ? 'step' : undefined} disabled={!reachable} onClick={() => go(n)}>
              <small>STEP {n}</small>
              <span>{s}</span>
            </button>
          )
        })}
      </nav>

      {d.step === 1 && <Step1 d={d} onPick={(r) => put(changeDraftCity(d, r.id, r.ko))} />}
      {d.step === 2 && <Step2 d={d} set={set} />}
      {d.step === 3 && <Step3 d={d} put={put} />}
      {d.step === 4 && <Step4 d={d} put={put} edit={edit} lib={lib} />}

      {err && (
        <p className="note warn d2-err" role="alert">
          {err}
        </p>
      )}

      <div className="d2-bottom">
        {d.step < 4 && problem && !err && (
          <p className="d2-why" aria-live="polite">
            {problem}
          </p>
        )}
        {d.step < 4 ? (
          <button className="btn btn-coral btn-big" disabled={!!problem} onClick={next}>
            {returnTo && !problem ? '확인으로 돌아가기' : '다음'} <span aria-hidden>→</span>
          </button>
        ) : (
          <button className="btn btn-coral btn-big" onClick={() => put({ ...d, phase: 'places' })}>
            조건 저장하고 장소 고르기
          </button>
        )}
      </div>
    </main>
  )
}

/* ───────── STEP 1 · 여행지(C) ───────── */
function Step1({ d, onPick }: { d: Draft; onPick: (r: Region) => void }) {
  const sel = regionById(d.regionId)
  const pins = d.pinned.length
  const placed = d.days.reduce((n, x) => n + x.items.length, 0)
  return (
    <section className="d2-body">
      <h2 className="d2-h">
        <Ico name="compass" /> 어디로 떠날까요?
      </h2>
      {(pins > 0 || placed > 0) && (
        <p className="note warn">
          여행지를 바꾸면 {[pins && `꼭 가기 ${pins}곳`, placed && `날짜에 넣은 장소 ${placed}곳`].filter(Boolean).join('·')}은 새 여행지에서 쓸 수 없어요. 빠진 목록은 조건 확인에서 보여 드려요.
        </p>
      )}
      <CitySearch onPick={onPick} />
      {sel && !sel.main && (
        <p className="d2-picked">
          <span aria-hidden>✓</span> <b>{sel.ko}</b> · {sel.pref} 선택됨
        </p>
      )}
      <h3 className="d2-sub">인기 여행지</h3>
      <div className="city-grid">
        {MAIN.map((r) => {
          const on = d.regionId === r.id
          return (
            <button key={r.id} className={`city-card${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onPick(r)}>
              <CityArt regionId={r.id} variant="card" />
              <span className="city-name">{r.ko}</span>
              {on && (
                <i className="city-check" aria-hidden>
                  ✓
                </i>
              )}
            </button>
          )
        })}
      </div>
      {sel && !sel.main && <p className="hint-sm">이 도시는 아직 동네 추천 자료가 없어요. 취향은 저장되고, 장소는 직접 고를 수 있어요.</p>}
    </section>
  )
}

/**
 * 도시 검색: 한글 입력 중(조합 중)에도 후보를 보여 준다. 자동 포커스 없음(키보드가 갑자기 뜨지 않게).
 * ↑↓ 로 고르고 Enter. 목록에서 고른 것만 선택된다(쳐 넣은 글자만으로는 선택하지 않음).
 */
function CitySearch({ onPick }: { onPick: (r: Region) => void }) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [act, setAct] = useState(-1)
  const ref = useRef<HTMLInputElement>(null)
  const list = useMemo(() => searchCities(q), [q])
  const pick = (r: Region) => {
    onPick(r)
    setQ('')
    setOpen(false)
    setAct(-1)
    ref.current?.blur()
  }
  const onKey = (e: React.KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setAct((a) => Math.min(list.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setAct((a) => Math.max(-1, a - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      const exact = list.find((r) => r.ko === q.trim())
      if (act >= 0 && list[act]) pick(list[act])
      else if (exact) pick(exact)
    } else if (e.key === 'Escape') {
      setOpen(false)
      setAct(-1)
    }
  }
  const show = open && q.trim().length > 0
  return (
    <div className="city-search">
      <div className={`search-box${show ? ' is-open' : ''}`}>
        <Ico name="search" />
        <input
          ref={ref}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          placeholder="도시 이름(예: 오사카, 마쓰야마)"
          aria-label="여행지 검색"
          role="combobox"
          aria-expanded={show}
          aria-controls="city-list"
          aria-activedescendant={act >= 0 ? `city-opt-${act}` : undefined}
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
            setAct(-1)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 150)}
          onKeyDown={onKey}
        />
        {q && (
          <button
            className="search-clear"
            aria-label="지우기"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQ('')
              setAct(-1)
              ref.current?.focus()
            }}
          >
            ×
          </button>
        )}
      </div>
      {show && (
        <ul className="search-list" id="city-list" role="listbox" aria-label="검색 결과">
          {list.length === 0 && <li className="search-empty">찾는 도시가 없어요. 다른 이름이나 영문으로 찾아보세요.</li>}
          {list.map((r, i) => (
            <li
              key={r.id}
              id={`city-opt-${i}`}
              role="option"
              aria-selected={i === act}
              className={i === act ? 'is-act' : ''}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(r)}
            >
              <Ico name="pin" />
              <b>{r.ko}</b>
              <small>
                {r.pref} · {r.en}
              </small>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ───────── STEP 2 · 여행 일정(D) ───────── */
function Step2({ d, set }: { d: Draft; set: <K extends keyof Draft>(k: K, v: Draft[K]) => void }) {
  const len = tripLength(d)
  const both = d.arrive.date && d.depart.date
  const w = draftWindows(d)
  return (
    <section className="d2-body">
      <h2 className="d2-h">
        <Ico name="cal" /> 언제 떠나나요?
      </h2>
      <TripTicket d={d} />
      <div className="card d2-times">
        <div className="d2-time-row">
          <span className="d2-time-label">
            <Ico name="land" /> 일본 도착
          </span>
          <input type="date" aria-label="일본 도착 날짜" value={d.arrive.date} onChange={(e) => set('arrive', { ...d.arrive, date: e.target.value })} />
          <input type="time" aria-label="일본 도착 시각" value={d.arrive.time} onChange={(e) => set('arrive', { ...d.arrive, time: e.target.value })} />
        </div>
        <div className="d2-time-row">
          <span className="d2-time-label">
            <Ico name="takeoff" /> 귀국편 출발
          </span>
          <input type="date" aria-label="귀국편 출발 날짜" value={d.depart.date} min={d.arrive.date || undefined} onChange={(e) => set('depart', { ...d.depart, date: e.target.value })} />
          <input type="time" aria-label="귀국편 출발 시각" value={d.depart.time} onChange={(e) => set('depart', { ...d.depart, time: e.target.value })} />
        </div>
      </div>
      <p className="hint-sm d2-tz">ⓘ 모두 일본 현지 시각 기준 · 귀국편은 일본에서 출발하는 시각</p>
      {(d.orphans ?? []).some((o) => o.why === 'dates') && (
        <p className="note warn sum-orphans" role="status">
          기간이 줄어 날짜에서 빠진 장소가 {(d.orphans ?? []).filter((o) => o.why === 'dates').length}곳 있어요. 지우지 않고 보관했으니 조건 확인에서 다시 넣거나 정리할 수 있어요.
        </p>
      )}
      {both && !len && (
        <p className="note warn" role="alert">
          귀국편이 도착보다 늦어야 해요.
        </p>
      )}

      <h3 className="d2-h d2-h-sm">
        <Ico name="gauge" /> 여행 속도
      </h3>
      <Choice items={PACES} value={d.pace} onPick={(v) => set('pace', v)} label="여행 속도" />
      <h3 className="d2-h d2-h-sm">
        <Ico name="bus" /> 주 이동수단
      </h3>
      <Choice items={TRANSPORTS} value={d.transport} onPick={(v) => set('transport', v)} label="주 이동수단" />

      {(w.first || w.last) && (
        <div className="card d2-effect">
          <b className="d2-effect-h">
            <Ico name="cal" /> 일정에 이렇게 반영돼요 <em className="tag-est">추정</em>
          </b>
          {w.sameDay ? (
            <p className="d2-eff-row">
              <span className="d2-eff-tag">당일</span>
              {w.first && w.last && w.last.kind !== 'tight' ? `${w.first.at}쯤부터 ${w.last.at}쯤까지` : (w.last?.text ?? w.first?.text)}
            </p>
          ) : (
            <>
              {w.first && (
                <p className="d2-eff-row">
                  <span className="d2-eff-tag">첫날</span>
                  {w.first.text}
                </p>
              )}
              {w.last && (
                <p className="d2-eff-row">
                  <span className="d2-eff-tag">마지막 날</span>
                  {w.last.text}
                </p>
              )}
            </>
          )}
          <p className="hint-sm">{w.estimate}</p>
        </div>
      )}
    </section>
  )
}

function Choice<T extends string>({ items, value, onPick, label }: { items: { id: T; ko: string }[]; value: string; onPick: (v: T) => void; label: string }) {
  return (
    <div className="choice" role="radiogroup" aria-label={label}>
      {items.map((p) => {
        const on = value === p.id
        return (
          <button key={p.id} role="radio" aria-checked={on} className={`choice-btn${on ? ' is-on' : ''}`} onClick={() => onPick(p.id)}>
            <i className="choice-dot" aria-hidden>
              {on ? '✓' : ''}
            </i>
            {p.ko}
          </button>
        )
      })}
    </div>
  )
}

/* ───────── STEP 3 · 여행 취향(E) ───────── */
function Step3({ d, put }: { d: Draft; put: (d: Draft) => void }) {
  const { picks, general } = useMemo(() => pickAreas(d.regionId, d.prefs, d.topPref), [d.regionId, d.prefs, d.topPref])
  const toggle = (it: string) => {
    const on = d.prefs.includes(it)
    // 해제하면 그 취향의 별도 함께 정리한다
    if (on) put({ ...d, prefs: d.prefs.filter((x) => x !== it), topPref: d.topPref === it ? '' : d.topPref })
    else put({ ...d, prefs: [...d.prefs, it] })
  }
  const pinnedIds = new Set(d.pinned.map((p) => p.venueId))
  // 꼭 가기로 고정한 곳은 추천이 바뀌어도 맨 앞에 남긴다
  const pinnedCards: AreaPick[] = d.pinned
    .filter((p) => p.regionId === d.regionId)
    .map((p) => spotById(p.venueId))
    .filter((x): x is NonNullable<typeof x> => !!x)
    .map(({ area, spot }) => ({ area, spot, matched: area.tags.filter((t) => d.prefs.includes(t)), score: 0 }))
  const cards = [...pinnedCards, ...picks.filter((p) => !pinnedIds.has(p.spot.id))]
  const pin = (c: AreaPick) =>
    put(
      pinnedIds.has(c.spot.id)
        ? { ...d, pinned: d.pinned.filter((x) => x.venueId !== c.spot.id) }
        : { ...d, pinned: [...d.pinned, { venueId: c.spot.id, name: c.spot.ko, regionId: d.regionId, areaId: c.area.id }] },
    )

  return (
    <section className="d2-body">
      <h2 className="d2-h">
        <Ico name="heart" /> 어떤 여행을 좋아하세요?
      </h2>
      <p className="d2-lead">여러 개 고르고, 가장 중요한 취향에 별을 눌러요. 안 골라도 일반 추천을 받을 수 있어요.</p>
      {PREF_GROUPS.map((g) => (
        <div className={`pref-group${g.id === 'with' ? ' is-sub' : ''}`} key={g.id}>
          <h3 className="pref-h">
            <Ico name={g.id} /> {g.ko}
          </h3>
          <div className="pref-grid">
            {g.items.map((it) => {
              const on = d.prefs.includes(it)
              const star = d.topPref === it
              return (
                <span key={it} className={`pref-opt${on ? ' is-on' : ''}${star ? ' is-star' : ''}`}>
                  <button className="pref-main" aria-pressed={on} onClick={() => toggle(it)}>
                    <i className="choice-dot" aria-hidden>
                      {star ? '★' : on ? '✓' : ''}
                    </i>
                    {it}
                  </button>
                  {on && (
                    <button className="pref-star" aria-pressed={star} aria-label={`${it}을(를) 가장 중요한 취향으로`} onClick={() => put({ ...d, topPref: star ? '' : it })}>
                      {star ? '★' : '☆'}
                    </button>
                  )}
                </span>
              )
            })}
          </div>
        </div>
      ))}

      <h3 className="d2-h d2-h-sm">
        <Ico name="pin" /> 내 취향에 맞는 곳
      </h3>
      {cards.length === 0 ? (
        <p className="hint-sm">{regionById(d.regionId)?.ko ?? '이 도시'}는 동네 자료를 준비 중이에요. 취향은 저장되고, 장소 고르기에서 직접 추가할 수 있어요.</p>
      ) : (
        <>
          {general && <p className="hint-sm">취향을 고르면 맞는 동네를 찾아 드려요. 지금은 많이 가는 곳이에요.</p>}
          <div className="area-cards">
            {cards.map((c) => {
              const on = pinnedIds.has(c.spot.id)
              return (
                <article key={c.spot.id} className={`area-card ticket${on ? ' is-pinned' : ''}`}>
                  <CityArt regionId={d.regionId} variant="card" className="area-art" />
                  <div className="area-text">
                    <small>{c.area.ko}</small>
                    <b>{c.spot.ko}</b>
                    <p>{c.area.reason}</p>
                    {c.matched.length > 0 && (
                      <p className="area-why">
                        {c.matched.map((t) => (
                          <span key={t} className={t === d.topPref ? 'is-star' : ''}>
                            {t === d.topPref ? '★' : ''}
                            {t}
                          </span>
                        ))}
                      </p>
                    )}
                    <button className={`btn btn-sm ${on ? 'btn-coral' : 'btn-line'}`} aria-pressed={on} onClick={() => pin(c)}>
                      {on ? '✓ 꼭 가기' : '＋ 꼭 가기'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </>
      )}
    </section>
  )
}

/* ───────── STEP 4 · 조건 확인(F 왼쪽) ───────── */
function Step4({ d, put, edit, lib }: { d: Draft; put: (d: Draft) => void; edit: (s: Step) => void; lib: LibraryStore }) {
  const prefs = [...d.prefs].sort((a, b) => Number(b === d.topPref) - Number(a === d.topPref))
  const year = d.arrive.date.slice(0, 4)
  const orphans = d.orphans ?? []
  const byDates = orphans.filter((o) => o.why === 'dates')
  const byCity = orphans.filter((o) => o.why === 'city')
  const clear = (why: Orphan['why']) => put({ ...d, orphans: orphans.filter((o) => o.why !== why) })
  return (
    <section className="d2-body">
      <h2 className="d2-h d2-h-center">여행 조건 확인</h2>
      <div className="poster-ticket">
        <CityArt regionId={d.regionId} variant="cover" />
        <b className="poster-title">{ticketTitle(d)}</b>
        <button className="poster-edit" onClick={() => edit(1)}>
          여행지 수정
        </button>
      </div>

      <div className="sum-sec">
        <h3>여행 일정</h3>
        <button className="link-btn" onClick={() => edit(2)}>
          수정
        </button>
      </div>
      <dl className="card sum-rows">
        <div>
          <dt>일본 도착</dt>
          <dd className="num">
            {shortDate(d.arrive.date)} {d.arrive.time || '시각 미정'}
          </dd>
        </div>
        <div>
          <dt>귀국편 출발</dt>
          <dd className="num">
            {shortDate(d.depart.date)} {d.depart.time || '시각 미정'}
          </dd>
        </div>
      </dl>
      <p className="hint-sm">{year}년 · 일본 현지 시각</p>
      <dl className="card sum-rows">
        <div>
          <dt>여행 속도</dt>
          <dd>{PACES.find((p) => p.id === d.pace)?.ko}</dd>
        </div>
        <div>
          <dt>주 이동수단</dt>
          <dd>{TRANSPORTS.find((p) => p.id === d.transport)?.ko ?? '아직 미정'}</dd>
        </div>
      </dl>

      <div className="sum-sec">
        <h3>여행 취향</h3>
        <button className="link-btn" onClick={() => edit(3)}>
          수정
        </button>
      </div>
      <div className="sum-prefs">
        {prefs.length ? (
          prefs.map((p) => (
            <span key={p} className={`chip${p === d.topPref ? ' is-star' : ''}`}>
              {p === d.topPref ? '★ ' : ''}
              {p}
            </span>
          ))
        ) : (
          <span className="hint-sm">고르지 않음 · 일반 추천</span>
        )}
      </div>
      {d.pinned.length > 0 && (
        <p className="hint-sm">
          꼭 가기 {d.pinned.length}곳: {d.pinned.map((p) => p.name).join(', ')}
        </p>
      )}

      {byDates.length > 0 && (
        <div className="note warn sum-orphans" role="alert">
          <b>기간이 바뀌어 날짜에서 빠진 장소 {byDates.length}곳</b>
          <p>{byDates.map((o) => `${o.name}(${shortDate(o.from)})`).join(', ')}</p>
          <div className="row-2btn">
            <button className="btn btn-sm btn-line" onClick={() => put({ ...d, phase: 'places' })}>
              장소 고르기에서 다시 넣기
            </button>
            <button className="btn btn-sm btn-paper2" onClick={() => clear('dates')}>
              목록에서 지우기
            </button>
          </div>
        </div>
      )}
      {byCity.length > 0 && (
        <div className="note warn sum-orphans" role="alert">
          <b>여행지를 바꿔서 쓸 수 없는 장소 {byCity.length}곳</b>
          <p>{byCity.map((o) => `${o.name}(${regionById(o.regionId)?.ko ?? '이전 도시'})`).join(', ')}</p>
          <button className="btn btn-sm btn-paper2" onClick={() => clear('city')}>
            확인하고 정리하기
          </button>
        </div>
      )}

      <p className="d2-foot">조건을 저장하고 날짜별로 갈 곳을 골라요. 아직 내 여행으로 확정되지는 않아요.</p>
      <button className="link-btn draft-discard" onClick={() => window.confirm('이 초안을 지울까요? 되돌릴 수 없어요.') && lib.discardDraft(d.id)}>
        초안 지우기
      </button>
    </section>
  )
}

/* ───────── 장소 고르기(임시 화면: 06단계에서 시안 G 로 다시 만든다. 05단계는 추천 엔진 연결) ───────── */
function DraftPlaces({ d, put, lib, onBack }: { d: Draft; put: (d: Draft) => void; lib: LibraryStore; onBack: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [cat, setCat] = useState<Cat>('see')
  const [more, setMore] = useState(false)
  const [manual, setManual] = useState('')
  useBackLayer(true, onBack)
  const di = Math.min(d.activeDay, d.days.length - 1)
  const day = d.days[di]
  const city = regionById(d.regionId)
  const ext = useExtCands(d.regionId, city?.ko ?? d.regionName, cat)
  const ours = useMemo(() => oursFor(d.regionId), [d.regionId])
  const all = useMemo(() => mergeCands(ours, ext.kind === 'ok' ? ext.items : []), [ours, ext])
  const reorphans = (d.orphans ?? []).filter((o) => o.why === 'dates')

  const confirm = () => {
    if (busy) return
    setBusy(true)
    const e = lib.confirm(d.id)
    setBusy(false)
    setErr(e)
  }
  if (!day) return null

  const budget = dayBudget(d, di, day.items.map(itemToCand))
  const placed = new Map<string, number[]>()
  d.days.forEach((x, i) => {
    if (i !== di) for (const it of x.items) placed.set(it.venueId, [...(placed.get(it.venueId) ?? []), i + 1])
  })
  const { fits, more: blocked } = rank(
    all.filter((c) => c.cat === cat),
    {
      prefs: d.prefs,
      top: d.topPref,
      date: day.date,
      budget,
      dayItems: day.items.map(itemToCand),
      placed,
      pinned: new Set(d.pinned.map((p) => p.venueId)),
    },
  )
  const shown = more ? fits : fits.slice(0, 6)
  const rest = fits.length - shown.length + blocked.length
  const anchor = (() => {
    const pts = day.items.filter((x) => x.lat != null && x.lng != null)
    const last = pts[pts.length - 1]
    return last ? { lat: last.lat!, lng: last.lng! } : null
  })()
  const inDay = new Set(day.items.map((x) => x.venueId))
  const setItems = (items: DraftItem[]) => put({ ...d, days: d.days.map((x, i) => (i === di ? { ...x, items } : x)) })
  const toggle = (c: Cand) => {
    if (inDay.has(c.id)) setItems(day.items.filter((x) => x.venueId !== c.id))
    else setItems([...day.items, candToItem(c, newId())])
  }
  const addManual = () => {
    const name = manual.trim()
    if (!name) return
    setItems([...day.items, { id: newId(), venueId: 'm:' + newId(), name, cat, src: 'manual', stayMin: 60 }])
    setManual('')
  }
  const showGoogle = ext.kind === 'ok' && ext.items.length > 0

  return (
    <main className="screen draft2">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="조건 확인으로">
          ←
        </button>
        <b className="topbar-title">상세 일정 짜기</b>
        <span className="save-badge">✓ 초안 저장됨</span>
      </header>
      <section className="d2-body">
        <p className="d2-mini">{ticketTitle(d)}</p>
        <nav className="tabs" aria-label="일차">
          {d.days.map((x, i) => (
            <button key={x.id} className={`tab${i === di ? ' is-active' : ''}`} aria-current={i === di} onClick={() => put({ ...d, activeDay: i })}>
              <small>{i + 1}일차</small>
              <span>{shortDate(x.date)}</span>
            </button>
          ))}
        </nav>

        <div className="budget">
          <b>
            {di + 1}일차 · {fmtMin(budget.start)}~{fmtMin(budget.end)} <em className="tag-est">추정</em>
          </b>
          <span>
            담은 곳 {budget.count}/{budget.maxVisits}
            {budget.count < budget.maxVisits && budget.left > 0 ? ` · 남은 시간 약 ${Math.round(budget.left / 30) / 2}시간` : ' · 이 날은 꽉 찼어요'}
          </span>
          {budget.note && <small>{budget.note}</small>}
        </div>

        {reorphans.length > 0 && (
          <div className="card panel">
            <b>다시 넣을 장소</b>
            {reorphans.map((o) => (
              <div key={o.id} className="pick-row">
                <span>
                  {o.name} <small>원래 {shortDate(o.from)}</small>
                </span>
                <button
                  className="btn btn-sm btn-line"
                  onClick={() =>
                    put({
                      ...d,
                      orphans: (d.orphans ?? []).filter((x) => x.id !== o.id),
                      days: d.days.map((x, i) => (i === di ? { ...x, items: [...x.items, { ...o, from: undefined, why: undefined, regionId: undefined } as DraftItem] } : x)),
                    })
                  }
                >
                  이 날에 넣기
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="choice cat-tabs" role="radiogroup" aria-label="분류">
          {CATS.map((c) => (
            <button key={c.id} role="radio" aria-checked={cat === c.id} className={`choice-btn${cat === c.id ? ' is-on' : ''}`} onClick={() => (setCat(c.id), setMore(false))}>
              {c.ko}
            </button>
          ))}
        </div>
        <p className="hint-sm ext-status" aria-live="polite">
          {ext.kind === 'loading' && '구글 장소·블로그 정보를 불러오는 중… 우리 추천은 먼저 보여요.'}
          {ext.kind === 'off' && ext.msg}
          {ext.kind === 'error' && `구글 정보를 불러오지 못했어요 — ${ext.msg} 우리 추천과 직접 추가는 그대로 쓸 수 있어요.`}
          {ext.kind === 'ok' && !ext.items.length && '구글에서 이 분류 결과가 없어요.'}
          {ext.kind === 'ok' && ext.mock && ' 지금 보이는 구글·블로그 숫자는 개발용 예시예요.'}
        </p>

        <h3 className="d2-h d2-h-sm">이 날 다닐 수 있는 곳</h3>
        {shown.length === 0 && <p className="hint-sm">{all.some((c) => c.cat === cat) ? '이 날 남은 시간에 맞는 곳이 없어요. 아래 더 보기에서 비교해 보세요.' : '이 분류는 아직 추천 자료가 없어요. 아래에서 직접 추가할 수 있어요.'}</p>}
        <div className="cand-list">
          {shown.map((r) => (
            <CandRow key={r.c.id} r={r} on={inDay.has(r.c.id)} onToggle={() => toggle(r.c)} from={anchor} transport={d.transport} region={city?.ko ?? ''} />
          ))}
        </div>
        {rest > 0 && (
          <button className="btn btn-line btn-wide" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? '접기' : `비교해 볼 곳 더 보기 (${rest})`}
          </button>
        )}
        {more && blocked.length > 0 && (
          <div className="cand-list is-blocked">
            {blocked.map((r) => (
              <CandRow key={r.c.id} r={r} on={inDay.has(r.c.id)} onToggle={() => toggle(r.c)} from={anchor} transport={d.transport} region={city?.ko ?? ''} />
            ))}
          </div>
        )}
        {(showGoogle || ext.kind === 'ok') && (
          <p className="attrib">
            {showGoogle && 'Google 지도 장소 정보'}
            {ext.kind === 'ok' && ext.naver && ' · 블로그 수: 네이버 검색'}
          </p>
        )}

        <div className="manual-add">
          <label htmlFor="manual-name">직접 추가</label>
          <div>
            <input id="manual-name" value={manual} placeholder="장소 이름" onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && addManual()} />
            <button className="btn btn-sm btn-line" disabled={!manual.trim()} onClick={addManual}>
              추가
            </button>
          </div>
        </div>

        <h3 className="d2-h d2-h-sm">
          {di + 1}일차에 담은 장소 <em className="num">{day.items.length}</em>
        </h3>
        {day.items.map((it) => (
          <div key={it.id} className="pick-row">
            <span>
              {it.name} <small>{it.cat ? catKo(it.cat) : ''}{it.src === 'manual' ? ' · 직접 추가' : ''}</small>
            </span>
            <button className="link-btn" onClick={() => setItems(day.items.filter((x) => x.id !== it.id))}>
              빼기
            </button>
          </div>
        ))}
        <p className="hint-sm">이 화면은 임시예요. 다음 단계에서 시안대로 다시 만들어요.</p>
        {err && (
          <p className="note warn" role="alert">
            {err}
          </p>
        )}
      </section>
      <div className="d2-bottom">
        <button className="btn btn-coral btn-big" disabled={busy} onClick={confirm}>
          내 일정으로 확정
        </button>
      </div>
    </main>
  )
}

function CandRow({ r, on, onToggle, from, transport, region }: { r: Ranked; on: boolean; onToggle: () => void; from: { lat: number; lng: number } | null; transport: Draft['transport']; region: string }) {
  const { c } = r
  const g = c.google
  return (
    <article className={`cand${on ? ' is-on' : ''}`}>
      <div className="cand-main">
        <b className="cand-name">{c.name}</b>
        <small className="cand-area">
          {[c.areaKo, CATS.find((x) => x.id === c.cat)?.subs.find((s) => s.id === c.sub)?.ko].filter(Boolean).join(' · ')}
        </small>
        {r.reasons.length > 0 && <p className="cand-why">{r.reasons.join(' · ')}</p>}
        {c.ours?.note && <p className="cand-note">{c.ours.note}</p>}
        <div className="cand-src">
          {c.ours && <span className="src src-ours">우리 추천</span>}
          {g && (
            <a className="src src-g" href={g.mapsUri} target="_blank" rel="noreferrer">
              구글{g.rating ? ` ★${g.rating}` : ''}{g.reviews ? ` (${g.reviews.toLocaleString()})` : ''}
              {g.mock ? ' · 예시' : ''}
            </a>
          )}
          {c.blog != null && (
            <a className="src src-n" href={blogSearchUrl(`${c.name} ${region}`)} target="_blank" rel="noreferrer">
              블로그 {c.blog.toLocaleString()}건{g?.mock ? ' · 예시' : ''}
            </a>
          )}
        </div>
        <p className="cand-move">
          {r.dist != null ? `담은 곳에서 직선 ${r.dist < 10 ? r.dist.toFixed(1) : Math.round(r.dist)}km · 이동시간 확인 필요 · ` : ''}
          <a href={directionsUrl(from, c, transport)} target="_blank" rel="noreferrer">
            길찾기
          </a>
        </p>
        {r.checks.length > 0 && <p className="cand-check">{r.checks.join(' · ')}</p>}
        {r.blocked && <p className="cand-block">{r.blocked}</p>}
        {r.otherDays.length > 0 && <p className="cand-check">{r.otherDays.join('·')}일차에도 담았어요</p>}
      </div>
      <button className={`btn btn-sm ${on ? 'btn-paper2' : 'btn-line'}`} aria-pressed={on} aria-label={`${c.name} ${on ? '빼기' : '담기'}`} onClick={onToggle}>
        {on ? '✓ 담김' : '＋ 담기'}
      </button>
    </article>
  )
}

function TripTicket({ d }: { d: Draft }) {
  return (
    <div className="trip-ticket">
      <b>{ticketTitle(d)}</b>
      <CityArt regionId={d.regionId} variant="card" className="trip-ticket-art" />
    </div>
  )
}

function ticketTitle(d: Draft) {
  const len = tripLength(d)
  const name = d.regionName || regionById(d.regionId)?.ko || '여행지'
  return len ? `${name} · ${len.nights ? `${len.nights}박 ${len.days}일` : '당일'}` : name
}

/** 시안의 선 아이콘 */
function Ico({ name }: { name: string }) {
  const P: Record<string, React.ReactNode> = {
    compass: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="m15.5 8.5-2 5-5 2 2-5z" />
      </>
    ),
    search: (
      <>
        <circle cx="11" cy="11" r="6" />
        <path d="m20 20-4.5-4.5" />
      </>
    ),
    pin: (
      <>
        <path d="M12 21s-6-5.5-6-10a6 6 0 0 1 12 0c0 4.5-6 10-6 10Z" />
        <circle cx="12" cy="11" r="2" />
      </>
    ),
    cal: (
      <>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M4 10h16M9 3v4M15 3v4" />
      </>
    ),
    land: <path d="M3 20h18M4 13l3 1 3-5 2 1-2 5 6 2c1 .3 1.5 1 1 2" />,
    takeoff: <path d="M3 20h18M5 15l3-1 4-6 2 1-2 4 5-2c1-.4 2 0 2 1" />,
    gauge: (
      <>
        <path d="M4 17a8 8 0 1 1 16 0" />
        <path d="m12 17 4-5" />
      </>
    ),
    bus: (
      <>
        <rect x="5" y="4" width="14" height="13" rx="2" />
        <path d="M5 11h14M8 20v-3M16 20v-3" />
      </>
    ),
    heart: <path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10Z" />,
    food: <path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 0-3 3-3 6s1 3 3 3v9" />,
    view: <path d="M3 9c3-2 6 2 9 0s6-2 9 0M3 14c3-2 6 2 9 0s6-2 9 0M3 19c3-2 6 2 9 0s6-2 9 0" />,
    see: (
      <>
        <rect x="3" y="7" width="18" height="13" rx="2" />
        <circle cx="12" cy="13" r="3.5" />
        <path d="M8 7l2-3h4l2 3" />
      </>
    ),
    with: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 20c0-3.5 2.5-6 6-6s6 2.5 6 6M16 11a2.5 2.5 0 1 0 0-5M18 20c0-2.5-1-4-3-5" />
      </>
    ),
  }
  return (
    <svg className="ico" viewBox="0 0 24 24" aria-hidden>
      {P[name]}
    </svg>
  )
}
