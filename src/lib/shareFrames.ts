// 分享卡片的邊框（2026-12-14 Chris 要：像明信片、信封、即影即有… 讓用戶自己揀）。
// 全部 1080 × 1920（IG 限時動態 / WhatsApp 狀態剛好鋪滿），在手機上用 canvas 畫，不上傳。
// 只用三墨（紙色、墨藍、印泥紅）+ 正文墨色；不用別人的商標（不寫 Polaroid、不畫港鐵標誌）。
// 內容（地圖 / 相片）先畫成一張圖（ShareContent.img），邊框只管把它放進「窗」裏。
import { DISTRICT_BASE, MAP_H, MAP_W } from './catalog'

export const FW = 1080
export const FH = 1920

const PAPER = '#F3EDDF'
const CARD = '#FBF8F0'
const NAVY = '#2D3E5C'
const INK = '#1E2B3C'
const SUB = '#5C667A'
const HAIR = '#C1C1BE'
const SEAL = '#B9473A'
const SERIF = "'Noto Serif TC', 'Songti TC', serif"
const SANS = "'Noto Sans TC', 'PingFang HK', sans-serif"

export interface ShareContent {
  kind: 'map' | 'photo'
  /** 內容圖（地圖：透明海、紙色陸地；相片：原相） */
  img: CanvasImageSource
  w: number
  h: number
  /** 大標題：「點亮香港」或景點名 */
  title: string
  /** 小字抬頭：「遊歷護照 · 我的香港」或「油尖旺 · 已抵達」 */
  eyebrow: string
  /** 三個數字（地圖用）：[標籤, 大字, 小字] */
  stats?: [string, string, string][]
  /** 地區（相片用，車票的資料格）：「油尖旺」 */
  place?: string
  /** 一行摘要：「18 區 · 83 個地方 · 87 枚章」 */
  line: string
  date: number
  /** 三個數字裏有沒有「全部集齊」（集齊才用紅色） */
  complete?: boolean
}

export interface Frame {
  id: string
  name: string
  draw: (ctx: CanvasRenderingContext2D, c: ShareContent) => void
}

// ---------- 小工具 ----------

export const hkDate = (ms: number, sep = '.') => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(ms)
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  return `${g('year')}${sep}${g('month')}${sep}${g('day')}`
}

/** 字距：canvas 的 letterSpacing 舊 Safari 沒有，就一個字一個字寫 */
function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number, align: 'left' | 'center' | 'right' = 'left') {
  const widths = [...text].map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1)
  let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x
  const saved = ctx.textAlign
  ctx.textAlign = 'left'
  ;[...text].forEach((ch, i) => {
    ctx.fillText(ch, cx, y)
    cx += widths[i] + gap
  })
  ctx.textAlign = saved
  return total
}

function rotated(ctx: CanvasRenderingContext2D, cx: number, cy: number, deg: number, fn: () => void) {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((deg * Math.PI) / 180)
  ctx.translate(-cx, -cy)
  fn()
  ctx.restore()
}

/** 紙張投影：柔和、偏墨藍，不用純黑 */
function shadow(ctx: CanvasRenderingContext2D, blur = 46, y = 18, a = 0.2) {
  ctx.shadowColor = `rgba(30, 43, 60, ${a})`
  ctx.shadowBlur = blur
  ctx.shadowOffsetY = y
}
function noShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = 'transparent'
  ctx.shadowBlur = 0
  ctx.shadowOffsetY = 0
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** 把內容放進窗：相片鋪滿裁邊（cover），地圖整張放得下（contain，四周留一點紙） */
function drawContent(ctx: CanvasRenderingContext2D, c: ShareContent, x: number, y: number, w: number, h: number, bg = PAPER) {
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.fillStyle = bg
  ctx.fillRect(x, y, w, h)
  if (c.kind === 'photo') {
    const k = Math.max(w / c.w, h / c.h)
    ctx.drawImage(c.img, x + (w - c.w * k) / 2, y + (h - c.h * k) / 2, c.w * k, c.h * k)
  } else {
    const pad = 0.06
    const k = Math.min((w * (1 - 2 * pad)) / c.w, (h * (1 - 2 * pad)) / c.h)
    ctx.drawImage(c.img, x + (w - c.w * k) / 2, y + (h - c.h * k) / 2, c.w * k, c.h * k)
  }
  ctx.restore()
}

