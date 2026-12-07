import { extKind, extToPlace, popScore, popular, STATUS_KO, type ExtPlace } from '../ext'
import type { Place } from '../types'
import { km, PACE, STEPS, type PlanOptions } from './plan'
import type { Slot } from './types'

/**
 * 일본 어느 지역이든: 구글 장소(리뷰·평점) + 네이버 블로그 언급으로 모은 인기 장소를
 * 가까운 것끼리 묶어(하루 = 한 동네) 시간대별로 배치한다.
 */
export interface AutoRec {
  x: ExtPlace
  kind: Place['kind']
  slots: Slot[]
  tags: string[]
  pop: number // 0~1 인기도
  area: number // 묶음 번호
}

const has = (x: ExtPlace, re: RegExp) => [x.type, ...x.types].some((t) => re.test(t))

function tagsOf(x: ExtPlace, query: string): string[] {
  const t = new Set<string>()
  if (query) t.add(query)
  if (has(x, /ramen/)) t.add('라멘')
  if (has(x, /restaurant|food|meal|izakaya|sushi/)) t.add('맛집')
  if (has(x, /cafe|coffee|bakery|dessert|confectionery|tea_house/)) t.add('카페')
  if (has(x, /shopping|store|market|mall/)) t.add('쇼핑')
  if (has(x, /shrine|temple|place_of_worship|historical|castle|museum|monument|cultural/)) t.add('역사')
  if (has(x, /park|garden|beach|hiking|nature|lake|mountain|island/)) t.add('자연')
  if (has(x, /observation|tower|night_club|bar/)) t.add('야경')
  if (has(x, /zoo|aquarium|amusement|theme_park|playground/)) t.add('아이와')
  if (has(x, /museum|aquarium|shopping_mall|department_store|art_gallery/)) t.add('비 오는 날')
  return [...t]
}

function slotsOf(x: ExtPlace, kind: Place['kind'], tags: string[]): Slot[] {
  if (kind === 'food') {
    if (has(x, /bar|izakaya|pub/)) return ['dinner', 'night']
    if (tags.includes('카페')) return ['afternoon']
    return ['lunch', 'dinner']
  }
  if (kind === 'shop') return ['afternoon', 'night']
  if (tags.includes('야경')) return ['afternoon', 'night']
  return ['morning', 'afternoon']
}

/** 지역의 인기 장소를 분류별로 모은다 (분류마다 구글 1번 + 네이버 최대 20번, 6시간 캐시). */
export async function gatherAuto(region: string, styles: string[]): Promise<AutoRec[]> {
  const extra = ['라멘', '카페', '쇼핑', '야경', '온천'].filter((s) => styles.includes(s))
  const queries = ['', '맛집', ...extra].slice(0, 5)
  const results = await Promise.all(queries.map((q) => popular(region, q).then((r) => r.items.map((x) => ({ x, q })))))
  const byId = new Map<string, { x: ExtPlace; qs: string[] }>()
  for (const { x, q } of results.flat()) {
    if (STATUS_KO[x.status] || x.lat == null || x.lng == null) continue // 휴업·폐업·위치 없음 제외
    const cur = byId.get(x.id)
    if (cur) cur.qs.push(q)
    else byId.set(x.id, { x, qs: [q] })
  }
  const list = [...byId.values()]
    .map(({ x, qs }) => {
      const kind = extKind(x)
      const tags = [...new Set(qs.flatMap((q) => tagsOf(x, q)))]
      return { x, kind, tags, slots: slotsOf(x, kind, tags), pop: popScore(x), area: 0 }
    })
    .filter((r) => r.kind === 'food' || r.kind === 'sight' || r.kind === 'shop')
  const max = Math.max(1, ...list.map((r) => r.pop))
  list.forEach((r) => (r.pop = Math.max(0, r.pop) / max))
  return list
}

const pos = (r: AutoRec) => ({ lat: r.x.lat!, lng: r.x.lng! })

