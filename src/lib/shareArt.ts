// 景點插畫邊框（2026-12-15 Chris：用 Gemini 畫一套插畫，邊框體現各景點的元素，中間放相片；審美和配色要高級）。
// 插畫由 Gemini 畫（白底、9:16、中間留白），tools/make-share-art.mjs 轉成透明底的 public/share-art/sNNN.webp，
// 並量好中間空位（src/data/share-art.json）。這裏：紙 → 相片 → 插畫疊在上面（伸進相片邊的元素在相片前面）→ 景點名、日子。
// 插畫只在分享時才下載（不放進離線緩存）。現在只在內部設計板試（?mock=1&frames=preview）。
import manifest from '../data/share-art.json'
import { FH, FW, hkDate, type ShareContent } from './shareFrames'

const PAPER = '#FBF8F0'
const INK = '#1E2B3C'
const SUB = '#5C667A'
const SERIF = "'Noto Serif TC', 'Songti TC', serif"
const SANS = "'Noto Sans TC', 'PingFang HK', sans-serif"

interface Rect {
  x: number
  y: number
  w: number
  h: number
}
/** arch：相片頂部是半圓（插畫本身是一個拱門，例如大館濃蠟筆） */
const ART = manifest as Record<string, { win: Rect; arch?: boolean }>

/** 設計板用：全部插畫，連同一景點的另一版（鍵是 sNNN 或 sNNN-名字） */
export const ART_SPOTS = Object.keys(ART)
export const hasArt = (spotId: string) => /^s\d{3}$/.test(spotId) && spotId in ART

const cache = new Map<string, Promise<HTMLImageElement>>()
export function loadArt(spotId: string): Promise<HTMLImageElement> {
  let p = cache.get(spotId)
  if (!p) {
    p = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => {
        cache.delete(spotId) // 下載失敗（例如離線）：下次再試
        reject(new Error('art'))
      }
      img.src = `${import.meta.env.BASE_URL}share-art/${spotId}.webp`
    })
    cache.set(spotId, p)
  }
  return p
}

/** 設計板用：畫完就放掉圖片（一張解壓後約 8 MB） */
export const dropArt = (spotId: string) => void cache.delete(spotId)

/** 放相片的位置：量到的空位，離畫面邊至少 72、離插畫留 36 的空 */
function windowFor(spotId: string): Rect {
  const r = ART[spotId].win
  const m = 72
  const gap = 36
  const x0 = Math.max(m, r.x + gap)
  const y0 = Math.max(m, r.y + gap)
  const x1 = Math.min(FW - m, r.x + r.w - gap)
  const y1 = Math.min(FH - m, r.y + r.h - gap)
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

/** 相片的外形：長方形，或者頂部半圓的拱形 */
function photoPath(ctx: CanvasRenderingContext2D, p: Rect, arch?: boolean) {
  ctx.beginPath()
  if (!arch) return ctx.rect(p.x, p.y, p.w, p.h)
  const r = p.w / 2
  ctx.moveTo(p.x, p.y + p.h)
  ctx.arc(p.x + r, p.y + r, r, Math.PI, 0)
  ctx.lineTo(p.x + p.w, p.y + p.h)
  ctx.closePath()
}

/**
 * 畫一張插畫邊框卡片。c 是相片內容（沒有相片時 c.img 可以是 null：畫一個淡淡的空位，設計板用）。
 */
export function drawArtFrame(ctx: CanvasRenderingContext2D, spotId: string, art: HTMLImageElement, c: Omit<ShareContent, 'img'> & { img: CanvasImageSource | null }) {
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, FW, FH)
  const win = windowFor(spotId)
  const capH = 120
  const ph = { x: win.x, y: win.y, w: win.w, h: win.h - capH }
  // 相片（鋪滿裁邊），一點點陰影像貼在紙上
  ctx.save()
  ctx.shadowColor = 'rgba(30, 43, 60, 0.18)'
  ctx.shadowBlur = 24
  ctx.shadowOffsetY = 8
  ctx.fillStyle = '#E9E4D8'
  photoPath(ctx, ph, ART[spotId].arch)
  ctx.fill()
  ctx.restore()
  if (c.img) {
    ctx.save()
    photoPath(ctx, ph, ART[spotId].arch)
    ctx.clip()
    const k = Math.max(ph.w / c.w, ph.h / c.h)
    ctx.drawImage(c.img, ph.x + (ph.w - c.w * k) / 2, ph.y + (ph.h - c.h * k) / 2, c.w * k, c.h * k)
    ctx.restore()
  }
  // 插畫在最上面
  ctx.drawImage(art, 0, 0, FW, FH)
  // 景點名 + 日子
  const cx = ph.x + ph.w / 2
  ctx.textAlign = 'center'
  ctx.fillStyle = INK
  let size = 44
  ctx.font = `900 ${size}px ${SERIF}`
  while (size > 28 && ctx.measureText(c.title).width > ph.w - 40) {
    size -= 2
    ctx.font = `900 ${size}px ${SERIF}`
  }
  ctx.fillText(c.title, cx, ph.y + ph.h + 66)
  ctx.fillStyle = SUB
  ctx.font = `500 22px ${SANS}`
  ctx.fillText(`${hkDate(c.date)}　點亮香港`, cx, ph.y + ph.h + 106)
  ctx.textAlign = 'left'
}

export async function renderArtFrame(spotId: string, c: Omit<ShareContent, 'img'> & { img: CanvasImageSource | null }, scale = 1): Promise<Blob> {
  const art = await loadArt(spotId)
  await document.fonts?.load(`900 44px 'Noto Serif TC'`, c.title).catch(() => null)
  await document.fonts?.load(`500 22px 'Noto Sans TC'`, '0123456789.點亮香港').catch(() => null)
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(FW * scale)
  canvas.height = Math.round(FH * scale)
  const ctx = canvas.getContext('2d')!
  ctx.scale(scale, scale)
  drawArtFrame(ctx, spotId, art, c)
  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'))
  canvas.width = 0
  canvas.height = 0
  return blob
}
