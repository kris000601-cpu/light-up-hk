// 把 Gemini 畫的景點圖案（design/gemini/out/sNNN.jpg，白底墨藍線）描成章面用的線條路徑。
//
// 章面的圖案是「粗細一樣的線」（100 × 100 的格子，章上縮到 66 像素，見 StampArt.tsx），
// 凸紋、濕墨、乾墨都用同一條路徑，所以這裏要的是線的「中線」，不是外輪廓：
//   1. 轉黑白（深色 = 線）、去掉小污點，量出這張圖的線有多粗
//   2. 削薄成一像素寬（Zhang-Suen 細化），拆成「交叉點 + 交叉點之間的線」
//   3. 剪掉毛刺；在交叉點把方向一致的兩段接回一條長線，丟開交叉點旁邊被拉歪的幾點
//   4. 找出尖角，尖角之間抹平、用直線或貝茲曲線去貼；差一點點就水平 / 垂直的拉正
//   5. 縮放到 100 × 100 的格子（保持比例、居中、底部貼齊）
// 2026-12-28 重寫：以前是一折一折的折線，而且圈形的線會整截不見（姻緣石頂、小艇船身）。
//
// 用法：node tools/trace-picto.mjs            → 全部重描，寫 src/lib/pictos-traced.ts
//       node tools/trace-picto.mjs s074 s078  → 只重描這幾個，其他照舊
//       加 --sheet 出一張總覽 design/gemini/traced-sheet.png（約章上兩倍大）
//       加 --board 出一張對比圖 design/gemini/traced-board.png（原圖 / 描出來的線，只放這次描的）
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import sharp from 'sharp'

const self = fileURLToPath(import.meta.url)
const root = path.resolve(path.dirname(self), '..')
const S = 800 // 處理用的解像度
const THRESH = 150 // 灰度低於這個算線
const BOX = { x0: 3, x1: 97, y0: 3, y1: 98 } // 圖案在 100 × 100 格子裏的範圍
const N8 = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]

async function load(file) {
  const { data } = await sharp(file).flatten({ background: '#fff' }).greyscale().resize(S, S, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true })
  const img = new Uint8Array(S * S)
  for (let y = 2; y < S - 2; y++) for (let x = 2; x < S - 2; x++) img[y * S + x] = data[y * S + x] < THRESH ? 1 : 0
  return img
}

/** 8 連通的一塊塊 */
function blobs(img) {
  const seen = new Uint8Array(S * S), out = []
  for (let i = 0; i < S * S; i++) {
    if (!img[i] || seen[i]) continue
    const c = [i]
    seen[i] = 1
    for (let k = 0; k < c.length; k++)
      for (const [dx, dy] of N8) {
        const q = c[k] + dy * S + dx
        if (img[q] && !seen[q]) {
          seen[q] = 1
          c.push(q)
        }
      }
    out.push(c)
  }
  return out
}

/** 每個線上的像素到線外最近的距離（約等於那一處線粗的一半） */
function distance(img) {
  const d = new Float32Array(S * S)
  for (let i = 0; i < S * S; i++) d[i] = img[i] ? 1e6 : 0
  const R = Math.SQRT2
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x
    if (d[i]) d[i] = Math.min(d[i], d[i - 1] + 1, d[i - S] + 1, d[i - S - 1] + R, d[i - S + 1] + R)
  }
  for (let y = S - 2; y > 0; y--) for (let x = S - 2; x > 0; x--) {
    const i = y * S + x
    if (d[i]) d[i] = Math.min(d[i], d[i + 1] + 1, d[i + S] + 1, d[i + S + 1] + R, d[i + S - 1] + R)
  }
  return d
}

/** 八個鄰居（順時針，由正上方起） */
const ring = (img, i) => [img[i - S], img[i - S + 1], img[i + 1], img[i + S + 1], img[i + S], img[i + S - 1], img[i - 1], img[i - S - 1]]
const turns = (p) => p.reduce((a, v, k) => a + (!v && p[(k + 1) % 8] ? 1 : 0), 0)

