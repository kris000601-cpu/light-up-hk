// node comp.mjs <id[-crayon]> "<新構圖>"：改 plan.mjs 裏一張的構圖
import fs from 'node:fs'
import { PLAN } from '../plan.mjs'
const [id, text, guide] = process.argv.slice(2)
const row = PLAN[id.slice(0, 4)], old = (id.endsWith('-crayon') ? row[3] : row[2])
const p = 'design/share-art/plan.mjs'
let s = fs.readFileSync(p, 'utf8')
const q = (t) => [`'${t.replaceAll("'", "\\'")}'`, `"${t}"`, '`' + t + '`']
const hit = q(old[1]).find((x) => s.includes(x))
if (!hit) throw new Error('找不到原文')
s = s.replace(hit, () => JSON.stringify(text))
if (guide) console.log('版面要手動改：', old[0], '→', guide)
fs.writeFileSync(p, s)
console.log('改好', id)
