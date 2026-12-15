// 景點插畫邊框（2026-12-15 Chris：用 Gemini 畫一套插畫，邊框體現各景點的元素，中間放相片）。
// 用法：node tools/make-share-art.mjs
// 讀 design/share-art/raw/sNNN.jpg（Gemini 畫的原圖，白底、9:16、中間留白；同一景點的另一版叫 sNNN-名字.jpg，設計板並排比較），每張：
//   1. 縮到 1080 × 1920
//   2. 白底變透明（按「離白色多遠」算透明度，蠟筆的顆粒會透出下面的紙）
//   3. 找出中間的空白長方形（放相片的位置），寫進 src/data/share-art.json
//   4. 存成 public/share-art/sNNN.webp（App 分享時才下載，不放進離線緩存）
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const W = 1080
const H = 1920
const RAW = 'design/share-art/raw'
const OUT = 'public/share-art'
const MANIFEST = 'src/data/share-art.json'

fs.mkdirSync(OUT, { recursive: true })
const manifest = {}

for (const file of fs.readdirSync(RAW).filter((f) => /^s\d{3}(-[a-z]+)?\.(png|jpg)$/.test(f)).sort()) {
  const id = file.replace(/\.(png|jpg)$/, '')
  const { data } = await sharp(path.join(RAW, file)).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = Buffer.alloc(W * H * 4)
  const alpha = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) {
    const r = data[i * 3] / 255
    const g = data[i * 3 + 1] / 255
    const b = data[i * 3 + 2] / 255
    // 白色 → 透明：透明度 = 最暗那個通道離白色多遠；很淡的（紙的雜點、壓縮噪點）當透明
    let a = Math.max(1 - r, 1 - g, 1 - b)
    a = a < 0.05 ? 0 : Math.min(1, (a - 0.05) / 0.95)
    alpha[i] = a
    const un = (c) => (a ? Math.min(1, Math.max(0, (c - (1 - a)) / a)) : 0)
    out[i * 4] = Math.round(un(r) * 255)
    out[i * 4 + 1] = Math.round(un(g) * 255)
    out[i * 4 + 2] = Math.round(un(b) * 255)
    out[i * 4 + 3] = Math.round(a * 255)
  }
  manifest[id] = { win: emptyRect(alpha) }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 86, alphaQuality: 90, effort: 6 })
    .toFile(path.join(OUT, `${id}.webp`))
  const kb = Math.round(fs.statSync(path.join(OUT, `${id}.webp`)).size / 1024)
  console.log(id, manifest[id].win, `${kb} KB`)
}

fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n')
console.log(`寫好 ${Object.keys(manifest).length} 張 → ${OUT}/、${MANIFEST}`)

/**
 * 中間的空白長方形（在 1/8 大小的格子上找）：包住畫面中間那一點、裏面沒有畫東西的長方形裏，面積最大的那個。
 * 闊度至少要畫面的一半（不要又高又窄的一條）。
 */
function emptyRect(alpha) {
  const S = 8
  const gw = W / S
  const gh = H / S
  const occ = new Uint8Array(gw * gh)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[y * W + x] > 0.12) occ[((y / S) | 0) * gw + ((x / S) | 0)] = 1
  // 每一行的前綴和：一段格子有沒有東西，O(1) 查到
  const pre = new Int32Array(gh * (gw + 1))
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) pre[y * (gw + 1) + x + 1] = pre[y * (gw + 1) + x] + occ[y * gw + x]
  const rowEmpty = (y, x0, x1) => pre[y * (gw + 1) + x1 + 1] - pre[y * (gw + 1) + x0] === 0
  const cx = (gw / 2) | 0
  const cy = (gh * 0.46) | 0
  if (!rowEmpty(cy, cx, cx)) throw new Error('畫面中間有東西：要叫 Gemini 重畫')
  let best = null
  for (let x0 = cx; x0 >= 0; x0--) {
    if (!rowEmpty(cy, x0, cx)) break
    for (let x1 = cx; x1 < gw; x1++) {
      if (!rowEmpty(cy, x0, x1)) break
      if (x1 - x0 + 1 < gw * 0.5) continue
      let y0 = cy
      let y1 = cy
      while (y0 > 0 && rowEmpty(y0 - 1, x0, x1)) y0--
      while (y1 < gh - 1 && rowEmpty(y1 + 1, x0, x1)) y1++
      const area = (x1 - x0 + 1) * (y1 - y0 + 1)
      if (!best || area > best.area) best = { area, x0, x1, y0, y1 }
    }
  }
  if (!best) throw new Error('中間的空位太窄')
  return { x: best.x0 * S, y: best.y0 * S, w: (best.x1 - best.x0 + 1) * S, h: (best.y1 - best.y0 + 1) * S }
}