/** Zhang-Suen 細化，再削掉樓梯角，剩下真正一像素寬的線 */
function thin(img) {
  let live = []
  for (let i = 0; i < S * S; i++) if (img[i]) live.push(i)
  for (let changed = true; changed; ) {
    changed = false
    for (const step of [0, 1]) {
      const del = live.filter((i) => {
        const p = ring(img, i), b = p.reduce((a, v) => a + v, 0)
        if (b < 2 || b > 6 || turns(p) !== 1) return false
        return step === 0 ? !(p[0] * p[2] * p[4]) && !(p[2] * p[4] * p[6]) : !(p[0] * p[2] * p[6]) && !(p[0] * p[4] * p[6])
      })
      for (const i of del) img[i] = 0
      if (del.length) {
        changed = true
        live = live.filter((i) => img[i])
      }
    }
  }
  // 樓梯角：上下左右有兩個相鄰的鄰居，拿走自己仍然連着
  for (const i of live) {
    const p = ring(img, i)
    for (const k of [0, 2, 4, 6]) {
      const a = k, b = (k + 2) % 8, opp = (k + 5) % 8
      if (p[a] && p[b] && !p[opp] && !p[(k + 4) % 8] && !p[(k + 6) % 8]) {
        img[i] = 0
        break
      }
    }
  }
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1])
const lengthOf = (pts) => pts.reduce((a, p, i) => (i ? a + dist(p, pts[i - 1]) : 0), 0)

/** 拆成節點（線頭、交叉點）和節點之間的線 */
function graph(img) {
  const kind = new Uint8Array(S * S) // 1 線 2 交叉點
  for (let i = 0; i < S * S; i++) if (img[i]) kind[i] = turns(ring(img, i)) >= 3 || ring(img, i).reduce((a, v) => a + v, 0) >= 4 ? 2 : 1
  const nodeOf = new Int32Array(S * S).fill(-1)
  const nodes = []
  const xy = (i) => [i % S, (i / S) | 0]
  for (const c of blobs(kind.map((k) => (k === 2 ? 1 : 0)))) {
    const m = c.map(xy).reduce((a, p) => [a[0] + p[0] / c.length, a[1] + p[1] / c.length], [0, 0])
    for (const i of c) nodeOf[i] = nodes.length
    nodes.push({ p: m, px: c })
  }
  const used = new Uint8Array(S * S)
  const edges = []
  const near = (i) => N8.map(([dx, dy]) => i + dy * S + dx).filter((q) => img[q]).sort((a, b) => (Math.abs(a - i) === 1 || Math.abs(a - i) === S ? 0 : 1) - (Math.abs(b - i) === 1 || Math.abs(b - i) === S ? 0 : 1))
  const walk = (start, from) => {
    const pts = []
    let i = start, end = -1
    for (;;) {
      used[i] = 1
      pts.push(xy(i))
      const ns = near(i)
      const hit = ns.find((q) => nodeOf[q] >= 0 && (nodeOf[q] !== from || pts.length > 3))
      if (hit !== undefined) {
        end = nodeOf[hit]
        break
      }
      const next = ns.find((q) => nodeOf[q] < 0 && !used[q])
      if (next === undefined) break
      i = next
    }
    return { pts, end }
  }
  nodes.slice().forEach((n, id) => {
    for (const j of n.px)
      for (const q of near(j)) {
        if (nodeOf[q] >= 0 || used[q]) continue
        const { pts, end } = walk(q, id)
        edges.push({ a: id, b: end, pts: [n.p, ...pts, ...(end >= 0 ? [nodes[end].p] : [])] })
      }
  })
  for (let i = 0; i < S * S; i++) {
    if (kind[i] !== 1 || used[i] || turns(ring(img, i)) !== 1) continue
    edges.push({ a: -1, b: -1, pts: walk(i, -1).pts })
  }
  for (let i = 0; i < S * S; i++) {
    if (kind[i] !== 1 || used[i]) continue
    const { pts } = walk(i, -1)
    if (pts.length > 2 && dist(pts[0], pts.at(-1)) < 3) pts.push(pts[0])
    edges.push({ a: -1, b: -1, pts, dot: pts.length < 3 })
  }
  return { nodes, edges }
}

