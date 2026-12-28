// 首頁沙盤（3D 香港）的數據：真的地形、真的樓 → public/city/
//
// 輸入（tools/.cache/city/，不入庫；怎樣下載見 tools/build-dem.mjs 開頭）
//   dem.f32    地政總署 5 米地形，已轉成地圖座標（每格 3 點，約 21 米）
//   bld/*.json 地政總署「Building」：樓的輪廓、底高、頂高
//   src/data/hkmap.json、places.json   地圖和 152 個地方（同一個投影，所以沙盤跟地圖完全對得上）
// 輸出
//   public/city/city.bin   地形的點、樓、樹、地方編號圖（gzip）
//   public/city/relief.webp  坡面方向 ×2 + 天光遮擋（三張灰階上下疊）
//   public/city/mask.webp    樓的疏密、離岸多遠、樹林（三張灰階上下疊）
//
// 座標：地圖一格 = 62.7 米；高度用米存，畫的時候才誇張（ZT、ZB 跟 src/city/scale.ts 一致，天光遮擋是按這個算的）
import fs from 'node:fs'
import zlib from 'node:zlib'
import Delaunator from 'delaunator'
import mapshaper from 'mapshaper'
import earcut, { flatten } from 'earcut'
import sharp from 'sharp'
import { loadLand } from './coast-lib.mjs'

const T0 = Date.now(), C = 'tools/.cache/city/', OUT = 'public/city/'
const say = (...a) => console.log(((Date.now() - T0) / 1000).toFixed(1).padStart(5), ...a)
fs.mkdirSync(OUT, { recursive: true })
const MU = 62.7, ZT = 2.3, ZB = 3.0
const map = JSON.parse(fs.readFileSync('src/data/hkmap.json', 'utf8')), P = map.proj
const { places } = JSON.parse(fs.readFileSync('src/data/places.json', 'utf8'))
const K = 3, W = map.width * K, H = map.height * K
const dem = new Float32Array(fs.readFileSync(C + 'dem.f32').buffer.slice(0))
const px = (lng) => (lng * P.kx - P.minX) * P.s + P.pad, py = (lat) => (-lat - P.minY) * P.s + P.pad
let seed = 7
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)

// ---------- 陸地、地方編號 ----------
const svg = (k, body, crisp) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${map.width * k}" height="${map.height * k}" viewBox="0 0 ${map.width} ${map.height}"${crisp ? ' shape-rendering="crispEdges"' : ''}>${body}</svg>`)
const gray = (s) => sharp(s, { unlimited: true }).flatten({ background: '#000' }).extractChannel(0).raw().toBuffer()
const idOf = async (k) => new Uint8Array(await gray(svg(k, places.map((p, i) => `<path fill="rgb(${i + 1},0,0)" stroke="none" fill-rule="evenodd" d="${p.d}"/>`).join(''), true)))
const land = new Uint8Array(await gray(svg(K, map.districts.map((d) => `<path fill="#fff" stroke="#fff" stroke-width=".25" fill-rule="evenodd" d="${d.d}"/>`).join(''))))
const id3 = await idOf(K)
const at = (a, x, y) => a[Math.min(H - 1, Math.max(0, (y * K) | 0)) * W + Math.min(W - 1, Math.max(0, (x * K) | 0))]
const idNear = (x, y) => { for (let r = 0; r < 12; r++) for (let a = 0; a < 8; a++) { const v = at(id3, x + (Math.cos(a * 0.785) * r) / K, y + (Math.sin(a * 0.785) * r) / K); if (v) return v } return 0 }
// 陸地最少 3.5 米（填海、碼頭；第三跑道和東涌新填地在 2019 年的地形裏還是海）
for (let i = 0; i < dem.length; i++) dem[i] = land[i] > 100 ? Math.max(dem[i], 3.5) : 0
const bil = (a, x, y) => { x = Math.min(W - 1.01, Math.max(0, x * K - 0.5)); y = Math.min(H - 1.01, Math.max(0, y * K - 0.5)); const i = x | 0, j = y | 0, fx = x - i, fy = y - j, o = j * W + i; return (a[o] * (1 - fx) + a[o + 1] * fx) * (1 - fy) + (a[o + W] * (1 - fx) + a[o + W + 1] * fx) * fy }
// 海邊的格會跟海的 0 平均，令岸邊往下塌：先把陸地的高度往海裏推幾格
const wide = Float32Array.from(dem)
for (let r = 0; r < 4; r++) { const s = Float32Array.from(wide); for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x; if (s[o]) continue; let t = 0, n = 0; for (const d of [-1, 1, -W, W, -W - 1, -W + 1, W - 1, W + 1]) if (s[o + d]) { t += s[o + d]; n++ } if (n) wide[o] = t / n } }
const hAt = (x, y) => bil(wide, x, y)

