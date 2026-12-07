import { newId, type CheckItem, type Expense, type Trip } from './types'

/** 기본 환율(100엔 = 원). 여행 전에 [경비 → 환율]에서 그날 환율로 바꾸면 된다. */
export const DEFAULT_RATE = 900

export const rateOf = (t: Trip) => (t.rate && t.rate > 0 ? t.rate : DEFAULT_RATE)
export const toKRW = (e: Pick<Expense, 'amount' | 'cur'>, rate: number) => (e.cur === 'KRW' ? e.amount : (e.amount * rate) / 100)

export const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`
export const yen = (n: number) => `¥${Math.round(n).toLocaleString('ko-KR')}`
export const money = (e: Pick<Expense, 'amount' | 'cur'>) => (e.cur === 'KRW' ? won(e.amount) : yen(e.amount))

/** 여행자 이름 목록 ("엄마, 아빠, 나" → 3명). 이름이 2개 미만이면("둘이서" 등) '나' 한 명으로 본다. */
export function people(t: Trip): string[] {
  const names = t.travelers
    .split(/[,·/、&]|\s및\s|\s와\s|\s과\s/)
    .map((s) => s.trim())
    .filter((s) => s && s.length <= 20 && !/^\d+\s*명$/.test(s))
  const uniq = [...new Set(names)]
  return uniq.length >= 2 ? uniq.slice(0, 12) : ['나']
}

/** 정산: 사람마다 (낸 돈 − 쓴 몫), 그리고 누가 누구에게 얼마 보내면 되는지 */
export function settle(t: Trip) {
  const ps = people(t)
  const rate = rateOf(t)
  const bal = new Map(ps.map((p) => [p, 0]))
  for (const e of t.expenses ?? []) {
    const krw = toKRW(e, rate)
    const share = (e.split.length ? e.split : ps).filter((p) => bal.has(p))
    if (!share.length || !e.payer || !bal.has(e.payer)) continue // 낸 사람이 없으면(공동 지갑) 정산에서 뺀다
    bal.set(e.payer, bal.get(e.payer)! + krw)
    share.forEach((p) => bal.set(p, bal.get(p)! - krw / share.length))
  }
  const give = [...bal].filter(([, v]) => v < -1).map(([p, v]) => ({ p, v: -v }))
  const get = [...bal].filter(([, v]) => v > 1).map(([p, v]) => ({ p, v }))
  const moves: { from: string; to: string; amount: number }[] = []
  give.sort((a, b) => b.v - a.v)
  get.sort((a, b) => b.v - a.v)
  let i = 0
  let j = 0
  while (i < give.length && j < get.length) {
    const m = Math.min(give[i].v, get[j].v)
    if (m >= 10) moves.push({ from: give[i].p, to: get[j].p, amount: Math.round(m / 10) * 10 })
    give[i].v -= m
    get[j].v -= m
    if (give[i].v < 1) i++
    if (get[j].v < 1) j++
  }
  return { balances: [...bal], moves }
}

/** 일본 여행 준비물 기본 목록 */
export const CHECK_TEMPLATE: Record<string, string[]> = {
  '서류·돈': ['여권 (유효기간 6개월 이상)', '항공권 e-티켓', '숙소 예약 확인서', '엔화 현금', '해외 결제 카드·트래블 카드', 'Visit Japan Web 등록 (입국·세관 QR)', '여행자 보험'],
  전자기기: ['휴대폰 충전기', '보조 배터리 (기내 반입만)', '돼지코 어댑터 (일본 110V, A타입)', 'eSIM·유심·포켓 와이파이'],
  생활: ['상비약 (소화제·진통제·밴드)', '세면도구', '편한 신발', '우산·우비', '동전 지갑 (일본은 동전 많이 씀)', '에코백·장바구니'],
  '출발 전': ['교통 패스 필요하면 미리 구입', '맛집·입장권 예약', '구글 지도 오프라인 지도 받기', '날씨 확인'],
}

export function templateItems(existing: CheckItem[]): CheckItem[] {
  const have = new Set(existing.map((x) => x.text))
  return Object.entries(CHECK_TEMPLATE).flatMap(([group, texts]) =>
    texts.filter((text) => !have.has(text)).map((text) => ({ id: newId(), group, text, done: false })),
  )
}
