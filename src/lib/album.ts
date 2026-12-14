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

/** 相片最小、最大可以多大（闊，邏輯單位）：太細按不到，大到幾倍紙闊也沒意思；中間隨便放（2026-12-14 Chris） */
export const MIN_W = 0.2 * PAPER_W
export const MAX_W = 3 * PAPER_W

/** 角度化成 −180～180；接近水平（±2.5°）就是 0。兩指轉的時候即時用（像 IG 那樣「吸」到水平），放手時不會再跳 */
export function snapRot(rot: number): number {
  const r = ((((rot + 180) % 360) + 360) % 360) - 180
  return Math.abs(r) < 2.5 ? 0 : r
}

/** 整張拖出了紙外時，放手挪回來露出多少（邏輯單位）：不然一點都看不到、再也按不到 */
const SLIVER = 16

/**
 * 人手擺完放下。不設限制（2026-12-14 Chris：「愛拉到哪兒拉到哪兒，拉出去了就顯示一半，像 IG」）：
 * 位置、大小照放手時的樣子，伸出紙外的部分由紙邊裁掉；角度只是化成 ±180（樣子一樣）。
 * 只有整張拖出了紙外（露出不到 SLIVER）才挪回來剛好露出 SLIVER。
 * 斜放的相，外框碰到紙不等於相片本身碰到紙（可能只剩一個小尖角）：紙上連 12 單位見方都沒有的話，
 * 再一點點挪向紙中間，挪到剛好有為止（2026-12-14：不然這張相再也按不到）。正常拖到紙邊不會觸發。
 * ph = 紙實際露出來多高（邏輯單位）：紙上下各有一條 1px 框線，紙底最後約 2 個單位被裁掉。
 * （中間試過「放大最多到剛好放得進紙」「碰到紙邊就停」「拖出紙外就縮到貼着紙邊」，都被 Chris 嫌限制多。）
 */
export function tidyPlace(p: Place, ar: number, ph = PAPER_H): Place {
  const rot = ((((p.rot + 180) % 360) + 360) % 360) - 180
  const w = Math.min(MAX_W, Math.max(MIN_W / 2, p.w)) // 手勢裏已經限在 MIN_W～MAX_W；這裏只防壞數據，不改正常的大小
  const h = w / ar
  const c = Math.abs(Math.cos((rot * Math.PI) / 180))
  const s = Math.abs(Math.sin((rot * Math.PI) / 180))
  const ex = (w * c + h * s) / 2
  const ey = (w * s + h * c) / 2
  const kx = Math.min(SLIVER, ex)
  const ky = Math.min(SLIVER, ey)
  let x = Math.min(PAPER_W + ex - kx, Math.max(kx - ex, p.x))
  let y = Math.min(ph + ey - ky, Math.max(ky - ey, p.y))
  // 只要求紙上剩一小塊按得到的（3 格見方 = 12 單位，比上面的 SLIVER 還細）：正常拖到紙邊、伸出紙外都不會被拉回來。
  // 2026-12-14 以前要 36 單位，只剩 20 多像素的相片放手會被拉回一截（Chris：「拖動後直接彈回去」）
  const k = 3 * CELL <= Math.min(w, h) ? 1 : 0
  for (let i = 0; i < 300; i++) {
    if (hasSquare(coverMask({ uid: '', x, y, w, h, rot, z: 0 }), k)) break
    const dx = PAPER_W / 2 - x
    const dy = ph / 2 - y
    const d = Math.hypot(dx, dy)
    if (d < 2) break
    x += (dx / d) * 2
    y += (dy / d) * 2
  }
  return { x, y, w, rot, z: p.z }
}

// ---------- 每一張相都一定按得到（2026-12-14 Chris：「下去的就上不來了」「不管在上在下都可以隨意挪動」） ----------
// 疊放次序本來是「最近擺過的在最上面」。但相片可以放大到比紙還大：放大的那張一放下就蓋住下面的相，
// 蓋得一點不剩的話，手指再也按不到它們。所以畫的時候再整理一次：
// 哪一張被上面的相蓋到連一隻手指位都不剩，就把它挪到蓋住它的那張上面（大的那張變成「底」）。
// 只有兩張都蓋滿整張紙這種情況做不到（一定有一張看不見）：那就照「最近擺過的在上面」，縮細上面那張就看到下面的。

