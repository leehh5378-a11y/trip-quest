import { readDeployId } from './api'
import { newId, type Kind, type Place } from './types'

/** 구글 장소 + 네이버 블로그 정보. 키는 Apps Script 쪽에만 있고, 앱은 배포 ID로 중계만 부탁한다. */
export interface ExtPlace {
  id: string
  name: string
  address: string
  lat: number | null
  lng: number | null
  rating: number | null
  reviews: number
  type: string
  typeKo: string
  types: string[]
  status: string // OPERATIONAL | CLOSED_TEMPORARILY | CLOSED_PERMANENTLY
  openNow: boolean | null
  hours: string[]
  mapsUri: string
  blog?: number | null
  /** 구글의 짧은 소개(있는 곳만) */
  summary?: string
  /** 현 · 시 · 구 */
  area?: string
  /** 네이버 블로그 맨 위 글 한 토막 */
  blogSnippet?: string
  /** 개발용 가짜 응답(MOCK 배포 ID). 화면에 '개발용 예시'로 표시 */
  mock?: boolean
}

const base = () => {
  const id = readDeployId()
  return id ? `https://script.google.com/macros/s/${id}/exec` : null
}

async function get<T>(params: Record<string, string>): Promise<T> {
  const id = readDeployId()
  if (import.meta.env.DEV && id?.startsWith('MOCK')) return (await import('./devExt')).mockExt(params) as Promise<T>
  const url = base()
  if (!url) throw new Error('구글 시트에 연결해야 쓸 수 있어요.')
  const res = await fetch(url + '?' + new URLSearchParams(params), { redirect: 'follow' })
  if (!res.ok) throw new Error(`서버 응답 ${res.status}`)
  const j = await res.json()
  if (j.error) throw new Error(j.error)
  return j as T
}

export const extReady = () => !!base()
export const extStatus = () => get<{ google: boolean; naver: boolean }>({ action: 'apis' })
/** 분류(또는 세부 분류 검색어)별 20곳. page 2·3 은 '더 보기'(more 가 true 일 때만, 예전 서버는 more 없음) */
export const popular = (region: string, cat: string, page = 1) =>
  get<{ items: ExtPlace[]; naver: boolean; more?: boolean }>(page > 1 ? { action: 'popular', region, cat, page: String(page) } : { action: 'popular', region, cat })
export const checkPlace = async (q: string) => (await get<{ place: ExtPlace | null }>({ action: 'check', q })).place

export const blogSearchUrl = (q: string) =>
  `https://search.naver.com/search.naver?ssc=tab.blog.all&query=${encodeURIComponent(q)}`

export function extKind(p: ExtPlace): Kind {
  const t = [p.type, ...p.types]
  if (t.some((x) => /lodging|hotel|ryokan/.test(x))) return 'stay'
  if (t.some((x) => /restaurant|cafe|food|bakery|bar|ramen|meal|coffee|dessert|izakaya/.test(x))) return 'food'
  if (t.some((x) => /store|shopping|market|mall/.test(x))) return 'shop'
  if (t.some((x) => /train_station|subway|transit/.test(x))) return 'train'
  return 'sight'
}

/** 리뷰 수·한국 블로그 언급·평점을 합친 점수 */
export function popScore(p: ExtPlace) {
  return Math.log10(p.reviews + 1) * 2 + (p.blog != null ? Math.log10(p.blog + 1) * 1.5 : 0) + (p.rating ? (p.rating - 4) * 2 : 0)
}

export const STATUS_KO: Record<string, string> = {
  CLOSED_TEMPORARILY: '임시 휴업',
  CLOSED_PERMANENTLY: '폐업',
}

const KO: Record<string, string> = Object.fromEntries(
  (
    'Hokkaido 홋카이도,Aomori 아오모리,Iwate 이와테,Miyagi 미야기,Akita 아키타,Yamagata 야마가타,Fukushima 후쿠시마,Ibaraki 이바라키,Tochigi 도치기,Gunma 군마,' +
    'Saitama 사이타마,Chiba 지바,Tokyo 도쿄,Kanagawa 가나가와,Niigata 니가타,Toyama 도야마,Ishikawa 이시카와,Fukui 후쿠이,Yamanashi 야마나시,Nagano 나가노,' +
    'Gifu 기후,Shizuoka 시즈오카,Aichi 아이치,Mie 미에,Shiga 시가,Kyoto 교토,Osaka 오사카,Hyogo 효고,Nara 나라,Wakayama 와카야마,Tottori 돗토리,Shimane 시마네,' +
    'Okayama 오카야마,Hiroshima 히로시마,Yamaguchi 야마구치,Tokushima 도쿠시마,Kagawa 가가와,Ehime 에히메,Kochi 고치,Fukuoka 후쿠오카,Saga 사가,Nagasaki 나가사키,' +
    'Kumamoto 구마모토,Oita 오이타,Miyazaki 미야자키,Kagoshima 가고시마,Okinawa 오키나와,' +
    'Sapporo 삿포로,Otaru 오타루,Hakodate 하코다테,Furano 후라노,Biei 비에이,Sendai 센다이,Yokohama 요코하마,Kamakura 가마쿠라,Hakone 하코네,Nikko 닛코,' +
    'Karuizawa 가루이자와,Atami 아타미,Fujikawaguchiko 후지카와구치코,Nagoya 나고야,Takayama 다카야마,Kanazawa 가나자와,Kobe 고베,Himeji 히메지,Uji 우지,' +
    'Kurashiki 구라시키,Hatsukaichi 하쓰카이치,Matsuyama 마쓰야마,Takamatsu 다카마쓰,Kitakyushu 기타큐슈,Dazaifu 다자이후,Itoshima 이토시마,Yufu 유후,Beppu 벳푸,' +
    'Ibusuki 이부스키,Naha 나하,Onna 온나,Motobu 모토부,Nanjo 난조,Chatan 차탄,Nago 나고,Itoman 이토만,Urasoe 우라소에,Ginowan 기노완,Tomigusuku 도미구스쿠,' +
    'Yomitan 요미탄,Ishigaki 이시가키,Miyakojima 미야코지마,Kunigami 구니가미,Nakagami 나카가미,Shimajiri 시마지리,' +
    'Shinjuku 신주쿠,Shibuya 시부야,Minato 미나토,Chuo 주오,Chiyoda 지요다,Taito 다이토,Sumida 스미다,Toshima 도시마,Meguro 메구로,Shinagawa 시나가와,' +
    'Koto 고토,Bunkyo 분쿄,Setagaya 세타가야,Nakano 나카노,Ota 오타,Kita 기타,Naniwa 나니와,Tennoji 덴노지,Konohana 고노하나,Higashiyama 히가시야마,' +
    'Sakyo 사쿄,Ukyo 우쿄,Kamigyo 가미교,Shimogyo 시모교,Nakagyo 나카교,Fushimi 후시미,Hakata 하카타,Higashi 히가시,Sawara 사와라,Nishi 니시,Minami 미나미,Jonan 조난'
  )
    .split(',')
    .map((x) => x.split(' ') as [string, string]),
)
const SUFFIX: [RegExp, string][] = [
  [/\s*Ward$|-ku$/i, '구'],
  [/\s*City$|-shi$/i, '시'],
  [/\s*District$|-gun$/i, '군'],
  [/\s*Town$|-cho$|-machi$/i, '정'],
  [/\s*Village$|-son$|-mura$/i, '촌'],
  [/\s*Prefecture$|-ken$/i, ''],
]

