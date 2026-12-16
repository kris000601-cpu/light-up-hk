// 版面示意圖：白底 765×1360 + 灰色長方形（相片放哪裏），發給 Gemini 看
// 用法：node design/share-art/scripts/guide.mjs tools/.cache/ref/guide-mid.png 0.17 0.30 0.83 0.76
import sharp from 'sharp'
const [out, x0, y0, x1, y1] = process.argv.slice(2)
const W = 765, H = 1360 // 比 Gemini 出的圖（1530 × 2720）小一半，取圖時不會跟它搞亂
const r = { left: Math.round(W * x0), top: Math.round(H * y0), width: Math.round(W * (x1 - x0)), height: Math.round(H * (y1 - y0)) }
const box = await sharp({ create: { width: r.width, height: r.height, channels: 3, background: '#d9d9d9' } }).png().toBuffer()
await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } }).composite([{ input: box, left: r.left, top: r.top }]).png().toFile(out)
console.log(out, r)
