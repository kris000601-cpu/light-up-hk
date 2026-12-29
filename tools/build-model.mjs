// 首頁「白模」的數據：真地形疊成一層層白卡紙、樓併成一根根素方柱 → public/city/model.bin
//
// 輸入：public/city/city.bin（樓、岸線、地方編號圖，先跑 build-city.mjs）、tools/.cache/city/dem.f32（地形）
// 輸出：public/city/model.bin（gzip）。自己一份齊全，白模不用再下載 city.bin / relief / mask
//
// 每一層是等高線圍出來的平面：第 0 層是岸線，往上每 LH 格一層。改 LH、SM 或樓的規則後重跑，並把 src/city/data.ts 的 MODEL_V 加一。
import fs from 'node:fs'
import zlib from 'node:zlib'
import sharp from 'sharp'

const T0 = Date.now(), OUT = 'public/city/', say = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1).padStart(5), ...a)
const map = JSON.parse(fs.readFileSync('src/data/hkmap.json', 'utf8'))
const K = 3, DW = map.width * K, DH = map.height * K, MU = 62.7, ZT = 2.3, ZB = 3.0, BASE = 0.35, Q = 64
/** 每層多厚（格）、先抹平多少（格） */
const LH = 1.35, SM = 1.6

// ---------- 讀 city.bin ----------
const raw = zlib.gunzipSync(fs.readFileSync(OUT + 'city.bin')), buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length)
const n0 = new DataView(buf).getUint32(0, true), city = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n0))), at0 = 4 + Math.ceil(n0 / 4) * 4
const get = (k) => { const [t, o, n] = city.sec[k]; return new globalThis[t](buf, at0 + o, n) }
const undelta = (a) => { const o = a.slice(); let p = 0; for (let i = 0; i < o.length; i++) p = o[i] = o[i] + p; return o }

// ---------- 地形：縮到每格 2 點、抹平 ----------
const dem = new Float32Array(fs.readFileSync('tools/.cache/city/dem.f32').buffer.slice(0))
const land = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${DW}" height="${DH}" viewBox="0 0 ${map.width} ${map.height}">${map.districts.map((d) => `<path fill="#fff" stroke="#fff" stroke-width=".3" fill-rule="evenodd" d="${d.d}"/>`).join('')}</svg>`), { unlimited: true }).flatten({ background: '#000' }).extractChannel(0).raw().toBuffer()
const G = 2, w = map.width * G + 1, h = map.height * G + 1, z = new Float32Array(w * h)
for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = Math.min(DH - 1, Math.round((y / G) * K)) * DW + Math.min(DW - 1, Math.round((x / G) * K)); z[y * w + x] = land[o] > 100 ? (Math.max(dem[o], 0) / MU) * ZT : 0 }
const blur = (a, r) => { const R = Math.ceil(r * 2.5), k = Array.from({ length: R * 2 + 1 }, (_, i) => Math.exp(-((i - R) ** 2) / (2 * r * r))), s = k.reduce((p, q) => p + q); for (const [dx, dy] of [[1, 0], [0, 1]]) { const o = new Float32Array(a.length); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let i = -R; i <= R; i++) v += k[i + R] * a[Math.min(h - 1, Math.max(0, y + i * dy)) * w + Math.min(w - 1, Math.max(0, x + i * dx))]; o[y * w + x] = v / s } a = o } return a }
const f = blur(z, SM * G)