/** 香港輪廓（郵票、郵戳用），單色 */
let silhouette: HTMLCanvasElement | null = null
export async function prepareSilhouette() {
  if (silhouette) return
  const w = 600
  const h = Math.round((w * MAP_H) / MAP_W)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_W} ${MAP_H}" width="${w}" height="${h}">${DISTRICT_BASE.map((d) => `<path d="${d.d}" fill="${SEAL}"/>`).join('')}</svg>`
  const img = await loadSvg(svg)
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  cv.getContext('2d')!.drawImage(img, 0, 0, w, h)
  silhouette = cv
}

export function loadSvg(svg: string) {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = url
  }).finally(() => setTimeout(() => URL.revokeObjectURL(url), 1000))
}

/** 郵票：齒孔邊、細紅框、裏面一個香港輪廓 + 「香港」 */
function postageStamp(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  const r = 7
  const step = 22
  ctx.save()
  shadow(ctx, 10, 3, 0.16)
  ctx.beginPath()
  ctx.moveTo(x, y)
  const nx = Math.floor(w / step)
  const ny = Math.floor(h / step)
  const gx = w / nx
  const gy = h / ny
  for (let i = 0; i < nx; i++) {
    const cx = x + gx * (i + 0.5)
    ctx.lineTo(cx - r, y)
    ctx.arc(cx, y, r, Math.PI, 0, true)
  }
  ctx.lineTo(x + w, y)
  for (let i = 0; i < ny; i++) {
    const cy = y + gy * (i + 0.5)
    ctx.lineTo(x + w, cy - r)
    ctx.arc(x + w, cy, r, -Math.PI / 2, Math.PI / 2, true)
  }
  ctx.lineTo(x + w, y + h)
  for (let i = nx - 1; i >= 0; i--) {
    const cx = x + gx * (i + 0.5)
    ctx.lineTo(cx + r, y + h)
    ctx.arc(cx, y + h, r, 0, Math.PI, true)
  }
  ctx.lineTo(x, y + h)
  for (let i = ny - 1; i >= 0; i--) {
    const cy = y + gy * (i + 0.5)
    ctx.lineTo(x, cy + r)
    ctx.arc(x, cy, r, Math.PI / 2, -Math.PI / 2, true)
  }
  ctx.closePath()
  ctx.fillStyle = '#FFFDF8'
  ctx.fill()
  noShadow(ctx)
  // 內框
  const m = 16
  ctx.strokeStyle = SEAL
  ctx.lineWidth = 2
  ctx.strokeRect(x + m, y + m, w - 2 * m, h - 2 * m)
  // 輪廓
  if (silhouette) {
    const iw = w - 2 * m - 20
    const ih = (iw * silhouette.height) / silhouette.width
    ctx.drawImage(silhouette, x + (w - iw) / 2, y + m + 18, iw, ih)
  }
  ctx.fillStyle = SEAL
  ctx.font = `900 30px ${SERIF}`
  spaced(ctx, '香港', x + w / 2, y + h - m - 18, 10, 'center')
  ctx.restore()
}

