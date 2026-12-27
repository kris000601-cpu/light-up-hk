// 抹掉畫裏亂寫的字（只抹跟底色不同的筆畫，底色和蠟筆紋理留着）；座標用 756 × 1344 的原圖
// 用法：node design/share-art/scripts/unink.mjs s052 x,y,w,h [x,y,w,h …]（之後跑 take.mjs）
import sharp from 'sharp'
const [id, ...boxes] = process.argv.slice(2)
const p = `tools/.cache/gen/${id}.png`
const { data, info } = await sharp(p).removeAlpha().raw().toBuffer({ resolveWithObject: true })
const W = info.width
for (const b of boxes) {
  const [x, y, w, h] = b.split(',').map(Number)
  const med = [0, 1, 2].map((c) => { const v = []; for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) v.push(data[((y + j) * W + x + i) * 3 + c]); v.sort((a, z) => a - z); return v[Math.floor(v.length * 0.7)] })
  const ink = new Uint8Array(w * h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = ((y + j) * W + x + i) * 3; const d = Math.hypot(data[k] - med[0], data[k + 1] - med[1], data[k + 2] - med[2]); if (d > 34) for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const X = i + a, Y = j + c; if (X >= 0 && Y >= 0 && X < w && Y < h) ink[Y * w + X] = 1 } }
  const src = Buffer.from(data)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    if (!ink[j * w + i]) continue
    let n = 0, s = [0, 0, 0]
    for (let r = 2; r < 12 && n < 6; r++) for (let a = -r; a <= r; a++) for (let c = -r; c <= r; c++) { const X = i + a, Y = j + c; if (X < 0 || Y < 0 || X >= w || Y >= h || ink[Y * w + X]) continue; const k = ((y + Y) * W + x + X) * 3; n++; for (let q = 0; q < 3; q++) s[q] += src[k + q] }
    const k = ((y + j) * W + x + i) * 3
    for (let q = 0; q < 3; q++) data[k + q] = n ? s[q] / n : med[q]
  }
}
await sharp(data, { raw: { width: W, height: info.height, channels: 3 } }).png().toFile(p)
console.log('抹好', id)
