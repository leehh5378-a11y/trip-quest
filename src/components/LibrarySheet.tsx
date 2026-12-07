import { draftLine, tripLine } from '../libText'
import { useBackLayer, useScrollLock } from '../nav'
import type { LibraryStore } from '../useLibrary'

/**
 * 여행 바꾸기 / 새 일정 만들기 선택.
 * mode='new' 는 이어 쓸 초안이 있을 때만 연다: 이어 쓰기 또는 별도 새 초안을 직접 고르게 한다.
 */
export default function LibrarySheet({ lib, currentId, mode, onClose }: { lib: LibraryStore; currentId: string; mode: 'switch' | 'new'; onClose: () => void }) {
  useBackLayer(true, onClose)
  useScrollLock(true)
  const go = (fn: () => void) => {
    fn()
    onClose()
  }
  return (
    <div className="overlay sheet-wrap" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={mode === 'new' ? '새 일정 만들기' : '여행 바꾸기'} onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <button type="button" className="btn btn-sm btn-paper2" onClick={onClose}>
            닫기
          </button>
          <b>{mode === 'new' ? '새 일정 만들기' : '여행 바꾸기'}</b>
          <span />
        </header>
        <div className="sheet-body lib-list">
          {mode === 'new' && <p className="note">작성하던 초안이 있어요. 이어서 쓰거나, 따로 새 초안을 만들 수 있어요.</p>}

          {mode === 'switch' && lib.lib.trips.length > 0 && (
            <>
              <h3 className="lib-h">확정한 여행</h3>
              <ul>
                {lib.lib.trips.map((m) => {
                  const l = tripLine(m)
                  const on = m.id === currentId
                  return (
                    <li key={m.id}>
                      <button className={`lib-row${on ? ' is-on' : ''}`} aria-current={on || undefined} onClick={() => go(() => lib.open({ kind: 'trip', id: m.id }))}>
                        <span className="lib-tag is-trip">확정</span>
                        <span className="lib-text">
                          <b>{l.title}</b>
                          <small>{l.sub}</small>
                        </span>
                        {on ? <em className="lib-now">지금 보는 중</em> : <span className="lib-go" aria-hidden>›</span>}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          {lib.drafts.length > 0 && (
            <>
              <h3 className="lib-h">작성 중인 초안</h3>
              <ul>
                {lib.drafts.map((d) => {
                  const l = draftLine(d)
                  const on = d.id === currentId
                  return (
                    <li key={d.id}>
                      <button className={`lib-row${on ? ' is-on' : ''}`} aria-current={on || undefined} onClick={() => go(() => lib.open({ kind: 'draft', id: d.id }))}>
                        <span className="lib-tag is-draft">초안</span>
                        <span className="lib-text">
                          <b>{mode === 'new' ? `이어서 쓰기: ${l.title}` : l.title}</b>
                          <small>{l.sub}</small>
                        </span>
                        <span className="lib-go" aria-hidden>›</span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}

          <button className="btn btn-coral wide-in" onClick={() => go(lib.startDraft)}>
            {mode === 'new' && lib.drafts.length ? '따로 새 초안 만들기' : '＋ 새 일정 만들기'}
          </button>
        </div>
      </div>
    </div>
  )
}
