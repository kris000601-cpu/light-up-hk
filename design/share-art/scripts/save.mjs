// 瀏覽器 zoom 存下來的截圖（左上角是原圖，右邊和下面是桃紅色）→ 裁好放進 tools/.cache/gen/ → 去白底、套假相片
// 用法：node design/share-art/scripts/save.mjs 檢查圖.jpg s013=1798388292770-3m0ofn s013-crayon=… （= 後面是截圖檔名的尾段）
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
const DIR = process.env.BLOBS ?? path.join(process.env.USERPROFILE, '.claude/projects/D--Claude-ExploreHK/a6d5219a-dad1-4dc9-b335-c22771269c8a/tool-results')
const [out, ...list] = process.argv.slice(2)
fs.mkdirSync('tools/.cache/gen', { recursive: true })
const ids = []
for (const a of list) {
  const [id, blob] = a.split('=')
  const f = `${DIR}/mcp-claude-in-chrome-blob-${blob}.png`
  const { data, info } = await sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  // 桃紅色 = 原圖以外：由左上角數起，第一條全是桃紅的直線和橫線就是原圖的右邊和下邊
  const pink = (x, y) => { const i = (y * info.width + x) * 3; return data[i] > 215 && data[i + 1] < 60 && data[i + 2] > 215 }
  let w = 1, h = 1
  for (; w < info.width; w++) { let n = 0; for (let y = 0; y < info.height; y += 8) n += pink(w, y); if (n > (info.height / 8) * 0.95) break }
  for (; h < info.height; h++) { let n = 0; for (let x = 0; x < info.width; x += 8) n += pink(x, h); if (n > (info.width / 8) * 0.95) break }
  if (w === info.width || Math.abs(w / h - 9 / 16) > 0.006) { console.log(id, '截得不完整，要再存一次：', w, h, '/', info.width, info.height); continue }
  await sharp(f).extract({ left: 0, top: 0, width: w - 1, height: h - 1 }).resize(756, 1344, { fit: 'fill', kernel: 'lanczos3' }).png().toFile(`tools/.cache/gen/${id}.png`)
  ids.push(id)
}
console.log(execFileSync(process.execPath, ['design/share-art/scripts/take.mjs', out, ...ids], { encoding: 'utf8' }).trim())
