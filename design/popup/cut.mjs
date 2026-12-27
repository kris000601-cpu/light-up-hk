// 剪紙：由白底的圖裏把每件東西剪出來 → 輪廓（多邊形）+ 拼成一張貼圖
// 用法：node design/popup/cut.mjs s005 → tools/.cache/3d/out/{atlas.png, cut.json, _check.jpg}
import fs from 'node:fs'
import sharp from 'sharp'
import { pack } from './pack.mjs'
const spot = process.argv[2] ?? 's005'
const { CUT, ART, ATLAS } = await import(`./${spot}/scene.mjs`)
const OUT = 'tools/.cache/3d/out'
fs.mkdirSync(OUT, { recursive: true })
const PAPER = [252, 250, 244]

// ---- 圖形小工具：n = w*h 的 Uint8Array（0/1） ----
function dist(mask, w, h) { // 到最近的 1 有多遠（近似歐氏，兩遍掃描）
  const D = new Float32Array(w * h).fill(1e6), a = 1, b = Math.SQRT2
  for (let i = 0; i < w * h; i++) if (mask[i]) D[i] = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let d = D[i]
    if (x) d = Math.min(d, D[i - 1] + a); if (y) { d = Math.min(d, D[i - w] + a); if (x) d = Math.min(d, D[i - w - 1] + b); if (x < w - 1) d = Math.min(d, D[i - w + 1] + b) } D[i] = d }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) { const i = y * w + x; let d = D[i]
    if (x < w - 1) d = Math.min(d, D[i + 1] + a); if (y < h - 1) { d = Math.min(d, D[i + w] + a); if (x < w - 1) d = Math.min(d, D[i + w + 1] + b); if (x) d = Math.min(d, D[i + w - 1] + b) } D[i] = d }
  return D
}
function label(mask, w, h) { // 連通區
  const L = new Int32Array(w * h), st = [], sizes = [0]; let n = 0
  for (let s = 0; s < w * h; s++) if (mask[s] && !L[s]) { L[s] = ++n; st.push(s); let c = 0
    while (st.length) { const i = st.pop(), x = i % w; c++; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && mask[j] && !L[j]) { L[j] = n; st.push(j) } }
    sizes.push(c) }
  return { L, n, sizes }
}
function blur(f, w, h, r) { // 三次盒式模糊 ≈ 高斯
  let a = Float32Array.from(f), b = new Float32Array(w * h)
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < h; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * w + Math.max(0, Math.min(w - 1, x))]; for (let x = 0; x < w; x++) { b[y * w + x] = s / (2 * r + 1); s += a[y * w + Math.min(w - 1, x + r + 1)] - a[y * w + Math.max(0, x - r)] } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += b[Math.max(0, Math.min(h - 1, y)) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / (2 * r + 1); s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x] } }
  }
  return a
}
function contours(f, w, h, t = 0.50013) { // marching squares，邊上線性插值 → 閉合折線
  const seg = new Map(), V = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : f[y * w + x])
  for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
    const a = V(x, y), b = V(x + 1, y), c = V(x + 1, y + 1), d = V(x, y + 1), k = (a > t) | ((b > t) << 1) | ((c > t) << 2) | ((d > t) << 3)
    if (!k || k === 15) continue
    const T = [x + (t - a) / (b - a), y, `h${x},${y}`], R = [x + 1, y + (t - b) / (c - b), `v${x + 1},${y}`], B = [x + (t - d) / (c - d), y + 1, `h${x},${y + 1}`], Lf = [x, y + (t - a) / (d - a), `v${x},${y}`]
    const E = { 1: [[Lf, T]], 2: [[T, R]], 3: [[Lf, R]], 4: [[R, B]], 5: [[Lf, T], [R, B]], 6: [[T, B]], 7: [[Lf, B]], 8: [[B, Lf]], 9: [[B, T]], 10: [[T, R], [B, Lf]], 11: [[B, R]], 12: [[R, Lf]], 13: [[R, T]], 14: [[T, Lf]] }[k]
    for (const [p, q] of E) seg.set(p[2], [p, q])
  }
  const out = []
  while (seg.size) { const [k0] = seg.keys(); let k = k0; const line = []; while (seg.has(k)) { const [p, q] = seg.get(k); seg.delete(k); line.push([p[0], p[1]]); k = q[2] } if (line.length > 8) out.push(line) }
  return out
}
const area = (p) => p.reduce((s, [x, y], i) => { const [a, b] = p[(i + 1) % p.length]; return s + x * b - a * y }, 0) / 2
function rdp(p, e) {
  if (p.length < 3) return p
  const [a, b] = [p[0], p.at(-1)], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9; let m = 0, k = 0
  for (let i = 1; i < p.length - 1; i++) { const d = L < 1e-6 ? Math.hypot(p[i][0] - a[0], p[i][1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[i][1]) - (a[0] - p[i][0]) * (b[1] - a[1])) / L; if (d > m) { m = d; k = i } }
  return m > e ? [...rdp(p.slice(0, k + 1), e).slice(0, -1), ...rdp(p.slice(k), e)] : [a, b]
}
const simplify = (p, e) => { const h = p.length >> 1; return [...rdp(p.slice(0, h + 1), e).slice(0, -1), ...rdp([...p.slice(h), p[0]], e).slice(0, -1)] }