/** 郵戳：雙圈 + 日子 + 幾條波浪蓋銷線 */
function postmark(ctx: CanvasRenderingContext2D, cx: number, cy: number, date: number, waves = true) {
  ctx.save()
  ctx.globalAlpha = 0.82
  ctx.strokeStyle = NAVY
  ctx.fillStyle = NAVY
  ctx.lineWidth = 3
  ctx.beginPath()
  ctx.arc(cx, cy, 84, 0, Math.PI * 2)
  ctx.stroke()
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(cx, cy, 72, 0, Math.PI * 2)
  ctx.stroke()
  ctx.font = `700 22px ${SANS}`
  spaced(ctx, '香港', cx, cy - 32, 8, 'center')
  ctx.font = `700 24px ${SANS}`
  spaced(ctx, hkDate(date), cx, cy + 9, 1, 'center')
  ctx.font = `500 18px ${SANS}`
  spaced(ctx, '點亮香港', cx, cy + 44, 4, 'center')
  ctx.beginPath()
  ctx.moveTo(cx - 60, cy - 14)
  ctx.lineTo(cx + 60, cy - 14)
  ctx.moveTo(cx - 60, cy + 20)
  ctx.lineTo(cx + 60, cy + 20)
  ctx.lineWidth = 1.2
  ctx.stroke()
  if (waves) {
    ctx.lineWidth = 3
    for (let i = 0; i < 4; i++) {
      const yy = cy - 42 + i * 28
      ctx.beginPath()
      for (let t = 0; t <= 220; t += 4) {
        const xx = cx + 92 + t
        const y2 = yy + Math.sin(t / 15) * 6
        if (t === 0) ctx.moveTo(xx, y2)
        else ctx.lineTo(xx, y2)
      }
      ctx.stroke()
    }
  }
  ctx.restore()
}

/** 方印（白文）：印泥紅方塊，兩個字直寫 */
function chop(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, text: string) {
  ctx.save()
  ctx.fillStyle = SEAL
  roundRect(ctx, x, y, size, size, size * 0.08)
  ctx.fill()
  ctx.fillStyle = CARD
  ctx.font = `900 ${size * 0.38}px ${SERIF}`
  ctx.textAlign = 'center'
  const chars = [...text]
  if (chars.length === 4) {
    // 四字印：右上起直讀
    const s = size * 0.25
    ctx.font = `900 ${size * 0.34}px ${SERIF}`
    ctx.fillText(chars[0], x + size / 2 + s, y + size / 2 - 4)
    ctx.fillText(chars[1], x + size / 2 + s, y + size / 2 + size * 0.36)
    ctx.fillText(chars[2], x + size / 2 - s, y + size / 2 - 4)
    ctx.fillText(chars[3], x + size / 2 - s, y + size / 2 + size * 0.36)
  } else {
    chars.forEach((ch, i) => ctx.fillText(ch, x + size / 2, y + size * 0.44 + i * size * 0.4))
  }
  ctx.restore()
}

/** 三個數字一行（護照、車票用） */
function statsRow(ctx: CanvasRenderingContext2D, c: ShareContent, left: number, right: number, y: number, big = 84) {
  if (!c.stats) return
  const n = c.stats.length
  c.stats.forEach(([label, num, small], i) => {
    const cx = left + ((right - left) / n) * (i + 0.5)
    ctx.fillStyle = SUB
    ctx.font = `500 28px ${SANS}`
    spaced(ctx, label, cx, y, 6, 'center')
    ctx.font = `900 ${big}px ${SERIF}`
    const bw = ctx.measureText(num).width
    ctx.font = `500 28px ${SANS}`
    const sw = ctx.measureText(' ' + small).width
    const l = cx - (bw + sw) / 2
    ctx.textAlign = 'left'
    ctx.fillStyle = i === 0 && c.complete ? SEAL : INK
    ctx.font = `900 ${big}px ${SERIF}`
    ctx.fillText(num, l, y + big + 8)
    ctx.fillStyle = SUB
    ctx.font = `500 28px ${SANS}`
    ctx.fillText(' ' + small, l + bw, y + big + 8)
  })
}

// ---------- 六款邊框 ----------