// ---------- 水塘：地形裏完全平的一大片（海拔 > 6 米）----------
const AIRPORT = places.findIndex((p) => p.id === 'p139') + 1
const lake = new Uint8Array(W * H), seen = new Uint8Array(W * H), lakes = []
{
  const flat = (o) => dem[o] > 6 && Math.abs(dem[o] - dem[o + 1]) < 0.02 && Math.abs(dem[o] - dem[o + W]) < 0.02
  for (let s = W; s < W * (H - 1); s++) {
    if (seen[s] || !flat(s)) continue
    const q = [s]; seen[s] = 1
    for (let i = 0; i < q.length; i++) for (const d of [-1, 1, -W, W]) { const o = q[i] + d; if (!seen[o] && flat(o) && Math.abs(dem[o] - dem[s]) < 0.05) { seen[o] = 1; q.push(o) } }
    if (q.length < 160 || at(id3, (s % W) / K, s / W / K) === AIRPORT) continue // 停機坪也是平的，不是水
    for (const o of q) for (const d of [0, 1, W, W + 1]) lake[o + d] = 255
    lakes.push([q.length * 0.000437, (s % W) / K, s / W / K, dem[s]])
  }
}
say('水塘', lakes.length, lakes.sort((a, b) => b[0] - a[0]).slice(0, 6).map((l) => `${l[0].toFixed(2)}km²@${l[1].toFixed(0)},${l[2].toFixed(0)}(${l[3].toFixed(0)}m)`).join(' '))