// ---- 逐件剪 ----
const sheets = {}, pieces = []
for (const c of CUT) {
  if (!sheets[c.src]) {
    const { data, info } = await sharp(`${ART}/${c.src}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true })
    const { width: w, height: h } = info, ink = new Uint8Array(w * h)
    for (let i = 0; i < w * h; i++) { const r = data[i * 3], g = data[i * 3 + 1], b = data[i * 3 + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b)
      const pink = r > 200 && g < 90 && b > 200 // 截圖右邊的桃紅底
      ink[i] = !pink && (mx < 190 || mx - mn > 34) ? 1 : 0 }
    // 桃紅旁邊幾像素不算
    for (let y = 0; y < h; y++) for (let x = w - 60; x < w; x++) if (data[(y * w + Math.min(w - 1, x + 6)) * 3 + 1] < 90 && data[(y * w + Math.min(w - 1, x + 6)) * 3] > 200 && data[(y * w + Math.min(w - 1, x + 6)) * 3 + 2] > 200) ink[y * w + x] = 0
    const { L, sizes } = label(ink, w, h)
    for (let i = 0; i < w * h; i++) if (sizes[L[i]] < 40) ink[i] = 0 // 雜點
    sheets[c.src] = { data, w, h, ink }
  }
  const S = sheets[c.src], [bx, by, bw, bh] = c.box, P = 30
  const x0 = Math.max(0, bx - P), y0 = Math.max(0, by - P), w = Math.min(S.w, bx + bw + P) - x0, h = Math.min(S.h, by + bh + P) - y0
  const ink = new Uint8Array(w * h)
  for (let y = Math.max(0, by - y0); y < Math.min(h, by + bh - y0); y++) for (let x = Math.max(0, bx - x0); x < Math.min(w, bx + bw - x0); x++) ink[y * w + x] = S.ink[(y + y0) * S.w + x + x0]
  const B = c.border ?? 11, D = dist(ink, w, h), body = new Uint8Array(w * h)
  for (let i = 0; i < w * h; i++) body[i] = D[i] <= B ? 1 : 0
  // 填洞：小洞是紙，大洞（c.holes 以上）才剪穿
  const out = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) out[i] = body[i] ? 0 : 1
  const lb = label(out, w, h), edge = new Set(); for (let x = 0; x < w; x++) { edge.add(lb.L[x]); edge.add(lb.L[(h - 1) * w + x]) } for (let y = 0; y < h; y++) { edge.add(lb.L[y * w]); edge.add(lb.L[y * w + w - 1]) }
  for (let i = 0; i < w * h; i++) { const l = lb.L[i]; if (l && !edge.has(l) && !(c.holes && lb.sizes[l] > c.holes)) body[i] = 1 }
  const main = label(body, w, h); let best = 1; for (let k = 1; k <= main.n; k++) if (main.sizes[k] > main.sizes[best]) best = k
  for (let i = 0; i < w * h; i++) if (main.L[i] !== best) body[i] = 0
  const f = blur(body, w, h, 3)
  // 底邊剪平：站在紙上的東西，由墨線最底一行再留一點白邊
  if (c.flat !== false) { let bot = 0; for (let y = 0; y < h; y++) { let n = 0; for (let x = 0; x < w; x++) n += ink[y * w + x]; if (n > (c.flatN ?? 12)) bot = y } const cut = bot + 2; for (let y = cut; y < h; y++) for (let x = 0; x < w; x++) f[y * w + x] = 0 }
  const loops = contours(f, w, h).map((p) => simplify(p, c.eps ?? 0.7)).filter((p) => p.length > 3 && Math.abs(area(p)) > 60).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))
  const xs = loops[0].map((p) => p[0]), ys = loops[0].map((p) => p[1]), X0 = Math.floor(Math.min(...xs)), Y0 = Math.floor(Math.min(...ys)), W = Math.ceil(Math.max(...xs)) - X0, H = Math.ceil(Math.max(...ys)) - Y0
  // 像素：近白的變成紙色，框外的別的東西不要
  const px = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y + Y0) * w + x + X0, s = ((y + Y0 + y0) * S.w + x + X0 + x0) * 3, near = D[i] < 5
    for (let k = 0; k < 3; k++) px[(y * W + x) * 3 + k] = near ? Math.round((S.data[s + k] * PAPER[k]) / 255) : PAPER[k] }
  pieces.push({ id: c.id, W, H, px, loops: loops.map((l) => l.map(([x, y]) => [x - X0, y - Y0])), scale: c.res ?? 1 })
  console.log(c.id.padEnd(9), `${W}x${H}`, '點', loops.map((l) => l.length).join('+'))
}

// ---- 拼圖 ----
const [AW, AH] = ATLAS
const items = pieces.map((p) => ({ id: p.id, w: Math.round(p.W * p.scale), h: Math.round(p.H * p.scale), p }))
const { pos, low } = pack(items, AW, AH)
const comp = [], json = {}
for (const { id, w, h, p } of items) {
  const [x, y] = pos[id]
  comp.push({ input: await sharp(p.px, { raw: { width: p.W, height: p.H, channels: 3 } }).resize(w, h, { fit: 'fill' }).png().toBuffer(), left: x, top: y })
  json[id] = { w: p.W, h: p.H, loops: p.loops.map((l) => l.map(([a, b]) => [+a.toFixed(2), +b.toFixed(2)])), uv: [x / AW, y / AH, w / AW, h / AH] }
}
await sharp({ create: { width: AW, height: AH, channels: 3, background: { r: PAPER[0], g: PAPER[1], b: PAPER[2] } } }).composite(comp).png().toFile(`${OUT}/atlas.png`)
fs.writeFileSync(`${OUT}/cut.json`, JSON.stringify(json))
const lines = Object.values(json).map((p) => p.loops.map((l) => `<path d="M${l.map(([a, b]) => `${(p.uv[0] * AW + (a / p.w) * p.uv[2] * AW).toFixed(1)} ${(p.uv[1] * AH + (b / p.h) * p.uv[3] * AH).toFixed(1)}`).join('L')}Z" fill="none" stroke="#f0f" stroke-width="2"/>`).join('')).join('')
await sharp(await sharp(`${OUT}/atlas.png`).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${AW}" height="${AH}">${lines}</svg>`) }]).png().toBuffer()).resize(1500).jpeg({ quality: 85 }).toFile(`${OUT}/_check.jpg`)
console.log('用到高', low, '/', AH)
