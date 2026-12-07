import { earned, level, stats } from './game'
import { kindInfo, type Trip } from './types'
import { dateRange } from './util'

/** 여행 결과 카드(1080×1350 PNG). 화면에 있는 정보만 그린다(사진은 넣지 않음: 드라이브 권한·용량). */
const FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif'
const C = { ink: '#1B1640', ink2: '#2A2360', ink3: '#4A4290', paper: '#FFF8EC', paper2: '#F3E9D6', coral: '#FF6B4A', gold: '#FFC83D', mint: '#2EC99E' }

function round(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath()
  g.roundRect(x, y, w, h, r)
}

function wrap(g: CanvasRenderingContext2D, text: string, max: number, lines = 2) {
  const out: string[] = []
  let cur = ''
  for (const ch of text) {
    if (g.measureText(cur + ch).width > max && cur) {
      out.push(cur)
      cur = ch
      if (out.length === lines) break
    } else cur += ch
  }
  if (out.length < lines && cur) out.push(cur)
  return out
}

export async function drawCard(trip: Trip): Promise<Blob> {
  const W = 1080
  const H = 1350
  const cv = document.createElement('canvas')
  cv.width = W
  cv.height = H
  const g = cv.getContext('2d')!
  const s = stats(trip)
  const lv = level(s)
  const badges = earned(s)

  // 밤하늘
  g.fillStyle = C.ink
  g.fillRect(0, 0, W, H)
  let seed = trip.title.length + 7
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)
  g.fillStyle = 'rgba(255,248,236,0.5)'
  for (let i = 0; i < 70; i++) {
    g.beginPath()
    g.arc(rnd() * W, rnd() * 420, rnd() * 2.4 + 0.6, 0, Math.PI * 2)
    g.fill()
  }

  // 머리
  g.fillStyle = C.gold
  g.font = `800 34px ${FONT}`
  g.fillText('★ 여행 퀘스트 · 모험 기록', 72, 110)
  g.fillStyle = '#FFFFFF'
  g.font = `800 76px ${FONT}`
  const tl = wrap(g, trip.title || '나의 여행', W - 144)
  tl.forEach((l, i) => g.fillText(l, 72, 210 + i * 90))
  let y = 210 + tl.length * 90 - 20
  g.fillStyle = '#D6D0FF'
  g.font = `600 34px ${FONT}`
  g.fillText([trip.region && `📍 ${trip.region}`, dateRange(trip)].filter(Boolean).join('  ·  '), 72, y)
  y += 50

  // 숫자 세 칸
  const box = (x: number, label: string, value: string, color: string) => {
    round(g, x, y, 296, 190, 28)
    g.fillStyle = C.paper
    g.fill()
    g.fillStyle = color
    g.font = `800 72px ${FONT}`
    g.fillText(value, x + 30, y + 110)
    g.fillStyle = C.ink3
    g.font = `700 30px ${FONT}`
    g.fillText(label, x + 30, y + 160)
  }
  box(72, '찍은 도장', `${s.stamps}/${s.total}`, C.coral)
  box(392, '도장 사이 이동', `${s.km}km`, C.mint)
  box(712, '얻은 배지', `${badges.length}개`, '#C98A00')
  y += 250

  // 레벨
  g.fillStyle = '#FFFFFF'
  g.font = `800 44px ${FONT}`
  g.fillText(`LV.${lv.lv} ${lv.name}`, 72, y)
  g.fillStyle = C.gold
  g.font = `700 30px ${FONT}`
  const xpText = `${lv.xp} XP`
  g.fillText(xpText, W - 72 - g.measureText(xpText).width, y)
  y += 30
  round(g, 72, y, W - 144, 26, 13)
  g.fillStyle = C.ink2
  g.fill()
  round(g, 72, y, Math.max(26, ((W - 144) * lv.pct) / 100), 26, 13)
  g.fillStyle = C.gold
  g.fill()
  y += 90

  // 배지
  g.fillStyle = '#FFFFFF'
  g.font = `800 36px ${FONT}`
  g.fillText('배지', 72, y)
  y += 30
  if (!badges.length) {
    g.fillStyle = '#BDB6EF'
    g.font = `600 30px ${FONT}`
    g.fillText('아직 없어요. 첫 도장을 찍어 보세요!', 72, y + 50)
    y += 90
  } else {
    badges.slice(0, 14).forEach((b, i) => {
      const bx = 72 + (i % 7) * 134
      const by = y + Math.floor(i / 7) * 134
      g.beginPath()
      g.arc(bx + 56, by + 56, 56, 0, Math.PI * 2)
      g.fillStyle = C.gold
      g.fill()
      g.font = `60px ${FONT}`
      g.textAlign = 'center'
      g.fillText(b.icon, bx + 56, by + 78)
      g.textAlign = 'left'
    })
    y += Math.ceil(Math.min(badges.length, 14) / 7) * 134 + 20
  }

  // 찍은 도장 목록 (남는 자리엔 남은 퀘스트를 흐리게)
  const all = trip.days.flatMap((d) => d.places)
  const list = [...all.filter((p) => p.done), ...all.filter((p) => !p.done)]
  if (list.length && y < H - 200) {
    const nDone = all.filter((p) => p.done).length
    g.fillStyle = '#FFFFFF'
    g.font = `800 36px ${FONT}`
    g.fillText(nDone ? '찍은 도장' : '앞으로의 퀘스트', 72, y + 20)
    y += 50
    g.font = `600 30px ${FONT}`
    const rows = Math.floor((H - 110 - y) / 48)
    list.slice(0, rows * 2).forEach((p, i) => {
      const x = 72 + (i % 2) * 468
      const yy = y + Math.floor(i / 2) * 48 + 30
      g.fillStyle = p.done ? C.paper : '#7A73B8'
      const name = wrap(g, `${p.done ? kindInfo(p.kind).icon : '○'} ${p.name}`, 440, 1)[0]
      g.fillText(name, x, yy)
    })
  }

  // 바닥
  g.fillStyle = C.ink3
  g.font = `700 26px ${FONT}`
  g.fillText('여행 퀘스트', 72, H - 50)

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('이미지를 만들지 못했어요.'))), 'image/png'))
}