/** 1 護照內頁：現在的樣子，拉長成全屏 */
const passport: Frame = {
  id: 'passport',
  name: '護照',
  draw(ctx, c) {
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, FW, FH)
    ctx.strokeStyle = NAVY
    ctx.lineWidth = 3
    ctx.strokeRect(44, 44, FW - 88, FH - 88)
    ctx.lineWidth = 1
    ctx.strokeRect(60, 60, FW - 120, FH - 120)

    ctx.fillStyle = SUB
    ctx.font = `500 30px ${SANS}`
    spaced(ctx, c.eyebrow, FW / 2, 250, 10, 'center')
    ctx.fillStyle = INK
    ctx.font = `900 ${c.title.length > 6 ? 84 : 112}px ${SERIF}`
    spaced(ctx, c.title, FW / 2, 390, c.title.length > 6 ? 6 : 18, 'center')

    const top = 480
    const h = c.kind === 'photo' ? 900 : 720
    drawContent(ctx, c, 80, top, FW - 160, h, c.kind === 'photo' ? CARD : PAPER)

    const y0 = top + h + 110
    ctx.strokeStyle = HAIR
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(130, y0 - 50)
    ctx.lineTo(FW - 130, y0 - 50)
    ctx.stroke()
    if (c.stats) statsRow(ctx, c, 120, FW - 120, y0)
    else {
      ctx.fillStyle = SUB
      ctx.font = `500 30px ${SANS}`
      spaced(ctx, c.line, FW / 2, y0 + 10, 4, 'center')
    }
    ctx.fillStyle = SUB
    ctx.font = `500 26px ${SANS}`
    chop(ctx, FW / 2 - 60, FH - 360, 120, '點亮香港')
    ctx.fillStyle = SUB
    ctx.font = `500 26px ${SANS}`
    spaced(ctx, hkDate(c.date), FW / 2, FH - 150, 4, 'center')
  },
}

/** 2 即影即有：白邊相紙、下面厚一截寫字，蓋一個方印；微微斜放 */
const instant: Frame = {
  id: 'instant',
  name: '即影即有',
  draw(ctx, c) {
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, FW, FH)
    const w = 860
    const h = 1046
    const x = (FW - w) / 2
    const y = (FH - h) / 2 - 70
    rotated(ctx, FW / 2, y + h / 2, -2.2, () => {
      ctx.save()
      shadow(ctx, 60, 26, 0.22)
      ctx.fillStyle = '#FFFDF8'
      ctx.fillRect(x, y, w, h)
      ctx.restore()
      const m = 56
      const win = w - 2 * m
      drawContent(ctx, c, x + m, y + m, win, win, c.kind === 'photo' ? CARD : PAPER)
      // 窗邊一條很淡的線：相紙壓出來的感覺
      ctx.strokeStyle = 'rgba(30, 43, 60, 0.12)'
      ctx.lineWidth = 2
      ctx.strokeRect(x + m, y + m, win, win)
      const ty = y + m + win + 100
      ctx.fillStyle = INK
      ctx.font = `900 ${c.title.length > 7 ? 46 : 58}px ${SERIF}`
      spaced(ctx, c.title, x + m + 6, ty, 6)
      ctx.fillStyle = SUB
      ctx.font = `500 26px ${SANS}`
      spaced(ctx, `${c.line}　${hkDate(c.date)}`, x + m + 6, ty + 58, 2)
      chop(ctx, x + w - m - 96, y + m + win + 46, 96, '點亮香港')
    })
  },
}

