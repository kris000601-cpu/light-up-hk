// 分享卡片（M4）：把「我的香港地圖」畫成一張 1080 × 1350 的圖（Instagram 直版比例），可以分享或存起來。
// 風格跟 App 一樣：米色護照紙、墨藍、去過的地方塗墨藍、整區亮了才紅（三墨規則，不加別的顏色）。
// 全部在手機上畫，不上傳。iPhone 只准「按了按鈕馬上」叫分享選單，所以先畫好、給用戶看預覽，再按「分享」。
import { MAP_H, MAP_W } from './catalog'
import type { District } from './progress'
import type { PlaceGeo } from './places'
import { loadSvg, type ShareContent } from './shareFrames'

const W = 1080
const H = 1350
const PAPER = '#F3EDDF'
const CARD = '#FBF8F0'
const NAVY = '#2D3E5C'
const INK = '#1E2B3C'
const SUB = '#5C667A'
const HAIR = '#C1C1BE'
const SEAL = '#B9473A'
const PLACE_FILL = 'rgba(45, 62, 92, 0.34)'
const SERIF = "'Noto Serif TC', 'Songti TC', serif"
const SANS = "'Noto Sans TC', 'PingFang HK', sans-serif"

export interface CardStats {
  lit: number
  places: number
  placeTotal: number
  stamps: number
  total: number
}

