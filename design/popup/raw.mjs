// Gemini 原圖存進倉庫 / 由倉庫還原到工作區（tools/.cache 不進 git）
// 用法：node design/popup/raw.mjs save s005 ｜ node design/popup/raw.mjs load s005
import fs from 'node:fs'
import sharp from 'sharp'
const [mode, spot = 's005'] = process.argv.slice(2)
const A = 'tools/.cache/3d/art', R = `design/popup/${spot}/raw`
const [from, to, ext] = mode === 'save' ? [A, R, 'webp'] : [R, A, 'png']
fs.mkdirSync(to, { recursive: true })
await Promise.all(fs.readdirSync(from).filter((f) => /\.(png|webp)$/.test(f)).map((f) => {
  const s = sharp(`${from}/${f}`).removeAlpha()
  return (ext === 'webp' ? s.webp({ quality: 90, effort: 5 }) : s.png()).toFile(`${to}/${f.replace(/\.\w+$/, '')}.${ext}`)
}))
console.log(mode, fs.readdirSync(to).length, '張', (fs.readdirSync(to).reduce((n, f) => n + fs.statSync(`${to}/${f}`).size, 0) / 1048576).toFixed(1), 'MB')
