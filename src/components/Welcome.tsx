import { useState } from 'react'
import { JAPAN_POSTER } from '../art'
import { isStandalone, parseShareLink } from '../installLink'
import { draftLine, latestDraft } from '../libText'
import type { LibraryStore } from '../useLibrary'
import CityArt from './CityArt'
import HomeBrand from './HomeBrand'
import LibrarySheet from './LibrarySheet'

/**
 * 확정 여행이 없을 때의 홈(시안 B 왼쪽).
 * - 첫 방문: 일본 여행 포스터 · '어디로 떠날까요?' · [새 일정 만들기] · 예시 일정 둘러보기
 * - 초안만: 마지막으로 고친 초안의 여행지·작성 단계만 짧게 + [일정 짜기 이어서]
 * 예시는 보기만 해서는 여행 목록에 들어가지 않는다(lib.openSample).
 */
export default function Welcome({ lib }: { lib: LibraryStore }) {
  const [sheet, setSheet] = useState<'switch' | 'new' | null>(null)
  const d = latestDraft(lib.drafts)
  const newTrip = () => (lib.drafts.length ? setSheet('new') : lib.startDraft())

  return (
    <main className="home screen">
      <HomeBrand />
      <div className="home-art">
        {d && d.regionId ? <CityArt regionId={d.regionId} variant="cover" /> : <img className="home-poster" src={JAPAN_POSTER} alt="" aria-hidden />}
      </div>

      {d ? (
        <section className="home-body">
          <p className="home-label">작성 중인 일정</p>
          <div className="home-title-row">
            <h2 className="home-title">{draftLine(d).title}</h2>
            {lib.drafts.length > 1 && (
              <button className="link-btn" onClick={() => setSheet('switch')}>
                여행 바꾸기
              </button>
            )}
          </div>
          <p className="home-meta">{draftLine(d).sub}</p>
          <div className="home-actions">
            <button className="btn btn-coral btn-big" onClick={() => lib.open({ kind: 'draft', id: d.id })}>
              일정 짜기 이어서 <span aria-hidden>→</span>
            </button>
            <button className="btn btn-line btn-big" onClick={newTrip}>
              ＋ 새 일정 만들기
            </button>
          </div>
          <button className="home-link" onClick={lib.openSample}>
            예시 일정 둘러보기 <span aria-hidden>›</span>
          </button>
        </section>
      ) : (
        <section className="home-body is-center">
          <h2 className="home-hero">어디로 떠날까요?</h2>
          <p className="home-lead">여행지와 취향을 골라 나만의 일정을 만들어요.</p>
          <div className="home-actions">
            <button className="btn btn-coral btn-big" onClick={lib.startDraft}>
              ＋ 새 일정 만들기
            </button>
          </div>
          <button className="home-link" onClick={lib.openSample}>
            예시 일정 둘러보기 <span aria-hidden>›</span>
          </button>
        </section>
      )}
      {isStandalone() && <LinkBox />}
      {sheet && <LibrarySheet lib={lib} currentId={d?.id ?? ''} mode={sheet} onClose={() => setSheet(null)} />}
    </main>
  )
}

/** 홈 화면 앱이 연결 없이 열렸을 때: 받은 공유 링크를 붙여 넣어 그 여행에 연결 */
function LinkBox() {
  const [text, setText] = useState('')
  const [err, setErr] = useState('')
  const go = () => {
    const id = parseShareLink(text)
    if (!id) return setErr('링크를 알아보지 못했어요. 받은 링크 전체(…#k=…)를 붙여 넣어 주세요.')
    location.hash = 'k=' + id
    location.reload()
  }
  return (
    <section className="home-body link-box">
      <p className="home-label">공유받은 여행이 있나요?</p>
      <p className="hint-sm">받은 링크를 복사해 붙여 넣으면 이 앱에서도 그 여행이 열려요.</p>
      <div className="link-box-row">
        <input value={text} onChange={(e) => (setText(e.target.value), setErr(''))} placeholder="https://…#k=…" aria-label="공유 링크" inputMode="url" autoCapitalize="off" autoCorrect="off" />
        <button className="btn btn-line" onClick={go} disabled={!text.trim()}>
          연결
        </button>
      </div>
      {err && <p className="note err">{err}</p>}
    </section>
  )
}
