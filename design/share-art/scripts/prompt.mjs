// 拼一張圖的提示詞和要上傳的圖（畫風樣板、實景、版面示意圖），內容在 design/share-art/plan.mjs
// 用法：node design/share-art/scripts/prompt.mjs                → 列出還沒畫的
//       node design/share-art/scripts/prompt.mjs s004-crayon   → 印出提示詞和三張圖的路徑
//       node design/share-art/scripts/prompt.mjs --json 檔.json → 還沒畫的全部寫成 { 編號: 提示詞 }，在 Gemini 頁面載入一次就夠
// 不碰剪貼板（2026-12-27 弄走過 Chris 自己截的圖）：文字由頁面 JS 打進輸入框，做法見 README「不碰剪貼板的流程」
import fs from 'node:fs'
import path from 'node:path'
import { PLAN } from '../plan.mjs'

const done = JSON.parse(fs.readFileSync('src/data/share-art.json', 'utf8'))
const R = 'tools/.cache/ref'
function build(id, ref) {
  const crayon = id.endsWith('-crayon')
  const [name, photo, pale, strong] = PLAN[id.slice(0, 4)]
  const [guide, comp] = crayon ? strong : pale
  const pic = ref ?? photo // 沒有實景相就少發一張，版面圖變成第二張
  const see = pic ? 'Image 2 is a photo of the place. ' : ''
  const g = pic ? 'Image 3' : 'Image 2'
  const text = crayon
    ? `Generate an image: a vertical 9:16 children's drawing in exactly the same fat wax-crayon scribble style as Image 1 (same series, new subject): thick wobbly dark-navy outlines, dense heavy scribbled colour, big crude shapes cropped by the edges of the picture. Take only the drawing style from Image 1: do not copy its sun, cloud, trees or buildings, and arrange the sky differently. The subject is ${name}. ${see}${comp} ${g} is the layout guide on the same canvas: the grey rectangle marks an area that stays completely empty white paper for a photo. No writing, no people.`
    : `Generate an image: a vertical 9:16 crayon picture-book illustration in the same style, muted colours and pure white paper as Image 1 (same series, new subject; do not copy its cloud or buildings): ${name}. ${see}${comp} Everything else is empty white paper, calm and sparse. ${g} is the layout guide: the grey rectangle marks an area that stays completely empty white paper for a photo. No writing, no people.`
  const files = [`${R}/${crayon ? 'style-crayon2' : 'style-pale'}.jpg`, pic && `${R}/${pic}.jpg`, `${R}/g-${guide}.png`].filter(Boolean)
  return { text, files }
}
const todo = Object.entries(PLAN).flatMap(([s, [, , p, c]]) => [p && !done[s] && s, c && !done[`${s}-crayon`] && `${s}-crayon`]).filter(Boolean)
const [id, arg] = process.argv.slice(2)
if (!id) console.log(todo.length, todo.join(' '))
else if (id === '--json') {
  const all = Object.fromEntries(todo.map((i) => [i, build(i)]))
  for (const [i, { files }] of Object.entries(all)) for (const f of files) if (!fs.existsSync(f)) console.log(i, '沒有這張圖：', f)
  fs.writeFileSync(arg, JSON.stringify(Object.fromEntries(Object.entries(all).map(([i, b]) => [i, b.text]))))
  // 每張要上傳哪幾張圖（縮寫：最後兩張）
  console.log(Object.entries(all).map(([i, b]) => i + ':' + b.files.slice(1).map((f) => path.basename(f)).join('+')).join(' '))
} else {
  const { text, files } = build(id, arg)
  for (const f of files) if (!fs.existsSync(f)) console.log('沒有這張圖：', f)
  console.log(text)
  console.log(JSON.stringify(files.map((f) => path.resolve(f))))
}
