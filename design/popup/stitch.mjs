// 把 Chrome 分塊截的屏拼回一張（不碰剪貼板：Chris 用着電腦時，Chrome 寫不到剪貼板，還會蓋掉他複製的東西）
// 用法：node design/popup/stitch.mjs <名> <原闊> <原高> 第一塊.jpg 第二塊.jpg …（由上到下，圖在左邊、右邊是桃紅色）
import sharp from 'sharp'
import path from 'node:path'
const [name, W, H, ...f] = process.argv.slice(2)
const w = +W, h = +H, out = `tools/.cache/3d/art/${name}.png`
const DIR = process.env.BLOBS ?? path.join(process.env.USERPROFILE, '.claude/projects/D--Claude-ExploreHK/a6d5219a-dad1-4dc9-b335-c22771269c8a/tool-results')
const S = 2, tiles = []
for (const [i, x] of f.entries()) {
  const p = path.join(DIR, x.startsWith('mcp') ? x : `mcp-claude-in-chrome-blob-${x}.jpg`)
  const m = await sharp(p).metadata()
  const need = (w / (h / f.length)) * m.height // 每塊高 = 原圖高 / 塊數；比屏幕闊一點點時右邊會少幾像素（白邊），照比例放、不拉伸
  const cw = Math.min(m.width, Math.round(need))
  const y0 = Math.round((i * h * S) / f.length), y1 = Math.round(((i + 1) * h * S) / f.length)
  tiles.push({ input: await sharp(p).extract({ left: 0, top: 0, width: cw, height: m.height }).resize(Math.min(w * S, Math.round((cw / need) * w * S)), y1 - y0, { fit: 'fill', kernel: 'lanczos3' }).png().toBuffer(), left: 0, top: y0 })
}
const big = await sharp({ create: { width: w * S, height: h * S, channels: 3, background: '#fff' } }).composite(tiles).png().toBuffer()
await sharp(big).resize(Math.round(w * 1.25), Math.round(h * 1.25)).png().toFile(out)
await sharp(out).resize(1000, 1000, { fit: 'inside' }).jpeg({ quality: 80 }).toFile(`tools/.cache/3d/art/_${name}.jpg`)
console.log(out, Math.round(w * 1.25), Math.round(h * 1.25))
