import type { Draft } from '../library'
import { draftLine } from '../libText'
import type { LibraryStore } from '../useLibrary'
import CityArt from './CityArt'
import type { TabId } from './TabBar'

const TEXT: Record<Exclude<TabId, 'trip'>, { title: string; body: string }> = {
  plan: { title: '내 일정', body: '일정을 확정하면 여기에서 날짜별 일정과 지도를 볼 수 있어요.' },
  book: { title: '나의 도장책', body: '확정한 일정의 장소에서 도장을 찍으면 여기에 모여요.' },
  bag: { title: '여행 가방', body: '확정한 여행의 경비·준비물·예약을 여기에서 챙겨요.' },
}

/**
 * 초안만 열려 있을 때 일정·도장책·가방 탭의 진입 안내.
 * 예시 일정이나 다른 여행의 내용을 보여 주지 않아서 '이게 내 여행인가?' 하고 헷갈리지 않게 한다.
 */
export default function EntryGuide({ tab, lib, draft, onTrip }: { tab: TabId; lib: LibraryStore; draft: Draft; onTrip: () => void }) {
  const t = TEXT[tab as Exclude<TabId, 'trip'>]
  const l = draftLine(draft)
  return (
    <main className="screen guide">
      <header className="pagehead">
        <h1>{t.title}</h1>
      </header>
      <CityArt regionId={draft.regionId} variant="card" />
      <section className="card panel">
        <p className="guide-lead">{t.body}</p>
        <p className="hint-sm">
          지금은 <b>{l.title}</b>을(를) 작성 중이에요 · {l.sub}
        </p>
        <button className="btn btn-coral wide-in" onClick={onTrip}>
          일정 짜기 이어서
        </button>
        <button className="btn btn-line wide-in" onClick={lib.leaveDraft}>
          확정한 여행 열기
        </button>
      </section>
    </main>
  )
}
