// 找實景相片：Wikimedia Commons 搜尋，每個景點下載幾張縮圖，拼成一張總覽，揀一張發給 Gemini 參考（只為了畫得像，不照抄）
// 用法：node design/share-art/scripts/refs.mjs 總覽.jpg "s016=Dragon's Back Hong Kong trail" "s019=Repulse Bay beach Hong Kong" …
// 相片存到 tools/.cache/ref/sNNN-1.jpg …（不入庫）
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
const [out, ...list] = process.argv.slice(2)
const REF = 'tools/.cache/ref'
fs.mkdirSync(REF, { recursive: true })
// 用 curl（node 的 fetch 在這部電腦上經常連不上）；失敗、或者被限流（查太快），越等越久再試，再不行就當沒有
const nap = (ms) => execFileSync(process.execPath, ['-e', `setTimeout(()=>{},${ms})`])
const get = (url, json) => {
  for (let t = 0; t < 6; t++) {
    try {
      const buf = execFileSync('curl', ['-sfL', '--max-time', '60', '--connect-timeout', '25', '-A', 'ref-photo-fetcher/1.0', url], { maxBuffer: 5e7, stdio: ['ignore', 'pipe', 'ignore'] })
      if (!json || !JSON.parse(buf).error) return buf
    } catch {
      /* 再試 */
    }
    nap(5000 * (t + 1))
  }
  return null
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const N = 4, w = 440, h = 330, top = 34
const layers = []
for (const [row, item] of list.entries()) {
  const [id, q] = item.split('=')
  const url = 'https://commons.wikimedia.org/w/api.php?' + new URLSearchParams({ action: 'query', format: 'json', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 10, prop: 'imageinfo', iiprop: 'url|size|mime', iiurlwidth: 960 })
  const found = get(url, true)
  if (!found) console.log(id, '連不上，沒抓到')
  const pages = found ? Object.values(JSON.parse(found).query?.pages ?? {}) : []
  pages.sort((a, b) => a.index - b.index)
  let n = 0
  for (const p of pages) {
    const ii = p.imageinfo?.[0]
    if (!ii || ii.mime !== 'image/jpeg' || ii.width > ii.height * 2 || n >= N) continue
    await wait(1500)
    const buf = get(ii.thumburl)
    if (!buf) continue
    n++
    fs.writeFileSync(`${REF}/${id}-${n}.jpg`, buf)
    layers.push({ input: await sharp(buf).resize(w, h, { fit: 'cover' }).toBuffer(), left: (n - 1) * (w + 8), top: row * (h + top) + top })
    console.log(`${id}-${n}`, p.title)
  }
  layers.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${top}"><text x="6" y="25" font-family="Arial" font-size="22" fill="#111">${id}  ${q.replace(/[&<]/g, '')}</text></svg>`), left: 0, top: row * (h + top) })
  if (!n) console.log(id, '沒有找到合用的')
  await wait(4000)
}
await sharp({ create: { width: N * (w + 8), height: list.length * (h + top), channels: 3, background: '#fff' } }).composite(layers).jpeg({ quality: 80 }).toFile(out)
