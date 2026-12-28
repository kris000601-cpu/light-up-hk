// 沙盤的地形：地政總署 5 米數碼地形（ASC 文字，302 MB）→ 地圖座標的高度圖（每格 3 點，約 21 米）→ tools/.cache/city/dem.f32
//
// 沙盤的原始數據不入庫（太大），要重做時才下載，兩份都免費、註明「地政總署」就可以用：
//   地形  https://www.landsd.gov.hk/landsd_psi_data/SMO/data/Whole_HK_DTM_5m.zip（29 MB）解壓到 tools/.cache/home/dtm/raw/
//   樓    node tools/get-buildings.mjs
// 然後：node tools/build-dem.mjs → npm run city（約 20 秒）→ src/city/data.ts 的 CITY_V 加一
import fs from 'node:fs'
import proj4 from 'proj4'
import sharp from 'sharp'
const t0 = Date.now(), C = 'tools/.cache/city/'
const NC = 12751, NR = 9601, X0 = 799997.5, Y0 = 799997.5, CS = 5
let raw
if (fs.existsSync(C + 'dtm.u16')) raw = new Uint16Array(fs.readFileSync(C + 'dtm.u16').buffer.slice(0))
else {
  raw = new Uint16Array(NC * NR)
  const fd = fs.openSync('tools/.cache/home/dtm/raw/Whole_HK_DTM_5m.asc', 'r'), buf = Buffer.allocUnsafe(1 << 24)
  let pos = 0, line = 0, n = 0, v = 0, frac = 0, dig = false, neg = false, len
  while ((len = fs.readSync(fd, buf, 0, buf.length, null)) > 0) {
    pos = 0
    if (line < 6) while (line < 6) if (buf[pos++] === 10) line++
    for (; pos < len; pos++) {
      const c = buf[pos]
      if (c >= 48 && c <= 57) { dig = true; if (frac) { v += (c - 48) * frac; frac /= 10 } else v = v * 10 + c - 48 }
      else if (c === 46) frac = 0.1
      else if (c === 45) neg = true
      else if (dig) { raw[n++] = neg ? 0 : Math.round(v * 10); v = 0; frac = 0; dig = false; neg = false }
    }
  }
  if (dig) raw[n++] = Math.round(v * 10)
  console.log('讀到', n, '應有', NC * NR, (Date.now() - t0) / 1000)
  fs.writeFileSync(C + 'dtm.u16', raw)
}
const p = JSON.parse(fs.readFileSync('src/data/hkmap.json', 'utf8')).proj
proj4.defs('E', '+proj=tmerc +lat_0=22.3121333333333 +lon_0=114.178555555556 +k=1 +x_0=836694.05 +y_0=819069.8 +ellps=intl +towgs84=-162.619,-276.959,-161.764,-0.067753,2.243648,1.158828,-1.094246 +units=m +no_defs')
const toE = proj4('WGS84', 'E')
const K = 3, W = 3000, H = 2199
const ll = (mx, my) => [((mx - p.pad) / p.s + p.minX) / p.kx, -((my - p.pad) / p.s + p.minY)]
// 投影很平滑：每 20 格算一次，中間用內插
const G = 20, gw = Math.ceil(W / K / G) + 2, gh = Math.ceil(H / K / G) + 2, ge = new Float64Array(gw * gh * 2)
for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const [e, n] = toE.forward(ll(i * G, j * G)); ge[(j * gw + i) * 2] = e; ge[(j * gw + i) * 2 + 1] = n }
const out = new Float32Array(W * H)
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const mx = (x + 0.5) / K / G, my = (y + 0.5) / K / G, i = mx | 0, j = my | 0, fx = mx - i, fy = my - j, a = (j * gw + i) * 2, b = a + gw * 2
  const f = (k) => (ge[a + k] * (1 - fx) + ge[a + 2 + k] * fx) * (1 - fy) + (ge[b + k] * (1 - fx) + ge[b + 2 + k] * fx) * fy
  const c = Math.round((f(0) - X0) / CS - 0.5), r = Math.round(NR - (f(1) - Y0) / CS - 0.5)
  let s = 0, m = 0
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const cc = c + dx, rr = r + dy; if (cc >= 0 && rr >= 0 && cc < NC && rr < NR) { s += raw[rr * NC + cc]; m++ } }
  out[y * W + x] = m ? s / m / 10 : 0
}
fs.writeFileSync(C + 'dem.f32', new Uint8Array(out.buffer))
let mx = 0, mi = 0; for (let i = 0; i < out.length; i++) if (out[i] > mx) { mx = out[i]; mi = i }
console.log('最高', mx.toFixed(0), '米 在', ll((mi % W) / K, Math.floor(mi / W) / K).map((v) => v.toFixed(4)))
for (const [n, la, lo] of [['大帽山', 22.4108, 114.1246], ['鳳凰山', 22.2490, 113.9206], ['馬鞍山', 22.4080, 114.2475], ['太平山', 22.2759, 114.1455], ['獅子山', 22.3522, 114.1870], ['蚺蛇尖', 22.4330, 114.3690]]) { const X = Math.round(((lo * p.kx - p.minX) * p.s + p.pad) * K), Y = Math.round(((-la - p.minY) * p.s + p.pad) * K); let q = 0; for (let a = -12; a <= 12; a++) for (let b = -12; b <= 12; b++) q = Math.max(q, out[(Y + a) * W + X + b]); console.log(n, q.toFixed(0)) }
// 晕渲 + 地方界線：看對不對得準
const places = JSON.parse(fs.readFileSync('src/data/places.json', 'utf8')).places
const im = Buffer.alloc(W * H * 3)
for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x, gx = (out[i + 1] - out[i - 1]) / 42, gy = (out[i + W] - out[i - W]) / 42, l = 1 / Math.hypot(gx * 2, gy * 2, 1), s = Math.max(0, (gx * 2 * 0.6 + gy * 2 * 0.6 + 0.75) * l), v = out[i] < 0.3 ? 0 : 60 + 190 * s; im[i * 3] = im[i * 3 + 1] = v; im[i * 3 + 2] = out[i] < 0.3 ? 90 : v }
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W / K} ${H / K}">${places.map((q) => `<path d="${q.d}" fill="none" stroke="#ff3b20" stroke-width=".35"/>`).join('')}</svg>`
await sharp(im, { raw: { width: W, height: H, channels: 3 } }).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 88 }).toFile(C + 'dem.jpg')
console.log((Date.now() - t0) / 1000, '秒')
