// 手定相片位置（用 1080 × 1920 分享圖的座標，就是相片本身的左上角和闊高）→ 寫進 make-share-art.mjs 的 WIN
// 用法：node design/share-art/scripts/setwin.mjs s026=72,400,608,960 s025-crayon=180,450,700,740 …（之後跑 make-share-art.mjs 和 check.mjs）
import fs from 'node:fs'
const p = 'tools/make-share-art.mjs'
let s = fs.readFileSync(p, 'utf8')
const nl = s.includes('\r\n') ? '\r\n' : '\n'
const L = s.split(/\r?\n/)
for (const a of process.argv.slice(2)) {
  const [id, v] = a.split('=')
  const [x, y, w, h] = v.split(',').map(Number)
  const line = `  ${id.includes('-') ? `'${id}'` : id}: { x: ${x - 36}, y: ${y - 36}, w: ${w + 72}, h: ${h + 192} },` // 四邊各讓 36，下面留 120 寫名字
  const i0 = L.findIndex((l) => l.startsWith('const WIN = {')), i1 = L.findIndex((l, i) => i > i0 && l === '}')
  const k = L.findIndex((l, i) => i > i0 && i < i1 && (l.startsWith(`  ${id}:`) || l.startsWith(`  '${id}':`)))
  if (k > 0) L[k] = line; else L.splice(i1, 0, line)
  console.log(line)
}
fs.writeFileSync(p, L.join(nl))
