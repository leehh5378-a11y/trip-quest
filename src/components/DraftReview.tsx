import { useUndoList } from '../undoStore'
import { useMemo, useRef, useState } from 'react'
import { applyDayRefresh, moveInDay, moveToDay, previewDayRefresh, removeItem, setFree, setStay, setTime, toggleFixed, type DayPlanPreview } from '../draftOps'
import { tripLength, type Draft } from '../library'
import { useBackLayer } from '../nav'
import { CATS, catKo } from '../recs/cats'
import { directionsUrl, fmtMin, mergeCands, oursFor } from '../recs/engine'
import { countIssues, issuesOf, planAll, plannedTimes, type Issue, type RealInfo, type Row } from '../recs/schedule'
import { useDaysInfo, type DayGroup } from '../dayInfo'
import type { DraftItem } from '../library'
import { loadedExt } from '../recs/useCands'
import { regionById } from '../regions'
import { newId } from '../types'
import type { LibraryStore } from '../useLibrary'
import { shortDate } from '../util'

/**
 * 전체 일정 검토(07단계, 시안 H 타임라인 + F 조건 요약).
 * 날짜를 펼치면 시각·장소·체류·다음 구간 이동(구글 실제 시간, 못 받으면 추정)·영업시간·고정 예약·공항 여유가 보이고, 그 자리에서 고친다.
 * '내 일정으로 확정'을 누를 때만 확정 여행을 만든다. 고칠 때마다 초안에는 바로 저장된다.
 */
const PACE_KO: Record<string, string> = { relaxed: '여유롭게', normal: '보통', packed: '알차게' }
const MOVE_KO: Record<string, string> = { transit: '대중교통·도보', car: '렌터카', undecided: '아직 미정' }
const STAYS = [30, 45, 60, 75, 90, 120, 150, 180, 240]
/** 영업시간을 물어볼 분류(구글 ID 가 있으면 같이 보낸다) */
const ptOfItem = (it: DraftItem) => {
  const ask = !!it.cat
  const ok = it.lat != null && it.lng != null
  return {
    n: ask ? it.name : '',
    lat: ok ? it.lat! : null,
    lng: ok ? it.lng! : null,
    ...(ask && it.venueId.startsWith('g:') ? { g: it.venueId.slice(2) } : {}),
  }
}

