// Gemini 原圖 PNG → 入庫用的 JPG
// 用法：node design/share-art/scripts/tojpg.mjs tools/.cache/gen/s086.png design/share-art/raw/s086.jpg
import sharp from 'sharp'
const [src, dst] = process.argv.slice(2)
await sharp(src).jpeg({ quality: 88, mozjpeg: true }).toFile(dst)
console.log('ok', dst)
