// 把一枚章畫成圖（透明底），分享卡片用。章面的內容和尺寸跟 components/StampArt.tsx 的 FaceBody 一樣；
// 分開畫一次是因為 SVG 變成圖片之後用不到網頁字體，所以字要用 canvas 寫。改章面時兩邊要一起改。
import { faceOfStamp } from './book'
import { fitName, oct, type FaceData } from './face'
import { PICTOS, pictoFor } from './pictos'
import type { ShareContent } from './shareFrames'
import type { Stamp } from './stamps'

const INK = '#B9473A'
const SANS = "'Noto Sans TC', sans-serif"
const SERIF = "'Noto Serif TC', serif"
const W = 210
const H = 170

/** 寫一行字：letterSpacing 跟 SVG 一樣加在每個字後面（連最後一個）；length = 壓到剛好這麼闊 */
function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, font: string, spacing: number, anchor: 'start' | 'middle' | 'end' = 'start', length?: number) {
  ctx.font = font
  const chars = [...s]
  const widths = chars.map((ch) => ctx.measureText(ch).width + spacing)
  const natural = widths.reduce((a, b) => a + b, 0)
  const kx = length ? length / natural : 1
  const total = natural * kx
  ctx.save()
  ctx.translate(anchor === 'middle' ? x - total / 2 : anchor === 'end' ? x - total : x, y)
  ctx.scale(kx, 1)
  let cx = 0
  chars.forEach((ch, i) => {
    ctx.fillText(ch, cx, 0)
    cx += widths[i]
  })
  ctx.restore()
}

export const STAMP_W = W
export const STAMP_H = H
/** 寫章面的字之前，先等字體 */
export function stampFonts(f: FaceData) {
  const all = `${f.district} · 已抵達${f.name}No.補錄測試0123456789`
  return Promise.all([`500 9px 'Noto Sans TC'`, `700 12px 'Noto Sans TC'`, `900 28px 'Noto Sans TC'`, `900 16px 'Noto Serif TC'`].map((x) => document.fonts?.load(x, all).catch(() => null)))
}

export function drawFace(ctx: CanvasRenderingContext2D, f: FaceData, ink = INK) {
  ctx.strokeStyle = ink
  ctx.fillStyle = ink
  ctx.lineJoin = 'round'
  ctx.lineWidth = 4
  if (f.dashed) ctx.setLineDash([10, 7])
  ctx.stroke(new Path2D(oct(0)))
  ctx.lineWidth = 1.1
  if (f.dashed) ctx.setLineDash([4, 4])
  ctx.stroke(new Path2D(oct(7)))
  ctx.setLineDash([])
  ctx.lineWidth = 0.9
  ctx.stroke(new Path2D('M24 44H186M24 124H186M93 54V114'))
  // 圖案
  ctx.save()
  ctx.translate(24, 50)
  ctx.scale(0.66, 0.66)
  ctx.lineWidth = 2.3 / 0.66
  ctx.lineCap = 'round'
  ctx.stroke(new Path2D(f.pictoPath ?? PICTOS[pictoFor(f.kind, f.spotId)]))
  ctx.restore()
  // 字
  const n = fitName(f.name)
  text(ctx, `${f.district} · 已抵達`, 105, 34, `700 10.5px ${SANS}`, 4, 'middle')
  text(ctx, f.year, 102, 70, `700 12px ${SANS}`, 4)
  text(ctx, `${f.month}·${f.day}`, 100, 108, `900 28px ${SANS}`, -0.5)
  text(ctx, f.name, 105, 150, `900 ${n.size}px ${SERIF}`, n.spacing, 'middle', n.length)
  text(ctx, /^\d+$/.test(f.no) ? `No.${f.no}` : f.no, 178, 70, `500 9px ${SANS}`, 1, 'end')
}

/** 乾墨的紙紋：大部分地方全實，零星透出一點紙（跟 StampArt 的 InkFilter 同一個效果） */
function grain(): HTMLCanvasElement {
  const cv = document.createElement('canvas')
  cv.width = cv.height = 256
  const ctx = cv.getContext('2d')!
  const d = ctx.createImageData(256, 256)
  let seed = 11
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < d.data.length; i += 4) {
    const n = 0.5 + (rnd() + rnd() + rnd() - 1.5) * 0.36
    d.data[i + 3] = Math.max(0, Math.min(1, 1.85 - 1.6 * n)) * 255
  }
  ctx.putImageData(d, 0, 0)
  return cv
}

/** 一枚章 → 分享內容：照它蓋的時候的角度，四周剛好包住 */
export async function stampContent(stamp: Stamp): Promise<ShareContent> {
  const f = faceOfStamp(stamp)
  await stampFonts(f)
  const rot = ((stamp.rot ?? -4) * Math.PI) / 180
  const bw = W * Math.abs(Math.cos(rot)) + H * Math.abs(Math.sin(rot))
  const bh = W * Math.abs(Math.sin(rot)) + H * Math.abs(Math.cos(rot))
  const k = 4
  const cv = document.createElement('canvas')
  cv.width = Math.ceil(bw * k)
  cv.height = Math.ceil(bh * k)
  const ctx = cv.getContext('2d')!
  ctx.translate(cv.width / 2, cv.height / 2)
  ctx.rotate(rot)
  ctx.scale(k, k)
  ctx.translate(-W / 2, -H / 2)
  drawFace(ctx, f)
  ctx.setTransform(2, 0, 0, 2, 0, 0)
  ctx.globalCompositeOperation = 'destination-in'
  ctx.fillStyle = ctx.createPattern(grain(), 'repeat')!
  ctx.fillRect(0, 0, cv.width, cv.height)
  return { kind: 'stamp', img: cv, w: cv.width, h: cv.height, title: f.name, date: stamp.at }
}