export default function DraftReview({ d, put, lib, onBack, onDay }: { d: Draft; put: (d: Draft) => void; lib: LibraryStore; onBack: () => void; onDay: (i: number) => void }) {
  useBackLayer(true, onBack)
  const groups = useMemo<DayGroup[]>(() => d.days.map((x) => ({ ids: x.items.map((i) => i.id), pts: x.items.map(ptOfItem) })), [d.days])
  const infos = useDaysInfo(groups, d.transport === 'car' ? 'car' : 'transit')
  const real = useMemo<RealInfo>(() => {
    const r: RealInfo = { legTo: new Map(), hours: new Map() }
    infos.forEach((x) => {
      x.legTo.forEach((v, k) => r.legTo.set(k, v))
      x.hours.forEach((v, k) => r.hours.set(k, v))
    })
    return r
  }, [infos])
  const loadingInfo = infos.some((x) => x.status === 'loading')
  const plans = useMemo(() => planAll(d, real), [d, real])
  const [open, setOpen] = useState<Set<number>>(() => new Set([Math.min(d.activeDay, d.days.length - 1)]))
  const [editId, setEditId] = useState('')
  const [preview, setPreview] = useState<{ di: number; p: DayPlanPreview } | null>(null)
  const [undo, setUndo] = useUndoList<{ d: Draft; what: string }>(`draft.${d.id}`)
  const [err, setErr] = useState('')
  const busy = useRef(false)
  const [saving, setSaving] = useState(false)

  const edit = (next: Draft, what: string) => {
    if (next === d) return
    setUndo((u) => [...u.slice(-19), { d, what }])
    setPreview(null)
    put(next)
  }
  const back = () => {
    const last = undo[undo.length - 1]
    if (!last) return
    setUndo((u) => u.slice(0, -1))
    setPreview(null)
    put({ ...last.d, phase: 'review' })
  }
  const toggleDay = (i: number) =>
    setOpen((s) => {
      const n = new Set(s)
      if (n.has(i)) n.delete(i)
      else n.add(i)
      return n
    })

  const errors = countIssues(plans, 'error')
  const warns = countIssues(plans, 'warn')
  const total = d.days.reduce((n, x) => n + x.items.length, 0)
  const len = tripLength(d)
  const name = d.regionName || regionById(d.regionId)?.ko || '새 여행'
  const title = len ? (len.nights ? `${name} ${len.nights}박 ${len.days}일` : `${name} 당일치기`) : name
  const why = errors ? `고쳐야 할 곳 ${errors}개를 먼저 고쳐 주세요. (빨간 ⛔ 표시)` : total === 0 ? '장소를 한 곳 이상 담아 주세요.' : ''

  const confirm = () => {
    if (busy.current || why) return
    busy.current = true
    setSaving(true)
    setErr('')
    // 저장은 이 기기에서 바로 끝난다. 실패하면 초안은 그대로 두고 다시 누를 수 있다(같은 여행 ID 라 중복 없음)
    const e = lib.confirm(d.id, plannedTimes(d, real))
    busy.current = false
    setSaving(false)
    if (e) setErr(e)
  }

  return (
    <main className="screen pp rv">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="장소 고르기로">
          ←
        </button>
        <b className="topbar-title">전체 일정 검토</b>
        <span className="save-badge">✓ 초안 저장됨</span>
      </header>

      <section className="d2-body">
        <details className="card rv-cond">
          <summary>
            <span>여행 조건</span>
            <b>{title}</b>
          </summary>
          <dl className="sum-rows">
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
            <div>
              <dt>여행 속도</dt>
              <dd>{PACE_KO[d.pace] ?? '보통'}</dd>
            </div>
            <div>
              <dt>주 이동수단</dt>
              <dd>{MOVE_KO[d.transport] ?? '아직 미정'}</dd>
            </div>
            <div>
              <dt>여행 취향</dt>
              <dd>{d.prefs.length ? d.prefs.map((p) => (p === d.topPref ? `★${p}` : p)).join(' · ') : '고르지 않음'}</dd>
            </div>
          </dl>
          <button className="link-btn" onClick={() => put({ ...d, phase: 'conditions', step: 4 })}>
            조건 수정
          </button>
        </details>

        <div className="rv-sum" aria-live="polite">
          <span>장소 {total}곳</span>
          {errors > 0 && <span className="rv-bad">⛔ 고칠 곳 {errors}</span>}
          {warns > 0 && <span className="rv-warn">⚠ 확인할 곳 {warns}</span>}
          {errors + warns === 0 && <span className="rv-ok">✓ 문제 없음</span>}
          <button className="btn btn-sm btn-paper2" disabled={!undo.length} onClick={back}>
            되돌리기
          </button>
        </div>
        {undo.length > 0 && <p className="hint-sm">되돌리면 취소돼요: {undo[undo.length - 1].what}</p>}
        <p className="hint-sm">시각은 체류와 이동 여유로 잡은 예상이에요. 직접 정한 시각(예약 등)은 '고정'으로 남고 다시 계산해도 바뀌지 않아요.</p>
        {loadingInfo && <p className="hint-sm">구글 실제 이동 시간·영업시간을 불러오는 중… (그동안은 직선거리 추정)</p>}
        {!loadingInfo && real.legTo.size > 0 && <p className="attrib">이동 시간·영업시간: Google · 출발 시각·교통 상황에 따라 달라질 수 있어요</p>}

        {d.days.map((day, di) => {
          const p = plans[di]
          const all = issuesOf(p)
          const isOpen = open.has(di)
          const date = new Date(day.date + 'T12:00:00')
          return (
            <section key={day.id} className={`rv-day${isOpen ? ' is-open' : ''}`}>
              <button className="rv-day-head" aria-expanded={isOpen} onClick={() => toggleDay(di)}>
                <b>
                  {di + 1}일차 · {shortDate(day.date)}
                </b>
                <small>{day.items.length ? `${day.items.length}곳 · ${fmtMin(p.rows[0].start)}~${fmtMin(p.rows[p.rows.length - 1].end)}` : day.free ? '자유 일정' : '장소 없음'}</small>
                {all.some((x) => x.sev === 'error') && <em className="rv-bad">⛔</em>}
                {!all.some((x) => x.sev === 'error') && all.length > 0 && <em className="rv-warn">⚠</em>}
                <span aria-hidden className="rv-chev">{isOpen ? '▴' : '▾'}</span>
              </button>
              {isOpen && (
                <div className="rv-day-body">
                  <p className="pp-budget">
                    {date.getMonth() + 1}월 {date.getDate()}일 · 쓸 수 있는 시간 {fmtMin(p.start)}~{fmtMin(p.end)} <em className="tag-est">추정</em>
                  </p>
                  <IssueList list={p.issues} />
                  <ol className="tl">
                    {p.arrive && (
                      <li className="tl-row tl-edge">
                        <span className="tl-mark" aria-hidden>
                          ✈
                        </span>
                        <div className="tl-main">
                          <b>
                            <span className="tl-time">{p.arrive.time}</span> 공항 도착
                          </b>
                          <small>{p.arrive.text || '입국·공항 이동 뒤 일정 시작'} · 숙소 위치 미확인</small>
                        </div>
                      </li>
                    )}
                    {p.rows.map((r, i) => (
                      <TimelineRow
                        key={r.item.id}
                        r={r}
                        no={i + 1}
                        prev={i ? p.rows[i - 1] : undefined}
                        d={d}
                        di={di}
                        open={editId === r.item.id}
                        onOpen={() => setEditId(editId === r.item.id ? '' : r.item.id)}
                        edit={edit}
                        last={i === p.rows.length - 1}
                      />
                    ))}
                    {p.depart && (
                      <li className="tl-row tl-edge">
                        <span className="tl-mark" aria-hidden>
                          ✈
                        </span>
                        <div className="tl-main">
                          <b>
                            <span className="tl-time">{p.depart.leave}</span> 공항으로 출발 <em className="tag-est">추정</em>
                          </b>
                          <small>귀국편 {p.depart.time} · {p.depart.text}</small>
                        </div>
                      </li>
                    )}
                  </ol>
                  {!day.items.length && (
                    <p className="note">{day.free ? '이 날은 자유 일정이에요. 확정해도 장소 없이 남아요.' : '아직 담은 장소가 없어요.'}</p>
                  )}

                  {preview?.di === di && (
                    <div className="pp-preview" role="region" aria-label="다시 추천 미리보기">
                      <b>{di + 1}일차만 이렇게 바뀌어요</b>
                      <p>
                        <em>그대로</em> {preview.p.kept.map((x) => x.name).join(', ') || '없음'}
                      </p>
                      <p>
                        <em>빠짐</em> {preview.p.removed.map((x) => x.name).join(', ') || '없음'}
                      </p>
                      <p>
                        <em>새로 담김</em> {preview.p.added.map((x) => x.name).join(', ') || '없음'}
                      </p>
                      <p className="hint-sm">다른 날짜와 고정·시각 정한 장소는 바뀌지 않아요.</p>
                      <div className="row-2btn">
                        <button className="btn btn-sm btn-paper2" onClick={() => setPreview(null)}>
                          취소
                        </button>
                        <button className="btn btn-sm btn-coral" onClick={() => edit(applyDayRefresh(d, di, preview.p), `${di + 1}일차 다시 추천`)}>
                          적용하기
                        </button>
                      </div>
                    </div>
                  )}
                  <div className="rv-acts">
                    <button className="btn btn-sm btn-line" onClick={() => onDay(di)}>
                      ＋ 장소 추가
                    </button>
                    <button
                      className="btn btn-sm btn-line"
                      onClick={() => setPreview({ di, p: previewDayRefresh(d, di, mergeCands(oursFor(d.regionId), loadedExt(d.regionId)), newId) })}
                    >
                      이 날만 다시 추천
                    </button>
                    {!day.items.length && (
                      <button className="btn btn-sm btn-paper2" aria-pressed={!!day.free} onClick={() => edit(setFree(d, di, !day.free), `${di + 1}일차 ${day.free ? '자유 일정 해제' : '자유 일정으로'}`)}>
                        {day.free ? '자유 일정 해제' : '자유 일정으로 두기'}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </section>
          )
        })}
        <p className="hint-sm">이동 시간은 직선거리로 잡은 여유예요. 실제 시간은 각 구간의 길찾기로 확인해 주세요.</p>
        {err && (
          <p className="note warn" role="alert">
            {err} 초안은 그대로 있어요. 다시 눌러도 여행이 두 개 생기지 않아요.
          </p>
        )}
      </section>

      <div className="d2-bottom">
        {why ? (
          <p className="d2-why" role="status">
            {why}
          </p>
        ) : (
          <p className="d2-why is-ok">{d.confirmedTripId ? '이미 확정한 여행이에요. 다시 눌러도 새로 만들지 않아요.' : `새 여행으로 저장돼요${warns ? ` · 확인할 곳 ${warns}개는 그대로 둬도 돼요` : ''}.`}</p>
        )}
        <button className="btn btn-coral btn-big" disabled={!!why || saving} onClick={confirm}>
          {saving ? '저장하는 중…' : '내 일정으로 확정'}
        </button>
      </div>
    </main>
  )
}

function IssueList({ list }: { list: Issue[] }) {
  if (!list.length) return null
  return (
    <ul className="rv-issues">
      {list.map((x, i) => (
        <li key={i} className={x.sev === 'error' ? 'rv-bad' : 'rv-warn'}>
          <span aria-hidden>{x.sev === 'error' ? '⛔' : '⚠'}</span> <span className="sr-only">{x.sev === 'error' ? '고쳐야 함:' : '확인 필요:'}</span>
          {x.text}
        </li>
      ))}
    </ul>
  )
}

function TimelineRow({
  r, no, prev, d, di, open, onOpen, edit, last,
}: {
  r: Row
  no: number
  prev?: Row
  d: Draft
  di: number
  open: boolean
  onOpen: () => void
  edit: (d: Draft, what: string) => void
  last: boolean
}) {
  const it = r.item
  const bad = r.issues.some((x) => x.sev === 'error')
  const subKo = CATS.find((c) => c.id === it.cat)?.subs.find((s) => s.id === it.sub)?.ko
  const from = prev && prev.item.lat != null && prev.item.lng != null ? { lat: prev.item.lat, lng: prev.item.lng } : null
  const stays = STAYS.includes(r.stay) ? STAYS : [...STAYS, r.stay].sort((a, b) => a - b)
  return (
    <>
      {r.leg && (
        <li className="tl-leg" aria-label="이동">
          <span>
            {r.leg.real != null ? (
              <>
                {r.leg.mode} {r.leg.real}분{r.leg.km != null && r.leg.km >= 0.1 ? ` · ${r.leg.km}km` : ''} · 여유 포함 {r.leg.min}분 ·{' '}
              </>
            ) : (
              <>
                {r.leg.mode}
                {r.leg.km != null ? ` · 직선 ${r.leg.km < 10 ? r.leg.km.toFixed(1) : Math.round(r.leg.km)}km` : ' · 위치 미확인'} · 이동 여유 약 {r.leg.min}분{' '}
                <em className="tag-est">추정</em> ·{' '}
              </>
            )}
            <a href={directionsUrl(from, { lat: it.lat, lng: it.lng, name: it.name }, d.transport)} target="_blank" rel="noreferrer">
              길찾기
            </a>
          </span>
        </li>
      )}
      <li className={`tl-row${open ? ' is-open' : ''}${bad ? ' is-bad' : ''}`}>
        <span className="tl-mark">{no}</span>
        <div className="tl-main">
          <button className="tl-head" aria-expanded={open} onClick={onOpen}>
            <span className="tl-time">{fmtMin(r.start)}</span>
            <span className="tl-name">{it.name}</span>
            {it.cat && <span className="tl-tag">{subKo ?? catKo(it.cat)}</span>}
            <span aria-hidden className="rv-chev">
              {open ? '▴' : '▾'}
            </span>
          </button>
          <small>
            {r.fixed ? <b className="tag-fixed">시각 고정</b> : <em className="tag-est">예상</em>} · 예정 체류 {r.stay}분 · {fmtMin(r.end)}까지
            {it.fixed ? ' · 다시 추천해도 유지' : ''}
          </small>
          {it.memo && <small className="tl-memo">내 메모 · {it.memo}</small>}
          <IssueList list={r.issues} />
          {open && (
            <div className="tl-edit">
              <label>
                시각
                <input type="time" value={it.time ?? ''} onChange={(e) => edit(setTime(d, di, it.id, e.target.value), `${it.name} 시각 ${e.target.value || '지우기'}`)} />
              </label>
              {it.time && (
                <button className="btn btn-sm btn-paper2" onClick={() => edit(setTime(d, di, it.id, ''), `${it.name} 시각 지우기`)}>
                  예상 시각으로
                </button>
              )}
              <label>
                체류
                <select value={r.stay} onChange={(e) => edit(setStay(d, di, it.id, Number(e.target.value)), `${it.name} 체류 ${e.target.value}분`)}>
                  {stays.map((m) => (
                    <option key={m} value={m}>
                      {m}분
                    </option>
                  ))}
                </select>
              </label>
              <div className="pp-item-acts">
                <button aria-label={`${it.name} 위로`} disabled={no === 1} onClick={() => edit(moveInDay(d, di, it.id, -1), `${it.name} 위로`)}>
                  ↑
                </button>
                <button aria-label={`${it.name} 아래로`} disabled={last} onClick={() => edit(moveInDay(d, di, it.id, 1), `${it.name} 아래로`)}>
                  ↓
                </button>
                <button aria-pressed={!!it.fixed} onClick={() => edit(toggleFixed(d, di, it.id), `${it.name} ${it.fixed ? '고정 해제' : '고정'}`)}>
                  {it.fixed ? '고정 해제' : '고정'}
                </button>
                {d.days.length > 1 && (
                  <select
                    aria-label={`${it.name} 다른 날로 옮기기`}
                    value=""
                    onChange={(e) => {
                      const to = Number(e.target.value)
                      const next = moveToDay(d, di, it.id, to)
                      if (next === d) window.alert(`${to + 1}일차에 이미 같은 장소가 있어요.`)
                      else edit(next, `${it.name} ${to + 1}일차로 옮기기`)
                    }}
                  >
                    <option value="">다른 날로</option>
                    {d.days.map((x, j) =>
                      j === di ? null : (
                        <option key={x.id} value={j}>
                          {j + 1}일차 · {shortDate(x.date)}
                        </option>
                      ),
                    )}
                  </select>
                )}
                <button className="is-del" onClick={() => edit(removeItem(d, di, it.id), `${it.name} 빼기`)}>
                  빼기
                </button>
              </div>
            </div>
          )}
        </div>
      </li>
    </>
  )
}