/** 3 明信片：正面是圖，背面有郵票、郵戳、地址線；兩張交疊 */
const postcard: Frame = {
  id: 'postcard',
  name: '明信片',
  draw(ctx, c) {
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, FW, FH)
    const w = 940
    const h = 640
    const x = (FW - w) / 2
    // 背面（下）
    const by = 1030
    rotated(ctx, FW / 2, by + h / 2, 2.4, () => {
      ctx.save()
      shadow(ctx, 50, 20, 0.18)
      ctx.fillStyle = '#FFFDF8'
      ctx.fillRect(x, by, w, h)
      ctx.restore()
      // 中線
      ctx.strokeStyle = HAIR
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(x + w / 2, by + 60)
      ctx.lineTo(x + w / 2, by + h - 60)
      ctx.stroke()
      // 左：寫給朋友的幾行
      ctx.fillStyle = SUB
      ctx.font = `500 22px ${SANS}`
      spaced(ctx, c.eyebrow, x + 56, by + 86, 6)
      ctx.fillStyle = INK
      ctx.font = `900 ${c.title.length > 6 ? 40 : 52}px ${SERIF}`
      spaced(ctx, c.title, x + 56, by + 162, 6)
      ctx.font = `700 30px ${SERIF}`
      const lines = c.stats ? c.stats.map(([l, n, s]) => `${l} ${n} ${s}`) : [c.line]
      lines.forEach((t, i) => {
        ctx.fillStyle = INK
        ctx.fillText(t, x + 56, by + 250 + i * 64)
        ctx.strokeStyle = HAIR
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(x + 56, by + 266 + i * 64)
        ctx.lineTo(x + w / 2 - 40, by + 266 + i * 64)
        ctx.stroke()
      })
      // 右：郵票 + 郵戳 + 地址線
      postageStamp(ctx, x + w - 56 - 150, by + 50, 150, 184)
      postmark(ctx, x + w - 56 - 150 - 46, by + 196, c.date, false)
      ctx.strokeStyle = HAIR
      ctx.lineWidth = 1.5
      for (let i = 0; i < 3; i++) {
        ctx.beginPath()
        ctx.moveTo(x + w / 2 + 50, by + 380 + i * 76)
        ctx.lineTo(x + w - 56, by + 380 + i * 76)
        ctx.stroke()
      }
    })
    // 正面（上）
    const fy = 250
    rotated(ctx, FW / 2, fy + h / 2, -3, () => {
      ctx.save()
      shadow(ctx, 56, 24, 0.22)
      ctx.fillStyle = '#FFFDF8'
      ctx.fillRect(x, fy, w, h)
      ctx.restore()
      const m = 26
      drawContent(ctx, c, x + m, fy + m, w - 2 * m, h - 2 * m, c.kind === 'photo' ? CARD : PAPER)
    })
  },
}