/** 'Okinawa · Motobu' → '오키나와 · 모토부' (모르는 이름은 그대로) */
export function areaKo(area = '') {
  const parts = area.split(' · ').map((w) => {
    let suf = ''
    let base = w.trim()
    for (const [re, ko] of SUFFIX)
      if (re.test(base)) {
        base = base.replace(re, '')
        suf = ko
        break
      }
    const ko = KO[base]
    return ko ? (suf && suf !== '구' && suf !== '군' ? ko : ko + suf) : w.trim()
  })
  return [...new Set(parts)].join(' · ')
}

const hangul = (s = '') => /[가-힣]/.test(s)

/** 한 줄 소개: 한국어 구글 소개 → 블로그 한 토막 → 영어 소개 → '종류 · 동네' */
export function about(p: ExtPlace): { text: string; from: 'google' | 'blog' | '' } {
  if (p.summary && hangul(p.summary)) return { text: p.summary, from: 'google' }
  if (p.blogSnippet) return { text: p.blogSnippet, from: 'blog' }
  if (p.summary) return { text: p.summary, from: 'google' }
  return { text: '', from: '' }
}

export function describe(p: ExtPlace) {
  const a = about(p)
  return a.from === 'google' ? a.text : [p.typeKo, areaKo(p.area)].filter(Boolean).join(' · ')
}

export function extToPlace(p: ExtPlace, region: string): Place {
  return {
    id: newId(),
    time: '',
    kind: extKind(p),
    name: p.name,
    localName: '',
    memo: [describe(p), p.rating ? `★${p.rating} (${p.reviews.toLocaleString()})` : ''].filter(Boolean).join(' · '),
    lat: p.lat,
    lng: p.lng,
    address: p.address,
    mapUrl: p.mapsUri,
    naverUrl: blogSearchUrl(`${p.name} ${region}`),
  }
}

/** 이름으로 찾기(최대 10곳). 예전 서버(검색 없음)는 한 곳만 찾는 check 로 대신한다 */
export async function searchPlaces(q: string): Promise<ExtPlace[]> {
  const r = await get<{ items?: ExtPlace[] }>({ action: 'search', q })
  if (Array.isArray(r.items)) return r.items
  const p = await checkPlace(q)
  return p ? [p] : []
}

/** 하루 정보(서버 dayinfo): 구간별 실제 이동 시간, 장소별 영업시간 */
export interface Leg {
  min: number
  km: number
  mode: 'walk' | 'drive' | 'transit'
  /** 대중교통 경로가 없어 차 기준으로 받은 값 */
  alt?: 'drive'
  /** 구글 인코딩 경로선 */
  line: string
}
export interface Hours {
  id: string
  status: string
  /** 요일별 글(구글 표기) */
  hours: string[]
  /** [요일(0=일), 시, 분] 열고 닫는 시각. 닫는 시각 없으면 24시간 */
  periods: { o: [number, number, number] | null; c: [number, number, number] | null }[]
}
export interface DayInfoRes {
  legs: (Leg | null)[]
  places: (Hours | null)[]
  errors: { hours?: string; route?: string }
}
export type DayPt = { n: string; lat: number | null; lng: number | null; g?: string }

export async function fetchDayInfo(pts: DayPt[], mode: 'car' | 'transit'): Promise<DayInfoRes> {
  const r = await get<Partial<DayInfoRes>>({ action: 'dayinfo', pts: JSON.stringify(pts), mode })
  if (!Array.isArray(r.legs) || !Array.isArray(r.places)) throw new Error('서버(Apps Script)를 새 버전으로 올려야 이동 시간·영업시간이 나와요.')
  return { legs: r.legs, places: r.places, errors: r.errors ?? {} }
}
