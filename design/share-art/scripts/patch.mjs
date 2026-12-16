// node patch.mjs <id> x y w h dx dy：用旁邊（位移 dx,dy）那塊蓋掉一小塊，邊緣羽化
import sharp from 'sharp'
const [id, ...n] = process.argv.slice(2); const [x, y, w, h, dx, dy] = n.map(Number)
const p = `tools/.cache/gen/${id}.png`
const src = await sharp(p).extract({ left: x + dx, top: y + dy, width: w, height: h }).removeAlpha().toBuffer()
const m = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="black"/><rect x="5" y="5" width="${w - 10}" height="${h - 10}" rx="5" fill="white"/></svg>`)).blur(2.5).greyscale().toColourspace('b-w').raw().toBuffer()
const patch = await sharp(src).joinChannel(m, { raw: { width: w, height: h, channels: 1 } }).png().toBuffer()
const buf = await sharp(p).composite([{ input: patch, left: x, top: y }]).png().toBuffer()
await sharp(buf).toFile(p); console.log('補好', id)
