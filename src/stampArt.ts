import { DESIGN, type Design } from './stamps'

/**
 * 도장 기본 도안(SVG 문자열). 도장책 칸과 여행 카드(PNG) 둘 다 쓴다.
 * - 미방문: 종이에 눌린 음각(밝은 선 + 그림자 선)
 * - 방문: 종류별 잉크색 도장(살짝 기울임은 화면 CSS에서)
 * 대표 명소 전용 그림은 아직 없다(종류별 기본 도안).
 */
const G: Record<Design, string> = {
  flight:
    '<path d="M26 66 Q58 58 88 52 Q97 51 93 58 Q62 66 26 70 Z"/><path d="M56 61 L44 82 L52 82 L70 58"/><path d="M34 66 L27 51 L34 51 L43 63"/><path d="M60 56 L52 44 L58 44 L70 54"/><path d="M24 90 H96"/>',
  train:
    '<rect x="34" y="38" width="52" height="40" rx="8"/><path d="M34 58 H86"/><rect x="40" y="43" width="16" height="10" rx="2"/><rect x="64" y="43" width="16" height="10" rx="2"/><circle cx="46" cy="70" r="3"/><circle cx="74" cy="70" r="3"/><path d="M40 86 L46 78 M80 86 L74 78 M30 88 H90"/>',
  stay: '<path d="M30 58 L60 36 L90 58"/><path d="M36 54 V86 H84 V54"/><rect x="52" y="66" width="16" height="20"/><path d="M42 64 h6 v6 h-6 z M72 64 h6 v6 h-6 z"/>',
  ramen:
    '<path d="M30 62 H90 Q88 86 60 88 Q32 86 30 62 Z"/><path d="M50 62 Q48 50 52 40 M58 62 Q56 48 60 38 M66 62 Q64 50 68 40"/><path d="M74 34 L92 50 M78 30 L96 46"/><path d="M40 72 Q50 78 60 72 Q70 78 80 72"/><circle cx="44" cy="58" r="0"/>',
  food: '<path d="M30 64 H90 Q88 86 60 88 Q32 86 30 64 Z"/><path d="M38 64 Q40 52 52 54 Q58 44 68 52 Q80 50 82 64"/><path d="M84 30 L66 56 M92 34 L72 58"/>',
  cafe: '<path d="M36 52 H78 V72 Q78 86 64 86 H50 Q36 86 36 72 Z"/><path d="M78 56 Q90 56 90 64 Q90 72 78 72"/><path d="M48 46 Q44 40 48 34 M58 46 Q54 40 58 34 M68 46 Q64 40 68 34"/><path d="M30 90 H86"/>',
  nature:
    '<path d="M42 66 A18 18 0 0 1 78 66"/><path d="M26 70 Q34 66 42 70 T58 70 T74 70 T92 70"/><path d="M28 80 Q36 76 44 80 T60 80 T76 80 T92 80"/><path d="M84 66 Q82 46 76 34 M76 34 Q66 32 60 38 M76 34 Q84 28 92 32 M76 34 Q78 42 72 48"/>',
  history: '<path d="M28 40 Q60 32 92 40"/><path d="M32 48 H88"/><path d="M40 40 V88 M80 40 V88"/><path d="M60 40 V48"/><path d="M34 88 H46 M74 88 H86"/>',
  experience:
    '<path d="M28 70 Q40 50 60 56 Q78 60 88 46"/><path d="M38 62 Q44 76 60 70 Q74 66 80 74"/><circle cx="50" cy="44" r="4"/><path d="M30 86 Q38 82 46 86 T62 86 T78 86 T92 86"/>',
  shop: '<path d="M36 46 H84 L80 88 H40 Z"/><path d="M48 46 V40 Q48 30 60 30 Q72 30 72 40 V46"/><path d="M48 56 Q60 66 72 56"/>',
  sight:
    '<path d="M60 30 L52 88 M60 30 L68 88"/><path d="M54 50 H66 M52 64 H68 M50 78 H70"/><path d="M60 30 V24"/><path d="M28 88 H92"/><path d="M30 88 Q34 78 42 80 Q46 72 52 78 M70 78 Q76 70 82 78 Q88 76 90 88"/>',
}

export function stampSvg(design: Design, inked: boolean, label?: string): string {
  const d = DESIGN[design] ?? DESIGN.sight
  const text = (label || d.en).toUpperCase().slice(0, 14)
  const ring = `<circle cx="60" cy="60" r="55" fill="none" stroke-width="3"/><circle cx="60" cy="60" r="45" fill="none" stroke-width="1.4"/>
<path id="arc" d="M18 60 A42 42 0 0 1 102 60" fill="none" stroke="none"/>
<text font-family="Georgia,serif" font-weight="700" font-size="11" letter-spacing="2" text-anchor="middle" stroke="none"><textPath href="#arc" startOffset="50%">${text}</textPath></text>`
  const art = `<g fill="none" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${G[design] ?? G.sight}</g>`
  const body = ring + art
  const svg = inked
    ? `<g stroke="${d.ink}" fill="${d.ink}" opacity="0.92">${body}</g>`
    : `<g transform="translate(0.8 0.8)" stroke="#ffffff" fill="#ffffff">${body}</g><g stroke="#cbbda4" fill="#cbbda4">${body}</g>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="240" height="240">${svg}</svg>`
}

export const stampUrl = (design: Design, inked: boolean, label?: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(stampSvg(design, inked, label))}`
