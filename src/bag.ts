import { newId, type CheckItem, type Expense, type Trip, type Voucher } from './types'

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

/** 예산 요약. 예산 없음·지출 0·초과를 구분한다 */
export function budgetOf(t: Trip) {
  const rate = rateOf(t)
  const spent = Math.round((t.expenses ?? []).reduce((a, e) => a + toKRW(e, rate), 0))
  const budget = t.budget && t.budget > 0 ? Math.round(t.budget) : 0
  const state: 'nobudget' | 'empty' | 'ok' | 'over' = !budget ? 'nobudget' : spent === 0 ? 'empty' : spent > budget ? 'over' : 'ok'
  return { budget, spent, left: budget - spent, pct: budget ? Math.round((spent / budget) * 100) : 0, state }
}

/** 환율·예산 입력 확인. 문제 있으면 안내 문구 */
export function checkMoneyInput(k: 'rate' | 'budget', v: string): { ok: true; value: number } | { ok: false; msg: string } {
  const t = v.replace(/[,\s원]/g, '')
  if (!t) return { ok: true, value: 0 }
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0) return { ok: false, msg: '숫자만 적어 주세요.' }
  if (k === 'rate' && (n < 300 || n > 3000)) return { ok: false, msg: '100엔당 원이에요. 보통 800~1,000 사이예요.' }
  if (k === 'budget' && n > 0 && n < 1000) return { ok: false, msg: '원 단위로 적어 주세요(예: 500000).' }
  return { ok: true, value: k === 'budget' ? Math.round(n) : n }
}

/** 정수 원으로 n명에게 나누기. 남는 원은 앞사람부터 1원씩(합계가 정확히 맞게) */
const splitWon = (total: number, n: number) => {
  const base = Math.floor(total / n)
  const rest = total - base * n
  return Array.from({ length: n }, (_, i) => base + (i < rest ? 1 : 0))
}

/**
 * 동행 정산: 사람마다 낸 돈·부담액·차액(원, 정수)과 누가 누구에게 얼마.
 * - 지출마다 원화로 바꿔 반올림한 뒤 나눈다 → 낸 돈 합 = 부담액 합(1원도 안 어긋남).
 * - 낸 사람이 없는 지출(공동 지갑)은 정산에서 빼고 따로 합계만 보여 준다.
 * - 나눌 사람을 고른 지출은 그 사람들만 나눈다.
 */
export function settle(t: Trip) {
  const ps = people(t)
  const rate = rateOf(t)
  const paid = new Map(ps.map((p) => [p, 0]))
  const owe = new Map(ps.map((p) => [p, 0]))
  let pool = 0
  for (const e of t.expenses ?? []) {
    const krw = Math.round(toKRW(e, rate))
    const share = (e.split.length ? e.split : ps).filter((p) => paid.has(p))
    if (!e.payer || !paid.has(e.payer) || !share.length) {
      pool += krw
      continue
    }
    paid.set(e.payer, paid.get(e.payer)! + krw)
    splitWon(krw, share.length).forEach((v, i) => owe.set(share[i], owe.get(share[i])! + v))
  }
  const rows = ps.map((p) => ({ name: p, paid: paid.get(p)!, owe: owe.get(p)!, diff: paid.get(p)! - owe.get(p)! }))
  const give = rows.filter((r) => r.diff < 0).map((r) => ({ p: r.name, v: -r.diff }))
  const get = rows.filter((r) => r.diff > 0).map((r) => ({ p: r.name, v: r.diff }))
  give.sort((a, b) => b.v - a.v)
  get.sort((a, b) => b.v - a.v)
  const moves: { from: string; to: string; amount: number }[] = []
  let i = 0
  let j = 0
  while (i < give.length && j < get.length) {
    const m = Math.min(give[i].v, get[j].v)
    if (m > 0) moves.push({ from: give[i].p, to: get[j].p, amount: m })
    give[i].v -= m
    get[j].v -= m
    if (give[i].v === 0) i++
    if (get[j].v === 0) j++
  }
  return { rows, moves, pool, balances: rows.map((r) => [r.name, r.diff] as [string, number]) }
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

/** 오늘 꺼낼 예약 → 다가오는 예약(날짜·시각 순) → 지난 예약 → 날짜 없음 */
export function voucherOrder(list: Voucher[], today: string): Voucher[] {
  const rank = (v: Voucher) => (!v.date ? 3 : v.date === today ? 0 : v.date > today ? 1 : 2)
  return [...list].sort((a, b) => rank(a) - rank(b) || (rank(a) === 2 ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)) || (a.time ?? '').localeCompare(b.time ?? ''))
}
