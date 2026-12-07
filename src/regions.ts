import { CITIES, type City } from './data/cities'

/**
 * 표준 지역 ID. 초안·확정 여행이 지역 이름 대신 이 ID 를 기준으로 그림·추천을 고른다.
 * 목록은 도시 사전(src/data/cities.ts). main 인 여섯 곳은 기본 지원 여행지(전용 그림 세트 대상)다.
 */
export type Region = City

export const REGION_LIST: Region[] = CITIES

export const regionById = (id: string | undefined) => REGION_LIST.find((r) => r.id === id)

// 긴 이름부터 맞춰서 '나가사키'가 '사가'로 잡히지 않게 한다
const BY_LEN = [...REGION_LIST].sort((a, b) => b.ko.length - a.ko.length)

/** '오키나와 3박 4일'처럼 지역 이름이 들어간 글에서 표준 지역을 찾는다. 없으면 undefined. */
export function regionFromName(name: string | undefined): Region | undefined {
  if (!name) return undefined
  return BY_LEN.find((r) => name.includes(r.ko))
}

// ── 한글 검색 ──
const BASE = 0xac00
const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ'
// 받침 → 다음 글자 첫소리(겹받침은 뒤 자음)
const JONG_TO_CHO = ['', 'ㄱ', 'ㄲ', 'ㅅ', 'ㄴ', 'ㅈ', 'ㅎ', 'ㄷ', 'ㄹ', 'ㄱ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅌ', 'ㅍ', 'ㅎ', 'ㅁ', 'ㅂ', 'ㅅ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ']
const isSyl = (c: string) => c >= '가' && c <= '힣'
const parts = (c: string) => {
  const n = c.charCodeAt(0) - BASE
  return { cho: Math.floor(n / 588), jung: Math.floor((n % 588) / 28), jong: n % 28 }
}
const syl = (cho: number, jung: number, jong = 0) => String.fromCharCode(BASE + cho * 588 + jung * 28 + jong)

/** 글자 하나와 비교하는 조건 */
type Unit = (c: string | undefined) => boolean

/**
 * 입력 중인 한글까지 비교할 수 있게 쪼갠다.
 * - 'ㅇ'(자음만): 그 자음으로 시작하는 글자
 * - 마지막 글자 '옼'(받침 있음): '오' + 'ㅋ…' 로도 맞춘다(오키나와를 치는 중)
 * - 마지막 글자 '카'(받침 없음): '카' 또는 '칸'처럼 받침이 붙은 글자도
 */
function units(q: string): Unit[][] {
  const chars = [...q]
  const plain: Unit[] = chars.map((c, i) => {
    const last = i === chars.length - 1
    if (CHO.includes(c) && !isSyl(c)) {
      const k = CHO.indexOf(c)
      return (t) => !!t && isSyl(t) && parts(t).cho === k
    }
    if (last && isSyl(c) && parts(c).jong === 0) {
      const p = parts(c)
      return (t) => !!t && isSyl(t) && parts(t).cho === p.cho && parts(t).jung === p.jung
    }
    return (t) => t === c
  })
  const out = [plain]
  const lastC = chars[chars.length - 1]
  if (lastC && isSyl(lastC) && parts(lastC).jong) {
    const p = parts(lastC)
    const k = CHO.indexOf(JONG_TO_CHO[p.jong])
    const open = syl(p.cho, p.jung)
    out.push([...plain.slice(0, -1), (t) => t === open, (t) => !!t && isSyl(t) && parts(t).cho === k])
  }
  return out
}

/** 이름의 몇 번째 글자부터 맞는지(-1 이면 안 맞음) */
function matchAt(name: string, us: Unit[][]): number {
  const cs = [...name]
  let best = -1
  for (const u of us) {
    for (let s = 0; s + u.length <= cs.length; s++) {
      if (u.every((f, i) => f(cs[s + i]))) {
        if (best < 0 || s < best) best = s
        break
      }
    }
  }
  return best
}

/**
 * 도시 검색. 한글(입력 중 포함)·영문·다른 이름. 앞에서부터 맞는 것 → 기본 여행지 → 목록 순.
 * 예: '오' → 오사카·오키나와·오카야마…
 */
export function searchCities(query: string, limit = 8): Region[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, '')
  if (!q) return []
  const us = /[가-힣ㄱ-ㅎ]/.test(q) ? units(q) : null
  const scored: { r: Region; s: number; i: number }[] = []
  REGION_LIST.forEach((r, i) => {
    let s = -1
    if (us) {
      const at = Math.min(...[r.ko, ...(r.aka ?? [])].map((n) => matchAt(n.replace(/\s+/g, ''), us)).map((x) => (x < 0 ? 99 : x)))
      if (at < 99) s = at === 0 ? 0 : 2
    }
    const en = r.en.toLowerCase().replace(/[\s-]/g, '')
    if (s < 0 && en.startsWith(q)) s = 1
    else if (s < 0 && en.includes(q)) s = 3
    if (s < 0 && r.ja.includes(q)) s = 1
    if (s >= 0) scored.push({ r, s, i })
  })
  scored.sort((a, b) => a.s - b.s || Number(!!b.r.main) - Number(!!a.r.main) || a.i - b.i)
  return scored.slice(0, limit).map((x) => x.r)
}