/** 剪毛刺、併合靠得太近的交叉點、把方向一致的兩段接成一條 */
function strokesOf({ nodes, edges }, lw) {
  // 毛刺：由交叉點伸出來、很短、另一頭沒有東西
  edges = edges.filter((e) => !((e.a >= 0) !== (e.b >= 0) && lengthOf(e.pts) < lw * 1.1))
  // 兩個交叉點很近（十字被拆成兩個丁字）：併成一個
  const to = nodes.map((_, i) => i)
  const find = (i) => (to[i] === i ? i : (to[i] = find(to[i])))
  for (const e of edges) if (e.a >= 0 && e.b >= 0 && e.a !== e.b && lengthOf(e.pts) < lw * 0.9) {
    const a = find(e.a), b = find(e.b)
    if (a === b) continue
    to[b] = a
    nodes[a].p = [(nodes[a].p[0] + nodes[b].p[0]) / 2, (nodes[a].p[1] + nodes[b].p[1]) / 2]
    e.gone = true
  }
  edges = edges.filter((e) => !e.gone && !(e.a >= 0 && e.b >= 0 && find(e.a) === find(e.b) && lengthOf(e.pts) < lw * 1.5))
  // 每段兩頭裁走交叉點旁邊被拉歪的部分
  const cut = (pts, headNode, tailNode) => {
    let p = pts.slice()
    const trim = Math.min(lw * 0.75, lengthOf(p) * 0.35)
    const head = (q) => {
      let k = 0
      while (k < q.length - 2 && dist(q[k], q[0]) < trim) k++
      return q.slice(k)
    }
    if (headNode) p = head(p)
    if (tailNode) p = head(p.reverse()).reverse()
    return p
  }
  const parts = edges.map((e) => ({ a: e.a < 0 ? -1 : find(e.a), b: e.b < 0 ? -1 : find(e.b), pts: cut(e.pts, e.a >= 0, e.b >= 0), dot: e.dot }))
  // 每個交叉點：方向最一致的兩段先配對
  const ends = new Map()
  parts.forEach((s, i) => {
    for (const side of ['a', 'b']) if (s[side] >= 0) {
      const p = side === 'a' ? s.pts : s.pts.slice().reverse()
      let k = 0
      while (k < p.length - 1 && dist(p[k], p[0]) < lw * 1.6) k++
      const d = dist(p[k], p[0]) || 1
      const v = [(p[k][0] - p[0][0]) / d, (p[k][1] - p[0][1]) / d]
      if (!ends.has(s[side])) ends.set(s[side], [])
      ends.get(s[side]).push({ i, side, v, p0: p[0] })
    }
  })
  const link = new Map() // 「段:頭」→ 接到哪一段的哪一頭
  const key = (e) => `${e.i}:${e.side}`
  const tips = new Map() // 沒有配對的頭 → 停在哪一點
  for (const [n, list] of ends) {
    const pairs = []
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j]
      // 兩段各自朝外的方向正好相反 = 一條直線；再看中間那一截是不是順着走
      const c = dist(a.p0, b.p0) || 1, m = [(b.p0[0] - a.p0[0]) / c, (b.p0[1] - a.p0[1]) / c]
      const score = Math.min(-(a.v[0] * m[0] + a.v[1] * m[1]), b.v[0] * m[0] + b.v[1] * m[1], -(a.v[0] * b.v[0] + a.v[1] * b.v[1]))
      pairs.push({ a, b, score })
    }
    pairs.sort((x, y) => y.score - x.score)
    const done = new Set()
    let through = null
    for (const { a, b, score } of pairs) {
      if (done.has(a) || done.has(b) || score < (list.length === 2 ? -2 : 0.8)) continue
      done.add(a).add(b)
      link.set(key(a), b)
      link.set(key(b), a)
      if (list.length === 2 && score < 0.8) link.set(`corner:${key(a)}`, nodes[n].p), link.set(`corner:${key(b)}`, nodes[n].p)
      through ??= [a.p0, b.p0]
    }
    for (const e of list) if (!done.has(e)) {
      let tip = nodes[n].p
      if (through) {
        // 丁字：停在穿過去那條線上（沿自己的方向延長到它）
        const [p, q] = through, dx = q[0] - p[0], dy = q[1] - p[1], det = e.v[0] * dy - e.v[1] * dx
        if (Math.abs(det) > 1e-6 * Math.hypot(dx, dy)) {
          const t = ((p[0] - e.p0[0]) * dy - (p[1] - e.p0[1]) * dx) / det
          if (Math.abs(t) < lw * 2.2) tip = [e.p0[0] + e.v[0] * t, e.p0[1] + e.v[1] * t]
        }
      }
      tips.set(key(e), tip)
    }
  }
  // 沿配對接起來
  const used = new Set(), out = []
  const run = (i, side) => {
    // 由第 i 段的 side 那一頭開始走到底
    const pts = []
    let cur = i, from = side
    const t0 = tips.get(`${i}:${side}`)
    if (t0) pts.push(t0)
    for (;;) {
      used.add(cur)
      const s = parts[cur]
      pts.push(...(from === 'a' ? s.pts : s.pts.slice().reverse()))
      const far = from === 'a' ? 'b' : 'a', k = `${cur}:${far}`
      const next = link.get(k)
      if (!next) {
        const t = tips.get(k)
        if (t) pts.push(t)
        return { pts, closed: false }
      }
      if (link.has(`corner:${k}`)) pts.push(link.get(`corner:${k}`))
      if (used.has(next.i)) return { pts: [...pts, pts[0]], closed: true }
      cur = next.i
      from = next.side
    }
  }
  parts.forEach((s, i) => {
    if (used.has(i)) return
    if (!link.has(`${i}:a`)) out.push({ ...run(i, 'a'), dot: s.dot })
    else if (!link.has(`${i}:b`)) out.push(run(i, 'b'))
  })
  parts.forEach((_, i) => {
    if (!used.has(i)) out.push(run(i, 'a'))
  })
  return out
}

