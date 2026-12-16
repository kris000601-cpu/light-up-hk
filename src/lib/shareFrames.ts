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
  /** stamp = 一枚章（透明底，整枚放得下，底是紙） */
  kind: 'map' | 'photo' | 'stamp'
  /** 內容圖（地圖：透明海、紙色陸地；相片：原相） */
  img: CanvasImageSource
  w: number
  h: number
  /** 標題：地圖寫「我的香港」，相片寫景點名 */
  title: string
  /** 一行小字，只有地圖有：「已點亮 29 個地方」。
   *  2026-12-15 Chris：字太大、頁數 / 章數 / 編號這些標註沒有用 → 卡片上只留標題、這一行、日子和「點亮香港」印 */
  note?: string
  date: number
  /** 全部地方集齊（那一行小字才用紅色） */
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

/** 把內容放進窗：相片鋪滿裁邊（cover），地圖和章整張放得下（contain，四周留一點紙） */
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
    const pad = c.kind === 'stamp' ? 0.1 : 0.06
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

// ---------- 字（2026-12-15 Chris：字太大 → 標題約 52、小字約 24，全部比以前小一半左右） ----------

/** 標題：太長就縮小到放得下（最長的景點名有 14 個字，例如「南豐紗廠 The Mills」） */
function title(ctx: CanvasRenderingContext2D, c: ShareContent, x: number, y: number, size: number, maxW: number, align: 'left' | 'center' = 'center', color = INK) {
  const n = [...c.title].length
  let s = n > 6 ? Math.round(size * 0.85) : size
  const gapOf = (px: number) => (n > 6 ? px * 0.06 : px * 0.24)
  const width = (px: number) => {
    ctx.font = `900 ${px}px ${SERIF}`
    return [...c.title].reduce((a, ch) => a + ctx.measureText(ch).width, 0) + gapOf(px) * (n - 1)
  }
  while (s > 24 && width(s) > maxW) s -= 2
  ctx.fillStyle = color
  ctx.font = `900 ${s}px ${SERIF}`
  spaced(ctx, c.title, x, y, gapOf(s), align)
}

function small(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, align: 'left' | 'center' | 'right' = 'center', color = SUB, size = 24) {
  ctx.fillStyle = color
  ctx.font = `500 ${size}px ${SANS}`
  spaced(ctx, text, x, y, size * 0.16, align)
}

/** 那一行小字的顏色：全部集齊才用紅（三墨規則） */
const noteColor = (c: ShareContent) => (c.complete ? SEAL : SUB)

// ---------- 六款邊框 ----------

