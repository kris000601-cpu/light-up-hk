// 交給 Chris 之前自己先檢查：把插畫套上一張「站着一個人」的假相片，看實際分享出去的樣子
// （單看插畫看不出的問題在這裏才看得到，例如大佛坐在人的頭頂上）
// 用法：先跑 node tools/make-share-art.mjs，再 node design/share-art/scripts/check.mjs 輸出.jpg s082-crayon s024 …
import fs from 'node:fs'
import sharp from 'sharp'
const [out, ...ids] = process.argv.slice(2)
const manifest = JSON.parse(fs.readFileSync('src/data/share-art.json', 'utf8'))
const spots = JSON.parse(fs.readFileSync('data/spots.json', 'utf8'))
const W = 1080, H = 1920, w = 540, h = 960, gap = 20, cols = Math.min(4, ids.length)
const layers = []
for (const [n, id] of ids.entries()) {
  const r = manifest[id].win
  // 跟 src/lib/shareArt.ts 的 windowFor 一樣
  const x0 = Math.max(72, r.x + 36), y0 = Math.max(72, r.y + 36), x1 = Math.min(W - 72, r.x + r.w - 36), y1 = Math.min(H - 72, r.y + r.h - 36)
  const p = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 - 120 }
  const cx = p.x + p.w / 2, u = p.h / 10, b = p.y + p.h
  const photo = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#FBF8F0"/>
    <clipPath id="c">${manifest[id].arch ? `<path d="M${p.x} ${b}V${p.y + p.w / 2}a${p.w / 2} ${p.w / 2} 0 0 1 ${p.w} 0V${b}z"/>` : `<rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}"/>`}</clipPath>
    <g clip-path="url(#c)"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="#9DB3BF"/><rect x="${p.x}" y="${b - u * 2}" width="${p.w}" height="${u * 2}" fill="#8A8577"/>
    <circle cx="${cx}" cy="${b - u * 6.6}" r="${u * 0.95}" fill="#D9AE8C"/><path d="M${cx - u} ${b - u * 6.7}a${u} ${u * 1.05} 0 0 1 ${u * 2} 0z" fill="#2B2A2E"/>
    <path d="M${cx - u * 1.9} ${b}V${b - u * 4}q0 ${-u * 1.5} ${u * 1.9} ${-u * 1.5}t${u * 1.9} ${u * 1.5}V${b}z" fill="#52607A"/></g>
    <text x="${cx}" y="${b + 66}" text-anchor="middle" font-family="Microsoft JhengHei" font-weight="900" font-size="44" fill="#1E2B3C">${spots.find((x) => x.id === id.slice(0, 4))?.name ?? id}</text></svg>`)
  const card = await sharp(photo).composite([{ input: `public/share-art/${id}.webp` }]).png().toBuffer()
  layers.push({ input: await sharp(card).resize(w, h).toBuffer(), left: gap + (n % cols) * (w + gap), top: gap + Math.floor(n / cols) * (h + gap) })
}
await sharp({ create: { width: gap + cols * (w + gap), height: gap + Math.ceil(ids.length / cols) * (h + gap), channels: 3, background: '#CFC8B8' } }).composite(layers).jpeg({ quality: 88 }).toFile(out)
console.log('ok', out)