/** 地圖部分畫成 SVG（只有形狀，沒有字：SVG 當圖片時用不到網頁字體，字另外用 canvas 寫） */
function mapSvg(districts: District[], places: PlaceGeo[], lit: Set<string>, width: number): string {
  const complete = new Set(districts.filter((d) => d.frac >= 1).map((d) => d.code))
  const litShapes = places.filter((p) => lit.has(p.id) && !complete.has(p.dc))
  const k = MAP_W / width // 每個像素多少地圖單位：線的粗細按畫出來的像素算
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MAP_W} ${MAP_H}" width="${width}" height="${Math.round((width * MAP_H) / MAP_W)}">
${districts.map((d) => `<path d="${d.d}" fill="${complete.has(d.code) ? SEAL : CARD}"/>`).join('')}
${litShapes.map((p) => `<path d="${p.d}" fill="${PLACE_FILL}"/>`).join('')}
${districts.map((d) => `<path d="${d.d}" fill="none" stroke="${NAVY}" stroke-width="${1.6 * k}" stroke-linejoin="round"/>`).join('')}
</svg>`
}

/** 邊框用的地圖內容（lib/shareFrames.ts）：地圖先畫成一張 1200 闊的圖，那一行小字另外給邊框寫 */
export async function mapContent(districts: District[], places: PlaceGeo[], lit: Set<string>, stats: CardStats, now = Date.now()): Promise<ShareContent> {
  const w = 1200
  const h = Math.round((w * MAP_H) / MAP_W)
  const img = await loadSvg(mapSvg(districts, places, lit, w * 0.75))
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  cv.getContext('2d')!.drawImage(img, 0, 0, w, h)
  return {
    kind: 'map',
    img: cv,
    w,
    h,
    title: '我的香港',
    // 只留一個數字（2026-12-15 Chris：章數、頁數這些標註沒有用）
    note: stats.places >= stats.placeTotal ? `全港 ${stats.placeTotal} 個地方都點亮了` : `已點亮 ${stats.places} 個地方`,
    date: now,
    complete: stats.places >= stats.placeTotal,
  }
}

/** 一張相 → 分享內容（相片本來就縮到長邊 1600，方向也轉正了） */
export async function photoContent(photo: { blob: Blob; at: number }, title: string): Promise<ShareContent> {
  const url = URL.createObjectURL(photo.blob)
  try {
    const img = await loadImage(url)
    await img.decode?.().catch(() => undefined)
    return { kind: 'photo', img, w: img.naturalWidth, h: img.naturalHeight, title, date: photo.at }
  } finally {
    URL.revokeObjectURL(url)
  }
}

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })

/** 字距：canvas 的 letterSpacing 舊 Safari 沒有，就一個字一個字寫 */
function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, gap: number, align: 'left' | 'center' = 'left') {
  const widths = [...text].map((ch) => ctx.measureText(ch).width)
  const total = widths.reduce((a, b) => a + b, 0) + gap * (widths.length - 1)
  let cx = align === 'center' ? x - total / 2 : x
  const saved = ctx.textAlign
  ctx.textAlign = 'left'
  ;[...text].forEach((ch, i) => {
    ctx.fillText(ch, cx, y)
    cx += widths[i] + gap
  })
  ctx.textAlign = saved
}

const hkDate = (ms: number) => {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(ms)
  const g = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  return `${g('year')}.${g('month')}.${g('day')}`
}

/** 畫好分享卡片，回傳 PNG 檔 */
export async function makeShareCard(districts: District[], places: PlaceGeo[], lit: Set<string>, stats: CardStats, now = Date.now()): Promise<File> {
  // 先確定網頁字體載入了（canvas 用的字體要已經載入，不然會用系統字體）
  await Promise.all(
    [`900 80px 'Noto Serif TC'`, `700 40px 'Noto Serif TC'`, `500 24px 'Noto Sans TC'`, `700 24px 'Noto Sans TC'`].map((f) =>
      document.fonts?.load(f, '點亮香港遊歷護照我的·已區地方景點章枚0123456789./ ').catch(() => null),
    ),
  )
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  // 紙 + 護照內頁的雙線框
  ctx.fillStyle = PAPER
  ctx.fillRect(0, 0, W, H)
  ctx.strokeStyle = NAVY
  ctx.lineWidth = 3
  ctx.strokeRect(40, 40, W - 80, H - 80)
  ctx.lineWidth = 1
  ctx.strokeRect(54, 54, W - 108, H - 108)

  // 抬頭
  ctx.fillStyle = SUB
  ctx.font = `500 24px ${SANS}`
  spaced(ctx, '遊歷護照 · 我的香港', W / 2, 140, 8, 'center')
  ctx.fillStyle = INK
  ctx.font = `900 84px ${SERIF}`
  spaced(ctx, '點亮香港', W / 2, 240, 14, 'center')

  // 地圖
  const mapW = 920
  const mapH = Math.round((mapW * MAP_H) / MAP_W)
  const url = URL.createObjectURL(new Blob([mapSvg(districts, places, lit, mapW)], { type: 'image/svg+xml' }))
  try {
    const img = await loadImage(url)
    ctx.drawImage(img, (W - mapW) / 2, 290, mapW, mapH)
  } finally {
    URL.revokeObjectURL(url)
  }

  // 三個數字
  const y0 = 290 + mapH + 70
  ctx.strokeStyle = HAIR
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(110, y0 - 40)
  ctx.lineTo(W - 110, y0 - 40)
  ctx.stroke()
  const cols: [string, string, string][] = [
    ['已點亮', String(stats.lit), '/ 18 區'],
    ['地方', String(stats.places), `/ ${stats.placeTotal}`],
    ['景點章', String(stats.stamps), `/ ${stats.total}`],
  ]
  cols.forEach(([label, big, small], i) => {
    const cx = 110 + ((W - 220) / 3) * (i + 0.5)
    ctx.fillStyle = SUB
    ctx.font = `500 24px ${SANS}`
    ctx.textAlign = 'center'
    spaced(ctx, label, cx, y0, 4, 'center')
    ctx.font = `900 64px ${SERIF}`
    const bw = ctx.measureText(big).width
    ctx.font = `500 24px ${SANS}`
    const sw = ctx.measureText(' ' + small).width
    const left = cx - (bw + sw) / 2
    ctx.textAlign = 'left'
    // 紅色 = 全部集齊（三墨規則）。「已點亮」只要一區有一塊亮了就算，18 區都碰過不等於集齊，所以看全部地方
    ctx.fillStyle = i === 0 && stats.places >= stats.placeTotal ? SEAL : INK
    ctx.font = `900 64px ${SERIF}`
    ctx.fillText(big, left, y0 + 78)
    ctx.fillStyle = SUB
    ctx.font = `500 24px ${SANS}`
    ctx.fillText(' ' + small, left + bw, y0 + 78)
  })

  // 腳：日子
  ctx.fillStyle = SUB
  ctx.font = `500 22px ${SANS}`
  ctx.textAlign = 'center'
  spaced(ctx, hkDate(now), W / 2, H - 92, 3, 'center')

  const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob'))), 'image/png'))
  // iPhone 的畫布記憶體有上限：用完馬上放掉
  canvas.width = 0
  canvas.height = 0
  return new File([blob], `點亮香港-${hkDate(now)}.png`, { type: 'image/png' })
}

/** App 的網址（分享時附上，朋友按了就打開） */
export const appLink = () => new URL(import.meta.env.BASE_URL, location.origin).href

/**
 * 分享（手機）或存起來（電腦）。要在按鈕的 onClick 裏直接叫（iPhone 只准按了馬上分享）。
 * 圖 + 一句帶網址的字一起送（WhatsApp 會連網址一起發）；同時把網址複製好——IG 限時動態網頁沒法自動附連結，
 * 用戶加 IG 的「連結」貼紙、長按貼上就行。2026-12-14 Chris 在 iPhone 用測試頁（public/check/share-test.html）試過：
 * 先叫複製（不等）、馬上叫分享，兩樣都成功；IG 照樣在分享選單裏。
 */
export async function shareCard(file: File, text: string): Promise<{ result: 'shared' | 'downloaded' | 'cancelled'; copied: boolean }> {
  const copying = navigator.clipboard?.writeText(appLink()).then(
    () => true,
    () => false,
  ) ?? Promise.resolve(false)
  const data = navigator.canShare?.({ files: [file], text }) ? { files: [file], text } : navigator.canShare?.({ files: [file] }) ? { files: [file] } : null
  if (data) {
    try {
      await navigator.share(data)
      return { result: 'shared', copied: await copying }
    } catch (e) {
      const why = (e as DOMException).name
      if (why === 'AbortError' || why === 'InvalidStateError') return { result: 'cancelled', copied: await copying }
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return { result: 'downloaded', copied: await copying }
}