/** 每隔約 1 像素取一點（接縫處的空檔也補滿） */
function resample(pts) {
  const out = [pts[0]]
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i], pts[i - 1]), n = Math.max(1, Math.round(d))
    for (let k = 1; k <= n; k++) out.push([pts[i - 1][0] + ((pts[i][0] - pts[i - 1][0]) * k) / n, pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * k) / n])
  }
  return out
}

/** 尖角在哪（前後各看一個線粗那麼遠，轉彎大過約 38 度，而且是附近最尖的） */
function corners(pts, k, closed) {
  const n = pts.length, ang = new Float32Array(n)
  const at = (i) => (closed ? pts[(((i % (n - 1)) + n - 1) % (n - 1))] : pts[Math.max(0, Math.min(n - 1, i))])
  for (let i = 0; i < n; i++) {
    if (!closed && (i < k * 0.6 || i > n - 1 - k * 0.6)) continue
    const a = at(i - k), b = pts[i], c = at(i + k)
    let t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])
    t = Math.abs(((t + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
    ang[i] = t
  }
  const out = []
  for (let i = 0; i < n; i++) {
    if (ang[i] < 0.66) continue
    let top = true
    for (let j = Math.max(0, i - k); j <= Math.min(n - 1, i + k) && top; j++) if (ang[j] > ang[i] || (ang[j] === ang[i] && j < i)) top = false
    // 圓弧每一點都轉一點：真的尖角，兩邊各自比較直
    if (top) {
      const half = Math.max(3, Math.round(k * 0.45))
      const a = at(i - half), b = pts[i], c = at(i + half)
      let t = Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0])
      t = Math.abs(((t + 3 * Math.PI) % (2 * Math.PI)) - Math.PI)
      if (t > ang[i] * 0.62) out.push(i)
    }
  }
  return out
}

