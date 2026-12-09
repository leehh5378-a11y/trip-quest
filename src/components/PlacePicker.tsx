import { useUndoList } from '../undoStore'
import { useMemo, useRef, useState } from 'react'
import { addItem, applyDayRefresh, moveInDay, moveToDay, previewDayRefresh, removeItem, toggleFixed, type DayPlanPreview } from '../draftOps'
import { blogSearchUrl, checkPlace, extReady, searchPlaces } from '../ext'
import { tripLength, type Draft, type DraftItem, type DraftStay, type Orphan } from '../library'
import { dropStay, freeNights, homeBand, nightCount, putStay, stayDist, stayFor } from '../recs/stay'
import { useBackLayer, useScrollLock } from '../nav'
import { CATS, catKo, type Cat } from '../recs/cats'
import { candToItem, closedOn, dayBudget, directionsUrl, fmtMin, fromExt, itemToCand, km, mergeCands, normName, oursFor, rank, type Cand, type Ranked } from '../recs/engine'
import { loadedExt, rememberExt, useExtCands } from '../recs/useCands'
import { regionById } from '../regions'
import { newId } from '../types'
import { shortDate } from '../util'
import CityArt from './CityArt'
import PickMap, { type MapPin } from './PickMap'

/**
 * 상세 일정 짜기(시안 F 오른쪽 + G). 조건을 저장한 초안의 날짜별로 장소를 담는다.
 * 고칠 때마다 초안에 바로 저장되고, 확정 여행은 '전체 일정 확인 → 내 일정으로 확정'에서만 만든다.
 */
type Sub = 'all' | 'near' | string
type Pos = { lat: number; lng: number }
const PAGE = 8
/** 연타 막기용 시각(누를 때만 부른다) */
const tapClock = () => Date.now()
const posOf = (x: { lat?: number | null; lng?: number | null } | undefined): Pos | null => (x && x.lat != null && x.lng != null ? { lat: x.lat, lng: x.lng } : null)

