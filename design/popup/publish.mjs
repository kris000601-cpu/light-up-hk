// 把做好的貼圖、模型壓好放進 public/pop/<景點>/
// 用法：node design/popup/publish.mjs s005
import fs from 'node:fs'
import sharp from 'sharp'
const spot = process.argv[2] ?? 's005', O = 'tools/.cache/3d/out', D = `public/pop/${spot}`
fs.mkdirSync(D, { recursive: true })
const jobs = { atlas: ['cut', 78], tram: ['tram', 80], bld: ['bld', 78], page: ['page', 76], sky: ['sky', 74], 'lit-tram': ['lit-tram', 60], 'lit-bld': ['lit-bld', 60] }
await Promise.all(Object.entries(jobs).map(([a, [b, q]]) => sharp(`${O}/${a}.png`).webp({ quality: q, effort: 6, smartSubsample: true }).toFile(`${D}/${b}.webp`)))
fs.copyFileSync(`${O}/pop.glb`, `${D}/pop.glb`)
fs.copyFileSync(`${O}/path.json`, `${D}/path.json`)
let sum = 0
for (const f of fs.readdirSync(D)) { const n = fs.statSync(`${D}/${f}`).size; sum += n; console.log(f.padEnd(14), (n / 1024).toFixed(0), 'KB') }
console.log('共', (sum / 1048576).toFixed(2), 'MB')