/** 1 護照內頁：雙線框，標題、內容、印、日子由上而下 */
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

    const cw = 840
    const cx = (FW - cw) / 2
    if (c.kind === 'photo') {
      const top = 340
      title(ctx, c, FW / 2, top - 78, 52, cw)
      drawContent(ctx, c, cx, top, cw, 1050, CARD)
    } else {
      const ch = Math.round((cw * c.h) / c.w)
      const top = 540
      if (c.kind !== 'stamp') title(ctx, c, FW / 2, top - 50, 52, cw) // 章面本身有景點名，不寫兩次
      drawContent(ctx, c, cx, top, cw, ch, PAPER)
      if (c.note) small(ctx, c.note, FW / 2, top + ch + 60, 'center', noteColor(c), 26)
    }
    chop(ctx, FW / 2 - 36, FH - 320, 72, '點亮香港')
    if (c.kind !== 'stamp') small(ctx, hkDate(c.date), FW / 2, FH - 196, 'center', SUB, 22)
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
      const ty = y + m + win + 92
      title(ctx, c, x + m + 4, ty, 40, win - 110, 'left')
      small(ctx, c.note ? `${c.note}　${hkDate(c.date)}` : hkDate(c.date), x + m + 4, ty + 50, 'left', SUB, 22)
      chop(ctx, x + w - m - 60, y + m + win + 56, 60, '點亮香港')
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
      // 左：像寫給朋友的一句
      title(ctx, c, x + 60, by + 130, 40, w / 2 - 110, 'left')
      if (c.note) small(ctx, c.note, x + 60, by + 190, 'left', noteColor(c), 24)
      // 右：郵票 + 郵戳 + 地址線（空着）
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
      if (c.kind !== 'stamp') title(ctx, c, FW / 2, cy + 126, 46, cw - 140)
      drawContent(ctx, c, cx + 50, cy + (c.kind === 'stamp' ? 100 : 170), cw - 100, c.kind === 'photo' ? 640 : 600, CARD)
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
      ctx.lineWidth = 2
      ctx.strokeRect(ex + 70, ey + 80, 196, 54)
      ctx.fillStyle = NAVY
      ctx.font = `700 24px ${SANS}`
      spaced(ctx, '航空郵件', ex + 70 + 98, ey + 116, 10, 'center')
      // 郵票 + 郵戳
      postageStamp(ctx, ex + ew - 70 - 150, ey + 66, 150, 184)
      postmark(ctx, ex + ew - 70 - 260, ey + 180, c.date, false)
      // 地址線（地圖那一行小字寫在第一條上，其餘空着）
      const ax = ex + 300
      if (c.note) {
        ctx.fillStyle = c.complete ? SEAL : INK
        ctx.font = `700 28px ${SERIF}`
        spaced(ctx, c.note, ax, ey + 384, 2)
      }
      ctx.strokeStyle = HAIR
      ctx.lineWidth = 1.5
      for (let i = 0; i < 3; i++) {
        ctx.beginPath()
        ctx.moveTo(ax, ey + 400 + i * 68)
        ctx.lineTo(ex + ew - 90, ey + 400 + i * 68)
        ctx.stroke()
      }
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
    const x = (FW - w) / 2
    const head = 120
    const iw = w - 112
    const ih = c.kind === 'photo' ? 760 : Math.round((iw * c.h) / c.w)
    const info = head + 48 + ih + 84 // 資料行的字底
    const cutAt = info + 76
    const h = cutAt + 300
    const y = Math.round((FH - h) / 2)
    const cut = y + cutAt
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
    // 票頭：只有標題
    ctx.fillStyle = NAVY
    ctx.fillRect(x, y, w, head)
    title(ctx, c, x + 56, y + 76, 40, w - 112, 'left', CARD)
    ctx.restore()
    // 圖
    drawContent(ctx, c, x + 56, y + head + 48, iw, ih, c.kind === 'photo' ? CARD : '#FFFDF8')
    // 資料行：地圖 = 那一行小字 + 日子；相片 = 日子
    if (c.note) {
      ctx.fillStyle = c.complete ? SEAL : INK
      ctx.font = `700 30px ${SERIF}`
      spaced(ctx, c.note, x + 56, y + info, 2)
      small(ctx, hkDate(c.date), x + w - 56, y + info, 'right', SUB, 24)
    } else {
      ctx.fillStyle = INK
      ctx.font = `700 30px ${SERIF}`
      spaced(ctx, hkDate(c.date), x + 56, y + info, 2)
    }
    // 撕位
    ctx.strokeStyle = HAIR
    ctx.lineWidth = 3
    ctx.setLineDash([12, 12])
    ctx.beginPath()
    ctx.moveTo(x + nr + 16, cut)
    ctx.lineTo(x + w - nr - 16, cut)
    ctx.stroke()
    ctx.setLineDash([])
    // 票根：條碼（不寫號碼）+ 圓章
    let bx = x + 56
    const seed = Math.floor(c.date / 86400000)
    for (let i = 0; bx < x + 470; i++) {
      const bw = 3 + ((seed * (i + 7) * 2654435761) >>> 0) % 4 * 3
      ctx.fillStyle = INK
      ctx.fillRect(bx, cut + 86, bw, 128)
      bx += bw + 6 + ((seed * (i + 3)) % 3) * 3
    }
    const sx = x + w - 170
    const sy = cut + 150
    rotated(ctx, sx, sy, -14, () => {
      ctx.strokeStyle = SEAL
      ctx.fillStyle = SEAL
      ctx.lineWidth = 3.5
      ctx.beginPath()
      ctx.arc(sx, sy, 88, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.arc(sx, sy, 78, 0, Math.PI * 2)
      ctx.stroke()
      ctx.font = `900 34px ${SERIF}`
      spaced(ctx, '已抵達', sx, sy + 12, 6, 'center')
      ctx.font = `700 17px ${SANS}`
      spaced(ctx, '點亮香港', sx, sy - 34, 5, 'center')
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
    ctx.fillStyle = 'rgba(243, 237, 223, 0.08)'
    ctx.fillRect(fx, fy - 60 - fh, fw, fh)
    ctx.fillRect(fx, fy + fh + 60, fw, fh)
    drawContent(ctx, c, fx, fy, fw, fh, c.kind === 'photo' ? INK : PAPER)
    // 紅色日期（相機印上去那種）：先襯一圈很淡的暗暈，亮的相片上也看得清（2026-12-15 Chris 的截圖：水面上幾乎看不見）
    if (c.kind !== 'stamp') {
      const d = `'${hkDate(c.date, ' ').slice(2)}`
      ctx.save()
      ctx.font = `700 32px ${SANS}`
      ctx.fillStyle = SEAL
      ctx.shadowColor = 'rgba(20, 28, 40, 0.75)'
      ctx.shadowBlur = 16
      spaced(ctx, d, fx + fw - 28, fy + fh - 30, 2, 'right')
      ctx.shadowColor = 'rgba(185, 71, 58, 0.6)'
      ctx.shadowBlur = 8
      spaced(ctx, d, fx + fw - 28, fy + fh - 30, 2, 'right')
      ctx.restore()
    }
    // 片邊字
    ctx.fillStyle = SEAL
    rotated(ctx, sx + 75, FH / 2, -90, () => {
      ctx.font = `700 20px ${SANS}`
      spaced(ctx, '點亮香港', sx + 75, FH / 2 + 7, 10, 'center')
    })
    // 標題在上面一格的位置
    if (c.kind !== 'stamp') title(ctx, c, FW / 2, fy - 112, 40, fw, 'center', CARD)
    if (c.note) small(ctx, c.note, FW / 2, fy + fh + 130, 'center', c.complete ? SEAL : 'rgba(243, 237, 223, 0.72)', 24)
  },
}

export const FRAMES: Frame[] = [passport, instant, postcard, airmail, ticket, film]

/** 先確定網頁字體載入了（canvas 用的字體要已經載入，不然會用系統字體） */
export async function ensureFonts(c: ShareContent) {
  const text = '點亮香港我的已個地方航空郵件抵達0123456789.\' ' + c.title + (c.note ?? '')
  await Promise.all(
    [`900 80px 'Noto Serif TC'`, `700 40px 'Noto Serif TC'`, `500 24px 'Noto Sans TC'`, `700 24px 'Noto Sans TC'`].map((f) => document.fonts?.load(f, text).catch(() => null)),
  )
}

/** 畫一張 1080 × 1920（乘 scale）的圖；畫布用完馬上放掉（iPhone 的畫布記憶體有上限） */
export async function paint(draw: (ctx: CanvasRenderingContext2D) => void, scale = 1, type: 'image/png' | 'image/jpeg' = 'image/png'): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(FW * scale)
  canvas.height = Math.round(FH * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  draw(ctx)
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), type, 0.92))
  canvas.width = 0
  canvas.height = 0
  return blob
}

/** 用某一款邊框畫好 */
export async function renderFrame(frame: Frame, c: ShareContent, scale = 1, type?: 'image/png' | 'image/jpeg'): Promise<Blob> {
  await ensureFonts(c)
  await prepareSilhouette()
  return paint((ctx) => frame.draw(ctx, c), scale, type)
}
