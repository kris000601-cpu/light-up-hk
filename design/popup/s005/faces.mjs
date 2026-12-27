// 電車、唐樓、地面、天空的貼圖。由 Gemini 的圖裏量出每一面的外框 → 裁好 → 拼成 tram / bld 兩張；順便出「亮燈」圖
// 用法：node design/popup/s005/faces.mjs → tools/.cache/3d/out/{tram,bld,page,sky,lit-*}.png、faces.json
import fs from 'node:fs'
import sharp from 'sharp'
import { pack } from '../pack.mjs'
import { SIDE, B } from './guides.mjs'
const ART = 'tools/.cache/3d/art', OUT = 'tools/.cache/3d/out'
const load = async (n) => { const { data, info } = await sharp(`${ART}/${n}.png`).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height, n } }
// 在一塊範圍內找墨水的外框（最大一塊的行列，避開雜點）：某行 / 列墨水夠多才算
function bbox(S, [x0, y0, x1, y1], min = 0.25) {
  x0 = Math.max(0, x0 | 0); y0 = Math.max(0, y0 | 0); x1 = Math.min(S.w, x1 | 0); y1 = Math.min(S.h, y1 | 0)
  const col = new Float64Array(x1 - x0), row = new Float64Array(y1 - y0)
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * S.w + x) * 3, r = S.data[i], g = S.data[i + 1], b = S.data[i + 2]; if (Math.min(r, g, b) < 170 && !(r > 200 && g < 90 && b > 200)) { col[x - x0]++; row[y - y0]++ } }
  const rng = (a, n) => { let i = 0, j = a.length - 1; while (a[i] < n * min) i++; while (a[j] < n * min) j--; return [i, j + 1] }
  const [a, b] = rng(col, (y1 - y0) * 0.8), [c, d] = rng(row, (x1 - x0) * 0.8)
  return { left: x0 + a, top: y0 + c, width: b - a, height: d - c }
}
const near = (r, m) => [r[0] - m, r[1] - m, r[0] + r[2] + m, r[1] + r[3] + m]

// ---- 電車 ----
const ts = await load('tram-sides'), tf = await load('tram-front'), tb = await load('tram-back'), ro = await load('roofs')
const ks = ts.w / 1494, ke = tf.h / 1008, kr = ro.w / 1344
const W = SIDE.w * SIDE.u, H = SIDE.h * SIDE.u
const faces = {
  door: { S: ts, box: bbox(ts, near([SIDE.ox * ks, SIDE.oy[0] * ks, W * ks, H * ks], 30)), size: [972, 720], at: 'tram' },
  off: { S: ts, box: bbox(ts, near([SIDE.ox * ks, SIDE.oy[1] * ks, W * ks, H * ks], 30)), size: [972, 720], at: 'tram' },
  front: { S: tf, box: bbox(tf, near([90 * ke, 64 * ke, 556.6 * ke, 880 * ke], 34)), size: [540, 900], at: 'tram' },
  back: { S: tb, box: bbox(tb, near([(1344 - 90 - 556.6) * ke - (2336 - 1967) * 1.25, 64 * ke, 556.6 * ke, 880 * ke], 34)), size: [432, 720], at: 'tram' },
  troof: { S: ro, box: bbox(ro, near([132 * kr, 60 * kr, 1080 * kr, 440 * kr], 14)), size: [810, 360], at: 'tram' },
}
// ---- 唐樓 ----
const fl = await load('b-fronts-l'), fr = await load('b-fronts-r'), bs = await load('b-sides')
const kf = fl.h / 1344, kb = bs.w / 1344, U = 230, px = 226 // 每單位像素
B.forEach((b, i) => {
  const S = i === 2 ? fr : fl, off = i === 2 ? (2336 - 1967) * 1.25 : 0
  faces[`f${b.id}`] = { S, box: bbox(S, near([(80 + i * (2.1 * U + 92)) * kf - off, (1250 - b.h * U) * kf, 2.1 * U * kf, b.h * U * kf], 26), 0.4), size: [Math.round(1.9 * px), Math.round(b.h * px)], at: 'bld' }
  const sw = 0.93 * 1.35 * U
  faces[`s${b.id}`] = { S: bs, box: bbox(bs, near([(150 + i * (sw + 110)) * kb, (1250 - b.h * U) * kb, sw * kb, b.h * U * kb], 14), 0.55), size: [Math.round(1.07 * px), Math.round(b.h * px)], at: 'bld' }
  faces[`r${b.id}`] = { S: ro, box: bbox(ro, near([(60 + (i % 2) * 632) * kr, (600 + (i >> 1) * 340) * kr, 590 * kr, 262 * kr], 12), 0.4), size: [Math.round(1.9 * px), Math.round(1.07 * px)], at: 'bld' }
})
for (const [k, f] of Object.entries(faces)) console.log(k.padEnd(6), JSON.stringify(f.box), (f.box.width / f.box.height).toFixed(3), '→', (f.size[0] / f.size[1]).toFixed(3))