// ---------- 樓 ----------
const raw = []
for (const f of fs.readdirSync(C + 'bld').sort()) for (const g of JSON.parse(fs.readFileSync(C + 'bld/' + f, 'utf8')).features) {
  const p = g.properties
  if (!g.geometry || p.BuildingBlockType === 'Open-sided Structure' || p.BuildingBlockType === 'Temporary Structure') continue
  const r = (g.geometry.type === 'Polygon' ? g.geometry.coordinates : g.geometry.coordinates[0])[0].map(([a, b]) => [px(a), py(b)])
  let best = null, area = 0
  for (let i = 0; i < r.length - 1; i++) area += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
  area = Math.abs(area / 2)
  // 最貼身的長方形
  for (let i = 0; i < r.length - 1; i++) {
    const a = Math.atan2(r[i + 1][1] - r[i][1], r[i + 1][0] - r[i][0]), c = Math.cos(a), s = Math.sin(a)
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9
    for (const [x, y] of r) { const u = x * c + y * s, v = -x * s + y * c; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < y0) y0 = v; if (v > y1) y1 = v }
    const m = (x1 - x0) * (y1 - y0)
    if (!best || m < best.m) best = { m, w: x1 - x0, d: y1 - y0, a, x: ((x0 + x1) / 2) * c - ((y0 + y1) / 2) * s, y: ((x0 + x1) / 2) * s + ((y0 + y1) / 2) * c }
  }
  if (!best || !(p.TopHeight > 0)) continue
  // 底高有錯漏（記錄裏是 0，樓其實在山上）：跟地形對過才算
  const g0 = hAt(best.x, best.y), h = p.TopHeight - Math.max(p.BaseHeight ?? 0, g0 - 6)
  if (h < 3 || best.x < 2 || best.y < 2 || best.x > 998 || best.y > 731) continue
  raw.push({ ...best, area, h, pod: p.BuildingBlockType === 'Podium' })
}
say('樓', raw.length, '最高', raw.reduce((a, b) => (b.h > a.h ? b : a)).h.toFixed(0))
// 由高到低擺：手機上一座真樓只有一兩點闊，看不清，所以放大到最少這麼闊；被高樓蓋住的就讓位
const cell = new Map(), key = (x, y) => ((y / 4) | 0) * 1000 + ((x / 4) | 0)
const corners = (b, k) => { const c = Math.cos(b.a), s = Math.sin(b.a), w = (b.w / 2) * k, d = (b.d / 2) * k; return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [b.x + u * c - v * s, b.y + u * s + v * c]) }
const hit = (p, q) => { for (const [a, b] of [[p, q], [q, p]]) for (let i = 0; i < 2; i++) { const nx = a[i + 1][0] - a[i][0], ny = a[i + 1][1] - a[i][1]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const v of a) { const t = v[0] * nx + v[1] * ny; if (t < a0) a0 = t; if (t > a1) a1 = t } for (const v of b) { const t = v[0] * nx + v[1] * ny; if (t < b0) b0 = t; if (t > b1) b1 = t } if (a1 <= b0 || b1 <= a0) return false } return true }
const put = []
// 另外砌了模型的地標（src/city/landmarks.ts）：[x, y, 闊, 深, 轉, 高（米）]。原本那座剔走，位置留空
const MARKS = [[532.4, 464.4, 1.65, 1.65, 0.2, 484], [530.8, 496.4, 1.36, 1.36, 0.42, 415], [529.1, 499, 1.05, 1.05, 0.42, 210], [534.5, 507.4, 1.5, 1.5, 0.62, 315], [531.1, 505.7, 1.1, 1, 0.62, 179], [554.1, 505.6, 1.6, 1.5, 0.3, 309], [523.2, 497.6, 1.4, 1.4, 0.35, 302], [551, 515.3, 1.1, 1.1, 0, 216], [553.6, 499.9, 3.9, 3.2, 0.12, 40], [534.9, 495.9, 1.9, 1, 0.45, 5], [547.7, 481.3, 0.6, 0.6, 0, 20], [549.6, 480.6, 2.4, 1.3, 0.1, 25], [530.6, 468.3, 2.1, 1.7, -0.35, 28], [546, 437, 0.95, 0.85, 0.1, 228], [568.4, 467.7, 1.9, 1.9, 0.5, 14], [594.1, 428.4, 4, 3.1, 0.75, 28], [515.5, 521.4, 1, 0.8, 0.9, 10], [113.9, 552, 4, 4, 0, 5], [457.8, 419.5, 0.6, 0.6, 0, 60], [470.3, 429.9, 0.6, 0.6, 0, 60]].map(([x, y, w, d, r, h]) => ({ x, y, w, d, a: -r, h, t: 9 }))
for (const c of MARKS) { c.q = corners(c, 1); const kk = key(c.x, c.y); (cell.get(kk) ?? cell.set(kk, []).get(kk)).push(c) }
const clear = (b, gap) => { const q = corners(b, 1); for (const [x, y] of q) if (at(land, x, y) < 110 || at(lake, x, y)) return null; const g = corners({ ...b, w: b.w + gap, d: b.d + gap }, 1), r = 2; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) for (const o of cell.get(key(b.x + i * 4, b.y + j * 4)) ?? []) if (hit(g, o.q)) return null; return q }
const score = (b) => (b.h >= 28 ? 1000 + b.h * (1 + Math.min(b.area, 1.2)) : b.area * 30 + b.h)
raw.sort((a, b) => score(b) - score(a))
for (const b of raw) {
  const tall = b.h >= 28
  if (!tall && b.area < 0.028) continue // 109 平方米以下的矮屋下面另外疏疏地擺
  const lo = tall ? 1.02 : 0.62, long = Math.max(b.w, b.d), short = Math.min(b.w, b.d), k = [1, 0.84, 0.7]
  for (const f of k) {
    const w0 = Math.min(6.5, Math.max(long, lo) * f), d0 = Math.min(6.5, Math.max(short, long > lo * 1.7 ? lo * 0.72 : lo * 0.94) * f)
    const c = { ...b, w: b.w >= b.d ? w0 : d0, d: b.w >= b.d ? d0 : w0 }
    const q = clear(c, tall ? 0.12 : 0.1)
    if (!q) continue
    c.q = q; put.push(c); const kk = key(c.x, c.y); (cell.get(kk) ?? cell.set(kk, []).get(kk)).push(c)
    break
  }
}
const n1 = put.length
for (const b of raw) { // 村屋
  if (b.h >= 28 || b.area >= 0.028) continue
  const c = { ...b, w: 0.5, d: 0.44 }, q = clear(c, 0.3)
  if (q) { c.q = q; put.push(c); const kk = key(c.x, c.y); (cell.get(kk) ?? cell.set(kk, []).get(kk)).push(c) }
}
say('擺出來', n1, '+ 村屋', put.length - n1, '；28 米以上', put.filter((b) => b.h >= 28).length)