/** 算「按不按得到」用的格子大小（邏輯單位） */
const CELL = 4
const GW = Math.ceil(PAPER_W / CELL)
const GH = Math.ceil(PAPER_H / CELL)
/** 紙的左下角是翻頁的紙角（64 像素見方 ≈ 68 個邏輯單位），按在那裏是翻頁，不算按得到相片 */
const CORNER = 68
/**
 * 疊放時，一張相上面壓着別的相，還要露出多大一塊才算按得到：(2k+1) 格見方。
 * 先要 9 格（36 單位，約 35 像素）；相片本身在紙上就細過這個（例如大半在紙外）就降到 5 格、3 格
 */
const GRAB_K = [4, 2, 1]

/** 這張相蓋住哪些格子（只算紙上、不算翻頁的紙角） */
function coverMask(p: Placed): Uint8Array {
  const m = new Uint8Array(GW * GH)
  const a = (p.rot * Math.PI) / 180
  const cos = Math.cos(a)
  const sin = Math.sin(a)
  const hw = p.w / 2
  const hh = p.h / 2
  const r = Math.hypot(hw, hh)
  const i0 = Math.max(0, Math.floor((p.x - r) / CELL))
  const i1 = Math.min(GW - 1, Math.ceil((p.x + r) / CELL))
  const j0 = Math.max(0, Math.floor((p.y - r) / CELL))
  const j1 = Math.min(GH - 1, Math.ceil((p.y + r) / CELL))
  for (let j = j0; j <= j1; j++) {
    const cy = (j + 0.5) * CELL
    for (let i = i0; i <= i1; i++) {
      const cx = (i + 0.5) * CELL
      if (cx < CORNER && cy > PAPER_H - CORNER) continue
      const dx = cx - p.x
      const dy = cy - p.y
      // 轉回相片自己的方向（CSS rotate 是順時針、y 向下）
      if (Math.abs(dx * cos + dy * sin) <= hw && Math.abs(-dx * sin + dy * cos) <= hh) m[j * GW + i] = 1
    }
  }
  return m
}

/** mask 裏有沒有一塊 (2k+1) 格見方全部是 1（= 放得下一隻手指） */
function hasSquare(mask: Uint8Array, k: number): boolean {
  const W = GW + 1
  const s = new Int32Array(W * (GH + 1))
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) s[(j + 1) * W + i + 1] = mask[j * GW + i] + s[j * W + i + 1] + s[(j + 1) * W + i] - s[j * W + i]
  const n = 2 * k + 1
  const full = n * n
  for (let j = 0; j + n <= GH; j++)
    for (let i = 0; i + n <= GW; i++) if (s[(j + n) * W + i + n] - s[j * W + i + n] - s[(j + n) * W + i] + s[j * W + i] === full) return true
  return false
}

/** 測試、除錯用：按某個次序疊起來，有哪幾張按不到（need = 每張要多大一塊手指位，-1 = 完全不在紙上，不理） */
function reach(list: Placed[]) {
  const cover = list.map(coverMask)
  const need = cover.map((m) => GRAB_K.find((k) => hasSquare(m, k)) ?? (hasSquare(m, 0) ? 0 : -1))
  const top = new Int8Array(GW * GH)
  const vis = new Uint8Array(GW * GH)
  /** 按這個次序（下面的先）疊起來，有幾張按不到；超過 limit 就不數下去 */
  const buried = (order: number[], limit = Infinity): number[] => {
    top.fill(-1)
    for (const i of order) {
      const m = cover[i]
      for (let c = 0; c < m.length; c++) if (m[c]) top[c] = i
    }
    const out: number[] = []
    for (let oi = order.length - 1; oi >= 0 && out.length <= limit; oi--) {
      const q = order[oi]
      if (need[q] < 0) continue
      for (let c = 0; c < vis.length; c++) vis[c] = top[c] === q ? 1 : 0
      if (!hasSquare(vis, need[q])) out.push(q)
    }
    return out
  }
  return buried
}

