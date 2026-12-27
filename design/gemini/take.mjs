// 把 Gemini 那頁截圖裏左上角的圖案存成 design/gemini/out/sNNN.jpg（1024 × 1024）
// 用法：node design/gemini/take.mjs s012=<截圖檔> s082=<截圖檔> …，然後 node tools/trace-picto.mjs s012 s082 --sheet
// 截圖：頁面用 JS 把圖畫進左上角 600 × 600 的 canvas，zoom [0,0,600,600] 存檔（1092 像素闊；圖下面、右面的頁面會切走）
import sharp from 'sharp'
for (const a of process.argv.slice(2)) {
  const [id, file] = a.split('=')
  const { data, info } = await sharp(file).removeAlpha().greyscale().raw().toBuffer({ resolveWithObject: true })
  let w = 0
  while (w < info.width && data[5 * info.width + w] > 235) w++ // 最上面一行白到哪裏，圖就闊到哪裏
  const n = Math.min(w, info.height) - 2
  if (n < 500) throw new Error(`${id}：截圖左上角不是白底的圖`)
  await sharp(file).extract({ left: 0, top: 0, width: n, height: n }).flatten({ background: '#fff' }).resize(1024, 1024).jpeg({ quality: 95 }).toFile(`design/gemini/out/${id}.jpg`)
  console.log(id, n)
}
