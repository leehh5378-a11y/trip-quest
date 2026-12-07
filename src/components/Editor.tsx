import { useEffect, useRef, useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { shareUrl } from '../api'
import { useBackLayer } from '../nav'
import { compressImage, rememberPhoto } from '../photos'
import { parseBackup, toBackup } from '../normalize'
import { sampleTrip } from '../sample'
import type { TripStore } from '../store'
import { kindInfo, newId, type Place, type Trip } from '../types'
import { addDays, byTime, renumberDates, shortDate, toDateStr } from '../util'
import PlaceSheet from './PlaceSheet'
import Photo from './Photo'
import SaveBadge from './SaveBadge'

function Row({ p, onOpen }: { p: Place; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id })
  const k = kindInfo(p.kind)
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`erow k-${p.kind}${isDragging ? ' is-drag' : ''}`}
    >
      <button className="handle" aria-label={`${p.name} 순서 바꾸기 (끌기)`} {...attributes} {...listeners}>
        ⋮⋮
      </button>
      <button className="erow-main" onClick={onOpen}>
        <span className="erow-time num">{p.time || '--:--'}</span>
        <span className={`erow-icon k-${p.kind}`} aria-hidden>
          {k.icon}
        </span>
        <span className="erow-name">
          {p.name}
          {p.done && <em> ✓</em>}
          {(p.lat == null || p.lng == null) && <small className="warn"> 위치 없음</small>}
        </span>
        <span aria-hidden>›</span>
      </button>
    </li>
  )
}

type Editing = { place: Place; day: number; isNew: boolean }

