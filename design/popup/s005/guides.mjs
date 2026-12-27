// 堅尼地城海旁立體書：每張圖的版樣（位置、大小準確），發給 Gemini 照着位置重畫成濃蠟筆
// 用法：node design/popup/s005/guides.mjs → tools/.cache/3d/g-*.png
import fs from 'node:fs'
import sharp from 'sharp'
const OUT = 'tools/.cache/3d'
fs.mkdirSync(OUT, { recursive: true })

const N = '#1d2747' // 描邊
const R = (x, y, w, h, f, r = 0, sw = 5) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" stroke="${N}" stroke-width="${sw}"/>`
const C = (x, y, r, f, sw = 5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" stroke="${N}" stroke-width="${sw}"/>`
const win = (x, y, w, h, r = 8) => R(x, y, w, h, '#7d93b8', r)
const svg = (w, h, body, bg = '#fff') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${bg}"/>${body}</svg>`

const G = '#2f8b3c' // 電車綠

// ---- 電車。車身比例：長 2.7 × 高 2.0 × 闊 1.1（單位 → 版樣上 1 單位 = u 像素） ----
// 側面照真車（綠色 54 號）：上層 8 個窗、窗頂有一格小氣窗；門只在車身左邊（車頭在圖的左端），前後各一道，中間 4 個窗
export const SIDE = { u: 440, w: 2.7, h: 2.0, ox: 153, oy: [66, 1046] }
function side(ox, oy, door) {
  const u = SIDE.u, W = SIDE.w * u, H = SIDE.h * u
  let s = R(ox, oy, W, H, G, 34, 9)
  const row = (x0, x1, y, h, k, gap = 14) => {
    const w = (x1 - x0 - gap * (k - 1)) / k
    for (let i = 0; i < k; i++) s += win(x0 + i * (w + gap), y, w, h, 14) + `<path d="M${x0 + i * (w + gap)} ${y + 58}h${w}" stroke="${N}" stroke-width="5"/>`
  }
  row(ox + 38, ox + W - 38, oy + 92, 250, 8)
  s += `<rect x="${ox + 6}" y="${oy + 392}" width="${W - 12}" height="24" fill="#f3e9c8" stroke="${N}" stroke-width="4"/>`
  const y2 = oy + 474
  if (door) {
    for (const x of [ox + 34, ox + W - 34 - 158]) s += R(x, y2 - 18, 158, H - y2 + oy - 36, '#24572f', 10) + win(x + 14, y2 - 2, 58, 270, 6) + win(x + 86, y2 - 2, 58, 270, 6)
    row(ox + 330, ox + W - 330, y2, 200, 4)
  } else row(ox + 130, ox + W - 130, y2, 200, 6)
  s += `<rect x="${ox + 6}" y="${oy + H - 44}" width="${W - 12}" height="36" fill="#33405e" stroke="${N}" stroke-width="4"/>`
  return s
}
const tramSides = svg(1494, 1992, side(153, 66, true) + side(153, 66 + 880 + 100, false))

// 車頭、車尾、車頂
function end(ox, oy, front) {
  const u = 440, W = 1.1 * u * 1.15, H = 2.0 * u
  let s = R(ox, oy, W, H, G, 40, 9)
  const m = 34, gap = 14, a = 118, c = W - m * 2 - a * 2 - gap * 2
  for (const y of [110, 480]) {
    s += win(ox + m, oy + y, a, y === 110 ? 240 : 215, 18) + win(ox + m + a + gap, oy + y, c, y === 110 ? 240 : 215, 14) + win(ox + W - m - a, oy + y, a, y === 110 ? 240 : 215, 18)
  }
  s += R(ox + W / 2 - 95, oy + 385, 190, 62, '#e9a62a', 8)
  if (front) {
    s += C(ox + 108, oy + 752, 46, '#fff') + C(ox + W - 108, oy + 752, 46, '#fff') + C(ox + 114, oy + 752, 22, N) + C(ox + W - 114, oy + 752, 22, N)
    s += C(ox + W / 2, oy + 764, 30, '#ffe27a')
  } else s += C(ox + 80, oy + 770, 20, '#d43a2a') + C(ox + W - 80, oy + 770, 20, '#d43a2a')
  s += `<rect x="${ox + 6}" y="${oy + H - 44}" width="${W - 12}" height="36" fill="#33405e" stroke="${N}" stroke-width="4"/>`
  return s
}
const tramEnds = svg(1344, 1008, end(90, 64, true) + end(1344 - 90 - 556.6, 64, false))

// ---- 唐樓：三座，每座兩面（向海 = 側面、向前 = 正面）。1 單位 = 230 像素 ----
export const B = [
  { id: 'a', d: 0.93, h: 3.4, col: '#f2c12e', floors: 4 },
  { id: 'b', d: 0.93, h: 4.2, col: '#6cbf8e', floors: 5 },
  { id: 'c', d: 0.93, h: 3.0, col: '#ee7fa8', floors: 3 },
]
const FW = 2.1 // 正面闊
function facade(ox, by, w, h, b, k, shop) {
  const u = 230, W = w * u, H = h * u, oy = by - H
  let s = R(ox, oy, W, H, b.col, 0, 7)
  const gf = 0.82 * u, fh = (H - gf - 30) / b.floors, m = 22, gap = 18, ww = (W - m * 2 - gap * (k - 1)) / k
  for (let f = 0; f < b.floors; f++) for (let i = 0; i < k; i++) s += win(ox + m + i * (ww + gap), oy + 34 + f * fh, ww, fh - 44, 4)
  if (shop) {
    s += R(ox + 12, by - gf + 22, W - 24, 34, '#e2552f', 4) // 遮陽篷
    s += R(ox + 22, by - gf + 66, W * 0.6 - 30, gf - 74, '#9fb2cc', 4) + R(ox + W * 0.68, by - gf + 66, W * 0.26, gf - 70, '#8a5a34', 4)
  } else s += R(ox + 12, by - gf + 22, W - 24, 30, '#2f7f8b', 4) + R(ox + 22, by - gf + 62, W - 44, gf - 70, '#9fb2cc', 4)
  return s
}
const fronts = svg(1792, 1024 + 320, B.map((b, i) => facade(80 + i * (FW * 230 + 92), 1250, FW, b.h, b, 3, true)).join(''))
const sides = svg(1344, 1344, B.map((b, i) => facade(150 + i * (0.93 * 230 * 1.35 + 110), 1250, 0.93 * 1.35, b.h, b, 1, false)).join(''))

// ---- 地面：下面那頁由上往下看，8 × 10 單位，四周各留 40 像素。L 形的海、石壆、路 ----
const u = 150, ox = 72, oy = 50
const P = (x, y) => `${ox + x * u} ${oy + y * u}`
const loop = (r) => `M${P(2.8 - r, 4.85)} A${r * u} ${r * u} 0 0 1 ${P(2.8 + r, 4.85)} L${P(2.8 + r, 6.35)} A${r * u} ${r * u} 0 0 1 ${P(2.8 - r, 6.35)} Z`
const page = svg(1344, 1600 + 192, `
  <rect x="${ox}" y="${oy}" width="${8 * u}" height="${10 * u}" fill="#d9c8a4"/>
  <path d="M${P(0, 0)} H${ox + 8 * u} V${oy + 10 * u} H${ox + 6.1 * u} V${oy + 2.6 * u} Q${P(6.1, 2.1)} ${P(5.6, 2.1)} H${ox} Z" fill="#2f86c8"/>
  <path d="M${P(5.2, 0)} L${P(6.6, 0)} L${P(7.3, 10)} L${P(6.5, 10)} Z" fill="#f08a2c" opacity=".75"/>
  <path d="M${P(6.1, 10)} V${oy + 2.6 * u} Q${P(6.1, 2.1)} ${P(5.6, 2.1)} H${ox}" fill="none" stroke="#8d8a86" stroke-width="40"/>
  <path d="${loop(2.5)}" fill="#a9a29a" stroke="${N}" stroke-width="6"/>
  <path d="${loop(1.4)}" fill="#d9c8a4" stroke="${N}" stroke-width="6"/>
  <rect x="${ox}" y="${oy}" width="${8 * u}" height="${10 * u}" fill="none" stroke="${N}" stroke-width="4"/>`)

const RU = 400
const roofs = svg(1344, 1344, R(132, 60, 2.7 * RU, 1.1 * RU, G, 60, 8) + R(132 + 330, 60 + 110, 420, 220, '#4c5a78', 10) + R(132 + 60, 60 + 40, 2.7 * RU - 120, 30, '#256f30', 6) + R(132 + 60, 60 + 370, 2.7 * RU - 120, 30, '#256f30', 6)
  + B.map((b, i) => R(60 + (i % 2) * 632, 600 + (i >> 1) * 340, 590, 262, ['#d8b98a', '#c9d3cf', '#e6c0c8'][i], 0, 8)).join(''))
const all = { roofs, page, 'tram-sides': tramSides, 'tram-ends': tramEnds, 'b-fronts': fronts, 'b-sides': sides }
if (process.argv[1]?.endsWith('guides.mjs')) for (const [k, s] of Object.entries(all)) {
  await sharp(Buffer.from(s)).png().toFile(`${OUT}/g-${k}.png`)
  console.log(k, (await sharp(`${OUT}/g-${k}.png`).metadata()).width)
}
