import { earned, level, stats } from './game'
import type { Trip } from './types'
import { regionById } from './regions'
import { stampBook, stampDate } from './stamps'
import { stampUrl } from './stampArt'
import { artFor } from './art'
import { dateRange } from './util'

const FONT = '"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif'
const P = { paper: '#fbf5eb', ink: '#221d18', ink2: '#6a5d52', line: '#d8ccb8', red: '#c9452c', teal: '#0f5e4e' }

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

const loadImg = (src: string) =>
  new Promise<HTMLImageElement | null>((res) => {
    const im = new Image()
    im.onload = () => res(im)
    im.onerror = () => res(null)
    im.src = src
  })

/** 여행 카드: 종이 엽서(1080×1350). 도시·날짜·모은 도장·성과. 사진은 넣지 않음 */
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
  const book = stampBook(trip)
  const region = regionById(trip.regionId)

  // 종이 + 테두리
  g.fillStyle = P.paper
  g.fillRect(0, 0, W, H)
  let seed = trip.title.length + 11
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280)
  g.fillStyle = 'rgba(106,93,82,0.06)'
  for (let i = 0; i < 900; i++) g.fillRect(rnd() * W, rnd() * H, 2, 2)
  g.strokeStyle = P.red
  g.lineWidth = 6
  g.strokeRect(36, 36, W - 72, H - 72)
  g.lineWidth = 2
  g.strokeRect(50, 50, W - 100, H - 100)

  // 지역 도장: 오른쪽 위 소인. 받은 도장이 없으면 흐리게
  const cityStamp = artFor(trip.regionId, 'stamp')
  const cityIm = cityStamp ? await loadImg(cityStamp) : null
  if (cityIm) {
    g.save()
    g.globalAlpha = book.got > 0 ? 0.92 : 0.22
    g.translate(W - 190, 158)
    g.rotate(-8 * (Math.PI / 180))
    g.drawImage(cityIm, -92, -92, 184, 184)
    g.restore()
  }

  // 머리
  g.fillStyle = P.ink2
  g.font = `700 28px ${FONT}`
  g.fillText('POST CARD · 여행 퀘스트', 90, 120)
  g.fillStyle = P.ink
  g.font = `800 84px ${FONT}`
  const tl = wrap(g, trip.title || region?.ko || '나의 여행', W - 180 - (cityIm ? 200 : 0))
  tl.forEach((l, i) => g.fillText(l, 90, 220 + i * 96))
  let y = 220 + (tl.length - 1) * 96 + 60
  g.fillStyle = P.teal
  g.font = `700 34px ${FONT}`
  g.fillText([region ? `${region.ko} ${region.en.toUpperCase()}` : trip.region, dateRange(trip)].filter(Boolean).join('  ·  '), 90, y)
  y += 40
  g.strokeStyle = P.line
  g.lineWidth = 2
  g.beginPath()
  g.moveTo(90, y)
  g.lineTo(W - 90, y)
  g.stroke()
  y += 50

  // 도장(받은 것 먼저, 최대 12칸)
  const got = book.entries.filter((e) => e.visited)
  // 받은 도장 먼저, 남는 칸은 아직 안 간 곳(음각)으로 채운다
  const ROW = 280
  const maxRows = Math.max(1, Math.floor((H - 370 - (y + 30)) / ROW))
  const pool = [...got, ...book.entries.filter((e) => !e.visited)]
  const show = pool.slice(0, maxRows * 3)
  g.fillStyle = P.ink
  g.font = `800 36px ${FONT}`
  g.fillText(got.length ? `모은 도장 ${book.got} / ${book.total}` : `앞으로 모을 도장 ${book.total}`, 90, y)
  y += 30
  const cols = 3
  const cw = (W - 180) / cols
  const imgs = await Promise.all(show.map((e) => loadImg(stampUrl(e.design, e.visited, e.design === 'flight' ? region?.en : undefined))))
  show.forEach((e, i) => {
    const cx = 90 + (i % cols) * cw + cw / 2
    const cy = y + Math.floor(i / cols) * ROW + 130
    const im = imgs[i]
    if (im) {
      g.save()
      g.translate(cx, cy)
      if (e.visited) g.rotate((((i * 37) % 11) - 5) * (Math.PI / 180))
      g.drawImage(im, -105, -105, 210, 210)
      g.restore()
    }
    g.fillStyle = e.visited ? P.ink : P.ink2
    g.font = `700 28px ${FONT}`
    g.textAlign = 'center'
    g.fillText(wrap(g, e.name, cw - 16, 1)[0] ?? '', cx, cy + 140)
    if (e.visited && e.date) {
      g.fillStyle = P.ink2
      g.font = `600 20px ${FONT}`
      g.fillText(stampDate(e), cx, cy + 166)
    }
    g.textAlign = 'left'
  })
  y += Math.ceil(Math.max(1, show.length) / cols) * ROW + 20
  if (pool.length > show.length) {
    g.fillStyle = P.ink2
    g.font = `600 26px ${FONT}`
    g.textAlign = 'right'
    g.fillText(`외 ${pool.length - show.length}곳`, W - 90, y + 10)
    g.textAlign = 'left'
    y += 30
  }

  // 성과
  const bottom = H - 300
  y = Math.max(y, bottom - 10)
  g.strokeStyle = P.line
  g.beginPath()
  g.moveTo(90, y)
  g.lineTo(W - 90, y)
  g.stroke()
  y += 60
  const cell = (x: number, v: string, label: string) => {
    g.fillStyle = P.red
    g.font = `800 56px ${FONT}`
    g.fillText(v, x, y)
    g.fillStyle = P.ink2
    g.font = `700 26px ${FONT}`
    g.fillText(label, x, y + 40)
  }
  cell(90, `${book.got}개`, '받은 도장')
  cell(390, `${s.km}km`, '도장 사이 이동')
  cell(690, `${badges.length}개`, '얻은 배지')
  y += 100
  g.fillStyle = P.ink
  g.font = `700 28px ${FONT}`
  const names = badges.map((b) => `${b.icon} ${b.name}`).join('  ')
  g.fillText(wrap(g, names || '첫 배지를 기다리는 중', W - 180, 1)[0] ?? '', 90, y)
  g.fillStyle = P.teal
  g.font = `700 26px ${FONT}`
  g.fillText(`LV.${lv.lv} ${lv.name} · ${lv.xp} XP`, 90, H - 80)

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error('이미지를 만들지 못했어요.'))), 'image/png'))
}