// ---------- 樓的高度圖（算天光遮擋用）、疏密 ----------
const top = new Float32Array(W * H), dens = new Float32Array(W * H)
for (const b of [...put, ...MARKS]) { b.g = Math.min(...b.q.map(([x, y]) => hAt(x, y)), hAt(b.x, b.y)); b.p = idNear(b.x, b.y)
  const c = Math.cos(b.a), s = Math.sin(b.a), R = Math.hypot(b.w, b.d) / 2
  for (let y = Math.floor((b.y - R) * K); y <= (b.y + R) * K; y++) for (let x = Math.floor((b.x - R) * K); x <= (b.x + R) * K; x++) { const dx = (x + 0.5) / K - b.x, dy = (y + 0.5) / K - b.y; if (Math.abs(dx * c + dy * s) <= b.w / 2 && Math.abs(-dx * s + dy * c) <= b.d / 2 && x >= 0 && y >= 0 && x < W && y < H) { const o = y * W + x; top[o] = Math.max(top[o], b.h); dens[o] = Math.min(1, 0.25 + b.h / 90) } } }
const blur = (a, r, n = 2) => { let s = Float32Array.from(a); for (let k = 0; k < n; k++) { const t = new Float32Array(W * H); for (let y = 0; y < H; y++) { let v = 0; for (let x = -r; x <= r; x++) v += s[y * W + Math.max(0, Math.min(W - 1, x))]; for (let x = 0; x < W; x++) { t[y * W + x] = v / (2 * r + 1); v += s[y * W + Math.min(W - 1, x + r + 1)] - s[y * W + Math.max(0, x - r)] } } const u = new Float32Array(W * H); for (let x = 0; x < W; x++) { let v = 0; for (let y = -r; y <= r; y++) v += t[Math.max(0, Math.min(H - 1, y)) * W + x]; for (let y = 0; y < H; y++) { u[y * W + x] = v / (2 * r + 1); v += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x] } } s = u } return s }
const city = blur(dens, 5)
const base = new Float32Array(W * H), full = new Float32Array(W * H)
for (let i = 0; i < W * H; i++) { base[i] = land[i] > 100 ? 0.35 + (dem[i] / MU) * ZT : 0; full[i] = base[i] + (top[i] / MU) * ZB }
say('天光遮擋…')
const ao = new Float32Array(W * H).fill(1)
{
  const ND = 14, S = [1, 2, 3, 5, 8, 12, 19, 30, 48], dirs = []
  for (let a = 0; a < ND; a++) for (const s of S) { const t = ((a + 0.5 * (s % 2)) / ND) * 2 * Math.PI; dirs.push([Math.round(Math.cos(t) * s), Math.round(Math.sin(t) * s), a]) }
  const off = dirs.map(([x, y]) => y * W + x), inv = dirs.map(([x, y]) => K / Math.max(1, Math.hypot(x, y)))
  for (let y = 50; y < H - 50; y++) for (let x = 50; x < W - 50; x++) {
    const o = y * W + x, h0 = base[o]; let sum = 0, k = 0
    for (let a = 0; a < ND; a++) { let m = 0; for (let s = 0; s < 9; s++, k++) { const t = (full[o + off[k]] - h0) * inv[k]; if (t > m) m = t } sum += 1 / (1 + m * m) }
    ao[o] = sum / ND
  }
}
say('算好')

// ---------- 坡面方向 ----------
const nx = new Float32Array(W * H), ny = new Float32Array(W * H)
for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const o = y * W + x, a = ((wide[o + 1] - wide[o - 1]) * ZT * K) / 2 / MU, b = ((wide[o + W] - wide[o - W]) * ZT * K) / 2 / MU, l = Math.hypot(a, b, 1), e = land[o] > 100 ? 1 : 0; nx[o] = (-a / l) * e; ny[o] = (-b / l) * e }

