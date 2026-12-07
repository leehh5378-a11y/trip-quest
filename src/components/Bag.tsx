import { useEffect, useMemo, useState } from 'react'
import { money, people, rateOf, settle, templateItems, toKRW, won } from '../bag'
import { useBackLayer } from '../nav'
import { NO_DAY, dayIdAt } from '../normalize'
import { compressImage, rememberPhoto, usePhoto } from '../photos'
import type { TripStore } from '../store'
import { EXP_CATS, newId, VOUCHER_KINDS, type CheckItem, type Currency, type ExpCat, type Expense, type Trip, type Voucher, type VoucherKind } from '../types'
import { shortDate, toDateStr } from '../util'
import SaveBadge from './SaveBadge'

export type BagTab = 'money' | 'check' | 'voucher'

/** 🎒 여행 가방: 경비 · 준비물 · 예약 바우처 */
export default function Bag({ store, trip, tab, onTab: setTab }: { store: TripStore; trip: Trip; tab: BagTab; onTab: (t: BagTab) => void }) {
  return (
    <main className="bag screen">
      <header className="topbar">
        <div className="topbar-title">
          <b>여행 가방</b>
        </div>
        <button className="btn btn-sm btn-paper2" onClick={store.undo} disabled={!store.canUndo}>
          ↶
        </button>
        <SaveBadge store={store} />
      </header>
      <nav className="seg" role="tablist">
        {(
          [
            ['money', '경비'],
            ['check', '준비물'],
            ['voucher', '바우처'],
          ] as const
        ).map(([id, ko]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-on' : ''} onClick={() => setTab(id)}>
            {ko}
          </button>
        ))}
      </nav>
      {tab === 'money' && <Money store={store} trip={trip} />}
      {tab === 'check' && <Checklist store={store} trip={trip} />}
      {tab === 'voucher' && <Vouchers store={store} trip={trip} />}
    </main>
  )
}

const dayLabel = (t: Trip, d: number) =>
  d < 0 ? '여행 전' : d === NO_DAY ? '날짜 없음 (지운 날의 지출)' : `${d + 1}일차 ${shortDate(t.days[d]?.date ?? '')}`

