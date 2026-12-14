// 紀念冊那一頁怎樣擺相片（2026-12-13 Chris：相片直接鋪在紙上，像真的相簿，不要小格子、不要框）。
// 一張放正中；兩張左右岔開（左邊朝左上斜、右邊朝右上斜）；再多就按固定的位置擺開，每張有少少歪、少少錯開，
// 但不會亂：位置是按張數定好的，歪多少由相片編號算出來（每次打開都一樣，不會跳）。
// 座標用紙的邏輯尺寸（PAPER_W × PAPER_H，跟章一樣），畫的時候整張縮放。
//
// 2026-12-13 Chris：相片可以像 IG 限時動態那樣長按拖動、兩指縮放（同時可以轉）、拖到下面刪除。
// 一頁裏只要有一張被人手擺過，這一頁全部相片的位置就記下來（place），以後 App 不會再替你重排；
// 之後再加的相片放在紙中間（疊在最上面，幾張就錯開一點），由你拖去想放的地方。
import { PAPER_H, PAPER_W } from './book'

/** 人手擺過的位置（紙的邏輯尺寸）：中心、闊、角度、疊放次序（大的在上面） */
export interface Place {
  x: number
  y: number
  w: number
  rot: number
  z: number
}

export interface AlbumItem {
  uid: string
  w: number
  h: number
  place?: Place
}

export interface Placed {
  uid: string
  /** 中心點 */
  x: number
  y: number
  w: number
  h: number
  rot: number
  /** 疊放次序：小的先畫（在下面） */
  z: number
}

/** [中心 x, 中心 y（佔紙的比例）, 相片可以佔的闊, 高（比例）, 角度] */
type Slot = [number, number, number, number, number]

const SLOTS: Record<number, Slot[]> = {
  1: [[0.5, 0.5, 0.8, 0.76, -1.5]],
  2: [
    [0.28, 0.45, 0.5, 0.58, -7],
    [0.72, 0.55, 0.5, 0.58, 6],
  ],
  3: [
    [0.3, 0.3, 0.5, 0.46, -6],
    [0.7, 0.32, 0.5, 0.46, 5],
    [0.5, 0.72, 0.5, 0.46, -2],
  ],
  4: [
    [0.28, 0.27, 0.46, 0.44, -5],
    [0.72, 0.29, 0.46, 0.44, 4],
    [0.29, 0.72, 0.46, 0.44, 3],
    [0.71, 0.71, 0.46, 0.44, -4],
  ],
  5: [
    [0.22, 0.27, 0.4, 0.4, -5],
    [0.52, 0.24, 0.4, 0.4, 3],
    [0.8, 0.29, 0.4, 0.4, -3],
    [0.35, 0.71, 0.42, 0.42, 4],
    [0.67, 0.73, 0.42, 0.42, -4],
  ],
  6: [
    [0.2, 0.28, 0.33, 0.4, -4],
    [0.5, 0.26, 0.33, 0.4, 3],
    [0.8, 0.29, 0.33, 0.4, -3],
    [0.21, 0.72, 0.33, 0.4, 3],
    [0.5, 0.74, 0.33, 0.4, -2],
    [0.79, 0.71, 0.33, 0.4, 4],
  ],
}

/** 超過 6 張（2026-12-13 以前上限是 12，舊資料可能有）：排成 3 或 4 欄，每格差不多滿 */
function gridSlots(n: number): Slot[] {
  const cols = n <= 9 ? 3 : 4
  const rows = Math.ceil(n / cols)
  const cw = 1 / cols
  const ch = 1 / rows
  return Array.from({ length: n }, (_, i): Slot => {
    const c = i % cols
    const r = Math.floor(i / cols)
    return [cw * (c + 0.5), ch * (r + 0.5), cw * 1.02, ch * 0.98, (i % 2 ? 3 : -3) * (r % 2 ? -1 : 1)]
  })
}

/** 由相片編號算一個 0–1 的數（同一張相每次一樣） */
function hash01(s: string, salt: number): number {
  let x = 2166136261 ^ salt
  for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 16777619)
  return ((x >>> 0) % 10007) / 10007
}

const aspect = (it: AlbumItem) => (it.w > 0 && it.h > 0 ? it.w / it.h : 4 / 3)

/** 相片最小可以多細（闊，邏輯單位） */
export const MIN_W = 0.2 * PAPER_W
/** 相片離紙邊最少留多少（邏輯單位） */
const EDGE = 3

/**
 * 相片轉了 rot 度時最大可以多闊：整張（連轉出來的角）都要放得進紙裏。
 * 紙有邊（overflow hidden），伸出紙外的部分本來就看不到——所以縮放時也不准大過這個（2026-12-13 Chris）。
 */