export default function Editor({
  store,
  trip,
  focusId,
  onBack,
  onRecs,
  onDisconnect,
}: {
  store: TripStore
  trip: Trip
  focusId?: string
  onBack: () => void
  onRecs: (day: number) => void
  /** 이 기기에서 공유 여행 연결 끊기 */
  onDisconnect: () => void
}) {
  const [editing, setEditing] = useState<Editing | null>(null)
  useBackLayer(!!editing, () => setEditing(null))
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const coverRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  // 스테이지 화면에서 [고치기]로 들어오면 그 장소를 바로 연다
  useEffect(() => {
    if (!focusId) return
    trip.days.forEach((d, i) => {
      const p = d.places.find((x) => x.id === focusId)
      if (p) setEditing({ place: p, day: i, isNew: false })
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusId])

  // 스테이지에서 바로 들어온 경우, 시트를 닫으면 스테이지로 돌아간다
  const closeSheet = () => {
    setEditing(null)
    if (focusId) onBack()
  }

  const flash = (s: string) => {
    setMsg(s)
    window.setTimeout(() => setMsg(''), 2500)
  }

  const up = store.update
  const setMeta = <K extends keyof Trip>(k: K, v: Trip[K]) => up((t) => ({ ...t, [k]: v }))
  const setDays = (fn: (days: Trip['days']) => Trip['days']) => up((t) => ({ ...t, days: fn(t.days) }))

  const onDragEnd = (day: number) => (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    setDays((days) =>
      days.map((d, i) => {
        if (i !== day) return d
        const from = d.places.findIndex((p) => p.id === active.id)
        const to = d.places.findIndex((p) => p.id === over.id)
        return { ...d, places: arrayMove(d.places, from, to) }
      }),
    )
  }

  const savePlace = (p: Place, day: number) => {
    const ed = editing!
    setDays((days) => {
      const next = days.map((d) => ({ ...d, places: d.places.filter((x) => x.id !== p.id) }))
      const target = next[day]
      if (!ed.isNew && ed.day === day) {
        // 같은 날이면 자리 유지
        const old = days[day].places
        const pos = old.findIndex((x) => x.id === p.id)
        target.places.splice(pos < 0 ? target.places.length : pos, 0, p)
      } else target.places.push(p)
      return next
    })
    closeSheet()
  }

  const deletePlace = () => {
    const id = editing!.place.id
    setDays((days) => days.map((d) => ({ ...d, places: d.places.filter((x) => x.id !== id) })))
    closeSheet()
    flash('지웠어요. [되돌리기]로 살릴 수 있어요.')
  }

  const addDay = () =>
    up((t) => {
      const last = t.days[t.days.length - 1]?.date || toDateStr(new Date())
      return { ...t, days: [...t.days, { date: t.days.length ? addDays(last, 1) : last, title: '', places: [] }] }
    })

  const removeDay = (i: number) => {
    const d = trip.days[i]
    if (d.places.length && !confirm(`${i + 1}일차와 그 안의 퀘스트 ${d.places.length}개를 지울까요?`)) return
    up((t) => renumberDates({ ...t, days: t.days.filter((_, j) => j !== i) }, t.days[0]?.date))
  }

  const uploadCover = async (f: File) => {
    setBusy(true)
    try {
      const data = await compressImage(f, 1600)
      const ref = await store.backend.uploadPhoto(data)
      rememberPhoto(ref, data)
      setMeta('cover', { ...trip.cover, image: ref })
    } catch (e) {
      flash(navigator.onLine ? `표지 사진을 올리지 못했어요. ${e instanceof Error ? e.message : ''}` : '사진은 인터넷이 연결됐을 때 올릴 수 있어요.')
    } finally {
      setBusy(false)
    }
  }

  const exportJson = () => {
    const blob = new Blob([JSON.stringify(toBackup(trip), null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${trip.title || 'trip'}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importJson = async (f: File) => {
    try {
      const t = parseBackup(await f.text())
      if (!confirm(`지금 여는 여행 '${trip.title}'을(를) 파일의 '${t.title}' 내용으로 바꿀까요? [되돌리기]로 되돌릴 수 있어요.`)) return
      // 여행 ID 는 지금 여행 것으로(다른 여행으로 둔갑하지 않게). 일차 ID 는 파일 것을 두어야 경비 날짜가 맞는다
      store.replace({ ...t, id: trip.id })
      flash('불러왔어요.')
    } catch (e) {
      flash(e instanceof Error && e.message ? e.message : '여행 퀘스트에서 내보낸 JSON 파일이 아니에요.')
    }
  }

  const copyShare = async () => {
    const url = shareUrl(store.deployId)
    try {
      await navigator.clipboard.writeText(url)
      flash('링크를 복사했어요. 링크를 받은 사람은 누구나 고칠 수 있어요.')
    } catch {
      prompt('이 링크를 복사하세요', url)
    }
  }

  return (
    <main className="editor screen">
      <header className="topbar">
        <button className="icon-btn" onClick={onBack} aria-label="돌아가기">
          ←
        </button>
        <div className="topbar-title">
          <b>일정 편집</b>
        </div>
        <button className="btn btn-sm btn-paper2" onClick={store.undo} disabled={!store.canUndo}>
          ↶ 되돌리기
        </button>
        <SaveBadge store={store} />
      </header>

      {store.state === 'error' && store.error && (
        <p className="banner err" role="alert">
          {store.error}
        </p>
      )}

      <section className="card panel">
        <h2>기본 정보</h2>
        <label className="field">
          <span>여행 제목</span>
          <input value={trip.title} onChange={(e) => setMeta('title', e.target.value)} maxLength={80} />
        </label>
        <label className="field">
          <span>한 줄 소개</span>
          <input value={trip.tagline} onChange={(e) => setMeta('tagline', e.target.value)} maxLength={160} />
        </label>
        <div className="row2">
          <label className="field">
            <span>누구랑</span>
            <input value={trip.travelers} onChange={(e) => setMeta('travelers', e.target.value)} maxLength={40} placeholder="둘이서" />
          </label>
          <label className="field">
            <span>지역</span>
            <input value={trip.region} onChange={(e) => setMeta('region', e.target.value)} maxLength={40} placeholder="후쿠오카" />
          </label>
        </div>
        <label className="field">
          <span>출발일 (바꾸면 모든 날짜가 함께 밀려요)</span>
          <input
            type="date"
            value={trip.days[0]?.date ?? ''}
            onChange={(e) => e.target.value && up((t) => renumberDates(t, e.target.value))}
          />
        </label>
        <label className="check">
          <input type="checkbox" checked={trip.isSample} onChange={(e) => setMeta('isSample', e.target.checked)} /> 예시 일정 안내 보이기
        </label>
        <label className="check">
          <input type="checkbox" checked={trip.routeIsExample} onChange={(e) => setMeta('routeIsExample', e.target.checked)} /> 예시 동선 안내 보이기
        </label>
      </section>

      <section className="card panel">
        <h2>표지 사진</h2>
        <Photo backend={store.backend} photoRef={trip.cover.image} className="sheet-photo" />
        <input
          ref={coverRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void uploadCover(f)
            e.target.value = ''
          }}
        />
        <div className="row-btns">
          <button className="btn btn-sm btn-ink" onClick={() => coverRef.current?.click()} disabled={busy}>
            {busy ? '올리는 중…' : trip.cover.image ? '표지 바꾸기' : '📷 표지 사진 올리기'}
          </button>
          {trip.cover.image && (
            <button className="btn btn-sm btn-paper2" onClick={() => setMeta('cover', { image: '', credit: '' })}>
              기본 그림으로
            </button>
          )}
        </div>
        <label className="field">
          <span>사진 출처</span>
          <input
            value={trip.cover.credit}
            onChange={(e) => setMeta('cover', { ...trip.cover, credit: e.target.value })}
            maxLength={120}
            placeholder="예: 직접 촬영"
          />
        </label>
      </section>

      {trip.days.map((d, i) => (
        <section className="card panel day" key={i}>
          <div className="day-head">
            <span className="stage-label">
              STAGE {i + 1} <small>{shortDate(d.date)}</small>
            </span>
            <input
              className="day-title"
              aria-label={`${i + 1}일차 제목`}
              value={d.title}
              onChange={(e) => setDays((days) => days.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
              placeholder="이날의 제목"
              maxLength={60}
            />
          </div>
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd(i)}>
            <SortableContext items={d.places.map((p) => p.id)} strategy={verticalListSortingStrategy}>
              <ul className="elist">
                {d.places.map((p) => (
                  <Row key={p.id} p={p} onOpen={() => setEditing({ place: p, day: i, isNew: false })} />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
          <div className="row-btns">
            <button
              className="btn btn-sm btn-coral"
              onClick={() =>
                setEditing({
                  place: { id: newId(), time: '', kind: 'sight', name: '', lat: null, lng: null },
                  day: i,
                  isNew: true,
                })
              }
            >
              + 퀘스트
            </button>
            <button className="btn btn-sm btn-gold" onClick={() => onRecs(i)}>
              🎯 추천에서
            </button>
            <button
              className="btn btn-sm btn-paper2"
              onClick={() => setDays((days) => days.map((x, j) => (j === i ? { ...x, places: [...x.places].sort(byTime) } : x)))}
            >
              시간순 정렬
            </button>
            <button className="btn btn-sm btn-paper2 push" onClick={() => removeDay(i)} disabled={trip.days.length <= 1}>
              날 지우기
            </button>
          </div>
        </section>
      ))}

      <button className="btn btn-ink wide" onClick={addDay}>
        + 하루 더하기
      </button>

      <section className="card panel">
        <h2>공유 · 백업</h2>
        {store.backend.kind === 'sheet' ? (
          <>
            <p className="hint-sm">링크를 아는 사람은 누구나 이 일정을 보고 고칠 수 있어요. 믿는 사람에게만 보내 주세요.</p>
            <button className="btn btn-coral" onClick={copyShare}>
              🔗 편집 링크 복사
            </button>
          </>
        ) : (
          <p className="hint-sm">
            지금은 이 기기에만 저장돼요. 같이 고치려면 구글 시트에 연결하세요 (README의 “구글 시트 연결” 참고).
          </p>
        )}
        <div className="row-btns">
          <button className="btn btn-sm btn-paper2" onClick={exportJson}>
            ⬇ 파일로 내보내기
          </button>
          <button className="btn btn-sm btn-paper2" onClick={() => importRef.current?.click()}>
            ⬆ 파일 불러오기
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void importJson(f)
              e.target.value = ''
            }}
          />
        </div>
        <div className="row-btns">
          <button
            className="btn btn-sm btn-paper2"
            onClick={() => confirm('예시 일정(후쿠오카)으로 바꿀까요? [되돌리기]로 되돌릴 수 있어요.') && store.replace(sampleTrip())}
          >
            예시 일정으로 바꾸기
          </button>
          {store.backend.kind === 'sheet' && (
            <button
              className="btn btn-sm btn-paper2"
              onClick={() => {
                if (!confirm('이 기기에서 구글 시트 연결을 끊을까요? 시트 내용은 그대로 남아요.')) return
                onDisconnect()
              }}
            >
              이 기기 연결 끊기
            </button>
          )}
        </div>
      </section>

      {msg && (
        <div className="toast" role="status">
          {msg}
        </div>
      )}

      {editing && (
        <PlaceSheet
          key={editing.place.id}
          store={store}
          trip={trip}
          place={editing.place}
          dayIndex={editing.day}
          isNew={editing.isNew}
          onSave={savePlace}
          onDelete={deletePlace}
          onClose={closeSheet}
        />
      )}
    </main>
  )
}
