// 把已下載的實景參考相拼成總覽（每個景點最多四張，一行兩個景點）
// 用法：node design/share-art/scripts/refsheet.mjs 總覽.jpg s008 s013 …
import sharp from 'sharp'
import fs from 'node:fs'
const [out, ...ids] = process.argv.slice(2)
const w = 250, h = 180, L = []
for (const [r, id] of ids.entries()) for (let n = 1; n <= 4; n++) {
  const col = (r % 2) * 4 + n - 1, top = Math.floor(r / 2) * (h + 26)
  if (n === 1) L.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="24"><text x="4" y="19" font-size="18" font-family="Arial">${id}</text></svg>`), left: col * (w + 4), top })
  const f = `tools/.cache/ref/${id}-${n}.jpg`
  if (fs.existsSync(f)) L.push({ input: await sharp(f).resize(w, h, { fit: 'cover' }).toBuffer(), left: col * (w + 4), top: top + 24 })
}
await sharp({ create: { width: 8 * (w + 4), height: Math.ceil(ids.length / 2) * (h + 26), channels: 3, background: '#fff' } }).composite(L).jpeg({ quality: 80 }).toFile(out)
