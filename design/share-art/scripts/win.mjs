// node win.mjs <id> x1 y1 x2 y2 "說明"：在檢查圖上量到的相片四邊 → 寫進 WIN，重做、重畫檢查圖
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'
const [id, ...r] = process.argv.slice(2); const [x1, y1, x2, y2] = r.slice(0, 4).map(Number); const why = r[4] ?? ''
const px = (x1 - 20) * 2, py = (y1 - 20) * 2, pw = (x2 - x1) * 2, ph = (y2 - y1) * 2
const line = `  ${id.includes('-') ? `'${id}'` : id}: { x: ${px - 36}, y: ${py - 36}, w: ${pw + 72}, h: ${ph + 156} }, // ${why}`
const p = 'tools/make-share-art.mjs'; let s = fs.readFileSync(p, 'utf8'); const nl = s.includes('\r\n') ? '\r\n' : '\n'
const L = s.split(/\r?\n/); const a = L.findIndex((l) => l.startsWith('const WIN = {')); const b = L.findIndex((l, i) => i > a && l === '}')
const k = L.findIndex((l, i) => i > a && i < b && (l.startsWith(`  ${id}:`) || l.startsWith(`  '${id}':`)))
if (k > 0) L[k] = line; else L.splice(b, 0, line)
fs.writeFileSync(p, L.join(nl)); console.log(line)
console.log(execFileSync('node', ['tools/make-share-art.mjs', id]).toString())
console.log(execFileSync('node', ['design/share-art/scripts/check.mjs', `tools/.cache/c-${id}.jpg`, id]).toString())
