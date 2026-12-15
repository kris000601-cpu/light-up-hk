// 每個景點拼一張對比圖（左淡蠟筆、右濃蠟筆），方便直接在對話裏發給 Chris 看
// 用法：node design/share-art/scripts/pairs.mjs 輸出文件夾 s001=太平山頂 s023=尖沙咀鐘樓 …
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
const [out, ...list] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const w = 720, h = 1280, gap = 24, top = 96, W = w * 2 + gap * 3, H = h + top + gap
for (const [n, item] of list.entries()) {
  const [id, name] = item.split('=')
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${top}"><g font-family="Microsoft JhengHei" font-weight="bold" fill="#1E2B3C" font-size="36"><text x="${gap}" y="62">${n + 1}　${name}　淡蠟筆</text><text x="${gap * 2 + w}" y="62">濃蠟筆</text></g></svg>`)
  const layers = [{ input: label, left: 0, top: 0 }]
  for (const [i, f] of [`${id}.jpg`, `${id}-crayon.jpg`].entries())
    layers.push({ input: await sharp(`design/share-art/raw/${f}`).resize(w, h, { fit: 'cover' }).toBuffer(), left: gap + i * (w + gap), top })
  await sharp({ create: { width: W, height: H, channels: 3, background: '#E4DED0' } }).composite(layers).jpeg({ quality: 90 }).toFile(`${out}/${n + 1}-${name}.jpg`)
}
console.log('ok', list.length)
