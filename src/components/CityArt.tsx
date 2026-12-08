import { useState } from 'react'
import { artFor, type ArtSlot } from '../art'

/**
 * 지역 그림 한 칸. 지역 그림이 없거나 불러오지 못하면 일본 공통 그림(특정 도시 랜드마크 없음).
 * variant: cover(홈 포스터) · card(카드/안내) · deco(머리 장식, 장식만 있고 공통 그림은 생략)
 */
export default function CityArt({ regionId, variant, className = '' }: { regionId?: string; variant: 'cover' | 'card' | 'deco'; className?: string }) {
  const slot: ArtSlot = variant === 'cover' ? 'cover' : variant === 'card' ? 'card' : 'deco'
  const src = artFor(regionId, slot)
  const [failed, setFailed] = useState(false)
  if (variant === 'deco') return src && !failed ? <img className={`art-deco ${className}`} src={src} alt="" aria-hidden onError={() => setFailed(true)} /> : null
  return (
    <div className={`art art-${variant} ${className}`} aria-hidden>
      {src && !failed ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} /> : <CommonArt />}
    </div>
  )
}

/** 일본 여행 공통 그림: 해·산·물결. 어느 도시에도 쓸 수 있게 랜드마크를 넣지 않는다 */
function CommonArt() {
  return (
    <svg className="art-common" viewBox="0 0 400 260" preserveAspectRatio="xMidYMid slice">
      <rect width="400" height="260" fill="#F4EBDC" />
      <circle cx="292" cy="78" r="38" fill="#C9452C" opacity=".9" />
      <path d="M0 190 90 92l40 38 52-58 84 92 50-40 84 66v70H0Z" fill="#E2D8C6" />
      <path d="M140 150 182 72l46 58 22-14 32 34" fill="none" stroke="#6A5D52" strokeWidth="2" />
      <path d="M170 92l12-20 14 18-8 6-6-6-6 8Z" fill="#FFFBF4" />
      <path d="M0 200 90 112l40 36 52-56 84 90 50-38 84 62" fill="none" stroke="#B5A792" strokeWidth="2" />
      <g fill="none" stroke="#0F5E4E" strokeWidth="3" strokeLinecap="round" opacity=".75">
        <path d="M0 222q25-14 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0" />
        <path d="M0 240q25-14 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0" opacity=".6" />
      </g>
    </svg>
  )
}