/** 抹平（兩頭不動） */
function smooth(pts, sigma) {
  if (pts.length < 5) return pts
  const r = Math.ceil(sigma * 2.5), w = Array.from({ length: r + 1 }, (_, k) => Math.exp((-k * k) / (2 * sigma * sigma)))
  return pts.map((p, i) => {
    const m = Math.min(r, i, pts.length - 1 - i)
    let x = p[0], y = p[1], s = 1
    for (let k = 1; k <= m; k++) {
      x += w[k] * (pts[i - k][0] + pts[i + k][0])
      y += w[k] * (pts[i - k][1] + pts[i + k][1])
      s += 2 * w[k]
    }
    return [x / s, y / s]
  })
}

/** Schneider 的做法：用幾段貝茲曲線去貼一串點 */
function fit(pts, tol, t1, t2, depth = 0) {
  const n = pts.length, a = pts[0], b = pts[n - 1], L = dist(a, b)
  const third = L / 3
  if (n <= 3) return [[a, [a[0] + t1[0] * third, a[1] + t1[1] * third], [b[0] + t2[0] * third, b[1] + t2[1] * third], b]]
  let u = [0]
  for (let i = 1; i < n; i++) u.push(u[i - 1] + dist(pts[i], pts[i - 1]))
  u = u.map((v) => v / u[n - 1])
  let bez, worst, wi
  for (let round = 0; round < 5; round++) {
    let c00 = 0, c01 = 0, c11 = 0, x0 = 0, x1 = 0
    for (let i = 0; i < n; i++) {
      const t = u[i], s = 1 - t, b0 = s * s * s, b1 = 3 * t * s * s, b2 = 3 * t * t * s, b3 = t * t * t
      const A = [t1[0] * b1, t1[1] * b1], B = [t2[0] * b2, t2[1] * b2]
      c00 += A[0] * A[0] + A[1] * A[1]
      c01 += A[0] * B[0] + A[1] * B[1]
      c11 += B[0] * B[0] + B[1] * B[1]
      const r = [pts[i][0] - a[0] * (b0 + b1) - b[0] * (b2 + b3), pts[i][1] - a[1] * (b0 + b1) - b[1] * (b2 + b3)]
      x0 += A[0] * r[0] + A[1] * r[1]
      x1 += B[0] * r[0] + B[1] * r[1]
    }
    const det = c00 * c11 - c01 * c01
    let l1 = det ? (x0 * c11 - x1 * c01) / det : 0, l2 = det ? (c00 * x1 - c01 * x0) / det : 0
    if (!(l1 > L * 0.02) || !(l2 > L * 0.02) || l1 > L * 3 || l2 > L * 3) l1 = l2 = third
    bez = [a, [a[0] + t1[0] * l1, a[1] + t1[1] * l1], [b[0] + t2[0] * l2, b[1] + t2[1] * l2], b]
    worst = 0
    wi = n >> 1
    const nu = u.slice()
    for (let i = 1; i < n - 1; i++) {
      const t = u[i], s = 1 - t
      const q = [0, 1].map((k) => s * s * s * bez[0][k] + 3 * s * s * t * bez[1][k] + 3 * s * t * t * bez[2][k] + t * t * t * bez[3][k])
      const d1 = [0, 1].map((k) => 3 * (s * s * (bez[1][k] - bez[0][k]) + 2 * s * t * (bez[2][k] - bez[1][k]) + t * t * (bez[3][k] - bez[2][k])))
      const d2 = [0, 1].map((k) => 6 * (s * (bez[2][k] - 2 * bez[1][k] + bez[0][k]) + t * (bez[3][k] - 2 * bez[2][k] + bez[1][k])))
      const e = [q[0] - pts[i][0], q[1] - pts[i][1]], d = Math.hypot(e[0], e[1])
      if (d > worst) {
        worst = d
        wi = i
      }
      const den = d1[0] * d1[0] + d1[1] * d1[1] + e[0] * d2[0] + e[1] * d2[1]
      if (den) nu[i] = Math.max(0, Math.min(1, t - (e[0] * d1[0] + e[1] * d1[1]) / den))
    }
    if (worst <= tol) return [bez]
    if (worst > tol * 6) break
    u = nu
  }
  if (depth > 7) return [bez]
  const r = Math.min(8, wi, n - 1 - wi) || 1
  const p = pts[wi - r], q = pts[wi + r], d = dist(p, q) || 1, m = [(p[0] - q[0]) / d, (p[1] - q[1]) / d]
  return [...fit(pts.slice(0, wi + 1), tol, t1, m, depth + 1), ...fit(pts.slice(wi), tol, [-m[0], -m[1]], t2, depth + 1)]
}

