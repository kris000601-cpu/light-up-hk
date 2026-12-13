// 翻頁的幾何（印章冊：章那一頁翻過去，下面是紀念冊那一頁；2026-12-13 Chris 要「真實翻書」，取代原來的整張轉身）。
//
// 書脊在左邊。右下角 C 被拉到 P：紙沿 C 和 P 的垂直平分線（摺線）摺過去——
//   · 摺線靠書脊那邊的正面還平放着（front）
//   · 另一邊（flap）翻起來，以摺線做鏡子反射過去，露出紙的背面
//   · 原來 flap 蓋着的地方露出下面那一頁
// 全部是頁面上的像素座標（左上角是 0,0），畫面用 CSS clip-path + matrix + 漸變做，不用 WebGL：
// 正面、背面都是真的網頁元素（章的字體、相片照樣清楚），每一格只改幾個 style。
// 紙的「卷」用漸變模擬：摺痕最暗、旁邊一道柔光、越遠越暗；下面那頁沿摺線有一道影子。

export interface Pt {
  x: number
  y: number
}

export interface TurnFrame {
  /** 還平放着的正面（多邊形，頁面座標） */
  front: Pt[]
  /** 翻起來那一塊，在紙本身的座標（用來裁背面；畫的時候再按 matrix 反射過去） */
  flap: Pt[]
  /** 背面的鏡像：CSS matrix(a, b, c, d, e, f) */
  matrix: [number, number, number, number, number, number]
  /** 摺線上一點 */
  m: Pt
  /** 摺線的法向，指向翻起那一邊（原來右下角那邊） */
  n: Pt
  /** 翻起的程度 0–1：剛起角和快翻完時接近 0（影子淡），翻到一半最大 */
  lift: number
}

/** 紙連着書脊：右下角離書脊下端不能超過紙寬，離書脊上端不能超過對角線（紙不會被拉長） */
export function clampCorner(p: Pt, w: number, h: number): Pt {
  let q = { ...p }
  let d = Math.hypot(q.x, q.y - h)
  if (d > w) q = { x: (q.x * w) / d, y: h + ((q.y - h) * w) / d }
  const diag = Math.hypot(w, h)
  d = Math.hypot(q.x, q.y)
  if (d > diag) q = { x: (q.x * diag) / d, y: (q.y * diag) / d }
  return q
}

/** 多邊形只留 f ≥ 0 那一邊 */
function clip(poly: Pt[], f: (q: Pt) => number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]
    const b = poly[(i + 1) % poly.length]
    const fa = f(a)
    const fb = f(b)
    if (fa >= 0) out.push(a)
    if (fa >= 0 !== fb >= 0) {
      const t = fa / (fa - fb)
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
    }
  }
  return out
}

/** 右下角在 P 時這一頁的樣子；P 就在右下角（沒有翻）回傳 null */
export function turnFrame(p: Pt, w: number, h: number): TurnFrame | null {
  const dx = w - p.x
  const dy = h - p.y
  const len = Math.hypot(dx, dy)
  if (len < 0.5) return null
  const n = { x: dx / len, y: dy / len }
  const m = { x: (w + p.x) / 2, y: (h + p.y) / 2 }
  const s = (q: Pt) => (q.x - m.x) * n.x + (q.y - m.y) * n.y
  const rect = [
    { x: 0, y: 0 },
    { x: w, y: 0 },
    { x: w, y: h },
    { x: 0, y: h },
  ]
  const k = 2 * (m.x * n.x + m.y * n.y)
  const toEnd = Math.hypot(p.x + w, p.y - h)
  return {
    front: clip(rect, (q) => -s(q)),
    flap: clip(rect, s),
    matrix: [1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.y, 1 - 2 * n.y * n.y, k * n.x, k * n.y],
    m,
    n,
    lift: Math.max(0, Math.min(1, len / (0.35 * w), toEnd / (0.35 * w))),
  }
}

export const polygon = (pts: Pt[]) => (pts.length < 3 ? 'polygon(0 0, 0 0, 0 0)' : `polygon(${pts.map((q) => `${q.x.toFixed(2)}px ${q.y.toFixed(2)}px`).join(', ')})`)

/**
 * 一個 w × h 元素上、沿方向 u 的線性漸變；stops 的距離是由 origin 起沿 u 量的像素。
 * （CSS 的角度：0deg 向上、順時針；漸變線穿過元素中心，長度 = w|sinθ| + h|cosθ|）
 */
export function along(u: Pt, origin: Pt, w: number, h: number, stops: [number, string][]): string {
  const deg = (Math.atan2(u.x, -u.y) * 180) / Math.PI
  const len = w * Math.abs(u.x) + h * Math.abs(u.y)
  const base = (origin.x - w / 2) * u.x + (origin.y - h / 2) * u.y + len / 2
  return `linear-gradient(${deg.toFixed(2)}deg, ${stops.map(([d, c]) => `${c} ${(base + d).toFixed(1)}px`).join(', ')})`
}

/** 自動翻頁的路線：由 a 到 b，中途向上拱一點（手翻書時紙角會先提起來） */
export function arcPoint(a: Pt, b: Pt, t: number, h: number): Pt {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - Math.sin(Math.PI * t) * 0.2 * h }
}

/** 先慢、中間快、最後輕輕落下 */
export const easeTurn = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