// ---------- 等高線 → 每層的輪廓 ----------
/** 閉合線的 Douglas–Peucker */
const simplify = (p, tol) => {
  const keep = new Uint8Array(p.length); let far = 0, fd = -1
  for (let i = 1; i < p.length; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > fd) (fd = d), (far = i) }
  keep[0] = keep[far] = 1
  const st = [[0, far], [far, p.length]]
  while (st.length) { const [a, b] = st.pop(), A = p[a], B = p[b % p.length], dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1; let m = tol, k = -1; for (let i = a + 1; i < b; i++) { const d = Math.abs((p[i][0] - A[0]) * dy - (p[i][1] - A[1]) * dx) / l; if (d > m) (m = d), (k = i) } if (k > 0) (keep[k] = 1), st.push([a, k], [k, b]) }
  return p.filter((_, i) => keep[i])
}
const area = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2 }
const inside = (q, p) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > q[1]) !== (p[j][1] > q[1]) && q[0] < ((p[j][0] - p[i][0]) * (q[1] - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c }
/** 一堆閉合線 → [外圈, 洞, 洞…]：外圈面積正、洞負 */
const nest = (rings, isHole) => {
  const all = rings.map((p) => ({ p, a: Math.abs(area(p)) })).sort((a, b) => a.a - b.a), outer = [], holes = []
  for (const r of all) (isHole(r, all) ? holes : outer).push(r)
  for (const o of outer) (o.h = []), area(o.p) < 0 && o.p.reverse()
  for (const q of holes) { if (area(q.p) > 0) q.p.reverse(); outer.find((o) => o.a > q.a && inside(q.p[0], o.p))?.h.push(q.p) }
  return outer.map((o) => [o.p, ...o.h])
}
const levels = []
{ // 第 0 層：岸線（跟沙盤同一條）
  const px = undelta(get('px')), py = undelta(get('py')), ring = undelta(get('ring')), len = get('ringLen'), rings = []
  for (let r = 0, o = 0; r < len.length; o += len[r++]) { const p = Array.from(ring.subarray(o, o + len[r]), (i) => [px[i] / Q, py[i] / Q]), s = simplify(p, 0.02); if (s.length > 3) rings.push(s) }
  levels.push(nest(rings, (r, all) => all.filter((o) => o.a > r.a && inside(r.p[0], o.p)).length % 2 === 1))
}
const zmax = f.reduce((a, b) => Math.max(a, b), 0)
for (let L = 1; (L - 0.45) * LH < zmax; L++) {
  const t = (L - 0.45) * LH, next = new Map(), pt = new Map()
  // 行進方格：每條邊一個編號，線段首尾相接
  const Hx = (x, y) => (y * w + x) * 2, Vx = (x, y) => (y * w + x) * 2 + 1
  const P = (e) => { if (!pt.has(e)) { const o = e >> 1, x = o % w, y = (o / w) | 0, a = f[o], b = f[e & 1 ? o + w : o + 1], k = (t - a) / (b - a); pt.set(e, e & 1 ? [x / G, (y + k) / G] : [(x + k) / G, y / G]) } }
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const o = y * w + x, c = (f[o] > t) | ((f[o + 1] > t) << 1) | ((f[o + w + 1] > t) << 2) | ((f[o + w] > t) << 3)
    if (!c || c === 15) continue
    const E = { T: Hx(x, y), R: Vx(x + 1, y), B: Hx(x, y + 1), L: Vx(x, y) }
    for (const s of ['TL', 'RT', 'RL', 'BR', 'TL BR', 'BT', 'BL', 'LB', 'TB', 'RT LB', 'RB', 'LR', 'TR', 'LT'][c - 1].split(' ')) { P(E[s[0]]); P(E[s[1]]); next.set(E[s[0]], E[s[1]]) }
  }
  const rings = [], hole = new Set(), seen = new Set()
  for (const s of next.keys()) {
    if (seen.has(s)) continue
    const r = []; let e = s
    while (e !== undefined && !seen.has(e)) { seen.add(e); r.push(pt.get(e)); e = next.get(e) }
    if (e !== s || r.length < 6) continue
    const a = area(r); if (Math.abs(a) < 2.2) continue
    const q = simplify(r, 0.07); if (q.length < 4) continue
    if (a < 0) hole.add(q)
    rings.push(q)
  }
  levels.push(nest(rings, (r) => hole.has(r.p)))
}
say('層', levels.length, '點', levels.map((l) => l.flat().reduce((a, r) => a + r.length, 0)).join(' '))