const tangent = (pts, k) => {
  const j = Math.min(k, pts.length - 1), d = dist(pts[j], pts[0]) || 1
  return [(pts[j][0] - pts[0][0]) / d, (pts[j][1] - pts[0][1]) / d]
}

/** 一條線 → [{line:[a,b]} | {curve:[p0,p1,p2,p3]}, …] */
function vector({ pts, closed }, lw) {
  let p = resample(pts)
  const k = Math.max(5, Math.round(lw * 0.95))
  let cs = corners(p, k, closed)
  if (closed && cs.length) {
    // 由第一個尖角開始，圈就變成首尾都在尖角的線
    p = [...p.slice(cs[0], -1), ...p.slice(0, cs[0] + 1)]
    cs = corners(p, k, false)
  }
  const cuts = [0, ...cs.filter((c) => c > 2 && c < p.length - 3), p.length - 1]
  const segs = []
  for (let i = 1; i < cuts.length; i++) {
    const part = p.slice(cuts[i - 1], cuts[i] + 1)
    const a = part[0], b = part.at(-1), L = dist(a, b)
    const off = part.reduce((m, q) => Math.max(m, L < 1 ? dist(q, a) : Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / L), 0)
    if (L > 1 && off < Math.max(1.6, lw * 0.13) && lengthOf(part) < L * 1.15) {
      segs.push({ line: [a, b] })
      continue
    }
    const loop = closed && cuts.length === 2
    const sm = smooth(loop ? [...part.slice(-40, -1), ...part, ...part.slice(1, 40)] : part, lw * 0.4)
    const q = loop ? sm.slice(Math.min(39, part.length - 1), sm.length - Math.min(39, part.length - 1)) : sm
    const tk = Math.max(4, Math.round(lw * 0.5))
    let t1 = tangent(q, tk), t2 = tangent(q.slice().reverse(), tk)
    if (loop) {
      const m = [t1[0] - t2[0], t1[1] - t2[1]], d = Math.hypot(...m) || 1
      t1 = [m[0] / d, m[1] / d]
      t2 = [-t1[0], -t1[1]]
    }
    for (const c of fit(q, Math.max(1.1, lw * 0.07), t1, t2)) segs.push({ curve: c })
  }
  // 很短的小直線（尖角附近的碎段）併走
  return segs
}

/** 差一點點就水平 / 垂直的直線拉正 */
function level(segs, k) {
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i].line
    if (!s) continue
    const dx = s[1][0] - s[0][0], dy = s[1][1] - s[0][1]
    const axis = Math.abs(dy) < Math.abs(dx) * 0.045 && Math.abs(dy) * k < 0.9 ? 1 : Math.abs(dx) < Math.abs(dy) * 0.045 && Math.abs(dx) * k < 0.9 ? 0 : -1
    if (axis < 0) continue
    const m = (s[0][axis] + s[1][axis]) / 2
    for (const e of [0, 1]) {
      const p = s[e].slice()
      p[axis] = m
      const nb = segs[i + (e ? 1 : -1)]
      if (nb) {
        const arr = nb.line ?? nb.curve
        arr[e ? 0 : arr.length - 1] = p
      }
      s[e] = p
    }
  }
  return segs
}