/** 4 航空信封：紅藍斜紋邊的信封，卡片從信封口露出來 */
const airmail: Frame = {
  id: 'airmail',
  name: '航空信',
  draw(ctx, c) {
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, FW, FH)
    // 卡片（在信封後面）
    const cw = 820
    const ch = 980
    const cx = (FW - cw) / 2
    const cy = 170
    rotated(ctx, FW / 2, cy + ch / 2, -3.5, () => {
      ctx.save()
      shadow(ctx, 40, 14, 0.16)
      ctx.fillStyle = CARD
      ctx.fillRect(cx, cy, cw, ch)
      ctx.restore()
      ctx.strokeStyle = NAVY
      ctx.lineWidth = 2
      ctx.strokeRect(cx + 24, cy + 24, cw - 48, ch - 48)
      ctx.fillStyle = SUB
      ctx.font = `500 24px ${SANS}`
      spaced(ctx, c.eyebrow, FW / 2, cy + 96, 8, 'center')
      ctx.fillStyle = INK
      ctx.font = `900 ${c.title.length > 6 ? 60 : 80}px ${SERIF}`
      spaced(ctx, c.title, FW / 2, cy + 186, 10, 'center')
      drawContent(ctx, c, cx + 50, cy + 226, cw - 100, c.kind === 'photo' ? 560 : 540, CARD)
    })
    // 信封
    const ew = 980
    const eh = 640
    const ex = (FW - ew) / 2
    const ey = 1010
    rotated(ctx, FW / 2, ey + eh / 2, 1.2, () => {
      ctx.save()
      shadow(ctx, 60, 24, 0.22)
      ctx.fillStyle = '#FFFDF8'
      ctx.fillRect(ex, ey, ew, eh)
      ctx.restore()
      // 斜紋邊：紅、紙、藍、紙
      const b = 30
      ctx.save()
      ctx.beginPath()
      ctx.rect(ex, ey, ew, eh)
      ctx.rect(ex + b, ey + b, ew - 2 * b, eh - 2 * b)
      ctx.clip('evenodd')
      const sw = 34
      for (let i = -40, k = 0; i < (ew + eh) / sw + 40; i++, k++) {
        const col = k % 4 === 0 ? SEAL : k % 4 === 2 ? NAVY : null
        if (!col) continue
        const x0 = ex + i * sw
        ctx.fillStyle = col
        ctx.beginPath()
        ctx.moveTo(x0, ey)
        ctx.lineTo(x0 + sw, ey)
        ctx.lineTo(x0 + sw - eh, ey + eh)
        ctx.lineTo(x0 - eh, ey + eh)
        ctx.closePath()
        ctx.fill()
      }
      ctx.restore()
      // 航空郵件
      ctx.strokeStyle = NAVY
      ctx.lineWidth = 2.5
      ctx.strokeRect(ex + 70, ey + 76, 236, 66)
      ctx.fillStyle = NAVY
      ctx.font = `700 30px ${SANS}`
      spaced(ctx, '航空郵件', ex + 70 + 118, ey + 121, 12, 'center')
      // 郵票 + 郵戳
      postageStamp(ctx, ex + ew - 70 - 150, ey + 66, 150, 184)
      postmark(ctx, ex + ew - 70 - 260, ey + 180, c.date, false)
      // 地址（寫着成績）
      const ax = ex + 300
      ctx.fillStyle = SUB
      ctx.font = `500 22px ${SANS}`
      spaced(ctx, '寄自 · 點亮香港', ax, ey + 330, 6)
      const lines = c.stats ? c.stats.map(([l, n, s]) => `${l} ${n} ${s}`) : [c.line, hkDate(c.date)]
      lines.forEach((t, i) => {
        ctx.fillStyle = INK
        ctx.font = `700 34px ${SERIF}`
        ctx.fillText(t, ax, ey + 396 + i * 68)
        ctx.strokeStyle = HAIR
        ctx.lineWidth = 1.5
        ctx.beginPath()
        ctx.moveTo(ax, ey + 412 + i * 68)
        ctx.lineTo(ex + ew - 90, ey + 412 + i * 68)
        ctx.stroke()
      })
    })
  },
}