// ---------- 樓：太密就併成一根柱 ----------
const u = (k) => get(k), bx = u('bx'), by = u('by'), bh = u('bh'), bw = u('bw'), bd = u('bd'), ba = u('ba'), bp = u('bp'), n = bx.length, W = map.width, H = map.height
const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x) }
const B = Array.from({ length: n }, (_, i) => ({ x: bx[i] / Q - W / 2, z: by[i] / Q - H / 2, w: bw[i] / 32, h: (bh[i] / 10 / MU) * ZB, d: bd[i] / 32, t: (ba[i] / 256) * Math.PI, id: bp[i] }))
// 方向跟整區的街道：每 14 格取一個平均，之間慢慢轉
const C = 14, gw = Math.ceil(W / C) + 1, gh = Math.ceil(H / C) + 1, dir = new Float32Array(gw * gh * 2)
for (const b of B) { const a = b.t * 4, m = b.w * b.d, g = (Math.round((b.z + H / 2) / C) * gw + Math.round((b.x + W / 2) / C)) * 2; dir[g] += Math.cos(a) * m; dir[g + 1] += Math.sin(a) * m }
const turn = (x, z) => { const u = (x + W / 2) / C, v = (z + H / 2) / C, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; let c = 0, s = 0; for (const [p, q, k] of [[0, 0, (1 - a) * (1 - b)], [1, 0, a * (1 - b)], [0, 1, (1 - a) * b], [1, 1, a * b]]) { const g = ((j + q) * gw + i + p) * 2, l = Math.hypot(dir[g], dir[g + 1]) || 1; c += (dir[g] / l) * k; s += (dir[g + 1] / l) * k } return Math.atan2(s, c) / 4 }
const vol = (b) => b.h * Math.sqrt(b.w * b.d), cells = new Map(), put = [], cell = (x, z) => Math.floor(x / 3.4) * 4096 + Math.floor(z / 3.4)
for (const b of [...B].sort((a, b) => vol(b) - vol(a))) {
  const big = b.w * b.d > 5, tall = b.h > 2.4
  let hit = null, best = 1e9
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of cells.get(cell(b.x + i * 3.4, b.z + j * 3.4)) ?? []) {
    const r = big && !p.big ? 9 : Math.hypot(p.x - b.x, p.z - b.z) - (p.big ? Math.max(p.w, p.d) * 0.55 + 0.4 : 0), lim = p.big ? 0.5 : tall || p.h > 2.9 ? 3.3 : 3.0
    if (r < lim && r < best) (best = r), (hit = p)
  }
  if (hit) { hit.a += b.w * b.d; continue }
  if (b.h < 0.8 && b.w * b.d < 2.2) continue
  const p = { ...b, a: b.w * b.d, big, t: big ? b.t : turn(b.x, b.z), r: hash(b.x, b.z) }
  put.push(p); const k = cell(b.x, b.z); cells.has(k) ? cells.get(k).push(p) : cells.set(k, [p])
}
// 整座站在同一層卡紙上：站不穩就挪一點點，挪不到就（矮的）不要、（高的）插深一點
const lev = (x, z) => Math.max(0, Math.floor(f[Math.min(h - 1, Math.max(0, Math.round((z + H / 2) * G))) * w + Math.min(w - 1, Math.max(0, Math.round((x + W / 2) * G)))] / LH + 0.45))
for (const p of put) {
  const s = Math.sqrt(p.a) * 1.06, tall = p.h > 2.4
  if (!p.big) { const q = Math.min(tall ? 2.5 : 2.1, Math.max(tall ? 1.8 : 1.3, s)), k = 0.88 + 0.24 * hash(p.z, p.x); p.w = q * k; p.d = q / k }
  p.h = p.h * (tall ? 1.18 : 1) + (tall ? 0 : 0.25)
  const c = Math.cos(p.t), sn = Math.sin(p.t), foot = (x, z) => { let lo = 99, hi = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const q = (a * p.w) / 2, e = (b * p.d) / 2, l = lev(x + q * c - e * sn, z + q * sn + e * c); lo = Math.min(lo, l); hi = Math.max(hi, l) } return [lo, hi] }
  let [lo, hi] = foot(p.x, p.z)
  if (hi > lo) for (const R of [0.4, 0.8, 1.2, 1.6]) { let ok = false; for (let k = 0; k < 12 && !ok; k++) { const x = p.x + Math.cos(k * 0.5236) * R, z = p.z + Math.sin(k * 0.5236) * R, q = foot(x, z); if (q[0] === q[1]) (p.x = x), (p.z = z), ([lo, hi] = q), (ok = true) } if (ok) break }
  if (hi > lo) { if (!p.big && p.h < 3.2) p.h = 0; else p.h += (hi - lo) * LH * 0.6 }
  p.l = lo
}
const cols = put.filter((p) => p.h > 0).sort((a, b) => a.id - b.id)
say('樓', n, '→ 柱', cols.length)

// ---------- 寫出 ----------
const parts = [], head = { v: 1, lh: LH, places: city.places, idw: city.idw, idh: city.idh, sec: {} }
let pos = 0
const sec = (name, a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4; head.sec[name] = [a.constructor.name, pos, a.length]; parts.push(b, new Uint8Array(pad)); pos += b.length + pad }
const delta = (a) => { const o = new a.constructor(a.length); let p = 0; for (let i = 0; i < a.length; i++) { o[i] = a[i] - p; p = a[i] } return o }
const q16 = (a) => Uint16Array.from(a, (v) => Math.round(v * Q)), pts = levels.flat(2)
// 輪廓：每層幾塊、每塊幾圈（第一圈是外圈，其餘是洞）、每圈幾點
sec('lp', Uint16Array.from(levels, (l) => l.length)); sec('pr', Uint16Array.from(levels.flat(), (p) => p.length)); sec('rn', Uint16Array.from(pts, (r) => r.length))
sec('x', delta(q16(pts.flatMap((r) => r.map((p) => p[0]))))); sec('y', delta(q16(pts.flatMap((r) => r.map((p) => p[1])))))
const f64 = (k, s) => Uint16Array.from(cols, (p) => Math.round(k(p) * s))
sec('cx', f64((p) => p.x + W / 2, Q)); sec('cy', f64((p) => p.z + H / 2, Q)); sec('ch', f64((p) => p.h, 256)); sec('cw', f64((p) => p.w, 256)); sec('cd', f64((p) => p.d, 256)); sec('ct', f64((p) => ((p.t % Math.PI) + Math.PI) % Math.PI, 20000))
sec('cl', Uint8Array.from(cols, (p) => p.l)); sec('cp', Uint8Array.from(cols, (p) => p.id)); sec('cr', Uint8Array.from(cols, (p) => Math.floor(p.r * 256)))
sec('id', get('id').slice()); sec('nv', get('nv').slice()); sec('ni', get('ni').slice())
const js = Buffer.from(JSON.stringify(head)), len = Buffer.alloc(4); len.writeUInt32LE(js.length)
fs.writeFileSync(OUT + 'model.bin', zlib.gzipSync(Buffer.concat([len, js, Buffer.alloc((4 - (js.length % 4)) % 4, 32), ...parts]), { level: 9 }))
say('完', (fs.statSync(OUT + 'model.bin').size / 1024).toFixed(0), 'KB', Object.entries(head.sec).map(([k, s]) => k + ' ' + s[2]).join(' '))
