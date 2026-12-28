// 分享的內容和動作（M4）：把「我的香港地圖」或一張相變成邊框可以用的圖（章在 shareStamp.ts），再叫系統的分享選單。
// 邊框怎樣畫在 shareFrames.ts / shareArt.ts，揀邊框的面板在 components/ShareSheet.tsx。全部在手機上畫，不上傳。
import { MAP_H, MAP_W } from './catalog'
import type { District } from './progress'
import type { PlaceGeo } from './places'
import { loadSvg, type ShareContent } from './shareFrames'

const CARD = '#FBF8F0'
const NAVY = '#2D3E5C'
const SEAL = '#B9473A'
const PLACE_FILL = 'rgba(45, 62, 92, 0.34)'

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

/** App 的網址（分享時附上，朋友按了就打開） */
export const appLink = () => new URL(import.meta.env.BASE_URL.replace(/check\/3d\/$/, ''), location.origin).href

/**
 * 分享（手機）或存起來（電腦）。要在按鈕的 onClick 裏直接叫（iPhone 只准按了馬上分享）。
 * 圖 + 一句帶網址的字一起送（WhatsApp 會連網址一起發）；同時把網址複製好——IG 限時動態網頁沒法自動附連結，
 * 用戶加 IG 的「連結」貼紙、長按貼上就行。2026-12-14 Chris 在 iPhone 用測試頁（public/check/share-test.html）試過：
 * 先叫複製（不等）、馬上叫分享，兩樣都成功；IG 照樣在分享選單裏。
 */
export async function shareCard(file: File, text: string): Promise<{ result: 'shared' | 'downloaded' | 'cancelled'; copied: boolean }> {
  // 複製最多等 0.8 秒：有些瀏覽器（例如視窗沒有焦點）會一直不回應，不能令「分享」一直按不到
  const copying = Promise.race([
    navigator.clipboard?.writeText(appLink()).then(
      () => true,
      () => false,
    ) ?? false,
    new Promise<boolean>((r) => setTimeout(() => r(false), 800)),
  ])
  const data = navigator.canShare?.({ files: [file], text }) ? { files: [file], text } : navigator.canShare?.({ files: [file] }) ? { files: [file] } : null
  if (data) {
    try {
      await navigator.share(data)
      return { result: 'shared', copied: await copying }
    } catch (e) {
      const why = (e as DOMException).name
      // NotAllowedError：iPhone 嫌離「按了」太久（大圖還在畫就按了）→ 當沒事，圖已經畫好，再按一下就行
      if (why === 'AbortError' || why === 'InvalidStateError' || why === 'NotAllowedError') return { result: 'cancelled', copied: await copying }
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