/** 照現在畫的次序（下面的先），哪幾張按不到（測試、除錯用） */
export function buriedUids(list: Placed[]): string[] {
  return reach(list)(list.map((_, i) => i)).map((i) => list[i].uid)
}

/**
 * 畫的次序：照 list（下面的先，= 最近擺過的在上面），但不讓任何一張被蓋到按不到（見上面）。
 * 由下而上一層層定：最下面那層，揀一張「其他相全部疊在它上面也還有一隻手指位」的；
 * 能揀的有幾張，就揀原來次序裏最低的那張（盡量不改原來的次序）；拿走它，再定上一層。
 * 只要有一種疊法令每張都按得到，這樣一定找得到：
 * 放在最下面的那張不會擋到任何一張；而且少了一張在上面，其他相只會露得更多。
 * 原來的次序本身已經每張都按得到的話，揀出來的就是原來的次序（甚麼都不改）。
 * 怎樣疊都有相看不見時（例如兩張都大到蓋滿整張紙；真的相片疊起來也一樣）：
 * 收起最少的幾張放在最底（看不見），其他照上面的方法排；收起哪幾張一樣多的話，收起原來次序裏最低的——
 * 所以「長按最上面那張 = 放到最下面」可以把兩張這樣的相對調、再對調回去。
 */
export function reachableOrder(list: Placed[]): Placed[] {
  const n = list.length
  if (n < 2) return list
  const cover = list.map(coverMask)
  // 每張相自己（上面沒有別的相時）要多大一塊手指位；-1 = 完全不在紙上，不理
  const need = cover.map((m) => GRAB_K.find((k) => hasSquare(m, k)) ?? (hasSquare(m, 0) ? 0 : -1))
  const cells = GW * GH
  const count = new Uint8Array(cells)
  const vis = new Uint8Array(cells)
  /** 這幾張（按原來次序）有沒有一種疊法每張都按得到；有就回傳那個次序 */
  const arrange = (set: number[]): number[] | null => {
    const left = set.slice()
    const order: number[] = []
    while (left.length) {
      count.fill(0)
      for (const i of left) {
        const m = cover[i]
        for (let c = 0; c < cells; c++) count[c] += m[c]
      }
      // 其他未定的相全部疊在它上面，它還按不按得到：只有它自己蓋住的格子才看得見
      const pick = left.find((q) => {
        if (need[q] < 0) return true
        const m = cover[q]
        for (let c = 0; c < cells; c++) vis[c] = m[c] && count[c] === 1 ? 1 : 0
        return hasSquare(vis, need[q])
      })
      if (pick === undefined) return null
      order.push(pick)
      left.splice(left.indexOf(pick), 1)
    }
    return order
  }
  const all = list.map((_, i) => i)
  const done = (order: number[]) => order.map((i) => list[i])
  const best = arrange(all)
  if (best) return done(best)
  // 收起 h 張（由少到多試；同樣張數先試原來次序裏低的）
  const pickH = (h: number, from: number, chosen: number[]): number[] | null => {
    if (chosen.length === h) {
      const rest = arrange(all.filter((i) => !chosen.includes(i)))
      return rest ? [...chosen, ...rest] : null
    }
    for (let i = from; i <= n - (h - chosen.length); i++) {
      const r = pickH(h, i + 1, [...chosen, i])
      if (r) return r
    }
    return null
  }
  for (let h = 1; h < n; h++) {
    const r = pickH(h, 0, [])
    if (r) return done(r)
  }
  return list
}

/** 相片按先後排好傳進來（舊的先擺，新的疊在上面）；回傳按疊放次序排好（下面的先） */
export function albumLayout(items: AlbumItem[]): Placed[] {
  if (items.some((it) => it.place)) return reachableOrder(freeLayout(items))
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
        // 舊版存下的位置可能只剩一個小尖角在紙上：畫的時候照樣挪到按得到（本來就按得到的一點不變）
        const p = tidyPlace(it.place, ar)
        return { uid: it.uid, x: p.x, y: p.y, w: p.w, h: p.w / ar, rot: p.rot, z: it.place.z }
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