export default function PlacePicker({ d, put, onBack }: { d: Draft; put: (d: Draft) => void; onBack: () => void }) {
  const [cat, setCat] = useState<Cat>('see')
  const [sub, setSub] = useState<Sub>('all')
  const [nearId, setNearId] = useState('')
  const [shown, setShown] = useState(PAGE)
  const [order, setOrder] = useState<'rec' | 'home'>('rec')
  const [mode, setMode] = useState<'list' | 'map'>('list')
  const [sel, setSel] = useState('')
  const [sheet, setSheet] = useState<'' | 'list' | 'add' | 'stay'>('')
  const [undo, setUndo] = useUndoList<{ d: Draft; what: string }>(`draft.${d.id}`)
  const [q, setQ] = useState('')
  const [found, setFound] = useState<{ q: string; busy: boolean; items: Cand[]; msg: string } | null>(null)
  const askId = useRef(0)
  /** 연타 막기: 같은 카드를 0.7초 안에 다시 누르면 무시(담자마자 빠지지 않게) */
  const lastTap = useRef({ id: '', t: 0 })
  useBackLayer(true, onBack)

  const di = Math.min(d.activeDay, d.days.length - 1)
  const day = d.days[di]
  const city = regionById(d.regionId)
  const cityKo = city?.ko ?? d.regionName
  const ext = useExtCands(d.regionId, cityKo, cat, sub)
  const ours = useMemo(() => oursFor(d.regionId), [d.regionId])
  const all = useMemo(() => mergeCands(ours, ext.kind === 'ok' ? ext.items : []), [ours, ext])

  /** 고치기 + 되돌리기 기록 */
  const edit = (next: Draft, what: string) => {
    if (next === d) return
    setUndo((u) => [...u.slice(-19), { d, what }])
    put(next)
  }
  const back = () => {
    const last = undo[undo.length - 1]
    if (!last) return
    setUndo((u) => u.slice(0, -1))
    put({ ...last.d, activeDay: d.activeDay, phase: d.phase })
  }

  if (!day) return null
  const items = day.items.map(itemToCand)
  const budget = dayBudget(d, di, items)
  const placed = new Map<string, number[]>()
  d.days.forEach((x, i) => {
    if (i !== di) for (const it of x.items) placed.set(it.venueId, [...(placed.get(it.venueId) ?? []), i + 1])
  })
  const inCat = all.filter((c) => c.cat === cat)
  // 구글에 연결돼 있으면 세부 분류마다 따로 찾을 수 있으니 전부 보이고, 아니면 우리 자료에 있는 것만
  const subs = CATS.find((c) => c.id === cat)!.subs.filter((s) => ext.kind !== 'off' || inCat.some((c) => c.sub === s.id))

  // 이 날 숙소(그날 밤, 귀국일은 전날 밤)
  const st = stayFor(d, di)
  const home = st ? { lat: st.stay.lat, lng: st.stay.lng } : null

  // 담은 장소 주변: 기준 장소(위치 있는 것)를 고르고 직선 3km 안을 가까운 순으로. 담은 곳이 없으면 숙소 주변
  const withPos = day.items.filter((x) => posOf(x))
  const baseItem = withPos.find((x) => x.id === nearId) ?? withPos[withPos.length - 1]
  const base = posOf(baseItem) ?? (!day.items.length ? home : null)
  const nearMsg =
    sub !== 'near'
      ? ''
      : !day.items.length && !home
        ? '이 날 담은 장소가 없어요. 먼저 한 곳을 담거나 숙소를 정하면 그 주변을 보여 드려요.'
        : !base
          ? '담은 장소에 위치 정보가 없어서 주변을 찾을 수 없어요. 직접 추가한 곳은 위치 찾기를 하면 돼요.'
          : ''

  const list = sub === 'all' || sub === 'near' ? inCat : inCat.filter((c) => c.sub === sub)
  const ranked = rank(list, { prefs: d.prefs, top: d.topPref, date: day.date, budget, dayItems: items, placed, pinned: new Set(d.pinned.map((p) => p.venueId)), home: home ?? undefined })
  const inDay = new Set(day.items.map((x) => x.venueId))
  let view: Ranked[]
  if (sub === 'near') {
    view = base
      ? [...ranked.fits, ...ranked.more]
          .filter((r) => posOf(r.c) && km(posOf(r.c)!, base) <= 3)
          .sort((a, b) => km(posOf(a.c)!, base) - km(posOf(b.c)!, base))
      : []
  } else {
    // 이 날 담은 곳도 목록 맨 앞에 '✓ 담김'으로 남긴다(엔진 결과에서는 빠지므로 다시 붙임)
    const picked = list.filter((c) => inDay.has(c.id)).map((c): Ranked => ({ c, score: 0, reasons: [], checks: [], otherDays: [] }))
    view = [...picked, ...ranked.fits, ...ranked.more]
    // 숙소 가까운 순(선택): 위치를 모르는 곳은 맨 뒤
    if (order === 'home' && home) {
      const dist = (r: Ranked) => stayDist(home, r.c) ?? Infinity
      view = [...view].sort((a, b) => dist(a) - dist(b))
    }
  }

  const toggle = (c: Cand) => {
    const now = tapClock()
    if (lastTap.current.id === c.id && now - lastTap.current.t < 700) return
    lastTap.current = { id: c.id, t: now }
    const it = day.items.find((x) => x.venueId === c.id)
    if (it) edit(removeItem(d, di, it.id), `${c.name} 빼기`)
    else edit(addItem(d, di, candToItem(c, newId())), `${c.name} 담기`)
  }
  /** 이름·동네로 찾기: 우리 자료·불러온 구글 후보에서 먼저, 연결돼 있으면 구글에서도(최대 10곳) */
  const runSearch = async () => {
    const word = q.trim()
    if (!word) return
    const id = ++askId.current
    const n = normName(word)
    const pool = mergeCands(ours, loadedExt(d.regionId))
    const local = pool.filter((c) => [c.name, c.ja ?? '', c.areaKo, ...c.tags].some((t) => t && normName(t).includes(n)))
    const can = extReady() && navigator.onLine
    setFound({ q: word, busy: can, items: local, msg: '' })
    if (!can) {
      if (!local.length) setFound({ q: word, busy: false, items: [], msg: extReady() ? '오프라인이라 우리 자료에서만 찾았어요.' : '우리 자료에 없어요. 구글 시트에 연결하면 구글에서도 찾아요. [직접 추가]로 넣을 수도 있어요.' })
      return
    }
    try {
      const raw = await searchPlaces(`${cityKo} ${word}`)
      const ext = raw.map((x) => fromExt(x, d.regionId)).filter((x): x is Cand => !!x)
      rememberExt(d.regionId, word, ext)
      if (id !== askId.current) return
      const items = mergeCands(local, ext)
      setFound({ q: word, busy: false, items, msg: items.length ? '' : '찾지 못했어요. 철자를 바꾸거나 [직접 추가]로 넣어 주세요.' })
    } catch (e) {
      if (id !== askId.current) return
      setFound({ q: word, busy: false, items: local, msg: `구글 검색을 못 했어요 — ${(e as Error).message}` })
    }
  }
  const foundView: Ranked[] = (found?.items ?? []).map((c) => {
    const closed = c.google ? closedOn(c.google.hours, day.date) : null
    const cp = posOf(c)
    return {
      c,
      score: 0,
      reasons: [],
      checks: closed ? ['이 날 휴무예요(구글 영업시간)'] : [],
      otherDays: placed.get(c.id) ?? [],
      dist: base && cp ? km(cp, base) : undefined,
    }
  })
  const len = tripLength(d)
  const date = new Date(day.date + 'T12:00:00')
  const reorphans = (d.orphans ?? []).filter((o) => o.why === 'dates')
  const from = base ?? posOf(withPos[withPos.length - 1])

  // 지도 보기: 숙소 · 이 날 담은 곳(번호) · 지금 목록의 후보
  const HOME = '__home'
  // 핀을 누르면 아래 카드가 화면에 보이게(하단 버튼에 가리지 않게)
  const pickPin = (id: string) => {
    setSel(id)
    setTimeout(() => document.querySelector('[data-pin-card]')?.scrollIntoView({ block: 'end', behavior: 'smooth' }), 60)
  }
  const pins: MapPin[] = []
  if (st) pins.push({ id: HOME, lat: st.stay.lat, lng: st.stay.lng, kind: 'home', title: st.stay.name })
  day.items.forEach((it, i) => {
    if (it.lat != null && it.lng != null) pins.push({ id: it.venueId, lat: it.lat, lng: it.lng, kind: 'picked', n: i + 1, title: it.name, cat: it.cat })
  })
  for (const x of view) {
    const pp = posOf(x.c)
    if (pp && !inDay.has(x.c.id)) pins.push({ id: x.c.id, ...pp, kind: 'cand', title: x.c.name, cat: x.c.cat, dim: !!x.blocked })
  }
  const selHit = sel && sel !== HOME ? view.find((x) => x.c.id === sel) : undefined
  const selCand = sel && sel !== HOME && !selHit ? mergeCands(ours, loadedExt(d.regionId)).find((x) => x.id === sel) : undefined
  const selRanked: Ranked | null = selHit ?? (selCand ? { c: selCand, score: 0, reasons: [], checks: [], otherDays: placed.get(selCand.id) ?? [] } : null)
  const selItem = sel && !selRanked && sel !== HOME ? day.items.find((x) => x.venueId === sel) : undefined

  return (
    <main className="screen pp">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="조건 확인으로">
          ←
        </button>
        <b className="topbar-title">상세 일정 짜기</b>
        <span className="save-badge">✓ 초안 저장됨</span>
      </header>

      <div className="pp-hero">
        <CityArt regionId={d.regionId} variant="card" className="pp-hero-art" />
        <b>
          {cityKo}
          {len ? ` · ${len.nights ? `${len.nights}박 ${len.days}일` : '당일'}` : ''}
        </b>
      </div>

      <nav className="pp-days" aria-label="일차">
        {d.days.map((x, i) => (
          <button key={x.id} className={i === di ? 'is-on' : ''} aria-current={i === di} onClick={() => (put({ ...d, activeDay: i }), setShown(PAGE))}>
            {i + 1}일차
            {x.items.length > 0 && <em aria-label={`${x.items.length}곳`}>{x.items.length}</em>}
          </button>
        ))}
      </nav>

      <section className="d2-body">
        <h2 className="pp-dayline">
          <span>
            {di + 1}일차 · {date.getMonth() + 1}월 {date.getDate()}일
          </span>
        </h2>
        <p className="pp-budget">
          {fmtMin(budget.start)}~{fmtMin(budget.end)} <em className="tag-est">추정</em> · 담은 곳 {budget.count}/{budget.maxVisits}
          {budget.note && <small>{budget.note}</small>}
        </p>
        {nightCount(d) > 0 && (
          <div className="pp-stay">
            <span aria-hidden>🏨</span>
            {st ? (
              <span className="pp-stay-text">
                <small>{st.tonight ? '오늘 밤 숙소' : '어젯밤 숙소(체크아웃)'}</small>
                <b>{st.stay.name}</b>
              </span>
            ) : (
              <span className="pp-stay-text">
                <small>숙소 미정</small>
                <b>정하면 거리가 보여요</b>
              </span>
            )}
            <button className="btn btn-sm btn-line" onClick={() => setSheet('stay')}>
              {st ? '바꾸기' : '숙소 정하기'}
            </button>
          </div>
        )}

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
                  onClick={() => {
                    const it: DraftItem & Partial<Orphan> = { ...o }
                    delete it.from
                    delete it.why
                    delete it.regionId
                    edit({ ...addItem(d, di, it), orphans: (d.orphans ?? []).filter((x) => x.id !== o.id) }, `${o.name} 다시 넣기`)
                  }}
                >
                  이 날에 넣기
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="pp-ask">
          <h3>어디를 담을까요?</h3>
          <button className="link-btn pp-add" onClick={() => setSheet('add')}>
            ＋ 직접 추가
          </button>
        </div>

        <form
          className="pp-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            void runSearch()
          }}
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="가고 싶은 곳 찾기 (예: 코우리섬, 이치란)" aria-label="장소 이름이나 동네로 찾기" enterKeyHint="search" data-kb-top />
          <button className="btn btn-sm btn-ink" disabled={!q.trim()}>
            찾기
          </button>
        </form>

        {found ? (
          <section className="pp-found" aria-live="polite">
            <div className="pp-found-head">
              <b>
                ‘{found.q}’ 찾은 곳 {found.items.length}곳{found.busy ? ' · 구글에서 더 찾는 중…' : ''}
              </b>
              <button className="link-btn" onClick={() => (setFound(null), setQ(''))}>
                ✕ 닫고 추천 보기
              </button>
            </div>
            {found.msg && <p className="note">{found.msg}</p>}
            <div className="pp-list">
              {foundView.map((r) => (
                <PlaceCard key={r.c.id} r={r} on={inDay.has(r.c.id)} onToggle={() => toggle(r.c)} region={cityKo} from={from} home={home} transport={d.transport} />
              ))}
            </div>
            {found.items.some((c) => c.google) && <p className="attrib">Google 지도 장소 정보</p>}
          </section>
        ) : (
        <>
        <div className="pp-seg" role="tablist" aria-label="분류">
          {CATS.map((c) => (
            <button key={c.id} role="tab" aria-selected={cat === c.id} className={cat === c.id ? 'is-on' : ''} onClick={() => (setCat(c.id), setSub('all'), setShown(PAGE))}>
              {c.ko}
            </button>
          ))}
        </div>
        <div className="pp-chips" role="group" aria-label="세부 분류">
          {[{ id: 'all', ko: '전체' }, ...subs, { id: 'near', ko: '담은 장소 주변' }].map((s) => (
            <button key={s.id} className={sub === s.id ? 'is-on' : ''} aria-pressed={sub === s.id} onClick={() => (setSub(s.id), setShown(PAGE))}>
              {s.ko}
            </button>
          ))}
        </div>
        {sub === 'near' && withPos.length > 1 && (
          <label className="pp-near">
            기준 장소
            <select value={baseItem?.id ?? ''} onChange={(e) => setNearId(e.target.value)}>
              {withPos.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
        )}
        {sub === 'near' && base && withPos.length === 1 && <p className="hint-sm">기준: {baseItem!.name} 주변 직선 3km</p>}
        {sub === 'near' && base && withPos.length === 0 && st && <p className="hint-sm">기준: 숙소({st.stay.name}) 주변 직선 3km</p>}
        {nearMsg && <p className="note">{nearMsg}</p>}

        <p className="hint-sm ext-status" aria-live="polite">
          {ext.kind === 'loading' && '구글 장소·블로그 정보를 불러오는 중… 우리 추천은 먼저 보여요.'}
          {ext.kind === 'off' && ext.msg}
          {ext.kind === 'error' && `구글 정보를 불러오지 못했어요 — ${ext.msg} 우리 추천과 직접 추가는 그대로 쓸 수 있어요.`}
          {ext.kind === 'ok' && ext.busy && '구글에서 이 분류를 더 찾는 중…'}
          {ext.kind === 'ok' && !ext.busy && ext.err && `구글에서 더 찾지 못했어요 — ${ext.err}`}
          {ext.kind === 'ok' && !ext.busy && !ext.err && ext.mock && '지금 보이는 구글·블로그 숫자는 개발용 예시예요.'}
        </p>

        <div className="pp-viewbar">
          {extReady() && (
            <div className="pp-mode" role="group" aria-label="보기">
              <button className={mode === 'list' ? 'is-on' : ''} aria-pressed={mode === 'list'} onClick={() => setMode('list')}>
                목록
              </button>
              <button className={mode === 'map' ? 'is-on' : ''} aria-pressed={mode === 'map'} onClick={() => setMode('map')}>
                지도
              </button>
            </div>
          )}
          {home && sub !== 'near' && mode === 'list' && (
            <div className="pp-order" role="group" aria-label="정렬">
              <button className={order === 'rec' ? 'is-on' : ''} aria-pressed={order === 'rec'} onClick={() => (setOrder('rec'), setShown(PAGE))}>
                추천순
              </button>
              <button className={order === 'home' ? 'is-on' : ''} aria-pressed={order === 'home'} onClick={() => (setOrder('home'), setShown(PAGE))}>
                숙소 가까운 순
              </button>
            </div>
          )}
        </div>
        {!nearMsg && view.length === 0 && (
          <p className="note">{sub === 'near' ? '주변 3km 안에 이 분류 후보가 없어요.' : '이 분류는 아직 후보가 없어요. 직접 추가로 넣을 수 있어요.'}</p>
        )}
        {mode === 'map' ? (
          <section className="pp-mapview">
            <PickMap pins={pins} selected={sel} onPick={pickPin} fitKey={`${di}|${cat}|${sub}|${pins.length}`} />
            <p className="map-cap">
              🏨 숙소 · ①② 이 날 담은 곳 · 아이콘은 지금 분류 후보 {pins.filter((x) => x.kind === 'cand').length}곳
              {view.some((x) => !inDay.has(x.c.id) && !posOf(x.c)) && ' · 위치 모르는 곳은 목록에만'}
            </p>
            <div data-pin-card className="pp-pin-card">
            {selRanked ? (
              <PlaceCard r={selRanked} on={inDay.has(selRanked.c.id)} onToggle={() => toggle(selRanked.c)} region={cityKo} from={from} home={home} transport={d.transport} />
            ) : sel === HOME && st ? (
              <div className="pp-stay">
                <span aria-hidden>🏨</span>
                <span className="pp-stay-text">
                  <small>{st.tonight ? '오늘 밤 숙소' : '어젯밤 숙소(체크아웃)'}</small>
                  <b>{st.stay.name}</b>
                </span>
                <button className="btn btn-sm btn-line" onClick={() => setSheet('stay')}>
                  바꾸기
                </button>
              </div>
            ) : selItem ? (
              <p className="note">
                {day.items.indexOf(selItem) + 1}. {selItem.name} — 이 날 담은 곳이에요. 빼거나 순서를 바꾸려면 아래 [담은 장소 보기]에서 해요.
              </p>
            ) : (
              <p className="hint-sm pp-map-hint">핀을 누르면 그 장소 정보가 아래에 떠요. 분류·세부 분류를 바꾸면 핀도 바뀌어요.</p>
            )}
            </div>
          </section>
        ) : (
        <>
        <div className="pp-list">
          {view.slice(0, shown).map((r) => (
            <PlaceCard key={r.c.id} r={r} on={inDay.has(r.c.id)} onToggle={() => toggle(r.c)} region={cityKo} from={from} home={home} transport={d.transport} />
          ))}
        </div>
        </>
        )}
        {mode === 'list' && view.length > shown && (
          <button className="btn btn-line btn-wide" onClick={() => setShown(shown + PAGE)}>
            후보 더 보기 ({view.length - shown})
          </button>
        )}
        {(mode === 'map' || view.length <= shown) && sub !== 'near' && ext.kind === 'ok' && (ext.more || ext.busy) && (
          <button className="btn btn-line btn-wide" disabled={ext.busy} onClick={() => (ext.loadMore(), setShown(Math.max(shown, view.length) + PAGE))}>
            {ext.busy ? '구글에서 찾는 중…' : '구글에서 더 찾기'}
          </button>
        )}
        {ext.kind === 'ok' && ext.items.length > 0 && <p className="attrib">Google 지도 장소 정보{ext.naver ? ' · 블로그 수: 네이버 검색' : ''}</p>}
        </>
        )}
      </section>

      <div className="d2-bottom">
        <button className="btn btn-coral btn-big pp-open" onClick={() => setSheet('list')}>
          {di + 1}일차에 담은 장소 {day.items.length}곳 보기 <span aria-hidden>›</span>
        </button>
      </div>

      {sheet === 'list' && (
        <DayListSheet
          d={d}
          di={di}
          cands={mergeCands(ours, loadedExt(d.regionId))}
          edit={edit}
          undoWhat={undo[undo.length - 1]?.what}
          onUndo={back}
          onReview={() => (setSheet(''), put({ ...d, phase: 'review' }))}
          onClose={() => setSheet('')}
        />
      )}
      {sheet === 'stay' && (
        <StaySheet
          d={d}
          di={di}
          cityKo={cityKo}
          current={st?.stay}
          onSave={(x) => (edit(putStay(d, x), `숙소 ${x.name}`), setSheet(''))}
          onDrop={(id) => (edit(dropStay(d, id), '숙소 빼기'), setSheet(''))}
          onClose={() => setSheet('')}
        />
      )}
      {sheet === 'add' && <AddSheet di={di} cat={cat} cityKo={cityKo} onAdd={(it) => (edit(addItem(d, di, it), `${it.name} 직접 추가`), setSheet(''))} onClose={() => setSheet('')} />}
    </main>
  )
}