/** 5 車票：墨藍票頭、虛線撕位、兩邊半圓缺口，票根有條碼和一個「已抵達」圓章 */
const ticket: Frame = {
  id: 'ticket',
  name: '車票',
  draw(ctx, c) {
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, FW, FH)
    const w = 860
    const h = 1560
    const x = (FW - w) / 2
    const y = (FH - h) / 2 - 20
    const cut = y + 1150
    const nr = 34
    // 票身（兩邊缺口）
    const body = () => {
      ctx.beginPath()
      ctx.moveTo(x + 28, y)
      ctx.arcTo(x + w, y, x + w, y + h, 28)
      ctx.lineTo(x + w, cut - nr)
      ctx.arc(x + w, cut, nr, -Math.PI / 2, Math.PI / 2, true)
      ctx.arcTo(x + w, y + h, x, y + h, 28)
      ctx.arcTo(x, y + h, x, y, 28)
      ctx.lineTo(x, cut + nr)
      ctx.arc(x, cut, nr, Math.PI / 2, -Math.PI / 2, true)
      ctx.arcTo(x, y, x + w, y, 28)
      ctx.closePath()
    }
    ctx.save()
    shadow(ctx, 56, 22, 0.2)
    body()
    ctx.fillStyle = '#FFFDF8'
    ctx.fill()
    ctx.restore()
    ctx.save()
    body()
    ctx.clip()
    // 票頭
    ctx.fillStyle = NAVY
    ctx.fillRect(x, y, w, 150)
    ctx.fillStyle = CARD
    ctx.font = `900 ${c.title.length > 6 ? 48 : 60}px ${SERIF}`
    spaced(ctx, c.title, x + 56, y + 97, 8)
    ctx.font = `500 24px ${SANS}`
    spaced(ctx, '遊歷護照', x + w - 56, y + 70, 6, 'right')
    ctx.font = `700 26px ${SANS}`
    spaced(ctx, 'No. 0008', x + w - 56, y + 108, 3, 'right')
    ctx.restore()
    // 圖
    drawContent(ctx, c, x + 56, y + 200, w - 112, c.kind === 'photo' ? 620 : 600, c.kind === 'photo' ? CARD : '#FFFDF8')
    // 資料格
    const rows: [string, string][] = c.stats
      ? [...c.stats.map(([l, n, s]) => [l, `${n} ${s}`] as [string, string]), ['日期', hkDate(c.date)]]
      : [
          ['地區', c.place ?? c.eyebrow],
          ['日期', hkDate(c.date)],
        ]
    const gy = y + 870
    rows.forEach(([l, v], i) => {
      const col = i % 2
      const row = Math.floor(i / 2)
      const gx = x + 56 + col * ((w - 112) / 2)
      const yy = gy + row * 120
      ctx.fillStyle = SUB
      ctx.font = `500 24px ${SANS}`
      spaced(ctx, l, gx, yy, 6)
      ctx.fillStyle = INK
      ctx.font = `900 44px ${SERIF}`
      ctx.fillText(v, gx, yy + 56)
    })
    // 撕位
    ctx.strokeStyle = HAIR
    ctx.lineWidth = 3
    ctx.setLineDash([12, 12])
    ctx.beginPath()
    ctx.moveTo(x + nr + 16, cut)
    ctx.lineTo(x + w - nr - 16, cut)
    ctx.stroke()
    ctx.setLineDash([])
    // 票根：條碼 + 圓章
    let bx = x + 56
    const seed = Math.floor(c.date / 86400000)
    for (let i = 0; bx < x + 520; i++) {
      const bw = 3 + ((seed * (i + 7) * 2654435761) >>> 0) % 4 * 3
      ctx.fillStyle = INK
      ctx.fillRect(bx, cut + 90, bw, 150)
      bx += bw + 6 + ((seed * (i + 3)) % 3) * 3
    }
    ctx.fillStyle = SUB
    ctx.font = `500 22px ${SANS}`
    spaced(ctx, `${hkDate(c.date, '')} · 0008`, x + 56, cut + 284, 6)
    rotated(ctx, x + w - 180, cut + 200, -14, () => {
      ctx.strokeStyle = SEAL
      ctx.fillStyle = SEAL
      ctx.lineWidth = 4
      ctx.beginPath()
      ctx.arc(x + w - 180, cut + 200, 104, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x + w - 180, cut + 200, 92, 0, Math.PI * 2)
      ctx.stroke()
      ctx.font = `900 44px ${SERIF}`
      spaced(ctx, '已抵達', x + w - 180, cut + 214, 6, 'center')
      ctx.font = `700 18px ${SANS}`
      spaced(ctx, hkDate(c.date), x + w - 180, cut + 256, 2, 'center')
      ctx.font = `700 20px ${SANS}`
      spaced(ctx, '點亮香港', x + w - 180, cut + 156, 6, 'center')
    })
  },
}