export function maxWidth(rot: number, ar: number): number {
  const c = Math.abs(Math.cos((rot * Math.PI) / 180))
  const s = Math.abs(Math.sin((rot * Math.PI) / 180))
  return Math.max(MIN_W, Math.min((PAPER_W - 2 * EDGE) / (c + s / ar), (PAPER_H - 2 * EDGE) / (s + c / ar)))
}

/** 角度化成 −180～180；接近水平（±2.5°）就是 0。兩指轉的時候即時用（像 IG 那樣「吸」到水平），放手時不會再跳 */
export function snapRot(rot: number): number {
  const r = ((((rot + 180) % 360) + 360) % 360) - 180
  return Math.abs(r) < 2.5 ? 0 : r
}

/** 最少要有多少（邏輯單位）留在紙上：整張拖到紙外就再也按不到了 */
const KEEP = 40

/**
 * 相片（闊 w、轉了 rot 度）的中心可以在哪個範圍：可以伸出紙外，但最少留 KEEP 在紙上。
 * 拖的時候左、右、上碰到就停（像碰到牆，放手不用彈回）；向下不擋（要拖得到下面的垃圾桶），放手時才收回來。
 */
export function placeBounds(w: number, rot: number, ar: number) {
  const h = w / ar
  const c = Math.abs(Math.cos((rot * Math.PI) / 180))
  const s = Math.abs(Math.sin((rot * Math.PI) / 180))
  const ex = (w * c + h * s) / 2
  const ey = (w * s + h * c) / 2
  const kx = Math.min(KEEP, ex)
  const ky = Math.min(KEEP, ey)
  return { minX: kx - ex, maxX: PAPER_W + ex - kx, minY: ky - ey, maxY: PAPER_H + ey - ky }
}

/**
 * 人手擺完放下。大小、角度在手勢裏已經限好（兩指放大最多到 maxWidth、接近水平即時擺正），這裏不再改；
 * 位置照放手的地方——可以有一部分伸出紙外、被紙邊裁掉，像 IG 限時動態那樣，不會彈回（2026-12-13 Chris）；
 * 只有向下拖出紙外、沒放到垃圾桶上時，才收回來留 KEEP 在紙上。
 */
export function tidyPlace(p: Place, ar: number): Place {
  const rot = ((((p.rot + 180) % 360) + 360) % 360) - 180
  const w = Math.min(1.5 * PAPER_W, Math.max(MIN_W / 2, p.w))
  const b = placeBounds(w, rot, ar)
  return { x: Math.min(b.maxX, Math.max(b.minX, p.x)), y: Math.min(b.maxY, Math.max(b.minY, p.y)), w, rot, z: p.z }
}

/** 相片按先後排好傳進來（舊的先擺，新的疊在上面）；回傳按疊放次序排好（下面的先） */
export function albumLayout(items: AlbumItem[]): Placed[] {
  if (items.some((it) => it.place)) return freeLayout(items)
  const slots = SLOTS[items.length] ?? gridSlots(items.length)
  return items.map((it, i) => {
    const [cx, cy, bw, bh, rot] = slots[i]
    const ar = aspect(it)
    // 放進格子裏，不變形；直相片橫相片都不超出
    let w = bw * PAPER_W
    let h = w / ar
    if (h > bh * PAPER_H) {
      h = bh * PAPER_H
      w = h * ar
    }
    const jx = (hash01(it.uid, 1) - 0.5) * 0.02 * PAPER_W
    const jy = (hash01(it.uid, 2) - 0.5) * 0.02 * PAPER_H
    const jr = (hash01(it.uid, 3) - 0.5) * 2
    return { uid: it.uid, x: cx * PAPER_W + jx, y: cy * PAPER_H + jy, w, h, rot: rot + jr, z: i }
  })
}

/** 有人手擺過：擺過的照放；新加的放在紙中間、疊在最上面，幾張就錯開一點 */
function freeLayout(items: AlbumItem[]): Placed[] {
  let top = Math.max(0, ...items.map((it) => it.place?.z ?? 0))
  let k = 0
  return items
    .map((it): Placed => {
      const ar = aspect(it)
      if (it.place) {
        const p = it.place
        return { uid: it.uid, x: p.x, y: p.y, w: p.w, h: p.w / ar, rot: p.rot, z: p.z }
      }
      let w = 0.46 * PAPER_W
      let h = w / ar
      if (h > 0.5 * PAPER_H) {
        h = 0.5 * PAPER_H
        w = h * ar
      }
      const off = k++ * 14
      return { uid: it.uid, x: PAPER_W / 2 + off, y: PAPER_H / 2 + off, w, h, rot: (hash01(it.uid, 3) - 0.5) * 8, z: ++top }
    })
    .sort((a, b) => a.z - b.z)
}
