// 把幾個景點套上假相片的樣子拼成一張總覽（上排淡、下排濃），自己檢查、也直接發給 Chris
// 用法：node design/share-art/scripts/sheet.mjs 總覽.jpg s004 s006 …
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtempSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
const [out, ...ids] = process.argv.slice(2)
const tmp = mkdtempSync(path.join(os.tmpdir(), 'sheet-')), w = 420, h = 747, g = 16
const run = promisify(execFile), layers = []
const jobs = ids.flatMap((id, i) => [id, `${id}-crayon`].map((v, r) => [i, r, v]))
await Promise.all([0, 1, 2, 3].map(async () => {
  for (let j; (j = jobs.shift()); ) {
    const [i, r, v] = j
    const f = path.join(tmp, `${v}.jpg`)
    await run('node', ['design/share-art/scripts/check.mjs', f, v])
    layers.push({ input: await sharp(f).extract({ left: 20, top: 20, width: 540, height: 960 }).resize(w, h).toBuffer(), left: g + i * (w + g), top: g + r * (h + g) })
  }
}))
await sharp({ create: { width: g + ids.length * (w + g), height: g + 2 * (h + g), channels: 3, background: '#CFC7B6' } }).composite(layers).jpeg({ quality: 88 }).toFile(out)
console.log('ok', out)
