// 一張新圖由 PNG 到自己檢查，一步做完：轉 JPG → 去白底 → 套假相片
// 用法：node design/share-art/scripts/take.mjs 檢查圖.jpg s002 [s002-crayon …]（原圖在 tools/.cache/gen/sNNN.png）
import { execFileSync } from 'node:child_process'
const [out, ...ids] = process.argv.slice(2)
const run = (...a) => { try { return execFileSync(process.execPath, a, { encoding: 'utf8', stdio: 'pipe' }) } catch (e) { console.log('不成：' + String(e.stderr).split('\n').find((l) => l.startsWith('Error')) ); process.exit(1) } }
for (const id of ids) run('design/share-art/scripts/tojpg.mjs', `tools/.cache/gen/${id}.png`, `design/share-art/raw/${id}.jpg`)
console.log(run('tools/make-share-art.mjs', ...ids).trim())
console.log(run('design/share-art/scripts/check.mjs', out, ...ids).trim())