/** 一張圖 → 章面用的路徑（100 × 100 格子） */
export async function tracePicto(file) {
  const img = await load(file)
  for (const c of blobs(img)) if (c.length < 170) for (const i of c) img[i] = 0
  let minX = S, minY = S, maxX = 0, maxY = 0
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (img[y * S + x]) {
    minX = Math.min(minX, x)
    maxX = Math.max(maxX, x)
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }
  const full = distance(img)
  thin(img)
  const widths = []
  for (let i = 0; i < S * S; i++) if (img[i]) widths.push(full[i])
  widths.sort((a, b) => a - b)
  const half = widths[widths.length >> 1], lw = half * 2
  // 實心的小圓點（寶珠、門釘）：細化後只剩一點，補回一個小圈
  const balls = []
  for (let y = 4; y < S - 4; y++) for (let x = 4; x < S - 4; x++) {
    const i = y * S + x
    if (!img[i] || full[i] < half * 1.7) continue
    if (!N8.every(([dx, dy]) => full[i + dy * S + dx] <= full[i]) || balls.some((b) => dist(b.p, [x, y]) < lw * 2)) continue
    // 附近的線也一樣粗的話，只是這條線粗，不是圓點
    const R = Math.round(full[i] * 3.5), around = []
    for (let v = Math.max(0, y - R); v <= Math.min(S - 1, y + R); v++) for (let u = Math.max(0, x - R); u <= Math.min(S - 1, x + R); u++)
      if (img[v * S + u] && dist([u, v], [x, y]) > full[i] * 1.3) around.push(full[v * S + u])
    around.sort((p, q) => p - q)
    if (around.length && around[around.length >> 1] > full[i] / 1.9) continue
    balls.push({ p: [x, y], r: full[i] - half * 0.9 })
  }
  const w = maxX - minX, h = maxY - minY
  const k = Math.min((BOX.x1 - BOX.x0) / w, (BOX.y1 - BOX.y0) / h)
  const ox = (BOX.x0 + BOX.x1) / 2 - ((minX + maxX) / 2) * k, oy = BOX.y1 - maxY * k
  const f = (v) => String(Math.round(v * 10) / 10)
  const P = (p) => `${f(p[0] * k + ox)} ${f(p[1] * k + oy)}`
  let segments = 0, d = ''
  for (const st of strokesOf(graph(img), lw)) {
    if (st.pts.length < 2 || lengthOf(st.pts) < lw * (st.closed ? 1.5 : 0.8)) continue
    const segs = level(vector(st, lw), k)
    if (!segs.length) continue
    d += 'M' + P((segs[0].line ?? segs[0].curve)[0])
    for (const s of segs) d += s.line ? 'L' + P(s.line[1]) : `C${P(s.curve[1])} ${P(s.curve[2])} ${P(s.curve[3])}`
    segments += segs.length
  }
  for (const b of balls) {
    const r = f(b.r * k), D = f(b.r * k * 2)
    d += `M${f((b.p[0] - b.r) * k + ox)} ${f(b.p[1] * k + oy)}a${r} ${r} 0 1 0 ${D} 0a${r} ${r} 0 1 0 -${D} 0`
  }
  return { d, segments, lw: lw * k }
}

// ---------- 背景線程：一人描幾張 ----------
if (!isMainThread) {
  for (const id of workerData) {
    const r = await tracePicto(path.join(root, 'design', 'gemini', 'out', id + '.jpg'))
    parentPort.postMessage({ id, ...r })
  }
}