/** 6 菲林：墨色底片直放、兩邊齒孔，畫面角落印紅色日期 */
const film: Frame = {
  id: 'film',
  name: '菲林',
  draw(ctx, c) {
    ctx.fillStyle = PAPER
    ctx.fillRect(0, 0, FW, FH)
    const sw = 820
    const sx = (FW - sw) / 2
    ctx.save()
    shadow(ctx, 50, 0, 0.25)
    ctx.fillStyle = INK
    ctx.fillRect(sx, -20, sw, FH + 40)
    ctx.restore()
    // 齒孔
    ctx.fillStyle = PAPER
    for (let yy = 18; yy < FH; yy += 84) {
      roundRect(ctx, sx + 24, yy, 34, 48, 7)
      ctx.fill()
      roundRect(ctx, sx + sw - 58, yy, 34, 48, 7)
      ctx.fill()
    }
    const fx = sx + 92
    const fw = sw - 184
    const fh = Math.round(fw * 1.3)
    const fy = (FH - fh) / 2 - 40
    // 上下相鄰的格（空的）
    ctx.fillStyle = 'rgba(243, 237, 223, 0.07)'
    ctx.fillRect(fx, fy - 60 - fh, fw, fh)
    ctx.fillRect(fx, fy + fh + 60, fw, fh)
    drawContent(ctx, c, fx, fy, fw, fh, c.kind === 'photo' ? INK : PAPER)
    // 紅色日期（相機印上去那種）
    ctx.save()
    ctx.fillStyle = SEAL
    ctx.shadowColor = 'rgba(185, 71, 58, 0.7)'
    ctx.shadowBlur = 10
    ctx.font = `700 40px ${SANS}`
    const d = hkDate(c.date, ' ').slice(2)
    spaced(ctx, `'${d}`, fx + fw - 30, fy + fh - 34, 2, 'right')
    ctx.restore()
    // 片邊字
    ctx.fillStyle = 'rgba(243, 237, 223, 0.7)'
    ctx.font = `700 22px ${SANS}`
    spaced(ctx, '▶ 08', fx, fy + fh + 40, 4)
    spaced(ctx, '08A', fx + fw, fy + fh + 40, 4, 'right')
    ctx.fillStyle = SEAL
    rotated(ctx, sx + 75, FH / 2, -90, () => {
      ctx.font = `700 22px ${SANS}`
      spaced(ctx, '點亮香港  400', sx + 75, FH / 2 + 8, 10, 'center')
    })
    // 標題在下面一格的位置
    ctx.fillStyle = CARD
    ctx.font = `900 ${c.title.length > 6 ? 48 : 64}px ${SERIF}`
    spaced(ctx, c.title, FW / 2, fy - 120, 12, 'center')
    ctx.fillStyle = 'rgba(243, 237, 223, 0.72)'
    ctx.font = `500 26px ${SANS}`
    spaced(ctx, c.line, FW / 2, fy + fh + 140, 4, 'center')
  },
}

export const FRAMES: Frame[] = [passport, instant, postcard, airmail, ticket, film]

/** 先確定網頁字體載入了（canvas 用的字體要已經載入，不然會用系統字體） */
export async function ensureFonts(c: ShareContent) {
  const text =
    '點亮香港遊歷護照我的已區地方景點章枚即影有明信片航空郵件寄自車票菲林日期抵達No.0123456789·/\'▶A ' +
    c.title +
    c.eyebrow +
    c.line +
    (c.stats ?? []).flat().join('')
  await Promise.all(
    [`900 80px 'Noto Serif TC'`, `700 40px 'Noto Serif TC'`, `500 24px 'Noto Sans TC'`, `700 24px 'Noto Sans TC'`].map((f) => document.fonts?.load(f, text).catch(() => null)),
  )
}

/** 用某一款邊框畫好，回傳 PNG 檔 */
export async function renderFrame(frame: Frame, c: ShareContent, scale = 1): Promise<Blob> {
  await ensureFonts(c)
  await prepareSilhouette()
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(FW * scale)
  canvas.height = Math.round(FH * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  frame.draw(ctx, c)
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'))
  canvas.width = 0
  canvas.height = 0
  return blob
}
