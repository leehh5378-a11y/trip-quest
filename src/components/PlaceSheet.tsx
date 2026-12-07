import { useScrollLock } from '../nav'
import { useEffect, useRef, useState } from 'react'
import { compressImage, rememberPhoto } from '../photos'
import type { TripStore } from '../store'
import { KINDS, type Place, type Trip } from '../types'
import { shortDate } from '../util'
import Photo from './Photo'

interface Hit {
  display_name: string
  lat: string
  lon: string
}

/** 장소 하나 고치기. [완료]를 눌러야 일정에 반영된다. */
export default function PlaceSheet({
  store,
  trip,
  place,
  dayIndex,
  isNew,
  onSave,
  onDelete,
  onClose,
}: {
  store: TripStore
  trip: Trip
  place: Place
  dayIndex: number
  isNew: boolean
  onSave: (p: Place, day: number) => void
  onDelete: () => void
  onClose: () => void
}) {
  const [p, setP] = useState<Place>(place)
  useScrollLock(true)
  const [day, setDay] = useState(dayIndex)
  const [hits, setHits] = useState<Hit[] | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const firstRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    firstRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = <K extends keyof Place>(k: K, v: Place[K]) => setP((x) => ({ ...x, [k]: v }))

  const search = async () => {
    const q = [p.localName || p.name, p.address, trip.region].filter(Boolean).join(' ')
    if (!q.trim()) return setErr('이름이나 주소를 먼저 적어 주세요.')
    setBusy('search')
    setErr('')
    try {
      const url =
        'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&accept-language=ko&countrycodes=jp&q=' +
        encodeURIComponent(q)
      const res = await fetch(url)
      const j = (await res.json()) as Hit[]
      setHits(j)
      if (!j.length) setErr('찾지 못했어요. 일본어 이름이나 주소로 다시 찾아보세요.')
    } catch {
      setErr('위치 찾기에 실패했어요. 인터넷 연결을 확인해 주세요.')
    } finally {
      setBusy('')
    }
  }

  const upload = async (file: File) => {
    setBusy('photo')
    setErr('')
    try {
      const data = await compressImage(file)
      const ref = await store.backend.uploadPhoto(data)
      rememberPhoto(ref, data)
      set('photo', ref)
    } catch (e) {
      setErr(
        navigator.onLine
          ? `사진을 올리지 못했어요. ${e instanceof Error ? e.message : ''}`
          : '사진은 인터넷이 연결됐을 때 올릴 수 있어요.',
      )
    } finally {
      setBusy('')
    }
  }

  const details = p.details ?? []
  const setDetail = (i: number, k: 'label' | 'value', v: string) =>
    set(
      'details',
      details.map((x, j) => (j === i ? { ...x, [k]: v } : x)),
    )

  const num = (v: string) => (v.trim() === '' || Number.isNaN(Number(v)) ? null : Number(v))

  return (
    <div className="overlay sheet-wrap" onClick={onClose}>
      <form
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={isNew ? '퀘스트 추가' : '퀘스트 고치기'}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault()
          onSave({ ...p, name: p.name.trim() || '이름 없는 장소' }, day)
        }}
      >
        <header className="sheet-head">
          <button type="button" className="btn btn-sm btn-paper2" onClick={onClose}>
            취소
          </button>
          <b>{isNew ? '퀘스트 추가' : '퀘스트 고치기'}</b>
          <button type="submit" className="btn btn-sm btn-coral" disabled={!!busy}>
            완료
          </button>
        </header>

        <div className="sheet-body">
          <label className="field">
            <span>이름</span>
            <input ref={firstRef} value={p.name} onChange={(e) => set('name', e.target.value)} maxLength={80} placeholder="예: 다자이후 텐만구" />
          </label>
          <label className="field">
            <span>현지어 이름 (일본어)</span>
            <input value={p.localName ?? ''} onChange={(e) => set('localName', e.target.value)} maxLength={80} placeholder="예: 太宰府天満宮" lang="ja" />
          </label>

          <div className="field">
            <span>종류</span>
            <div className="kinds" role="radiogroup">
              {KINDS.map((k) => (
                <button
                  type="button"
                  key={k.id}
                  role="radio"
                  aria-checked={p.kind === k.id}
                  className={`chip k-${k.id}${p.kind === k.id ? ' is-on' : ''}`}
                  onClick={() => set('kind', k.id)}
                >
                  {k.icon} {k.ko}
                </button>
              ))}
            </div>
          </div>

          <div className="row2">
            <label className="field">
              <span>시간</span>
              <input type="time" value={p.time} onChange={(e) => set('time', e.target.value)} />
            </label>
            <label className="field">
              <span>스테이지</span>
              <select value={day} onChange={(e) => setDay(Number(e.target.value))}>
                {trip.days.map((d, i) => (
                  <option key={i} value={i}>
                    {i + 1}일차 {shortDate(d.date)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="field">
            <span>메모</span>
            <textarea rows={3} value={p.memo ?? ''} onChange={(e) => set('memo', e.target.value)} maxLength={1000} />
          </label>

          <fieldset className="group">
            <legend>위치</legend>
            <label className="field">
              <span>주소</span>
              <input value={p.address ?? ''} onChange={(e) => set('address', e.target.value)} maxLength={200} />
            </label>
            <button type="button" className="btn btn-sm btn-ink" onClick={search} disabled={busy === 'search'}>
              {busy === 'search' ? '찾는 중…' : '🔎 위치 찾기'}
            </button>
            {hits && hits.length > 0 && (
              <ul className="hits">
                {hits.map((h, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => {
                        setP((x) => ({ ...x, lat: Number(h.lat), lng: Number(h.lon), address: x.address || h.display_name.slice(0, 200) }))
                        setHits(null)
                      }}
                    >
                      {h.display_name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="row2">
              <label className="field">
                <span>위도</span>
                <input inputMode="decimal" value={p.lat ?? ''} onChange={(e) => set('lat', num(e.target.value))} />
              </label>
              <label className="field">
                <span>경도</span>
                <input inputMode="decimal" value={p.lng ?? ''} onChange={(e) => set('lng', num(e.target.value))} />
              </label>
            </div>
            <p className="hint-sm">위치 검색: © OpenStreetMap 기여자</p>
          </fieldset>

          <fieldset className="group">
            <legend>링크</legend>
            <label className="field">
              <span>지도 링크 (비우면 이름으로 검색)</span>
              <input type="url" value={p.mapUrl ?? ''} onChange={(e) => set('mapUrl', e.target.value)} placeholder="https://maps.app.goo.gl/…" />
            </label>
            <label className="field">
              <span>네이버 여행·블로그 링크</span>
              <input type="url" value={p.naverUrl ?? ''} onChange={(e) => set('naverUrl', e.target.value)} placeholder="https://…" />
            </label>
          </fieldset>

          <fieldset className="group">
            <legend>사진</legend>
            <Photo backend={store.backend} photoRef={p.photo} className="sheet-photo" />
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) void upload(f)
                e.target.value = ''
              }}
            />
            <div className="row-btns">
              <button type="button" className="btn btn-sm btn-ink" onClick={() => fileRef.current?.click()} disabled={busy === 'photo'}>
                {busy === 'photo' ? '올리는 중…' : p.photo ? '사진 바꾸기' : '📷 사진 올리기'}
              </button>
              {p.photo && (
                <button type="button" className="btn btn-sm btn-paper2" onClick={() => set('photo', '')}>
                  사진 빼기
                </button>
              )}
            </div>
            <label className="field">
              <span>사진 출처 (직접 찍은 사진이 아니면 꼭 적기)</span>
              <input value={p.photoCredit ?? ''} onChange={(e) => set('photoCredit', e.target.value)} maxLength={120} placeholder="예: 직접 촬영 / 출처 이름" />
            </label>
          </fieldset>

          <fieldset className="group">
            <legend>상세 정보</legend>
            {details.map((x, i) => (
              <div className="detail-row" key={i}>
                <input aria-label="항목" value={x.label} onChange={(e) => setDetail(i, 'label', e.target.value)} placeholder="예약번호" maxLength={40} />
                <input aria-label="내용" value={x.value} onChange={(e) => setDetail(i, 'value', e.target.value)} placeholder="ABC123" maxLength={300} />
                <button type="button" className="icon-btn sm" aria-label="이 줄 지우기" onClick={() => set('details', details.filter((_, j) => j !== i))}>
                  ✕
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-sm btn-paper2" onClick={() => set('details', [...details, { label: '', value: '' }])}>
              + 줄 추가
            </button>
          </fieldset>

          <label className="check">
            <input type="checkbox" checked={!!p.done} onChange={(e) => set('done', e.target.checked)} /> 도장 받음 (방문 완료)
          </label>

          {err && (
            <p className="err" role="alert">
              {err}
            </p>
          )}

          {!isNew && (
            <button
              type="button"
              className="btn btn-danger"
              onClick={() => {
                if (confirm(`'${place.name}' 퀘스트를 지울까요? 지운 뒤 [되돌리기]로 살릴 수 있어요.`)) onDelete()
              }}
            >
              이 퀘스트 지우기
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