// ---------- 命令行 ----------
if (isMainThread && process.argv[1] && self === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2)
  const board = args.includes('--board')
  const sheet = args.includes('--sheet')
  const dir = path.join(root, 'design', 'gemini', 'out')
  const tsFile = path.join(root, 'src', 'lib', 'pictos-traced.ts')
  const all = fs.readdirSync(dir).filter((f) => /^s\d{3}\.jpg$/.test(f)).map((f) => f.slice(0, 4)).sort()
  let ids = args.filter((a) => /^s\d{3}$/.test(a))
  const missing = ids.filter((i) => !all.includes(i))
  if (missing.length) {
    console.error('找不到：' + missing.join(' '))
    process.exit(1)
  }
  let old = {}
  if (ids.length) {
    const s = fs.readFileSync(tsFile, 'utf8')
    old = JSON.parse(s.slice(s.indexOf('= {') + 2))
  } else ids = all
  const got = {}
  const queue = Array.from({ length: Math.min(4, ids.length) }, () => [])
  ids.forEach((id, i) => queue[i % queue.length].push(id))
  await Promise.all(queue.map((q) => new Promise((ok, no) => {
    const w = new Worker(self, { workerData: q })
    w.on('message', (m) => (got[m.id] = m))
    w.on('error', no)
    w.on('exit', ok)
  })))
  if (Object.keys(old).length) for (const id of ids) console.log(`${id}：${got[id].segments} 段、${got[id].d.length} 字、線粗 ${got[id].lw.toFixed(1)}`)
  const out = Object.fromEntries(all.map((id) => [id, got[id]?.d ?? old[id]]).filter(([, d]) => d))
  const ts = `// 自動生成（node tools/trace-picto.mjs …），不要手改：由 design/gemini/out/sNNN.jpg 描出來的景點專屬圖案。
// 路徑在 100 × 100 的格子裏，跟 pictos.ts 的通用圖案一樣用粗細一樣的線畫。
export const TRACED: Record<string, string> = ${JSON.stringify(out, null, 1)}
`
  fs.writeFileSync(tsFile, ts)
  console.log('→ src/lib/pictos-traced.ts')

  if (sheet) {
    const C = 120, L = 16, cols = 9
    const list = Object.keys(out)
    const W = cols * C, H = Math.ceil(list.length / cols) * (C + L)
    const body = list
      .map((id, i) => {
        const x = (i % cols) * C, y = Math.floor(i / cols) * (C + L)
        return `<text x="${x + 6}" y="${y + 13}" font-size="12" font-family="Consolas, monospace" fill="#5C667A">${id}</text><g transform="translate(${x + 10} ${y + L})"><path d="${out[id]}" fill="none" stroke="#B9473A" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>`
      })
      .join('')
    const file = path.join(root, 'design', 'gemini', 'traced-sheet.png')
    await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#F3EDDF"/>${body}</svg>`)).png().toFile(file)
    console.log('→ ' + path.relative(root, file))
  }
  if (board) {
    const CELL = 220, SMALL = 66, PAD = 16, LABEL = 22
    const cols = 4
    const rows = Math.ceil(ids.length / 2)
    const W = cols * (CELL + PAD) + PAD, H = rows * (CELL + SMALL + LABEL + PAD * 2) + PAD
    const svgOf = (d, size, sw) =>
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><rect width="100" height="100" fill="#F3EDDF"/><path d="${d}" fill="none" stroke="#B9473A" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`)
    const comps = []
    let i = 0
    for (const id of ids) {
      if (!out[id]) continue
      const col = (i % 2) * 2, row = Math.floor(i / 2)
      const x = PAD + col * (CELL + PAD), y = PAD + row * (CELL + SMALL + LABEL + PAD * 2)
      const orig = await sharp(path.join(root, 'design', 'gemini', 'out', id + '.jpg')).resize(CELL, CELL).toBuffer()
      const origSmall = await sharp(path.join(root, 'design', 'gemini', 'out', id + '.jpg')).resize(SMALL, SMALL).toBuffer()
      comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CELL * 2 + PAD}" height="${LABEL}"><text x="0" y="16" font-size="15" font-family="Microsoft JhengHei, sans-serif" fill="#5C667A">${id}　左：Gemini 原圖　右：描出來的線（章上的紅、粗細一樣）</text></svg>`), left: x, top: y })
      comps.push({ input: orig, left: x, top: y + LABEL })
      comps.push({ input: await sharp(svgOf(out[id], CELL, 2.3)).png().toBuffer(), left: x + CELL + PAD, top: y + LABEL })
      comps.push({ input: origSmall, left: x, top: y + LABEL + CELL + PAD })
      comps.push({ input: await sharp(svgOf(out[id], SMALL, 2.3)).png().toBuffer(), left: x + CELL + PAD, top: y + LABEL + CELL + PAD })
      i++
    }
    const file = path.join(root, 'design', 'gemini', 'traced-board.png')
    await sharp({ create: { width: W, height: H, channels: 3, background: '#FFFFFF' } }).composite(comps).png().toFile(file)
    console.log('→ ' + path.relative(root, file))
  }
}