// ---------- 樹林：山坡和山谷多，山頂、陡壁、市區少 ----------
const mean = blur(wide, 24), wood = new Float32Array(W * H), noise = blur(Float32Array.from({ length: W * H }, () => rnd()), 5)
for (let i = 0; i < W * H; i++) { if (land[i] < 100 || lake[i]) continue; const rel = (wide[i] - mean[i]) / 60, sl = Math.hypot(nx[i], ny[i]); wood[i] = Math.max(0, Math.min(1, (0.62 - rel * 0.5 + (noise[i] - 0.5) * 6 + sl * 0.35 - Math.max(0, wide[i] - 480) / 300) * (1 - Math.min(1, city[i] * 3.2)) * (wide[i] < 12 ? 0.35 : 1))) }

// ---------- 岸線 → 地形的點 ----------
const geo = { type: 'FeatureCollection', features: map.districts.map((d) => ({ type: 'Feature', properties: {}, geometry: { type: 'MultiPolygon', coordinates: d.d.split('Z').filter((s) => s.trim()).map((s) => { const r = s.match(/-?[\d.]+/g).map(Number), o = []; for (let i = 0; i < r.length; i += 2) o.push([r[i], r[i + 1]]); o.push(o[0]); return [o] }) } })) }
const dis = JSON.parse((await mapshaper.applyCommands('-i a.json -clean allow-overlaps -dissolve2 -o format=geojson b.json', { 'a.json': JSON.stringify(geo) }))['b.json'])
const g0 = dis.features?.[0]?.geometry ?? dis.geometries[0], polys = g0.type === 'Polygon' ? [g0.coordinates] : g0.coordinates
// 深圳：海岸線那份陸地減去香港。只有一片淡淡的平地（沒有香港那樣的細節），免得香港看起來像一個孤島
const main = { type: 'FeatureCollection', features: (await loadLand()).features.map((f) => ({ ...f, geometry: { type: 'Polygon', coordinates: [f.geometry.coordinates[0].map(([a, b]) => [px(a), py(b)])] } })).filter((f) => f.geometry.coordinates[0].length > 20000) }
const north = JSON.parse((await mapshaper.applyCommands('-i m.json -erase b.json -explode -filter "this.area > 30" -simplify 12% keep-shapes -o format=geojson precision=0.05 n.json', { 'm.json': JSON.stringify(main), 'b.json': JSON.stringify(dis) }))['n.json'])
const nv = [], ni = []
for (const g of (north.features ?? north.geometries).map((f) => f.geometry ?? f)) { const f = flatten(g.coordinates), o = nv.length / 2; nv.push(...f.vertices); for (const i of earcut(f.vertices, f.holes, f.dimensions)) ni.push(i + o) }
const Q = 64, pts = [], rings = [], used = new Set()
const add = (x, y) => { const a = Math.round(x * Q), b = Math.round(y * Q), k = a * 65536 + b; if (used.has(k)) return -1; used.add(k); pts.push([a / Q, b / Q]); return pts.length - 1 }
for (const r of polys.flat()) {
  let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]
  if (Math.abs(a / 2) < 0.6) continue
  const out = []
  let last = null
  for (let i = 0; i < r.length - 1; i++) {
    const [x0, y0] = r[i], [x1, y1] = r[i + 1], l = Math.hypot(x1 - x0, y1 - y0)
    const near = last && Math.hypot(x0 - last[0], y0 - last[1]) < 0.28
    if (!near) { const k = add(x0, y0); if (k >= 0) { out.push(k); last = [x0, y0] } }
    const n = Math.floor(l / 0.95)
    for (let j = 1; j <= n; j++) { const t = j / (n + 1), k = add(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); if (k >= 0) { out.push(k); last = [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t] } }
  }
  if (out.length > 3) rings.push(a > 0 ? out : out.reverse())
}
const nCoast = pts.length
// 裏面的點：越崎嶇越密
const rough = new Float32Array(W * H)
for (let y = 3; y < H - 3; y++) for (let x = 3; x < W - 3; x++) { const o = y * W + x; rough[o] = Math.abs(wide[o + 3] + wide[o - 3] - 2 * wide[o]) + Math.abs(wide[o + 3 * W] + wide[o - 3 * W] - 2 * wide[o]) }
const rg = blur(rough, 2, 1), G = 0.5, gw = Math.ceil(map.width / G), grid = new Map()
const put2 = (i) => { const k = ((pts[i][1] / G) | 0) * gw + ((pts[i][0] / G) | 0); (grid.get(k) ?? grid.set(k, []).get(k)).push(i) }
for (let i = 0; i < nCoast; i++) put2(i)
const free = (x, y, r) => { const c = Math.ceil(r / G), i0 = (x / G) | 0, j0 = (y / G) | 0; for (let j = -c; j <= c; j++) for (let i = -c; i <= c; i++) for (const k of grid.get((j0 + j) * gw + i0 + i) ?? []) if ((pts[k][0] - x) ** 2 + (pts[k][1] - y) ** 2 < r * r) return false; return true }
for (const [rk, tries] of [[1, 900000], [0.86, 900000]]) for (let t = 0; t < tries; t++) {
  const x = rnd() * map.width, y = rnd() * map.height
  if (at(land, x, y) < 200) continue
  const r = Math.max(0.78, 2.6 - at(rg, x, y) * 0.075) * rk
  if (free(x, y, r)) { const i = add(x, y); if (i >= 0) put2(i) }
}
const del = new Delaunator(Float64Array.from(pts.flat())), tri = del.triangles, keep = new Uint8Array(Math.ceil(tri.length / 24)), landAt = (x, y) => bil(land, x, y)
let kept = 0
for (let i = 0; i < tri.length; i += 3) { const [a, b, c] = [pts[tri[i]], pts[tri[i + 1]], pts[tri[i + 2]]]; if (landAt((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3) > 120) { keep[(i / 3) >> 3] |= 1 << ((i / 3) & 7); kept++ } }
let hash = 0; for (let i = 0; i < tri.length; i++) hash = (Math.imul(hash, 31) + tri[i]) >>> 0
say('深圳', nv.length / 2, '點', ni.length / 3, '個三角形'); say('地形', pts.length, '點（岸線', nCoast, '）', kept, '個三角形')

// ---------- 樹 ----------
const tg = new Map(), trees = []
for (let t = 0; t < 2600000 && trees.length < 60000; t++) {
  const x = rnd() * map.width, y = rnd() * map.height
  if (at(land, x, y) < 200 || at(lake, x, y) || at(top, x, y) || rnd() > at(wood, x, y) ** 1.4 * 1.1) continue
  const G2 = 0.62, k = ((y / G2) | 0) * 2000 + ((x / G2) | 0); if (tg.has(k)) continue
  tg.set(k, 1); trees.push([x, y, hAt(x, y), 0.45 + rnd() * 0.5, idNear(x, y)])
}
say('樹', trees.length)

// ---------- 樓的樣子 ----------
// 0 住宅塔樓（十字形）1 長條公屋 2 玻璃商廈 3 舊樓 4 大平樓（商場、廠房、車站）5 村屋
const CBD = [[22.2835, 114.1585, 10], [22.279, 114.172, 10], [22.2975, 114.1725, 7], [22.3035, 114.161, 5], [22.311, 114.2235, 9], [22.2865, 114.213, 5], [22.323, 114.21, 7], [22.2795, 114.1845, 5], [22.319, 114.1685, 3]].map(([a, b, r]) => [px(b), py(a), r])
for (const b of put) {
  const s = Math.min(b.w, b.d), l = Math.max(b.w, b.d), core = CBD.some(([x, y, r]) => Math.hypot(b.x - x, b.y - y) < r)
  b.t = b.h < 12 && b.area < 0.06 ? 5 : b.area > 0.7 && b.h < 60 ? 4 : core && (b.h > 85 || (b.h > 50 && b.area > 0.25)) ? 2 : b.h > 190 && b.area > 0.3 ? 2 : l / s > 2 && b.h > 28 ? 1 : b.h > 58 ? 0 : 3
}
say('款式', [0, 1, 2, 3, 4, 5].map((t) => put.filter((b) => b.t === t).length).join(' '))

// ---------- 寫出 ----------
put.sort((a, b) => a.t - b.t || a.p - b.p)
trees.sort((a, b) => a[4] - b[4])
const parts = [], head = { v: 1, mu: MU, zt: ZT, zb: ZB, w: map.width, h: map.height, hash, sec: {} }
let pos = 0
const sec = (name, a) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4; head.sec[name] = [a.constructor.name, pos, a.length]; parts.push(b, new Uint8Array(pad)); pos += b.length + pad }
// 相鄰的數相減再存（壓縮得好很多），讀的時候加回來
const delta = (a) => { const o = new a.constructor(a.length); let p = 0; for (let i = 0; i < a.length; i++) { o[i] = a[i] - p; p = a[i] } return o }
sec('px', delta(Uint16Array.from(pts, (p) => Math.round(p[0] * Q)))); sec('py', delta(Uint16Array.from(pts, (p) => Math.round(p[1] * Q)))); sec('ph', Uint16Array.from(pts, (p) => Math.round(hAt(p[0], p[1]) * 10)))
sec('nv', Float32Array.from(nv)); sec('ni', Uint16Array.from(ni)); sec('keep', keep); sec('ringLen', Uint16Array.from(rings, (r) => r.length)); sec('ring', delta(Uint16Array.from(rings.flat())))
const mod = (a) => ((a % Math.PI) + Math.PI) % Math.PI
sec('bx', Uint16Array.from(put, (b) => Math.round(b.x * Q))); sec('by', Uint16Array.from(put, (b) => Math.round(b.y * Q))); sec('bg', Uint16Array.from(put, (b) => Math.round(b.g * 10))); sec('bh', Uint16Array.from(put, (b) => Math.round(b.h * 10)))
sec('bw', Uint8Array.from(put, (b) => Math.round(b.w * 32))); sec('bd', Uint8Array.from(put, (b) => Math.round(b.d * 32))); sec('ba', Uint8Array.from(put, (b) => Math.round((mod(b.a) / Math.PI) * 256) % 256)); sec('bt', Uint8Array.from(put, (b) => b.t)); sec('bp', Uint8Array.from(put, (b) => b.p))
sec('tx', Uint16Array.from(trees, (t) => Math.round(t[0] * Q))); sec('ty', Uint16Array.from(trees, (t) => Math.round(t[1] * Q))); sec('tg', Uint16Array.from(trees, (t) => Math.round(t[2] * 10))); sec('ts', Uint8Array.from(trees, (t) => Math.round(t[3] * 100))); sec('tp', Uint8Array.from(trees, (t) => t[4]))
{ // 地方編號圖：每行 [編號, 長度] 接着寫；水塘 = 編號不變，另外在 mask 裏
  const k = 2, a = await idOf(k), r = []
  for (let i = 0; i < a.length; ) { let n = 1; while (i + n < a.length && a[i + n] === a[i] && n < 65535) n++; r.push(a[i], n); i += n }
  head.idw = map.width * k; head.idh = map.height * k; sec('id', Uint16Array.from(r))
}
head.places = places.map((p) => p.id)
const js = Buffer.from(JSON.stringify(head)), len = Buffer.alloc(4); len.writeUInt32LE(js.length)
const bin = zlib.gzipSync(Buffer.concat([len, js, Buffer.alloc((4 - (js.length % 4)) % 4, 32), ...parts]), { level: 9 })
fs.writeFileSync(OUT + 'city.bin', bin)
// 三張灰階疊成一張（黑白圖不會像彩色圖那樣糊掉顏色）
const stack = async (list, w, file, q) => { const h = Math.round((w * H) / W); const im = await Promise.all(list.map((f) => sharp(Buffer.from(Uint8Array.from({ length: W * H }, (_, i) => Math.max(0, Math.min(255, Math.round(f(i) * 255))))), { raw: { width: W, height: H, channels: 1 } }).resize(w, h, { kernel: 'cubic' }).toColourspace('b-w').raw().toBuffer())); await sharp(Buffer.concat(im), { raw: { width: w, height: h * im.length, channels: 1 } }).webp({ quality: q, effort: 6, smartSubsample: false }).toFile(OUT + file); return h }
await stack([(i) => nx[i] * 0.5 + 0.5, (i) => ny[i] * 0.5 + 0.5, (i) => ao[i]], 2048, 'relief.webp', 82)
// 離岸多遠：陸地往外糊開
const lf = Float32Array.from(land, (v, i) => (lake[i] ? 0 : v / 255)), s1 = blur(lf, 6), s2 = blur(lf, 22)
await stack([(i) => Math.sqrt(city[i]), (i) => (land[i] > 100 ? (lake[i] ? 1 : 0.5 + 0.0 * s1[i]) : Math.min(0.48, s1[i] * 0.55 + s2[i] * 0.4)), (i) => wood[i]], 1024, 'mask.webp', 80)
say('完', ['city.bin', 'relief.webp', 'mask.webp'].map((f) => f + ' ' + (fs.statSync(OUT + f).size / 1024).toFixed(0) + ' KB').join('，'))
