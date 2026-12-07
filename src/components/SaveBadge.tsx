import { SAMPLE_ID } from '../library'
import type { TripStore } from '../store'

const LABEL = {
  loading: '불러오는 중…',
  saved: '저장됨',
  saving: '저장 중…',
  pending: '곧 저장',
  offline: '오프라인 · 연결되면 저장',
  error: '저장 안 됨',
} as const

export default function SaveBadge({ store }: { store: TripStore }) {
  const local = store.backend.kind === 'local'
  // 예시 일정은 목록에 없는 둘러보기용이라 '저장됨' 대신 예시라고만 알린다
  const sample = store.meta.id === SAMPLE_ID
  const label = sample ? '예시 일정' : local && store.state === 'saved' ? '이 기기에 저장됨' : LABEL[store.state]
  return (
    <span className={`badge s-${store.state}`} role="status" title={store.error || undefined}>
      <i aria-hidden /> {label}
      {store.state === 'error' && (
        <button className="link" onClick={store.retry}>
          다시
        </button>
      )}
    </span>
  )
}
