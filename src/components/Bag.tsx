import { useEffect, useMemo, useState } from 'react'
import { budgetOf, checkMoneyInput, DEFAULT_RATE, money, people, rateOf, settle, templateItems, toKRW, voucherOrder, won } from '../bag'
import { useBackLayer } from '../nav'
import { NO_DAY, dayIdAt } from '../normalize'
import { compressImage, loadPhoto, rememberPhoto } from '../photos'
import type { TripStore } from '../store'
import { EXP_CATS, newId, VOUCHER_KINDS, type CheckItem, type Currency, type ExpCat, type Expense, type Trip, type Voucher, type VoucherKind } from '../types'
import { shortDate, toDateStr } from '../util'
import SaveBadge from './SaveBadge'
import CityArt from './CityArt'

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
      <div className="bk-head bag-head">
        <CityArt regionId={trip.regionId} variant="deco" className="bk-deco" />
        <p>{trip.title}</p>
      </div>
      <nav className="bk-tabs" role="tablist" aria-label="여행 가방">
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

// ───────────────────────── 경비(시안 K) ─────────────────────────
function Money({ store, trip }: { store: TripStore; trip: Trip }) {
  const list = useMemo(() => trip.expenses ?? [], [trip.expenses])
  const rate = rateOf(trip)
  const ps = people(trip)
  const b = budgetOf(trip)
  const byCat = EXP_CATS.map((c) => ({ ...c, v: list.filter((e) => e.cat === c.id).reduce((a, e) => a + toKRW(e, rate), 0) })).filter((c) => c.v > 0)
  const days = [-1, ...trip.days.map((_, i) => i), NO_DAY].filter((d) => list.some((e) => e.day === d))
  const [edit, setEdit] = useState<Expense | null>(null)
  const [setting, setSetting] = useState(false)
  const [settleOpen, setSettleOpen] = useState(false)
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

  if (settleOpen) return <Settle store={store} trip={trip} onBack={() => setSettleOpen(false)} />

  return (
    <>
      <section className="receipt">
        <button className="link-btn receipt-set" onClick={() => setSetting(!setting)} aria-expanded={setting}>
          예산·환율 설정
        </button>
        {b.state === 'nobudget' ? (
          <div className="receipt-main">
            <small>총 지출</small>
            <b className="num">{won(b.spent)}</b>
            <span className="hint-sm">예산을 정하면 남은 돈을 크게 보여 줘요.</span>
          </div>
        ) : b.state === 'over' ? (
          <div className="receipt-main is-over">
            <small>예산 초과</small>
            <b className="num">−{won(-b.left)}</b>
          </div>
        ) : (
          <div className="receipt-main">
            <small>남은 예산</small>
            <b className="num">{won(b.left)}</b>
            {b.state === 'empty' && <span className="hint-sm">아직 쓴 돈이 없어요.</span>}
          </div>
        )}
        {b.budget > 0 && (
          <>
            <div className="receipt-sub num">
              <span>
                총 예산 <b>{won(b.budget)}</b>
              </span>
              <span>
                총 지출 <b>{won(b.spent)}</b>
              </span>
            </div>
            <div className="receipt-bar">
              <span className="bar">
                <i style={{ width: `${Math.min(100, b.pct)}%` }} className={b.state === 'over' ? 'over' : ''} />
              </span>
              <b className="num">{b.pct}%</b>
            </div>
          </>
        )}
        {ps.length > 1 && b.spent > 0 && <p className="hint-sm num">{ps.length}명 · 1인당 약 {won(b.spent / ps.length)}</p>}
        {setting && <MoneySettings store={store} trip={trip} onDone={() => setSetting(false)} />}
      </section>

      {edit ? (
        <ExpenseForm trip={trip} ps={ps} value={edit} onSave={save} onCancel={() => setEdit(null)} onDelete={list.some((x) => x.id === edit.id) ? () => remove(edit.id) : undefined} />
      ) : (
        <button className="btn btn-coral btn-big wide-in" onClick={() => setEdit(blank())}>
          + 지출 적기
        </button>
      )}

      <section className="exp-sec">
        <h2>지출 내역</h2>
        {!list.length && !edit && <p className="note">아직 적은 지출이 없어요. 항공권·숙소처럼 미리 낸 돈은 ‘여행 전’으로 적으면 돼요.</p>}
        {days.map((d) => {
          const items = list.filter((e) => e.day === d)
          return (
            <div key={d} className="exp-day">
              <div className="exp-day-head">
                <span>{dayLabel(trip, d)}</span>
                <b className="num">{won(items.reduce((a, e) => a + toKRW(e, rate), 0))}</b>
              </div>
              <ul className="exp-rows">
                {items.map((e) => {
                  const c = EXP_CATS.find((x) => x.id === e.cat) ?? EXP_CATS[EXP_CATS.length - 1]
                  return (
                    <li key={e.id}>
                      <button onClick={() => setEdit(e)} aria-label={`${e.title} ${money(e)} 고치기`}>
                        <span className="exp-t">
                          <b>{e.title}</b>
                          <small>
                            {d < 0 ? '여행 전' : d === NO_DAY ? '날짜 없음' : `${d + 1}일차`} · {c.ko}
                            {e.payer && ps.length > 1 ? ` · ${e.payer} 냄` : ps.length > 1 ? ' · 공동 지갑' : ''}
                          </small>
                        </span>
                        <span className="exp-a num">
                          <b>{e.cur === 'KRW' ? won(e.amount) : won(toKRW(e, rate))}</b>
                          {e.cur === 'JPY' && <small>{money(e)}</small>}
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
        {byCat.length > 1 && (
          <details className="exp-cats">
            <summary>분류별 합계</summary>
            <ul className="cat-bars">
              {byCat.map((c) => (
                <li key={c.id}>
                  <span>
                    {c.icon} {c.ko}
                  </span>
                  <span className="cat-track">
                    <i style={{ width: `${(c.v / Math.max(1, b.spent)) * 100}%` }} />
                  </span>
                  <b className="num">{won(c.v)}</b>
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <button className="settle-entry" onClick={() => setSettleOpen(true)}>
        <b>동행 정산</b>
        <span className="hint-sm">{ps.length > 1 ? `${ps.length}명` : '동행 정하기'}</span>
        <span aria-hidden>›</span>
      </button>
      <p className="hint-sm center">엔·원으로 기록할 수 있어요 · 100엔 = {rate.toLocaleString('ko-KR')}원</p>
    </>
  )
}

/** 예산·환율: 저장 전에 확인한다 */
function MoneySettings({ store, trip, onDone }: { store: TripStore; trip: Trip; onDone: () => void }) {
  const [rate, setRate] = useState(trip.rate ? String(trip.rate) : '')
  const [budget, setBudget] = useState(trip.budget ? String(trip.budget) : '')
  const r = checkMoneyInput('rate', rate)
  const bu = checkMoneyInput('budget', budget)
  const ok = r.ok && bu.ok
  return (
    <div className="money-settings-form">
      <label className="field">
        <span>환율 (100엔당 원, 비우면 {DEFAULT_RATE})</span>
        <input inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} placeholder={String(DEFAULT_RATE)} aria-invalid={!r.ok} />
        {!r.ok && <small className="err">{r.msg}</small>}
      </label>
      <label className="field">
        <span>총 예산 (원, 비우면 예산 없음)</span>
        <input inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="예: 500000" aria-invalid={!bu.ok} />
        {!bu.ok && <small className="err">{bu.msg}</small>}
      </label>
      <div className="links">
        <button
          className="btn btn-coral"
          disabled={!ok}
          onClick={() => {
            if (!r.ok || !bu.ok) return
            store.update((t) => ({ ...t, rate: r.value, budget: bu.value }))
            onDone()
          }}
        >
          저장
        </button>
        <button className="btn btn-paper2" onClick={onDone}>
          취소
        </button>
      </div>
      <p className="hint-sm">환율을 바꾸면 엔으로 적은 지출의 원화 합계가 다시 계산돼요(적은 금액은 그대로).</p>
    </div>
  )
}

/** 동행 정산: 사람마다 낸 돈·부담액, 누가 누구에게 얼마. 동행 이름은 여기서 바로 고친다 */
function Settle({ store, trip, onBack }: { store: TripStore; trip: Trip; onBack: () => void }) {
  useBackLayer(true, onBack)
  const ps = people(trip)
  const { rows, moves, pool } = settle(trip)
  const [names, setNames] = useState(trip.travelers ?? '')
  const [editing, setEditing] = useState(ps.length < 2)
  const preview = people({ ...trip, travelers: names })
  return (
    <section className="settle-view">
      <div className="settle-head">
        <button className="btn btn-sm btn-paper2" onClick={onBack}>
          ← 경비
        </button>
        <h2>동행 정산</h2>
      </div>
      {editing ? (
        <div className="card panel">
          <label className="field">
            <span>같이 가는 사람 (쉼표로 구분)</span>
            <input value={names} onChange={(e) => setNames(e.target.value)} placeholder="예: 엄마, 아빠, 나" maxLength={200} />
          </label>
          <p className="hint-sm">{preview.length > 1 ? `${preview.join(' · ')} (${preview.length}명)` : '두 명 이상 적으면 정산할 수 있어요.'}</p>
          <div className="links">
            <button
              className="btn btn-coral"
              onClick={() => {
                store.update((t) => ({ ...t, travelers: names.trim() }))
                setEditing(false)
              }}
            >
              저장
            </button>
            {ps.length > 1 && (
              <button className="btn btn-paper2" onClick={() => (setNames(trip.travelers ?? ''), setEditing(false))}>
                취소
              </button>
            )}
          </div>
          <p className="hint-sm">이름을 바꾸면 예전 이름으로 적은 ‘낸 사람’은 정산에서 빠져요. 지출을 열어 다시 골라 주세요.</p>
        </div>
      ) : (
        <button className="link-btn" onClick={() => setEditing(true)}>
          동행 편집 ({ps.join(', ')})
        </button>
      )}
      {ps.length > 1 && (
        <>
          <div className="card panel">
            <table className="settle-table num">
              <thead>
                <tr>
                  <th scope="col">이름</th>
                  <th scope="col">낸 돈</th>
                  <th scope="col">부담액</th>
                  <th scope="col">차액</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.name}>
                    <th scope="row">{r.name}</th>
                    <td>{won(r.paid)}</td>
                    <td>{won(r.owe)}</td>
                    <td className={r.diff > 0 ? 'plus' : r.diff < 0 ? 'minus' : ''}>
                      {r.diff > 0 ? '+' : r.diff < 0 ? '−' : ''}
                      {won(Math.abs(r.diff))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {pool > 0 && <p className="hint-sm num">공동 지갑으로 낸 {won(pool)}은 정산에서 뺐어요.</p>}
          </div>
          <div className="card panel">
            <h3>보낼 돈</h3>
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
            <p className="hint-sm">‘낸 사람’을 고른 지출만 계산해요. 원 단위로 반올림해도 합계가 맞게 나눠요.</p>
          </div>
        </>
      )}
    </section>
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

const ONLY_LEFT = 'tq.checkLeft'

/** 준비물(시안 L): 진행률, 남은 것만 보기, 그룹별 체크, 목록 편집, 준비물 추가 */
function Checklist({ store, trip }: { store: TripStore; trip: Trip }) {
  const items = useMemo(() => trip.checklist ?? [], [trip.checklist])
  const done = items.filter((x) => x.done).length
  const pct = items.length ? Math.round((done / items.length) * 100) : 0
  const [onlyLeft, setOnlyLeft] = useState(() => sessionStorage.getItem(ONLY_LEFT) === '1')
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [text, setText] = useState('')
  const [group, setGroup] = useState(GROUPS[0])
  const [newGroup, setNewGroup] = useState('')
  const [msg, setMsg] = useState('')
  const missing = templateItems(items).length
  const shown = onlyLeft ? items.filter((x) => !x.done) : items
  const groups = [...new Set(shown.map((x) => x.group || '기타'))]
  const allGroups = [...new Set([...GROUPS.slice(0, 4), ...items.map((x) => x.group || '기타'), '기타'])]

  const patch = (fn: (l: CheckItem[]) => CheckItem[], undoable = true) => store.update((t) => ({ ...t, checklist: fn(t.checklist ?? []) }), { undoable })
  const toggleLeft = () => {
    sessionStorage.setItem(ONLY_LEFT, onlyLeft ? '0' : '1')
    setOnlyLeft(!onlyLeft)
  }
  const add = () => {
    const v = text.trim()
    if (!v) return setMsg('준비물 이름을 적어 주세요.')
    const g = newGroup.trim() || group
    if (items.some((x) => x.text === v && (x.group || '기타') === g)) return setMsg('이미 있는 준비물이에요.')
    patch((l) => [...l, { id: newId(), group: g, text: v, done: false }])
    setText('')
    setMsg('')
  }
  const rename = (x: CheckItem, v: string) => {
    const t = v.trim()
    if (!t) return setMsg('빈 이름은 저장하지 않았어요.')
    if (t !== x.text) patch((l) => l.map((y) => (y.id === x.id ? { ...y, text: t } : y)))
    setMsg('')
  }

  return (
    <>
      <section className="ck-head">
        <div className="ck-title">
          <h2>준비물 체크리스트</h2>
          {items.length > 0 && (
            <button className="link-btn" onClick={() => (setEditing(!editing), setMsg(''))} aria-pressed={editing}>
              {editing ? '편집 완료' : '목록 편집'}
            </button>
          )}
        </div>
        {items.length > 0 && (
          <>
            <div className="ck-prog num">
              <span>
                {done} / {items.length} 준비 완료
              </span>
              <span>{pct}%</span>
            </div>
            <div className="bar ck-bar">
              <i style={{ width: `${pct}%` }} />
            </div>
            <label className="ck-switch">
              <span>남은 것만 보기</span>
              <input type="checkbox" role="switch" checked={onlyLeft} onChange={toggleLeft} />
            </label>
          </>
        )}
      </section>
      {msg && (
        <p className="hint err ck-msg" role="status">
          {msg}
        </p>
      )}

      {!items.length && (
        <div className="card panel empty">
          <p>아직 준비물이 없어요.</p>
          <button className="btn btn-gold wide-in" onClick={() => patch((l) => [...l, ...templateItems(l)])}>
            🧳 일본 여행 기본 목록 넣기
          </button>
          <p className="hint-sm">또는 아래 ‘+ 준비물 추가’로 하나씩 적어도 돼요.</p>
        </div>
      )}
      {items.length > 0 && done === items.length && !onlyLeft && <p className="ck-alldone">✓ 모두 챙겼어요! 즐거운 여행 되세요.</p>}
      {items.length > 0 && onlyLeft && !shown.length && (
        <p className="note">남은 준비물이 없어요. 모두 챙겼어요! ‘남은 것만 보기’를 끄면 전체 목록이 보여요.</p>
      )}

      {groups.map((g) => (
        <section className="ck-group" key={g}>
          <h3>{g}</h3>
          <ul className="ck-list">
            {shown
              .filter((x) => (x.group || '기타') === g)
              .map((x) => (
                <li key={x.id} className={x.done ? 'is-done' : ''}>
                  {editing ? (
                    <div className="ck-edit">
                      <input
                        defaultValue={x.text}
                        aria-label={`${x.text} 이름`}
                        maxLength={100}
                        onBlur={(e) => {
                          if (!e.target.value.trim()) e.target.value = x.text
                          rename(x, e.target.value)
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && (e.target as HTMLInputElement).blur()}
                      />
                      <select aria-label={`${x.text} 묶음`} value={x.group || '기타'} onChange={(e) => patch((l) => l.map((y) => (y.id === x.id ? { ...y, group: e.target.value } : y)))}>
                        {allGroups.map((gg) => (
                          <option key={gg}>{gg}</option>
                        ))}
                      </select>
                      <button className="icon-x" aria-label={`${x.text} 지우기`} onClick={() => patch((l) => l.filter((y) => y.id !== x.id))}>
                        ×
                      </button>
                    </div>
                  ) : (
                    <label className="ck-row">
                      <input type="checkbox" checked={!!x.done} onChange={() => patch((l) => l.map((y) => (y.id === x.id ? { ...y, done: !y.done } : y)), false)} />
                      <span className="ck-box" aria-hidden>
                        {x.done ? '✓' : ''}
                      </span>
                      <span className="ck-text">{x.text}</span>
                    </label>
                  )}
                </li>
              ))}
          </ul>
        </section>
      ))}

      {editing && missing > 0 && (
        <button className="btn btn-paper2 wide-in" onClick={() => patch((l) => [...l, ...templateItems(l)])}>
          기본 목록에서 빠진 {missing}개 넣기(이미 있는 건 그대로)
        </button>
      )}
      {editing && <p className="hint-sm center">지운 항목은 위 ↶ 로 되돌릴 수 있어요.</p>}

      {adding ? (
        <section className="card panel ck-add">
          <h3>준비물 추가</h3>
          <input
            value={text}
            autoFocus
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && add()}
            placeholder="예: 선크림"
            maxLength={100}
            aria-label="준비물 이름"
          />
          <div className="kinds" role="radiogroup" aria-label="묶음">
            {allGroups.map((g) => (
              <button key={g} role="radio" aria-checked={!newGroup && group === g} className={`chip${!newGroup && group === g ? ' is-on' : ''}`} onClick={() => (setGroup(g), setNewGroup(''))}>
                {g}
              </button>
            ))}
          </div>
          <input value={newGroup} onChange={(e) => setNewGroup(e.target.value)} placeholder="새 묶음 이름(선택)" maxLength={20} aria-label="새 묶음 이름" />
          <div className="links">
            <button className="btn btn-coral" onClick={add} disabled={!text.trim()}>
              추가
            </button>
            <button className="btn btn-paper2" onClick={() => (setAdding(false), setText(''), setMsg(''))}>
              닫기
            </button>
          </div>
        </section>
      ) : (
        <button className="btn btn-coral btn-big wide-in" onClick={() => setAdding(true)}>
          + 준비물 추가
        </button>
      )}
    </>
  )
}

// ───────────────────────── 바우처(시안 M) ─────────────────────────
const WD = ['일', '월', '화', '수', '목', '금', '토']
const vDate = (v: Voucher) => {
  if (!v.date) return '날짜 없음'
  const d = new Date(v.date + 'T12:00:00')
  return `${d.getMonth() + 1}.${d.getDate()} (${WD[d.getDay()]})${v.time ? ` ${v.time}` : ''}`
}
function Vouchers({ store, trip }: { store: TripStore; trip: Trip }) {
  const [today] = useState(() => toDateStr(new Date()))
  const list = useMemo(() => voucherOrder(trip.vouchers ?? [], today), [trip.vouchers, today])
  const [edit, setEdit] = useState<Voucher | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  useBackLayer(!!edit, () => setEdit(null))
  const [copied, setCopied] = useState<{ id: string; ok: boolean } | null>(null)
  const save = (v: Voucher) => {
    store.update((t) => {
      const cur = t.vouchers ?? []
      return { ...t, vouchers: cur.some((x) => x.id === v.id) ? cur.map((x) => (x.id === v.id ? v : x)) : [...cur, v] }
    })
    setEdit(null)
    setOpenId(v.id)
  }
  const remove = (id: string) => {
    store.update((t) => ({ ...t, vouchers: (t.vouchers ?? []).filter((x) => x.id !== id) }))
    setEdit(null)
  }
  const copy = async (v: Voucher) => {
    try {
      await navigator.clipboard.writeText(v.code)
      setCopied({ id: v.id, ok: true })
    } catch {
      setCopied({ id: v.id, ok: false })
    }
    window.setTimeout(() => setCopied(null), 2500)
  }
  const shown = openId ?? list[0]?.id
  const dayNo = (v: Voucher) => {
    const i = trip.days.findIndex((d) => d.date === v.date)
    return i >= 0 ? ` · ${i + 1}일차` : ''
  }

  if (edit)
    return (
      <VoucherForm
        store={store}
        trip={trip}
        value={edit}
        onSave={save}
        onCancel={() => setEdit(null)}
        onDelete={(trip.vouchers ?? []).some((x) => x.id === edit.id) ? () => remove(edit.id) : undefined}
      />
    )

  return (
    <section className="vc">
      <h2 className="vc-title">예약 보관함</h2>
      {!list.length && <p className="note">항공권·숙소·패스 예약 번호와 확인서(사진·PDF)를 모아 두면 현지에서 바로 꺼내 볼 수 있어요.</p>}
      {list.map((v) => {
        const k = VOUCHER_KINDS.find((x) => x.id === v.kind) ?? VOUCHER_KINDS[VOUCHER_KINDS.length - 1]
        const open = shown === v.id
        const isToday = v.date === today
        return (
          <article className={`ticket vk-${v.kind}${open ? ' is-open' : ''}`} key={v.id}>
            <button className="ticket-head" aria-expanded={open} onClick={() => setOpenId(open ? '' : v.id)}>
              <span className="ticket-kind">
                <span aria-hidden>{k.icon}</span> | {k.ko}
                {isToday && <em>오늘</em>}
              </span>
              <b className="ticket-name">{v.title}</b>
              <span className="ticket-date num">
                {vDate(v)}
                {open && dayNo(v)}
              </span>
              <span className="ticket-chev" aria-hidden>
                {open ? '▴' : '›'}
              </span>
            </button>
            {open && (
              <div className="ticket-body">
                {v.code ? (
                  <div className="code-row">
                    <span>예약 번호</span>
                    <b className="code" tabIndex={0}>
                      {v.code}
                    </b>
                    <button className="btn btn-sm btn-paper2" onClick={() => copy(v)}>
                      {copied?.id === v.id ? (copied.ok ? '✓ 복사됨' : '복사 안 됨') : '복사'}
                    </button>
                  </div>
                ) : (
                  <p className="hint-sm">예약 번호 없음</p>
                )}
                {copied?.id === v.id && !copied.ok && <p className="hint-sm">이 기기에서는 복사가 안 돼요. 번호를 길게 눌러 복사해 주세요.</p>}
                {v.placeId && <VoucherPlace trip={trip} v={v} onUnlink={() => save({ ...v, placeId: undefined })} />}
                {v.memo && <p className="memo">{v.memo}</p>}
                <div className="ticket-cut" aria-hidden />
                {v.file ? <VoucherFile store={store} fileRef={v.file} /> : <p className="hint-sm">첨부한 확인서가 없어요. 고치기에서 사진·PDF를 넣을 수 있어요.</p>}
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
              </div>
            )}
          </article>
        )
      })}
      <p className="hint-sm vc-note">ⓘ 일정 링크로 예약 번호와 첨부 파일을 볼 수 있어요.</p>
      <button
        className="btn btn-coral btn-big wide-in"
        onClick={() => setEdit({ id: newId(), kind: 'flight', title: '', date: trip.days[0]?.date ?? '', code: '', memo: '', link: '', file: '' })}
      >
        + 예약 추가
      </button>
    </section>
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
    <button className="btn btn-coral btn-wide" onClick={() => setOpen(true)}>
      📄 예약 확인서 열기
    </button>
  )
}

export function VoucherFileView({ store, fileRef }: { store: TripStore; fileRef: string }) {
  const [tryNo, setTryNo] = useState(0)
  const [res, setRes] = useState<{ key: string; data: string } | null>(null)
  const key = `${fileRef}#${tryNo}`
  useEffect(() => {
    let alive = true
    void loadPhoto(store.backend, fileRef).then((d) => alive && setRes({ key, data: d }))
    return () => {
      alive = false
    }
  }, [store.backend, fileRef, key])
  const data = res?.key === key ? res.data : null
  const isPdf = !!data?.startsWith('data:application/pdf')
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!isPdf || !data) return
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
  if (data === null) return <p className="hint-sm">확인서 불러오는 중…</p>
  if (!data)
    return (
      <p className="hint err">
        {typeof navigator !== 'undefined' && navigator.onLine === false ? '오프라인이라 확인서를 열 수 없어요. 한 번 연 확인서는 이 기기에 남아요.' : '확인서를 불러오지 못했어요.'}{' '}
        <button className="link-btn" onClick={() => setTryNo((n) => n + 1)}>
          다시 시도
        </button>
      </p>
    )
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

function VoucherForm({ store, trip, value, onSave, onCancel, onDelete }: { store: TripStore; trip: Trip; value: Voucher; onSave: (v: Voucher) => void; onCancel: () => void; onDelete?: () => void }) {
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
  const places = trip.days.flatMap((d, i) => d.places.map((p) => ({ id: p.id, label: `${i + 1}일차 · ${p.time ? p.time + ' ' : ''}${p.name}` })))
  const linkGone = !!v.placeId && !places.some((p) => p.id === v.placeId)
  return (
    <section className="card panel exp-form">
      <h2>{onDelete ? '예약 고치기' : '예약 추가'}</h2>
      <p className="note warn">⚠ 일정 링크를 아는 사람은 예약 번호와 첨부 파일을 볼 수 있어요. 여권 번호·카드 번호는 적지 마세요.</p>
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
      <div className="vf-when">
        <label className="field">
          <span>날짜</span>
          <input type="date" value={v.date} onChange={(e) => set('date', e.target.value)} />
        </label>
        <label className="field">
          <span>시각(선택)</span>
          <input type="time" value={v.time ?? ''} onChange={(e) => set('time', e.target.value || undefined)} />
        </label>
      </div>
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
      <label className="field">
        <span>연결할 일정(선택)</span>
        <select value={linkGone ? '' : (v.placeId ?? '')} onChange={(e) => set('placeId', e.target.value || undefined)}>
          <option value="">연결 안 함</option>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        {linkGone && <small className="hint-sm">연결했던 장소가 일정에서 빠졌어요. 저장하면 연결이 풀려요.</small>}
      </label>
      <div className="field">
        <span>확인서 (사진 또는 PDF 3MB 이하)</span>
        {v.file && (
          <div className="links">
            <span className="hint-sm">📎 첨부됨</span>
            <button className="btn btn-sm btn-paper2" onClick={() => confirm('첨부한 확인서를 뺄까요?') && set('file', '')}>
              빼기
            </button>
          </div>
        )}
        <input type="file" accept="image/*,application/pdf" disabled={busy} aria-label={v.file ? '확인서 바꾸기' : '확인서 넣기'} onChange={(e) => {
            void upload(e.target.files?.[0])
            e.target.value = ''
          }} />
        {v.file && <small className="hint-sm">새 파일을 고르면 바꿔요. 올리기에 실패하면 지금 파일이 그대로 남아요.</small>}
        {busy && <p className="hint-sm">올리는 중…</p>}
        {err && <p className="hint err">⚠ {err}</p>}
      </div>
      <div className="links">
        <button className="btn btn-coral" disabled={busy || !linkOk || !v.title.trim()} onClick={() => onSave({ ...v, title: v.title.trim(), placeId: linkGone ? undefined : v.placeId })}>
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
