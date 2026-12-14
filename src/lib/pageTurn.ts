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

/**
 * 紙連着書脊：右下角離書脊下端 (0,h) 不能超過紙寬，離書脊上端 (0,0) 不能超過對角線（紙不會被拉長、書脊不會跟着摺）。
 * 手指跑出這個範圍（例如一直向下拉到螢幕底）時，紙角停在範圍裏離手指最近的一點，所以照樣跟着手指的方向動。
 * （以前是先後兩次向圓心縮，手指在右下角外面時會跳到很遠的地方，整張紙突然摺一半；2026-12-13 改成真正的最近點）
 */
export function clampCorner(p: Pt, w: number, h: number): Pt {
  const diag = Math.hypot(w, h)
  const inA = (q: Pt) => Math.hypot(q.x, q.y - h) <= w + 0.01
  const inB = (q: Pt) => Math.hypot(q.x, q.y) <= diag + 0.01
  if (inA(p) && inB(p)) return p
  if (!inA(p)) {
    const d = Math.hypot(p.x, p.y - h)
    const q = { x: (p.x * w) / d, y: h + ((p.y - h) * w) / d }
    if (inB(q)) return q
  }
  if (!inB(p)) {
    const d = Math.hypot(p.x, p.y)
    const q = { x: (p.x * diag) / d, y: (p.y * diag) / d }
    if (inA(q)) return q
  }
  // 兩個圓只在 (w,h)（原位）和 (−w,h)（翻完）相交：取近的那個
  return Math.hypot(p.x - w, p.y - h) <= Math.hypot(p.x + w, p.y - h) ? { x: w, y: h } : { x: -w, y: h }
}

/**
 * 手指（換算成紙角的位置）→ 紙角真正去哪裏。
 * 向下拉：紙角離右下角越遠（已經向左拉開了），越可以跟着手指向下；剛起角時向下拉幾乎不動。
 * 原因：紙平摺時，紙角一低過紙底，摺線就斜穿整張紙——在角落向下拉幾個像素，
 * 摺線就會由「右邊一條窄邊」甩成「整張紙的對角線」，半張紙突然翻起。所以向下的量按向左拉開了多少慢慢放寬
 * （拉開 dx，最多向下 1.5·dx²/h），而且越拉越重（指數收攏，不會一下子撞停）。最後再按書脊收回範圍裏。
 */
export function followFinger(raw: Pt, w: number, h: number): Pt {
  let y = raw.y
  if (y > h) {
    const dx = Math.max(0, w - raw.x)
    const cap = (1.5 * dx * dx) / h
    y = cap < 0.5 ? h : h + cap * (1 - Math.exp(-(y - h) / cap))
  }
  return clampCorner({ x: raw.x, y }, w, h)
}

/** 右下角在 P 時，紙有幾成翻了起來（0–1，按面積） */
export function foldedShare(p: Pt, w: number, h: number): number {
  const f = turnFrame(p, w, h)
  if (!f) return 0
  let a = 0
  for (let i = 0; i < f.flap.length; i++) {
    const q = f.flap[i]
    const r = f.flap[(i + 1) % f.flap.length]
    a += q.x * r.y - r.x * q.y
  }
  return Math.abs(a) / 2 / (w * h)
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

/**
 * 左右反過來的一格（翻回去用：紀念冊那一頁的左下角摺起，向右翻開，露出下面章那一頁——跟向前翻一模一樣，只是鏡像）。
 * 計算照樣用「右下角」的模型，畫之前才把全部座標 x → w − x；鏡子的 matrix 也要跟着換（F·R·F）。
 */
export function mirrorFrame(f: TurnFrame, w: number): TurnFrame {
  const X = (q: Pt): Pt => ({ x: w - q.x, y: q.y })
  const [a, b, c, d, e, g] = f.matrix
  return {
    front: f.front.map(X),
    flap: f.flap.map(X),
    matrix: [a, -b, -c, d, w - a * w - e, b * w + g],
    m: X(f.m),
    n: { x: -f.n.x, y: f.n.y },
    lift: f.lift,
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
