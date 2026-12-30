// 由 design/logo/logo.png（1092 × 1092，方角，手機自己裁圓角）生成各尺寸圖示：npm run icons
// 瀏覽器分頁用的 public/favicon.svg 是另外手寫的簡化版（同一個形狀），不由這裏生成
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'design/logo/logo.png')
const out = (f) => path.join(root, 'public', f)

for (const [name, size] of [
  ['pwa-64x64.png', 64],
  ['apple-touch-icon-180x180.png', 180],
  ['pwa-192x192.png', 192],
  ['pwa-512x512.png', 512],
  ['maskable-icon-512x512.png', 512], // 安卓會裁成圓形：摺角在圓裏面，不用留邊
])
  await sharp(src)
    .resize(size, size)
    .removeAlpha()
    // 大張用 256 色（117 KB，不然紙紋令它有 400 多 KB，每個用戶都要離線存一份）
    .png(size > 200 ? { palette: true, quality: 92, effort: 10, dither: 0.6 } : { compressionLevel: 9 })
    .toFile(out(name))

// favicon.ico：一張 48 × 48 的 PNG 包成 ico，先裁好圓角
const S = 48
const mask = Buffer.from(`<svg width="${S}" height="${S}"><rect width="${S}" height="${S}" rx="${S * 0.2257}"/></svg>`)
const png = await sharp(src).resize(S, S).ensureAlpha().composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer()
const head = Buffer.alloc(22)
head.writeUInt16LE(1, 2)
head.writeUInt16LE(1, 4)
head[6] = head[7] = S
head.writeUInt16LE(1, 10)
head.writeUInt16LE(32, 12)
head.writeUInt32LE(png.length, 14)
head.writeUInt32LE(22, 18)
fs.writeFileSync(out('favicon.ico'), Buffer.concat([head, png]))