// ───────────────────────── 경비 ─────────────────────────
function Money({ store, trip }: { store: TripStore; trip: Trip }) {
  const list = useMemo(() => trip.expenses ?? [], [trip.expenses])
  const rate = rateOf(trip)
  const ps = people(trip)
  const total = list.reduce((a, e) => a + toKRW(e, rate), 0)
  const byCat = EXP_CATS.map((c) => ({ ...c, v: list.filter((e) => e.cat === c.id).reduce((a, e) => a + toKRW(e, rate), 0) })).filter((c) => c.v > 0)
  const days = [-1, ...trip.days.map((_, i) => i), NO_DAY].filter((d) => list.some((e) => e.day === d))
  const { balances, moves } = settle(trip)
  const [edit, setEdit] = useState<Expense | null>(null)
  useBackLayer(!!edit, () => setEdit(null))

  const today = toDateStr(new Date())
  const ti = trip.days.findIndex((d) => d.date === today)
  const defaultDay = ti >= 0 ? ti : trip.days[0] && today < trip.days[0].date ? -1 : 0
  const blank = (): Expense => ({ id: newId(), day: defaultDay, dayId: dayIdAt(trip, defaultDay), title: '', amount: 0, cur: 'JPY', cat: 'food', payer: ps.length > 1 ? '' : ps[0], split: [], memo: '' })

  const save = (e: Expense) => {
    store.update((t) => {
      const cur = t.expenses ?? []
      return { ...t, expenses: cur.some((x) => x.id === e.id) ? cur.map((x) => (x.id === e.id ? e : x)) : [...cur, e] }
    })
    setEdit(null)
  }
  const remove = (id: string) => {
    store.update((t) => ({ ...t, expenses: (t.expenses ?? []).filter((x) => x.id !== id) }))
    setEdit(null)
  }
  const setNum = (k: 'rate' | 'budget', v: string) => {
    const n = Number(v.replace(/[^\d.]/g, ''))
    const val = Number.isFinite(n) && n > 0 ? n : 0
    if ((trip[k] ?? 0) === val) return
    store.update((t) => ({ ...t, [k]: val }), { undoable: false })
  }

  return (
    <>
      <section className="card panel">
        <div className="money-total">
          <small>총 지출</small>
          <b className="num">{won(total)}</b>
          {ps.length > 1 && <small className="num">1인당 약 {won(total / ps.length)}</small>}
        </div>
        {!!trip.budget && (
          <div className="money-budget">
            <div className="bar">
              <i style={{ width: `${Math.min(100, (total / trip.budget) * 100)}%` }} className={total > trip.budget ? 'over' : ''} />
            </div>
            <small className="num">{total > trip.budget ? `예산보다 ${won(total - trip.budget)} 더 썼어요` : `예산 ${won(trip.budget)} 중 ${won(trip.budget - total)} 남음`}</small>
          </div>
        )}
        {byCat.length > 0 && (
          <ul className="cat-bars">
            {byCat.map((c) => (
              <li key={c.id}>
                <span>
                  {c.icon} {c.ko}
                </span>
                <span className="cat-track">
                  <i style={{ width: `${(c.v / total) * 100}%` }} />
                </span>
                <b className="num">{won(c.v)}</b>
              </li>
            ))}
          </ul>
        )}
        <div className="money-settings">
          <label>
            <span>100엔 =</span>
            <input inputMode="decimal" defaultValue={trip.rate || ''} placeholder={String(rate)} onBlur={(e) => setNum('rate', e.target.value)} aria-label="환율 (100엔당 원)" />
            <span>원</span>
          </label>
          <label>
            <span>예산</span>
            <input inputMode="numeric" defaultValue={trip.budget || ''} placeholder="없음" onBlur={(e) => setNum('budget', e.target.value)} aria-label="예산 (원)" />
            <span>원</span>
          </label>
        </div>
        <p className="hint-sm">환율은 직접 적어요(비우면 {rate}원). 엔으로 적은 지출은 이 환율로 원화 환산해요.</p>
        {ps.length < 2 && <p className="hint-sm">같이 가는 사람 이름을 [일정 편집]의 ‘누구랑’ 칸에 쉼표로 적으면(예: 엄마, 아빠, 나) 누가 냈는지 적고 정산도 해 줘요.</p>}
      </section>

      {ps.length > 1 && list.length > 0 && (
        <section className="card panel">
          <h2>정산</h2>
          <ul className="settle">
            {balances.map(([p, v]) => (
              <li key={p}>
                <span>{p}</span>
                <b className={`num ${v >= 0 ? 'plus' : 'minus'}`}>
                  {v >= 0 ? '+' : '−'}
                  {won(Math.abs(v))}
                </b>
              </li>
            ))}
          </ul>
          {moves.length ? (
            <ul className="moves">
              {moves.map((m, i) => (
                <li key={i}>
                  <b>{m.from}</b> → <b>{m.to}</b> <span className="num">{won(m.amount)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="hint-sm">주고받을 돈이 없어요.</p>
          )}
          <p className="hint-sm">‘낸 사람’이 정해진 지출만 계산해요(공동 지갑은 빼요).</p>
        </section>
      )}

      {edit ? (
        <ExpenseForm trip={trip} ps={ps} value={edit} onSave={save} onCancel={() => setEdit(null)} onDelete={list.some((x) => x.id === edit.id) ? () => remove(edit.id) : undefined} />
      ) : (
        <button className="btn btn-coral btn-big wide-in" onClick={() => setEdit(blank())}>
          + 지출 적기
        </button>
      )}

      {days.map((d) => {
        const items = list.filter((e) => e.day === d)
        return (
          <section className="card panel" key={d}>
            <div className="day-head">
              <span className="stage-label">{dayLabel(trip, d)}</span>
              <b className="num">{won(items.reduce((a, e) => a + toKRW(e, rate), 0))}</b>
            </div>
            <ul className="exp-list">
              {items.map((e) => {
                const c = EXP_CATS.find((x) => x.id === e.cat) ?? EXP_CATS[EXP_CATS.length - 1]
                return (
                  <li key={e.id}>
                    <button onClick={() => setEdit(e)}>
                      <span aria-hidden>{c.icon}</span>
                      <span className="exp-title">
                        {e.title}
                        {e.payer && ps.length > 1 && <small> · {e.payer}</small>}
                      </span>
                      <span className="exp-amt num">
                        {money(e)}
                        {e.cur === 'JPY' && <small>≈{won(toKRW(e, rate))}</small>}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
      {!list.length && !edit && <p className="note">아직 적은 지출이 없어요. 항공권·숙소처럼 미리 낸 돈은 ‘여행 전’으로 적으면 돼요.</p>}
    </>
  )
}

function ExpenseForm({
  trip,
  ps,
  value,
  onSave,
  onCancel,
  onDelete,
}: {
  trip: Trip
  ps: string[]
  value: Expense
  onSave: (e: Expense) => void
  onCancel: () => void
  onDelete?: () => void
}) {
  const [e, setE] = useState(value)
  const [amt, setAmt] = useState(value.amount ? String(value.amount) : '')
  const set = <K extends keyof Expense>(k: K, v: Expense[K]) => setE((x) => ({ ...x, [k]: v }))
  const n = Number(amt.replace(/,/g, ''))
  const ok = n > 0 && Number.isFinite(n)
  const toggleSplit = (p: string) => {
    const base = e.split.length ? e.split : ps
    const next = base.includes(p) ? base.filter((x) => x !== p) : [...base, p]
    if (!next.length) return
    set('split', next.length === ps.length ? [] : next)
  }
  return (
    <section className="card panel exp-form">
      <h2>{onDelete ? '지출 고치기' : '지출 적기'}</h2>
      <div className="amt-row">
        <input className="amt num" inputMode="decimal" autoFocus value={amt} onChange={(x) => setAmt(x.target.value.replace(/[^\d.,]/g, ''))} placeholder="0" aria-label="금액" />
        <div className="kinds" role="radiogroup" aria-label="통화">
          {(['JPY', 'KRW'] as Currency[]).map((c) => (
            <button key={c} role="radio" aria-checked={e.cur === c} className={`chip${e.cur === c ? ' is-on' : ''}`} onClick={() => set('cur', c)}>
              {c === 'JPY' ? '¥ 엔' : '₩ 원'}
            </button>
          ))}
        </div>
      </div>
      {ok && e.cur === 'JPY' && <p className="hint-sm num">≈ {won(toKRW({ amount: n, cur: 'JPY' }, rateOf(trip)))}</p>}
      <label className="field">
        <span>무엇에</span>
        <input value={e.title} onChange={(x) => set('title', x.target.value)} placeholder="예: 이치란 라멘, 지하철 1일권" maxLength={80} />
      </label>
      <div className="field">
        <span>분류</span>
        <div className="kinds">
          {EXP_CATS.map((c) => (
            <button key={c.id} className={`chip${e.cat === c.id ? ' is-on' : ''}`} onClick={() => set('cat', c.id as ExpCat)}>
              {c.icon} {c.ko}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>언제</span>
        <select
          value={e.day}
          onChange={(x) => {
            const n = Number(x.target.value)
            setE((o) => ({ ...o, day: n, dayId: n === NO_DAY ? '' : dayIdAt(trip, n) }))
          }}
        >
          <option value={-1}>여행 전 (미리 낸 돈)</option>
          {e.day === NO_DAY && <option value={NO_DAY}>날짜 없음 (지운 날)</option>}
          {trip.days.map((d, i) => (
            <option key={i} value={i}>
              {i + 1}일차 {shortDate(d.date)} {d.title}
            </option>
          ))}
        </select>
      </label>
      {ps.length > 1 && (
        <>
          <div className="field">
            <span>낸 사람</span>
            <div className="kinds">
              <button className={`chip${!e.payer ? ' is-on' : ''}`} onClick={() => set('payer', '')}>
                공동 지갑
              </button>
              {ps.map((p) => (
                <button key={p} className={`chip${e.payer === p ? ' is-on' : ''}`} onClick={() => set('payer', p)}>
                  {p}
                </button>
              ))}
            </div>
          </div>
          {e.payer && (
            <div className="field">
              <span>나눠 낼 사람</span>
              <div className="kinds">
                {ps.map((p) => {
                  const on = !e.split.length || e.split.includes(p)
                  return (
                    <button key={p} className={`chip${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggleSplit(p)}>
                      {p}
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </>
      )}
      <label className="field">
        <span>메모</span>
        <input value={e.memo} onChange={(x) => set('memo', x.target.value)} maxLength={300} />
      </label>
      <div className="links">
        <button
          className="btn btn-coral"
          disabled={!ok}
          onClick={() => onSave({ ...e, amount: n, title: e.title.trim() || (EXP_CATS.find((c) => c.id === e.cat)?.ko ?? '지출') })}
        >
          저장
        </button>
        <button className="btn btn-paper2" onClick={onCancel}>
          취소
        </button>
        {onDelete && (
          <button className="btn btn-danger" onClick={() => confirm('이 지출을 지울까요?') && onDelete()}>
            지우기
          </button>
        )}
      </div>
    </section>
  )
}

// ───────────────────────── 준비물 ─────────────────────────
const GROUPS = ['서류·돈', '전자기기', '생활', '출발 전', '기타']

function Checklist({ store, trip }: { store: TripStore; trip: Trip }) {
  const items = useMemo(() => trip.checklist ?? [], [trip.checklist])
  const groups = [...new Set(items.map((x) => x.group || '기타'))]
  const done = items.filter((x) => x.done).length
  const [text, setText] = useState('')
  const [group, setGroup] = useState('기타')
  const missing = templateItems(items).length

  const patch = (fn: (l: CheckItem[]) => CheckItem[], undoable = true) => store.update((t) => ({ ...t, checklist: fn(t.checklist ?? []) }), { undoable })
  const add = () => {
    const v = text.trim()
    if (!v) return
    patch((l) => [...l, { id: newId(), group: group.trim() || '기타', text: v, done: false }])
    setText('')
  }

  return (
    <>
      <section className="card panel">
        <div className="check-head">
          <b>준비 완료</b>
          <span className="num">
            {done} / {items.length}
          </span>
        </div>
        <div className="bar">
          <i style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
        </div>
        {missing > 0 && (
          <button className="btn btn-gold wide-in" onClick={() => patch((l) => [...l, ...templateItems(l)])}>
            🧳 일본 여행 기본 준비물 {missing}개 넣기
          </button>
        )}
      </section>

      {groups.map((g) => (
        <section className="card panel" key={g}>
          <h2>{g}</h2>
          <ul className="checks">
            {items
              .filter((x) => (x.group || '기타') === g)
              .map((x) => (
                <li key={x.id} className={x.done ? 'is-done' : ''}>
                  <label>
                    <input type="checkbox" checked={x.done} onChange={() => patch((l) => l.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)), false)} />
                    <span>{x.text}</span>
                  </label>
                  <button className="icon-x" aria-label={`${x.text} 지우기`} onClick={() => patch((l) => l.filter((y) => y.id !== x.id))}>
                    ×
                  </button>
                </li>
              ))}
          </ul>
        </section>
      ))}

      <section className="card panel">
        <h2>더하기</h2>
        <div className="add-row">
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && add()} placeholder="예: 선크림" maxLength={100} aria-label="준비물" />
          <button className="btn btn-coral" onClick={add} disabled={!text.trim()}>
            +
          </button>
        </div>
        <div className="kinds">
          {[...new Set([...groups, ...GROUPS])].map((g) => (
            <button key={g} className={`chip${group === g ? ' is-on' : ''}`} onClick={() => setGroup(g)}>
              {g}
            </button>
          ))}
        </div>
      </section>
    </>
  )
}

// ───────────────────────── 바우처 ─────────────────────────
function Vouchers({ store, trip }: { store: TripStore; trip: Trip }) {
  const list = useMemo(() => [...(trip.vouchers ?? [])].sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')), [trip.vouchers])
  const [edit, setEdit] = useState<Voucher | null>(null)
  useBackLayer(!!edit, () => setEdit(null))
  const [copied, setCopied] = useState('')
  const save = (v: Voucher) => {
    store.update((t) => {
      const cur = t.vouchers ?? []
      return { ...t, vouchers: cur.some((x) => x.id === v.id) ? cur.map((x) => (x.id === v.id ? v : x)) : [...cur, v] }
    })
    setEdit(null)
  }
  const remove = (id: string) => {
    store.update((t) => ({ ...t, vouchers: (t.vouchers ?? []).filter((x) => x.id !== id) }))
    setEdit(null)
  }
  const copy = async (v: Voucher) => {
    try {
      await navigator.clipboard.writeText(v.code)
      setCopied(v.id)
      window.setTimeout(() => setCopied(''), 1500)
    } catch {
      /* 복사 안 되면 길게 눌러 복사 */
    }
  }

  return (
    <>
      <p className="note warn">⚠ 일정 링크를 아는 사람은 예약 번호와 첨부 파일을 볼 수 있어요. 여권 번호·카드 번호는 적지 마세요.</p>
      {edit ? (
        <VoucherForm store={store} value={edit} onSave={save} onCancel={() => setEdit(null)} onDelete={list.some((x) => x.id === edit.id) ? () => remove(edit.id) : undefined} />
      ) : (
        <button className="btn btn-coral btn-big wide-in" onClick={() => setEdit({ id: newId(), kind: 'flight', title: '', date: trip.days[0]?.date ?? '', code: '', memo: '', link: '', file: '' })}>
          + 예약 넣기
        </button>
      )}
      {list.map((v) => {
        const k = VOUCHER_KINDS.find((x) => x.id === v.kind) ?? VOUCHER_KINDS[VOUCHER_KINDS.length - 1]
        return (
          <article className="card panel voucher" key={v.id}>
            <div className="voucher-top">
              <span className="chip">
                {k.icon} {k.ko}
              </span>
              <span className="num">{v.date ? shortDate(v.date) : '날짜 없음'}</span>
            </div>
            <h3>{v.title}</h3>
            {v.code && (
              <div className="code-row">
                <span>예약 번호</span>
                <b className="code">{v.code}</b>
                <button className="btn btn-sm btn-paper2" onClick={() => copy(v)}>
                  {copied === v.id ? '✓ 복사됨' : '복사'}
                </button>
              </div>
            )}
            {v.placeId && <VoucherPlace trip={trip} v={v} onUnlink={() => save({ ...v, placeId: undefined })} />}
            {v.memo && <p className="memo">{v.memo}</p>}
            {v.file && <VoucherFile store={store} fileRef={v.file} />}
            <div className="links">
              {v.link && (
                <a className="btn btn-sm btn-paper2" href={v.link} target="_blank" rel="noopener noreferrer">
                  🔗 예약 페이지
                </a>
              )}
              <button className="btn btn-sm btn-paper2" onClick={() => setEdit(v)}>
                ✎ 고치기
              </button>
            </div>
          </article>
        )
      })}
      {!list.length && !edit && <p className="note">항공권·숙소·패스 예약 번호와 확인서(사진·PDF)를 모아 두면 현지에서 바로 꺼내 볼 수 있어요.</p>}
    </>
  )
}

/** 바우처에 연결한 일정 장소. 장소가 지워졌으면 알려 주고 연결을 풀 수 있게 */
function VoucherPlace({ trip, v, onUnlink }: { trip: Trip; v: Voucher; onUnlink: () => void }) {
  const di = trip.days.findIndex((d) => d.places.some((p) => p.id === v.placeId))
  const p = di >= 0 ? trip.days[di].places.find((x) => x.id === v.placeId) : undefined
  return (
    <p className="hint-sm voucher-place">
      {p ? `연결: ${di + 1}일차 · ${p.name}` : '연결했던 장소가 일정에서 빠졌어요.'}{' '}
      <button className="link-btn" onClick={onUnlink}>
        연결 해제
      </button>
    </p>
  )
}

function VoucherFile({ store, fileRef }: { store: TripStore; fileRef: string }) {
  const [open, setOpen] = useState(false)
  return open ? (
    <VoucherFileView store={store} fileRef={fileRef} />
  ) : (
    <button className="btn btn-sm btn-gold" onClick={() => setOpen(true)}>
      📎 첨부 파일 보기
    </button>
  )
}

export function VoucherFileView({ store, fileRef }: { store: TripStore; fileRef: string }) {
  const data = usePhoto(store.backend, fileRef)
  const [url, setUrl] = useState('')
  const isPdf = data.startsWith('data:application/pdf')
  useEffect(() => {
    if (!isPdf) return
    let u = ''
    let alive = true
    void fetch(data)
      .then((r) => r.blob())
      .then((b) => {
        u = URL.createObjectURL(b)
        if (alive) setUrl(u)
      })
    return () => {
      alive = false
      if (u) URL.revokeObjectURL(u)
    }
  }, [data, isPdf])
  if (!data) return <p className="hint-sm">파일 불러오는 중…</p>
  if (isPdf)
    return url ? (
      <a className="btn btn-sm btn-gold" href={url} target="_blank" rel="noopener noreferrer">
        📄 PDF 열기
      </a>
    ) : (
      <p className="hint-sm">PDF 준비 중…</p>
    )
  return <img className="voucher-img" src={data} alt="예약 확인서" />
}

const MAX_PDF = 3 * 1024 * 1024
const readDataUrl = (f: File) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(f)
  })

function VoucherForm({ store, value, onSave, onCancel, onDelete }: { store: TripStore; value: Voucher; onSave: (v: Voucher) => void; onCancel: () => void; onDelete?: () => void }) {
  const [v, setV] = useState(value)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = <K extends keyof Voucher>(k: K, x: Voucher[K]) => setV((o) => ({ ...o, [k]: x }))
  const upload = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    setErr('')
    try {
      let data: string
      if (f.type === 'application/pdf') {
        if (f.size > MAX_PDF) throw new Error('PDF가 너무 커요 (3MB 이하).')
        data = await readDataUrl(f)
      } else if (f.type.startsWith('image/')) data = await compressImage(f, 1600, 0.85)
      else throw new Error('사진이나 PDF만 넣을 수 있어요.')
      const ref = await store.backend.uploadPhoto(data)
      rememberPhoto(ref, data)
      set('file', ref)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const linkOk = !v.link || /^https:\/\/\S+$/.test(v.link)
  return (
    <section className="card panel exp-form">
      <h2>{onDelete ? '예약 고치기' : '예약 넣기'}</h2>
      <div className="field">
        <span>종류</span>
        <div className="kinds">
          {VOUCHER_KINDS.map((k) => (
            <button key={k.id} className={`chip${v.kind === k.id ? ' is-on' : ''}`} onClick={() => set('kind', k.id as VoucherKind)}>
              {k.icon} {k.ko}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>이름</span>
        <input value={v.title} onChange={(e) => set('title', e.target.value)} placeholder="예: 인천→후쿠오카 항공권" maxLength={80} />
      </label>
      <label className="field">
        <span>날짜</span>
        <input type="date" value={v.date} onChange={(e) => set('date', e.target.value)} />
      </label>
      <label className="field">
        <span>예약 번호</span>
        <input value={v.code} onChange={(e) => set('code', e.target.value)} placeholder="예: ABC123" maxLength={60} autoCapitalize="characters" />
      </label>
      <label className="field">
        <span>예약 페이지 링크</span>
        <input type="url" value={v.link} onChange={(e) => set('link', e.target.value.trim())} placeholder="https://…" />
      </label>
      {!linkOk && <p className="hint err">https:// 로 시작하는 주소만 넣을 수 있어요.</p>}
      <label className="field">
        <span>메모</span>
        <textarea value={v.memo} onChange={(e) => set('memo', e.target.value)} rows={2} maxLength={500} placeholder="체크인 15시, 조식 포함 등" />
      </label>
      <div className="field">
        <span>확인서 (사진 또는 PDF 3MB 이하)</span>
        {v.file ? (
          <div className="links">
            <span className="hint-sm">📎 첨부됨</span>
            <button className="btn btn-sm btn-paper2" onClick={() => set('file', '')}>
              빼기
            </button>
          </div>
        ) : (
          <input type="file" accept="image/*,application/pdf" disabled={busy} onChange={(e) => void upload(e.target.files?.[0])} />
        )}
        {busy && <p className="hint-sm">올리는 중…</p>}
        {err && <p className="hint err">⚠ {err}</p>}
      </div>
      <div className="links">
        <button className="btn btn-coral" disabled={busy || !linkOk || !v.title.trim()} onClick={() => onSave({ ...v, title: v.title.trim() })}>
          저장
        </button>
        <button className="btn btn-paper2" onClick={onCancel}>
          취소
        </button>
        {onDelete && (
          <button className="btn btn-danger" onClick={() => confirm('이 예약을 지울까요?') && onDelete()}>
            지우기
          </button>
        )}
      </div>
    </section>
  )
}
