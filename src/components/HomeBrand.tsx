/** 홈 머리글(시안 B): 도장책 표시 + '여행 퀘스트' */
export default function HomeBrand({ right }: { right?: React.ReactNode }) {
  return (
    <header className="home-brand">
      <h1>
        <svg className="home-logo" viewBox="0 0 32 36" aria-hidden>
          <rect x="3" y="2" width="26" height="32" rx="4" fill="#C9452C" transform="rotate(-8 16 18)" />
          <rect x="6" y="4" width="20" height="28" rx="2" fill="none" stroke="#FFFBF4" strokeWidth="1.4" transform="rotate(-8 16 18)" />
          <g transform="translate(16 18) rotate(-8)" fill="#FFFBF4">
            {[0, 45, 90, 135, 180, 225, 270, 315].map((r) => (
              <ellipse key={r} cx="0" cy="-5" rx="2" ry="3.6" transform={`rotate(${r})`} />
            ))}
            <circle r="2.4" fill="#C9452C" />
          </g>
        </svg>
        여행 퀘스트
      </h1>
      {right && <div className="home-brand-right">{right}</div>}
    </header>
  )
}