// 車頭那張偏黃綠：把綠色部分的色調拉近車身
async function tile(k, f) {
  const { data, info } = await sharp(f.S.data, { raw: { width: f.S.w, height: f.S.h, channels: 3 } }).extract(f.box).resize(f.size[0], f.size[1], { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true })
  if (k === 'front') for (let i = 0; i < data.length; i += 3) { const r = data[i], g = data[i + 1], b = data[i + 2]; if (g > r + 12 && g > b + 30) { const t = Math.min(1, (g - b - 30) / 60); data[i] = r + (r * 0.72 - r) * t; data[i + 2] = b + (Math.min(255, b * 1.1 + 6) - b) * t; data[i + 1] = g + (g * 0.96 - g) * t } }
  // 圓角外的白紙（電車四角）補成墨藍邊，立體時才不會露白
  if (['door', 'off', 'front', 'back', 'troof'].includes(k)) { const [w, h] = f.size
    for (const [sx, sy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) for (let y = 0; y < 70; y++) for (let x = 0; x < 70 - y; x++) { const X = sx ? w - 1 - x : x, Y = sy ? h - 1 - y : y, i = (Y * w + X) * 3; if (Math.min(data[i], data[i + 1], data[i + 2]) > 205) { data[i] = 38; data[i + 1] = 50; data[i + 2] = 84 } } }
  return { data, w: info.width, h: info.height }
}
const SIZE = { tram: [2048, 1660], bld: [2048, 1536] }, json = { size: SIZE, uv: {} }, pix = {}
for (const [k, f] of Object.entries(faces)) pix[k] = await tile(k, f)
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
for (const at of ['tram', 'bld']) {
  const [AW, AH] = SIZE[at], list = Object.entries(faces).filter(([, f]) => f.at === at), { pos, low } = pack(list.map(([id, f]) => ({ id, w: f.size[0], h: f.size[1] })), AW, AH, 8)
  const lit = Buffer.alloc((AW / 2) * (AH / 2) * 3) // R = 窗的多少、G = 第幾個亮
  for (const [k, f] of list) {
    const [x, y] = pos[k], [w, h] = f.size, P = pix[k].data
    json.uv[k] = [x / AW, y / AH, w / AW, h / AH]
    if (k === 'troof' || k[0] === 'r') continue
    // 窗 = 版樣裏的窗位（比例座標）× 真的是藍白色的像素
    for (const r of windows(k)) { const g = 20 + rnd() * 220, on = at === 'tram' || r.shop || rnd() < 0.72
      if (!on) continue
      for (let Y = Math.floor(r.y * h); Y < (r.y + r.h) * h; Y++) for (let X = Math.floor(r.x * w); X < (r.x + r.w) * w; X++) { const i = (Y * w + X) * 3, R = P[i], G2 = P[i + 1], B2 = P[i + 2], j = (((y + Y) >> 1) * (AW / 2) + ((x + X) >> 1)) * 3
        const v = r.shop ? 110 : B2 > R + 6 && B2 > 95 ? 255 : Math.min(R, G2, B2) > 200 ? 235 : 0
        if (v) { lit[j] = Math.max(lit[j], v); lit[j + 1] = g } else if (!lit[j + 1]) lit[j + 1] = g } }
  }
  await sharp({ create: { width: AW, height: AH, channels: 3, background: '#26335a' } }).composite(await Promise.all(list.map(async ([k, f]) => ({ input: await sharp(pix[k].data, { raw: { width: f.size[0], height: f.size[1], channels: 3 } }).png().toBuffer(), left: pos[k][0], top: pos[k][1] })))).png().toFile(`${OUT}/${at}.png`)
  await sharp(lit, { raw: { width: AW / 2, height: AH / 2, channels: 3 } }).blur(0.6).png().toFile(`${OUT}/lit-${at}.png`)
  console.log(at, '用到高', low, '/', AH)
}
function windows(k) {
  const out = [], add = (x, y, w, h, ox, oy, W2, H2, shop) => out.push({ x: (x - ox) / W2, y: (y - oy) / H2, w: w / W2, h: h / H2, shop })
  if (k === 'door' || k === 'off') {
    const row = (x0, x1, y, h, n, gap = 14) => { const w = (x1 - x0 - gap * (n - 1)) / n; for (let i = 0; i < n; i++) add(x0 + i * (w + gap), y, w, h, 0, 0, W, H) }
    row(38, W - 38, 92, 250, 8)
    if (k === 'door') { row(330, W - 330, 474, 200, 4); for (const x of [34, W - 34 - 158]) add(x + 14, 472, 130, 270, 0, 0, W, H) } else row(130, W - 130, 474, 200, 6)
  } else if (k === 'front' || k === 'back') {
    const w = 556.6, c = w - 68 - 236 - 28
    for (const [y, h] of [[110, 240], [480, 215]]) { add(34, y, 118, h, 0, 0, w, H); add(34 + 118 + 14, y, c, h, 0, 0, w, H); add(w - 34 - 118, y, 118, h, 0, 0, w, H) }
  } else {
    const b = B.find((q) => q.id === k[1]), front = k[0] === 'f', w = (front ? 2.1 : 0.93 * 1.35) * U, h = b.h * U, n = front ? 3 : 1, gf = 0.82 * U, fh = (h - gf - 30) / b.floors, ww = (w - 44 - 18 * (n - 1)) / n
    for (let f = 0; f < b.floors; f++) for (let i = 0; i < n; i++) add(22 + i * (ww + 18), 34 + f * fh, ww, fh - 44, 0, 0, w, h)
    add(22, h - gf + 66, front ? w * 0.6 - 30 : w - 44, gf - 74, 0, 0, w, h, true)
  }
  return out
}
// 給 Blender 用：電車每面窗的位置（比例座標）
json.win = Object.fromEntries(['door', 'off', 'front', 'back'].map((k) => [k, windows(k)]))
fs.writeFileSync(`${OUT}/faces.json`, JSON.stringify(json))

// ---- 地面：左後方的海改成碼頭街道（高樓站在上面、電車由那裏開出來）----
const kp = 1080 / 1344, un = 150 * kp, Px = (x) => Math.round((72 + x * 150) * kp), Py = (y) => Math.round((50 + y * 150) * kp)
const pg = sharp(`${ART}/page.png`), cut = (x, y, w, h) => sharp(`${ART}/page.png`).extract({ left: Px(x), top: Py(y), width: Math.round(w * un), height: Math.round(h * un) })
const row = (fx) => { const c = cut(fx, 8.98, 3.1, 0.9); return c }
const wall = await cut(5.73, 3.2, 0.42, 2.2).png().toBuffer()
const quay = await sharp(await pg.png().toBuffer()).composite([
  { input: await row(0.12).png().toBuffer(), left: Px(0.06), top: Py(0.02) }, { input: await row(1.6).flop().png().toBuffer(), left: Px(0.06), top: Py(0.88) },
  { input: await row(0.12).flop().png().toBuffer(), left: Px(0.06), top: Py(1.7) },
  { input: wall, left: Px(3.0), top: Py(0.04) },
]).png().toBuffer()
await sharp(quay).extract({ left: Px(0.05), top: Py(0.05), width: Math.round(7.9 * un), height: Math.round(9.9 * un) }).resize(1024, 1280, { fit: 'fill' }).png().toFile(`${OUT}/page.png`)
await sharp(`${ART}/sky.png`).extract({ left: 6, top: 6, width: 1068, height: 1335 }).resize(1024, 1280, { fit: 'fill' }).png().toFile(`${OUT}/sky.png`)