/** 가까운 장소끼리 k개로 묶는다 (가장 인기 있는 곳부터 멀리 떨어진 곳을 씨앗으로). */
function cluster(recs: AutoRec[], k: number) {
  const seeds = [pos([...recs].sort((a, b) => b.pop - a.pop)[0])]
  while (seeds.length < k) {
    const far = recs.reduce(
      (best, r) => {
        const d = Math.min(...seeds.map((s) => km(s, pos(r))))
        return d > best.d ? { r, d } : best
      },
      { r: recs[0], d: -1 },
    )
    if (far.d < 1.5) break // 1.5km 안이면 더 나눌 필요 없음
    seeds.push(pos(far.r))
  }
  for (let it = 0; it < 10; it++) {
    recs.forEach((r) => {
      let best = 0
      seeds.forEach((s, i) => {
        if (km(s, pos(r)) < km(seeds[best], pos(r))) best = i
      })
      r.area = best
    })
    seeds.forEach((_, i) => {
      const m = recs.filter((r) => r.area === i)
      if (m.length) seeds[i] = { lat: m.reduce((a, r) => a + r.x.lat!, 0) / m.length, lng: m.reduce((a, r) => a + r.x.lng!, 0) / m.length }
    })
  }
  return seeds.length
}

export function buildAutoPlan(all: AutoRec[], o: PlanOptions, seed: number, region: string): { title: string; places: Place[] }[] {
  const recs = all.map((r) => ({ ...r }))
  if (!recs.length) return []
  const n = Math.max(1, o.days)
  const k = cluster(recs, Math.min(n, Math.max(1, Math.floor(recs.length / 5))))
  // 큰 동네(인기 합)부터 하루씩
  const weight = Array.from({ length: k }, (_, i) => recs.filter((r) => r.area === i).reduce((a, r) => a + r.pop + 0.5, 0))
  const order = weight
    .map((w, i) => ({ w, i }))
    .sort((a, b) => b.w - a.w)
    .map((x) => x.i)

  const jitter = (id: string) => {
    let h = seed * 31
    for (const c of id) h = (h * 33 + c.charCodeAt(0)) % 997
    return (h % 100) / 100
  }
  const styleScore = (r: AutoRec) => o.styles.reduce((s, st) => s + (r.tags.includes(st) ? 2 : 0), 0)
  const used = new Set<string>()
  // 같은 체인(이름 첫 단어)·같은 음식 종류가 겹치지 않게
  const brand = (r: AutoRec) => r.x.name.split(/\s+/)[0]
  const brands = new Set<string>()

  return Array.from({ length: n }, (_, i) => {
    const area = order[i % order.length]
    let steps = [...PACE[o.pace]]
    if (i === 0 && o.arriveAfternoon) steps = steps.filter((s) => s !== 'morning')
    if (i === n - 1 && n > 1 && o.leaveMorning) steps = steps.filter((s) => ['morning', 'lunch'].includes(s))
    const places: Place[] = []
    let prev: { lat: number; lng: number } | null = null
    const dayTypes = new Set<string>()
    let allDay = false // 테마파크처럼 하루를 다 쓰는 곳을 골랐으면 저녁까지 다른 볼거리는 안 넣음
    for (const key of steps) {
      const st = STEPS[key]
      if (allDay && st.slot !== 'dinner') continue
      const cands = recs.filter((r) => !used.has(r.x.id) && st.kinds.includes(r.kind) && r.slots.includes(st.slot))
      if (!cands.length) continue
      const score = (r: AutoRec) =>
        (r.area === area ? 6 : 0) +
        r.pop * 4 +
        styleScore(r) +
        (key === 'afternoon2' && r.tags.includes('야경') ? 2 : 0) +
        (i === n - 1 && r.tags.includes('쇼핑') ? 1 : 0) +
        (r.kind === 'food' && brands.has(brand(r)) ? -4 : 0) +
        (r.kind === 'food' && dayTypes.has(r.x.type) ? -3 : 0) +
        jitter(r.x.id) -
        (prev ? Math.min(km(prev, pos(r)), 30) * 0.4 : 0)
      const best = cands.reduce((a, b) => (score(b) > score(a) ? b : a))
      if (score(best) < 0) continue
      used.add(best.x.id)
      if (best.kind === 'food') brands.add(brand(best))
      if (best.kind === 'food') dayTypes.add(best.x.type)
      if (has(best.x, /amusement_park|theme_park|water_park/)) allDay = true
      places.push({ ...extToPlace(best.x, region), time: i === 0 && o.arriveAfternoon && key === 'lunch' ? '13:00' : st.time })
      prev = pos(best)
    }
    // 그날 가장 인기 있는 볼거리 이름으로 제목
    const top = places.find((p) => p.kind === 'sight') ?? places[0]
    const base = top ? `${top.name} 주변` : '자유 일정'
    return {
      title: i === 0 && o.arriveAfternoon ? `도착 · ${base}` : i === n - 1 && n > 1 && o.leaveMorning ? `귀국일 · ${base}` : base,
      places,
    }
  })
}