/* ───────── 카드(시안 G) ───────── */
function PlaceCard({ r, on, onToggle, region, from, home, transport }: { r: Ranked; on: boolean; onToggle: () => void; region: string; from: Pos | null; home: Pos | null; transport: Draft['transport'] }) {
  const { c } = r
  const hd = home ? stayDist(home, c) : null
  const band = hd != null ? homeBand(hd, transport) : null
  const g = c.google
  const subKo = CATS.find((x) => x.id === c.cat)?.subs.find((s) => s.id === c.sub)?.ko
  return (
    <article className={`pp-card${on ? ' is-on' : ''}${r.blocked && !on ? ' is-dim' : ''}`}>
      <CatArt cat={c.cat} sub={c.sub} />
      <div className="pp-card-text">
        <b>{c.name}</b>
        <small>{[c.areaKo, subKo ?? catKo(c.cat)].filter(Boolean).join(' · ')}</small>
        {r.reasons[0] && <p className="pp-why">{r.reasons.slice(0, 2).join(' · ')}</p>}
        <p className="pp-src">
          {c.ours && <span className="src src-ours">우리 추천</span>}
          {g && (
            <a className="src src-g" href={g.mapsUri} target="_blank" rel="noreferrer">
              구글{g.rating ? ` ★${g.rating.toFixed(1)}` : ''}
              {g.reviews ? ` (${g.reviews.toLocaleString()})` : ''}
              {g.mock ? ' · 예시' : ''}
            </a>
          )}
          {c.blog != null && (
            <a className="src src-n" href={blogSearchUrl(`${c.name} ${region}`)} target="_blank" rel="noreferrer">
              블로그 {c.blog.toLocaleString()}건
            </a>
          )}
        </p>
        {(band || r.dist != null) && (
          <p className="pp-move">
            {band && (
              <span className={`pp-home is-${band.min <= 35 ? 'near' : band.min <= 70 ? 'mid' : 'far'}`}>
                숙소에서 {band.label}
                <small>
                  {' '}
                  ({band.mode === '걷기' ? '' : `${band.mode} 대략 · `}직선 {fmtKm(band.km)})
                </small>
              </span>
            )}
            {r.dist != null && <span>담은 곳에서 직선 {fmtKm(r.dist)}</span>}
            <a href={directionsUrl(from ?? home, c, transport)} target="_blank" rel="noreferrer">
              길찾기
            </a>
          </p>
        )}
        {r.otherDays.length > 0 && <p className="pp-flag">{r.otherDays.join('·')}일차에 담았어요 · 다시 담으면 재방문</p>}
        {r.blocked && !on && <p className="pp-flag is-warn">{r.blocked}</p>}
        {!r.blocked && r.checks[0] && <p className="pp-flag">{r.checks[0]}</p>}
      </div>
      <button className={`pp-pick${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={`${c.name} ${on ? '빼기' : '담기'}`} onClick={onToggle}>
        {on ? '✓ 담김' : '＋ 담기'}
      </button>
    </article>
  )
}

const fmtKm = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)}km`

/** 사진이 없을 때 기본 그림: 분류별 선 그림 */
function CatArt({ cat, sub }: { cat: Cat; sub?: string }) {
  const icon =
    cat === 'food' ? (
      <path d="M14 34h36M18 34c0 9 6 14 14 14s14-5 14-14M26 26c0-4 3-4 3-8M34 26c0-4 3-4 3-8M46 12 30 30" />
    ) : cat === 'cafe' ? (
      <path d="M16 26h26v10a10 10 0 0 1-10 10h-6a10 10 0 0 1-10-10ZM42 30h4a5 5 0 0 1 0 10h-4M22 20c0-3 3-3 3-6M30 20c0-3 3-3 3-6" />
    ) : cat === 'shop' ? (
      <path d="M16 24h32l-3 24H19ZM24 24v-4a8 8 0 0 1 16 0v4" />
    ) : sub === 'nature' || sub === 'aquarium' ? (
      <path d="M8 40q6-5 12 0t12 0 12 0 12 0M8 48q6-5 12 0t12 0 12 0 12 0M42 22a6 6 0 1 0 0-.1" />
    ) : (
      <path d="M10 20q22-6 44 0M14 26h36M20 26v24M44 26v24M16 50h32M22 34h20" />
    )
  return (
    <div className={`pp-art pp-art-${cat}`} aria-hidden>
      <svg viewBox="0 0 64 64">{icon}</svg>
    </div>
  )
}

/* ───────── 담은 장소 목록(순서·옮기기·빼기·고정·되돌리기·이 날만 다시 추천) ───────── */
function DayListSheet({
  d, di, cands, edit, undoWhat, onUndo, onReview, onClose,
}: {
  d: Draft
  di: number
  cands: Cand[]
  edit: (d: Draft, what: string) => void
  undoWhat?: string
  onUndo: () => void
  onReview: () => void
  onClose: () => void
}) {
  useBackLayer(true, onClose)
  useScrollLock(true)
  const [preview, setPreview] = useState<DayPlanPreview | null>(null)
  const day = d.days[di]
  const total = d.days.reduce((n, x) => n + x.items.length, 0)
  return (
    <div className="overlay sheet-wrap" onClick={onClose}>
      <div className="sheet pp-sheet" role="dialog" aria-modal="true" aria-label={`${di + 1}일차에 담은 장소`} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <button type="button" className="btn btn-sm btn-paper2" onClick={onClose}>
            닫기
          </button>
          <b>
            {di + 1}일차 · {day.items.length}곳
          </b>
          <button type="button" className="btn btn-sm btn-paper2" disabled={!undoWhat} onClick={onUndo}>
            되돌리기
          </button>
        </header>
        <div className="sheet-body">
          {undoWhat && <p className="hint-sm">되돌리면 취소돼요: {undoWhat}</p>}
          {day.items.length === 0 && <p className="note">아직 담은 장소가 없어요. 비워 두면 자유 일정이 돼요.</p>}
          <ol className="pp-items">
            {day.items.map((it, i) => (
              <li key={it.id} className={it.fixed ? 'is-fixed' : ''}>
                <span className="pp-no">{i + 1}</span>
                <div className="pp-item-text">
                  <b>{it.name}</b>
                  <small>{[it.cat ? catKo(it.cat) : '', it.time ? `${it.time} 시각 정함` : '', it.src === 'manual' ? '직접 추가' : '', it.fixed ? '고정' : ''].filter(Boolean).join(' · ')}</small>
                  <div className="pp-item-acts">
                    <button aria-label={`${it.name} 위로`} disabled={i === 0} onClick={() => edit(moveInDay(d, di, it.id, -1), `${it.name} 위로`)}>
                      ↑
                    </button>
                    <button aria-label={`${it.name} 아래로`} disabled={i === day.items.length - 1} onClick={() => edit(moveInDay(d, di, it.id, 1), `${it.name} 아래로`)}>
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
              </li>
            ))}
          </ol>

          {preview ? (
            <div className="pp-preview" role="region" aria-label="다시 추천 미리보기">
              <b>{di + 1}일차만 이렇게 바뀌어요</b>
              <p>
                <em>그대로</em> {preview.kept.map((x) => x.name).join(', ') || '없음'}
              </p>
              <p>
                <em>빠짐</em> {preview.removed.map((x) => x.name).join(', ') || '없음'}
              </p>
              <p>
                <em>새로 담김</em> {preview.added.map((x) => x.name).join(', ') || '없음(남은 시간에 맞는 후보가 없어요)'}
              </p>
              <p className="hint-sm">다른 날짜와 고정·시각 정한 장소는 바뀌지 않아요.</p>
              <div className="row-2btn">
                <button className="btn btn-sm btn-paper2" onClick={() => setPreview(null)}>
                  취소
                </button>
                <button className="btn btn-sm btn-coral" onClick={() => (edit(applyDayRefresh(d, di, preview), `${di + 1}일차 다시 추천`), setPreview(null))}>
                  적용하기
                </button>
              </div>
            </div>
          ) : (
            <button className="btn btn-line btn-wide" onClick={() => setPreview(previewDayRefresh(d, di, cands, newId))}>
              {di + 1}일차만 다시 추천
            </button>
          )}

          <button className="btn btn-coral btn-big btn-wide" disabled={total === 0} onClick={onReview}>
            전체 일정 확인
          </button>
          {total === 0 && <p className="hint-sm">한 곳 이상 담으면 전체 일정을 확인할 수 있어요.</p>}
        </div>
      </div>
    </div>
  )
}

/* ───────── 직접 추가 ───────── */
function AddSheet({ di, cat, cityKo, onAdd, onClose }: { di: number; cat: Cat; cityKo: string; onAdd: (it: DraftItem) => void; onClose: () => void }) {
  useBackLayer(true, onClose)
  useScrollLock(true)
  const [f, setF] = useState({ name: '', cat, time: '', memo: '', address: '', mapUrl: '' })
  const [pos, setPos] = useState<Pos | null>(null)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }))
  const find = async () => {
    if (!f.name.trim() || busy) return
    setBusy(true)
    setMsg('')
    try {
      const p = await checkPlace(`${cityKo} ${f.name.trim()}`)
      if (p && p.lat != null && p.lng != null) {
        setPos({ lat: p.lat, lng: p.lng })
        setF((x) => ({ ...x, address: x.address || p.address, mapUrl: x.mapUrl || p.mapsUri }))
        setMsg(`찾았어요: ${p.name}${p.mock ? ' (개발용 예시)' : ''}`)
      } else setMsg('구글에서 찾지 못했어요. 주소나 지도 링크를 직접 넣어도 돼요.')
    } catch (e) {
      setMsg((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const ok = f.name.trim().length > 0 && (!f.mapUrl || /^https?:\/\//.test(f.mapUrl))
  return (
    <div className="overlay sheet-wrap" onClick={onClose}>
      <div className="sheet pp-sheet" role="dialog" aria-modal="true" aria-label="직접 추가" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <button type="button" className="btn btn-sm btn-paper2" onClick={onClose}>
            닫기
          </button>
          <b>{di + 1}일차에 직접 추가</b>
          <span />
        </header>
        <div className="sheet-body pp-form">
          <label>
            장소 이름 <em>필수</em>
            <input value={f.name} onChange={(e) => (set('name', e.target.value), setPos(null))} placeholder="예: 오리온 맥주 공장" />
          </label>
          <div className="pp-seg is-sm" role="radiogroup" aria-label="분류">
            {CATS.map((c) => (
              <button key={c.id} role="radio" aria-checked={f.cat === c.id} className={f.cat === c.id ? 'is-on' : ''} onClick={() => set('cat', c.id)}>
                {c.ko}
              </button>
            ))}
          </div>
          <label>
            시각(선택, 예약 등)
            <input type="time" value={f.time} onChange={(e) => set('time', e.target.value)} />
          </label>
          <label>
            메모(선택)
            <input value={f.memo} onChange={(e) => set('memo', e.target.value)} />
          </label>
          <label>
            주소(선택)
            <input value={f.address} onChange={(e) => set('address', e.target.value)} />
          </label>
          <label>
            지도 링크(선택)
            <input value={f.mapUrl} inputMode="url" onChange={(e) => set('mapUrl', e.target.value)} placeholder="https://maps.google.com/…" />
          </label>
          <div className="pp-find">
            {extReady() ? (
              <button className="btn btn-sm btn-line" disabled={!f.name.trim() || busy} onClick={find}>
                {busy ? '찾는 중…' : '위치 찾기(구글)'}
              </button>
            ) : (
              <a className="btn btn-sm btn-line" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${cityKo} ${f.name}`)}`} target="_blank" rel="noreferrer">
                구글 지도에서 찾기
              </a>
            )}
            {msg && <span className="hint-sm">{msg}</span>}
          </div>
          {f.time && <p className="hint-sm">시각을 정한 장소는 다시 추천해도 남아요.</p>}
          {f.mapUrl && !/^https?:\/\//.test(f.mapUrl) && <p className="note warn">지도 링크는 https:// 로 시작해야 해요.</p>}
          <button
            className="btn btn-coral btn-big btn-wide"
            disabled={!ok}
            onClick={() =>
              onAdd({
                id: newId(),
                venueId: 'm:' + newId(),
                name: f.name.trim(),
                cat: f.cat,
                src: 'manual',
                stayMin: 60,
                time: f.time || undefined,
                memo: f.memo.trim() || undefined,
                address: f.address.trim() || undefined,
                mapUrl: f.mapUrl.trim() || undefined,
                lat: pos?.lat,
                lng: pos?.lng,
              })
            }
          >
            {di + 1}일차에 추가
          </button>
        </div>
      </div>
    </div>
  )
}

/* ───────── 숙소 정하기 ───────── */
function StaySheet({
  d,
  di,
  cityKo,
  current,
  onSave,
  onDrop,
  onClose,
}: {
  d: Draft
  di: number
  cityKo: string
  current?: DraftStay
  onSave: (s: DraftStay) => void
  onDrop: (id: string) => void
  onClose: () => void
}) {
  useBackLayer(true, onClose)
  useScrollLock(true)
  const n = nightCount(d)
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [hits, setHits] = useState<DraftStay[]>([])
  const [pick, setPick] = useState<DraftStay | null>(current ?? null)
  // 처음 고를 때: 아직 숙소 없는 밤 전부(없으면 이 날 밤)
  const defNights = () => {
    const free = freeNights(d)
    return free.length ? free : [Math.min(di, n - 1)]
  }
  const [nights, setNights] = useState<number[]>(current?.nights ?? defNights())
  const find = async () => {
    const word = q.trim()
    if (!word || busy) return
    setBusy(true)
    setMsg('')
    try {
      const raw = await searchPlaces(`${cityKo} ${word}`)
      const list = raw
        .filter((x) => x.lat != null && x.lng != null)
        .map((x): DraftStay => ({ id: 'st-' + x.id, name: x.name, venueId: 'g:' + x.id, lat: x.lat!, lng: x.lng!, address: x.address, mapUrl: x.mapsUri, nights: [] }))
      setHits(list)
      if (!list.length) setMsg('찾지 못했어요. 호텔 이름을 조금 다르게(영문·일본어) 적어 보세요.')
    } catch (e) {
      setMsg(`구글 검색을 못 했어요 — ${(e as Error).message}`)
    } finally {
      setBusy(false)
    }
  }
  const nightLabel = (i: number) => {
    const day = d.days[i]
    const dt = day ? new Date(day.date + 'T12:00:00') : null
    return `${i + 1}일차 밤${dt ? ` (${dt.getMonth() + 1}/${dt.getDate()})` : ''}`
  }
  const owner = (i: number) => d.stays?.find((s) => s.nights.includes(i) && s.id !== pick?.id)
  return (
    <div className="overlay sheet-wrap" onClick={onClose}>
      <div className="sheet pp-sheet" role="dialog" aria-modal="true" aria-label="숙소 정하기" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <button type="button" className="btn btn-sm btn-paper2" onClick={onClose}>
            닫기
          </button>
          <b>숙소 정하기</b>
          <span />
        </header>
        <div className="sheet-body pp-form">
          {!extReady() ? (
            <p className="note">숙소 위치를 찾으려면 공유 링크(#k=…)로 연 앱이어야 해요.</p>
          ) : (
            <form
              className="pp-search"
              role="search"
              onSubmit={(e) => {
                e.preventDefault()
                void find()
              }}
            >
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="호텔 이름 (예: 힐튼 오키나와 차탄)" aria-label="숙소 이름으로 찾기" enterKeyHint="search" data-kb-top />
              <button className="btn btn-sm btn-ink" disabled={!q.trim() || busy}>
                {busy ? '찾는 중…' : '찾기'}
              </button>
            </form>
          )}
          {msg && <p className="note">{msg}</p>}
          {hits.length > 0 && (
            <div className="pp-stay-hits" role="radiogroup" aria-label="찾은 숙소">
              {hits.map((h) => (
                <button key={h.id} role="radio" aria-checked={pick?.venueId === h.venueId} className={pick?.venueId === h.venueId ? 'is-on' : ''} onClick={() => setPick({ ...h, id: current?.venueId === h.venueId ? current.id : h.id })}>
                  <b>{h.name}</b>
                  {h.address && <small>{h.address}</small>}
                </button>
              ))}
            </div>
          )}
          {pick && (
            <>
              <p className="pp-stay-pick">
                🏨 <b>{pick.name}</b>
              </p>
              <fieldset className="pp-nights">
                <legend>묵는 밤</legend>
                {Array.from({ length: n }, (_, i) => (
                  <label key={i}>
                    <input type="checkbox" checked={nights.includes(i)} onChange={(e) => setNights((x) => (e.target.checked ? [...x, i] : x.filter((y) => y !== i)))} />
                    {nightLabel(i)}
                    {owner(i) && <small> · 지금 {owner(i)!.name}</small>}
                  </label>
                ))}
              </fieldset>
              <p className="hint-sm">거리는 직선으로 대략 잡아요. 섬·다리·고속도로 때문에 실제와 다를 수 있어서 '30분권'처럼 구간으로 보여 드려요.</p>
              <button className="btn btn-coral btn-big btn-wide" disabled={!nights.length} onClick={() => onSave({ ...pick, nights })}>
                이 숙소로 정하기
              </button>
            </>
          )}
          {current && (
            <button className="btn btn-line btn-wide" onClick={() => onDrop(current.id)}>
              {current.name} 빼기
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
