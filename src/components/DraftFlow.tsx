import { useState } from 'react'
import { stepProblem, syncDraftDays, tripLength, type Draft, type Transport } from '../library'
import { REGION_LIST } from '../regions'
import type { Pace } from '../recs/plan'
import { newId } from '../types'
import type { LibraryStore } from '../useLibrary'
import { shortDate } from '../util'

/**
 * 새 일정 만들기(초안). 확정 여행과 따로 이 기기에 저장되고, 고칠 때마다 바로 저장된다.
 * 화면 모양은 04단계에서 시안 C~F 로 다시 만든다. 여기서는 초안 데이터·복원·확정 흐름을 갖춘다.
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
const PREF_GROUPS: { ko: string; items: string[] }[] = [
  { ko: '먹거리', items: ['현지 음식', '라멘', '카페', '시장 먹거리'] },
  { ko: '풍경과 산책', items: ['바다', '노을', '골목 산책', '자연', '야경'] },
  { ko: '볼거리와 체험', items: ['역사', '쇼핑', '공방', '수족관'] },
  { ko: '함께 고려할 것', items: ['아이와', '비 오는 날'] },
]

export default function DraftFlow({ draft, lib }: { draft: Draft; lib: LibraryStore }) {
  const [d, setD] = useState(draft)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const put = (next: Draft) => {
    const synced = syncDraftDays(next, () => 'dd' + newId().slice(1))
    setD(synced)
    lib.saveDraft(synced)
  }
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => put({ ...d, [k]: v })
  const go = (step: Draft['step']) => {
    const p = stepProblem(d, step - 1)
    if (step > d.step && p) return setErr(p)
    setErr('')
    put({ ...d, step })
    window.scrollTo(0, 0)
  }

  const len = tripLength(d)
  const lenKo = len ? (len.nights ? `${len.nights}박 ${len.days}일` : '당일') : ''

  const confirm = () => {
    if (busy) return
    const p = stepProblem(d, 2)
    if (p) return setErr(p)
    setBusy(true)
    const e = lib.confirm(d.id)
    setBusy(false)
    setErr(e)
  }

  return (
    <main className="editor screen draft">
      <header className="topbar">
        <button className="icon-btn" onClick={lib.leaveDraft} aria-label="나가기">
          ←
        </button>
        <b className="topbar-title">새 일정 만들기</b>
        <span className="save-badge" title="초안은 이 기기에만 저장돼요">
          초안 저장됨 · 이 기기
        </span>
      </header>

      <nav className="draft-steps" aria-label="단계">
        {STEPS.map((s, i) => {
          const n = (i + 1) as Draft['step']
          const reachable = !stepProblem(d, n - 1)
          return (
            <button key={s} className={`draft-step${d.step === n ? ' is-on' : ''}`} aria-current={d.step === n ? 'step' : undefined} disabled={!reachable} onClick={() => go(n)}>
              <span className="num">{n}</span> {s}
            </button>
          )
        })}
      </nav>

      <section className="card panel">
        {d.step === 1 && (
          <>
            <h2>어디로 떠날까요?</h2>
            <div className="kinds">
              {REGION_LIST.map((r) => (
                <button
                  key={r.id}
                  className={`chip${d.regionId === r.id ? ' is-on' : ''}`}
                  aria-pressed={d.regionId === r.id}
                  onClick={() =>
                    put({
                      ...d,
                      regionId: r.id,
                      regionName: r.ko,
                      // 도시를 바꾸면 이전 도시의 고정 후보는 쓰지 않는다
                      pinned: d.pinned.filter((x) => x.regionId === r.id),
                    })
                  }
                >
                  {d.regionId === r.id ? '✓ ' : ''}
                  {r.ko}
                </button>
              ))}
            </div>
          </>
        )}

        {d.step === 2 && (
          <>
            <h2>여행 일정</h2>
            <p className="hint-sm">일본 현지 시각으로 적어 주세요.</p>
            <div className="field">
              <span>일본 도착</span>
              <div className="row-2">
                <input type="date" aria-label="도착 날짜" value={d.arrive.date} onChange={(e) => set('arrive', { ...d.arrive, date: e.target.value })} />
                <input type="time" aria-label="도착 시각" value={d.arrive.time} onChange={(e) => set('arrive', { ...d.arrive, time: e.target.value })} />
              </div>
            </div>
            <div className="field">
              <span>귀국편 출발(일본에서)</span>
              <div className="row-2">
                <input type="date" aria-label="귀국 날짜" value={d.depart.date} min={d.arrive.date || undefined} onChange={(e) => set('depart', { ...d.depart, date: e.target.value })} />
                <input type="time" aria-label="귀국 시각" value={d.depart.time} onChange={(e) => set('depart', { ...d.depart, time: e.target.value })} />
              </div>
            </div>
            {d.arrive.date && d.depart.date && <p className="hint-sm">{len ? `${lenKo} 여행이에요.` : '귀국편이 도착보다 늦어야 해요.'}</p>}
            <div className="field">
              <span>여행 속도</span>
              <div className="kinds">
                {PACES.map((p) => (
                  <button key={p.id} className={`chip${d.pace === p.id ? ' is-on' : ''}`} aria-pressed={d.pace === p.id} onClick={() => set('pace', p.id)}>
                    {d.pace === p.id ? '✓ ' : ''}
                    {p.ko}
                  </button>
                ))}
              </div>
            </div>
            <div className="field">
              <span>주 이동수단</span>
              <div className="kinds">
                {TRANSPORTS.map((p) => (
                  <button key={p.id} className={`chip${d.transport === p.id ? ' is-on' : ''}`} aria-pressed={d.transport === p.id} onClick={() => set('transport', p.id)}>
                    {d.transport === p.id ? '✓ ' : ''}
                    {p.ko}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {d.step === 3 && (
          <>
            <h2>여행 취향</h2>
            <p className="hint-sm">여러 개 고를 수 있어요. 가장 중요한 하나에 ★를 주세요. 안 골라도 일반 추천을 받을 수 있어요.</p>
            {PREF_GROUPS.map((g) => (
              <div className="field" key={g.ko}>
                <span>{g.ko}</span>
                <div className="kinds">
                  {g.items.map((it) => {
                    const on = d.prefs.includes(it)
                    const star = d.topPref === it
                    return (
                      <span key={it} className="pref">
                        <button
                          className={`chip${on ? ' is-on' : ''}`}
                          aria-pressed={on}
                          onClick={() =>
                            put(on ? { ...d, prefs: d.prefs.filter((x) => x !== it), topPref: star ? '' : d.topPref } : { ...d, prefs: [...d.prefs, it] })
                          }
                        >
                          {on ? '✓ ' : ''}
                          {it}
                        </button>
                        {on && (
                          <button className={`star${star ? ' is-on' : ''}`} aria-pressed={star} aria-label={`${it} 최우선`} onClick={() => set('topPref', star ? '' : it)}>
                            {star ? '★' : '☆'}
                          </button>
                        )}
                      </span>
                    )
                  })}
                </div>
              </div>
            ))}
          </>
        )}

        {d.step === 4 && (
          <>
            <h2>조건 확인</h2>
            <dl className="draft-sum">
              <dt>여행지</dt>
              <dd>
                {d.regionName} <button className="link-btn" onClick={() => go(1)}>수정</button>
              </dd>
              <dt>기간</dt>
              <dd>
                {d.arrive.date ? `${shortDate(d.arrive.date)} ${d.arrive.time} 도착 → ${shortDate(d.depart.date)} ${d.depart.time} 출발 · ${lenKo}` : '-'}{' '}
                <button className="link-btn" onClick={() => go(2)}>수정</button>
              </dd>
              <dt>속도·이동</dt>
              <dd>
                {[PACES.find((p) => p.id === d.pace)?.ko, TRANSPORTS.find((p) => p.id === d.transport)?.ko].filter(Boolean).join(' · ') || '-'}{' '}
                <button className="link-btn" onClick={() => go(2)}>수정</button>
              </dd>
              <dt>취향</dt>
              <dd>
                {d.prefs.length ? d.prefs.map((p) => (p === d.topPref ? `★${p}` : p)).join(', ') : '고르지 않음'}{' '}
                <button className="link-btn" onClick={() => go(3)}>수정</button>
              </dd>
            </dl>
            <p className="hint-sm">확정하면 이 기기에 새 여행이 생겨요. 지금 보던 여행은 그대로 남고, [여행 바꾸기]로 오갈 수 있어요.</p>
          </>
        )}
      </section>

      {err && (
        <p className="note warn" role="alert">
          {err}
        </p>
      )}

      <div className="draft-actions">
        {d.step > 1 && (
          <button className="btn btn-paper2" onClick={() => go((d.step - 1) as Draft['step'])}>
            이전
          </button>
        )}
        {d.step < 4 ? (
          <button className="btn btn-coral" onClick={() => go((d.step + 1) as Draft['step'])}>
            다음
          </button>
        ) : (
          <button className="btn btn-coral" disabled={busy} onClick={confirm}>
            {err ? '다시 시도' : '내 일정으로 확정'}
          </button>
        )}
      </div>
      <button
        className="link-btn draft-discard"
        onClick={() => confirm_('이 초안을 지울까요? 되돌릴 수 없어요.') && lib.discardDraft(d.id)}
      >
        초안 지우기
      </button>
    </main>
  )
}

const confirm_ = (msg: string) => window.confirm(msg)
