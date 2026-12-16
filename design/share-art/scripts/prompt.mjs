// 拼一張圖的提示詞和要上傳的三張圖（畫風樣板、實景、版面示意圖），內容在 design/share-art/plan.mjs
// 用法：node design/share-art/scripts/prompt.mjs s004 或 s004-crayon [實景相編號]
//   → 提示詞放進剪貼板（在 Gemini 輸入框按 Ctrl+V），印出三張圖的路徑
// 不給編號：列出還沒畫的
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { PLAN } from '../plan.mjs'

const done = JSON.parse(fs.readFileSync('src/data/share-art.json', 'utf8'))
const [id, ref] = process.argv.slice(2)
if (!id) {
  const todo = Object.entries(PLAN).flatMap(([s, [, , p, c]]) => [p && !done[s] && s, c && !done[`${s}-crayon`] && `${s}-crayon`]).filter(Boolean)
  console.log(todo.length, todo.join(' '))
  process.exit()
}
const crayon = id.endsWith('-crayon')
const [name, photo, pale, strong] = PLAN[id.slice(0, 4)]
const [guide, comp] = crayon ? strong : pale
const pic = ref ?? photo // 沒有實景相就少發一張，版面圖變成第二張
const see = pic ? 'Image 2 is a photo of the place. ' : ''
const g = pic ? 'Image 3' : 'Image 2'
const text = crayon
  ? `Generate an image: a vertical 9:16 children's drawing in exactly the same fat wax-crayon scribble style as Image 1 (same series, new subject): thick wobbly dark-navy outlines, dense heavy scribbled colour, big crude shapes cropped by the edges of the picture. Take only the drawing style from Image 1: do not copy its sun, cloud, trees or buildings, and arrange the sky differently. The subject is ${name}. ${see}${comp} ${g} is the layout guide on the same canvas: the grey rectangle marks an area that stays completely empty white paper for a photo. No writing, no people.`
  : `Generate an image: a vertical 9:16 crayon picture-book illustration in the same style, muted colours and pure white paper as Image 1 (same series, new subject; do not copy its cloud or buildings): ${name}. ${see}${comp} Everything else is empty white paper, calm and sparse. ${g} is the layout guide: the grey rectangle marks an area that stays completely empty white paper for a photo. No writing, no people.`
const R = 'tools/.cache/ref'
const files = [`${R}/${crayon ? 'style-crayon2' : 'style-pale'}.jpg`, pic && `${R}/${pic}.jpg`, `${R}/g-${guide}.png`].filter(Boolean)
for (const f of files) if (!fs.existsSync(f)) console.log('沒有這張圖：', f)
const tmp = 'tools/.cache/prompt.txt'
fs.writeFileSync(tmp, text)
execFileSync('powershell', ['-NoProfile', '-Command', `Set-Clipboard -Value (Get-Content -Raw -Encoding UTF8 '${path.resolve(tmp)}')`])
console.log(id, text.length, '字 → 剪貼板')
console.log(JSON.stringify(files.map((f) => path.resolve(f))))
