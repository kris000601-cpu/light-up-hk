// 景點插畫邊框（2026-12-15 Chris：用 Gemini 畫一套插畫，邊框體現各景點的元素，中間放相片）。
// 用法：node tools/make-share-art.mjs（全部重做）；node tools/make-share-art.mjs s002 s002-crayon（只做這幾張，其他照舊）
// 讀 design/share-art/raw/sNNN.jpg（Gemini 畫的原圖，白底、9:16、中間留白；同一景點的另一版叫 sNNN-名字.jpg，設計板並排比較），每張：
//   1. 縮到 1080 × 1920
//   2. 白底變透明（按「離白色多遠」算透明度，蠟筆的顆粒會透出下面的紙）
//   3. 找出中間的空白長方形（放相片的位置），寫進 src/data/share-art.json
//   4. 存成 public/share-art/sNNN.webp（App 分享時才下載，不放進離線緩存）
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const W = 1080
const H = 1920
sharp.concurrency(1) // 幾張同時做（下面 JOBS），每張只用一條線程，不佔滿電腦
const JOBS = 4
const RAW = 'design/share-art/raw'
const OUT = 'public/share-art'
const MANIFEST = 'src/data/share-art.json'

// 自動找的空位不合適時在這裏直接寫（1080 × 1920 的座標）
const WIN = {
  's002-crayon': { x: 202, y: 508, w: 662, h: 848 }, // 拱門：相片頂部也是半圓（見 ARCH），鐵閘伸到相片前面
  's038-crayon': { x: 262, y: 524, w: 560, h: 896 }, // 兩座樓之間，相片底剛好在籃板上面
  s016: { x: 36, y: 290, w: 900, h: 1040 }, // 滑翔傘在上面、山在右下，相片靠左放大
  's006-crayon': { x: 196, y: 388, w: 676, h: 772 }, // 花瓣只伸進白紙一點點，相片可以再大
  s045: { x: 0, y: 248, w: 650, h: 952 }, // 橋的吊索由右上斜下來，相片靠左做直度
  s036: { x: 194, y: 500, w: 692, h: 900 }, // 香爐的煙把相片擠到一邊；廟門左右對稱，相片要在正中
  's036-crayon': { x: 200, y: 470, w: 680, h: 870 }, // 中間燈籠的穗子垂到相片前面，相片就不用縮小
  's072-crayon': { x: 260, y: 254, w: 624, h: 1076 }, // 塔的屋簷和竹葉伸到相片前面
  s086: { x: 36, y: 244, w: 780, h: 1108 }, // 相片不要又窄又長，白雲留在上面
  s019: { x: 496, y: 184, w: 548, h: 992 }, // 相片不要又窄又長
  s072: { x: 36, y: 344, w: 592, h: 976 }, // 相片可以闊一點
  's086-crayon': { x: 168, y: 234, w: 744, h: 1026 }, // 風車葉和蕉葉伸到相片前面（左右翻轉過）
  's057-crayon': { x: 168, y: 234, w: 744, h: 956 }, // 蘆葦、蜻蜓少少疊在相片前面
  s057: { x: 240, y: 124, w: 804, h: 1126 }, // 擦掉了右上兩隻鳥（跟西貢一樣）
  's039-crayon': { x: 168, y: 344, w: 744, h: 940 }, // 獅子的鬃毛在相片下面
  s068: { x: 36, y: 104, w: 1008, h: 1216 }, // 煙搬到火車煙囪上，上面留空
  's068-crayon': { x: 168, y: 234, w: 744, h: 926 }, // 下面留給火車的煙
  's067-crayon': { x: 188, y: 468, w: 708, h: 922 }, // 絲帶少少垂到相片前面
  s007: { x: 36, y: 224, w: 708, h: 1256 }, // 自動找的太長條
  's003-crayon': { x: 168, y: 234, w: 744, h: 936 }, // 
  s008: { x: 36, y: 84, w: 1008, h: 1116 }, // 石頭改回灰色
  's010-crayon': { x: 168, y: 328, w: 744, h: 882 }, // 相片在太陽鐘下面，光線和火花疊在相片前面
  s026: { x: 36, y: 364, w: 680, h: 1152 },
  's025-crayon': { x: 144, y: 414, w: 772, h: 932 },
  's013-crayon': { x: 176, y: 364, w: 732, h: 992 },
  's032-crayon': { x: 169, y: 234, w: 742, h: 812 },
  's033-crayon': { x: 180, y: 374, w: 720, h: 952 },
  s033: { x: 36, y: 254, w: 1008, h: 882 },
  's041-crayon': { x: 164, y: 239, w: 752, h: 1022 },
  s042: { x: 36, y: 94, w: 712, h: 1122 },
  's042-crayon': { x: 186, y: 369, w: 708, h: 972 },
  's044-crayon': { x: 176, y: 369, w: 732, h: 992 },
  's046-crayon': { x: 169, y: 234, w: 742, h: 1022 },
  's047-crayon': { x: 169, y: 254, w: 742, h: 962 },
  's052-crayon': { x: 184, y: 344, w: 712, h: 992 },
  's053-crayon': { x: 169, y: 239, w: 742, h: 952 },
  's051-crayon': { x: 169, y: 389, w: 742, h: 962 },
  s052: { x: 328, y: 304, w: 752, h: 982 },
  's058-crayon': { x: 309, y: 226, w: 607, h: 982 },
  s058: { x: 24, y: 294, w: 684, h: 1132 },
  's055-crayon': { x: 164, y: 239, w: 752, h: 972 },
  s065: { x: 36, y: 239, w: 752, h: 1092 },
  's065-crayon': { x: 169, y: 342, w: 742, h: 967 },
  s064: { x: 274, y: 344, w: 806, h: 1042 },
  's064-crayon': { x: 169, y: 239, w: 742, h: 1062 },
  s069: { x: 154, y: 284, w: 890, h: 1022 },
  's069-crayon': { x: 72, y: 364, w: 649, h: 922 },
  's066-crayon': { x: 179, y: 364, w: 724, h: 962 },
  's073-crayon': { x: 176, y: 364, w: 730, h: 962 },
  s074: { x: 124, y: 134, w: 832, h: 1132 },
  's074-crayon': { x: 164, y: 619, w: 752, h: 922 },
  's076-crayon': { x: 169, y: 239, w: 742, h: 1042 },
  's078-crayon': { x: 294, y: 236, w: 617, h: 992 },
  's075-crayon': { x: 179, y: 369, w: 722, h: 912 },
  s078: { x: 36, y: 274, w: 632, h: 892 },
  's087-crayon': { x: 174, y: 349, w: 732, h: 1012 },
}

// 插畫本身是拱門的，相片頂部裁成半圓
const ARCH = ['s002-crayon']

// 有東西伸到相片前面、又是淡色的（遮陽傘、花串）：畫出來的東西整塊不透明，相片才不會透出來
const SOLID = ['s026', 's033', 's065', 's069', 's078']

fs.mkdirSync(OUT, { recursive: true })
const only = process.argv.slice(2)
const manifest = only.length ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) : {}

const queue = fs.readdirSync(RAW).filter((f) => /^s\d{3}(-[a-z]+)?\.(png|jpg)$/.test(f)).filter((f) => !only.length || only.includes(f.replace(/\.(png|jpg)$/, ''))).sort()
await Promise.all(Array.from({ length: JOBS }, async () => { while (queue.length) await make(queue.shift()) }))

async function make(file) {
  const id = file.replace(/\.(png|jpg)$/, '')
  const { data } = await sharp(path.join(RAW, file)).resize(W, H, { fit: 'fill' }).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const out = Buffer.alloc(W * H * 4)
  const alpha = new Float32Array(W * H)
  // 紙色：每個通道最常見的值（Gemini 有時畫在米色紙上，不是純白）；除以它，紙就變成白
  const paper = [0, 1, 2].map((ch) => {
    const hist = new Uint32Array(256)
    for (let i = 0; i < W * H; i++) hist[data[i * 3 + ch]]++
    let best = 255
    for (let v = 190; v < 256; v++) if (hist[v] > hist[best]) best = v
    return best / 255
  })
  // 只有接近白的紙才當紙，米黃也算（黃底海報那種整片顏色不算，照原色保留）
  if (paper.some((v) => v < 0.84)) paper.fill(1)
  for (let i = 0; i < W * H; i++) {
    const r = Math.min(1, data[i * 3] / 255 / paper[0])
    const g = Math.min(1, data[i * 3 + 1] / 255 / paper[1])
    const b = Math.min(1, data[i * 3 + 2] / 255 / paper[2])
    // 白色 → 透明：透明度 = 最暗那個通道離白色多遠；很淡的（紙的紋理、壓縮噪點）當透明
    const d = Math.max(1 - r, 1 - g, 1 - b)
    alpha[i] = d < 0.07 ? 0 : Math.min(1, (d - 0.07) / 0.93) // 只用來找空位
    // 顏色一律用原來的 d 還原，淡色才不會偏色（以前減過一截再還原：淡藍的雲發紫、淡粉的海豚發灰，2026-12-16）
    const t = Math.min(1, Math.max(0, (d - 0.04) / 0.07))
    const a = d * t * t * (3 - 2 * t)
    const un = (c) => (a ? Math.min(1, Math.max(0, (c - (1 - d)) / d)) : 0)
    out[i * 4] = Math.round(un(r) * 255)
    out[i * 4 + 1] = Math.round(un(g) * 255)
    out[i * 4 + 2] = Math.round(un(b) * 255)
    out[i * 4 + 3] = Math.round(a * 255)
  }
  if (SOLID.includes(id)) solidify(out)
  // 整片顏色做底（例如黃底海報）：白框本身就是放相片的地方，伸進白框邊的線條照樣疊在相片上面
  manifest[id] = { win: WIN[id] ?? (solidGround(alpha) ? whiteWindow(alpha) : emptyRect(alpha)) }
  if (ARCH.includes(id)) manifest[id].arch = true
  if (paper.some((v) => v < 0.99)) console.log(id, '紙色', paper.map((v) => Math.round(v * 255)).join(','))
  await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .webp({ quality: 74, alphaQuality: 70, effort: 6 })
    .toFile(path.join(OUT, `${id}.webp`))
  const kb = Math.round(fs.statSync(path.join(OUT, `${id}.webp`)).size / 1024)
  console.log(id, manifest[id].win, `${kb} KB`)
}

// v = 檔案大小，當版本號用：重畫過就會變，手機不會拿舊圖配新位置
for (const id of Object.keys(manifest)) manifest[id].v = fs.statSync(path.join(OUT, `${id}.webp`)).size
const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => (a < b ? -1 : 1)))
fs.writeFileSync(MANIFEST, JSON.stringify(sorted, null, 2) + '\n')
console.log(`寫好 ${Object.keys(manifest).length} 張 → ${OUT}/、${MANIFEST}`)

/** 由畫面中間向外漫開的白紙照樣透明，其餘（被線條圍住的淡色、白色）填上紙色變成不透明 */
function solidify(out) {
  const bg = new Uint8Array(W * H)
  const stack = [(H * 0.46 | 0) * W + W / 2, 0, W - 1]
  while (stack.length) {
    const i = stack.pop()
    if (bg[i] || out[i * 4 + 3] > 26) continue
    bg[i] = 1
    const x = i % W
    if (x > 0) stack.push(i - 1)
    if (x < W - 1) stack.push(i + 1)
    if (i >= W) stack.push(i - W)
    if (i < W * (H - 1)) stack.push(i + W)
  }
  const card = [251, 248, 240] // 分享卡片的紙色 #FBF8F0
  for (let i = 0; i < W * H; i++) {
    if (bg[i]) continue
    const a = out[i * 4 + 3] / 255
    for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(out[i * 4 + c] * a + card[c] * (1 - a))
    // 貼着白紙的那一圈保留原來的淡度，邊緣才不會起鋸齒
    const edge = bg[i - 1] || bg[i + 1] || bg[i - W] || bg[i + W]
    out[i * 4 + 3] = edge ? Math.max(out[i * 4 + 3], 150) : 255
  }
}

/** 四邊（外圍 4%）大部分都塗滿顏色 = 整片顏色做底 */
function solidGround(alpha) {
  const m = Math.round(W * 0.04)
  let n = 0
  let full = 0
  for (let y = 0; y < H; y += 4)
    for (let x = 0; x < W; x += 4) {
      if (x >= m && x < W - m && y >= m && y < H - m) continue
      n++
      if (alpha[y * W + x] > 0.6) full++
    }
  return full / n > 0.8
}

/** 由畫面中間向外漫開，連着的透明格子的外框（= 白框） */
function whiteWindow(alpha) {
  const S = 8
  const gw = W / S
  const gh = H / S
  const empty = new Uint8Array(gw * gh)
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      let mx = 0
      for (let y = gy * S; y < gy * S + S; y++) for (let x = gx * S; x < gx * S + S; x++) mx = Math.max(mx, alpha[y * W + x])
      empty[gy * gw + gx] = mx <= 0.12 ? 1 : 0
    }
  const start = ((gh * 0.46) | 0) * gw + ((gw / 2) | 0)
  if (!empty[start]) throw new Error('畫面中間有東西：要叫 Gemini 重畫')
  const seen = new Uint8Array(gw * gh)
  const stack = [start]
  seen[start] = 1
  let x0 = gw, y0 = gh, x1 = 0, y1 = 0
  while (stack.length) {
    const i = stack.pop()
    const x = i % gw
    const y = (i / gw) | 0
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
    for (const j of [x > 0 ? i - 1 : -1, x < gw - 1 ? i + 1 : -1, y > 0 ? i - gw : -1, y < gh - 1 ? i + gw : -1])
      if (j >= 0 && !seen[j] && empty[j]) { seen[j] = 1; stack.push(j) }
  }
  return { x: x0 * S, y: y0 * S, w: (x1 - x0 + 1) * S, h: (y1 - y0 + 1) * S }
}

/**
 * 中間的空白長方形（在 1/8 大小的格子上找）：包住畫面中間那一點、裏面沒有畫東西的長方形裏，面積最大的那個。
 * 闊度至少要畫面的一半（不要又高又窄的一條）。
 */
function emptyRect(alpha) {
  const S = 8
  const gw = W / S
  const gh = H / S
  const occ = new Uint8Array(gw * gh)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (alpha[y * W + x] > 0.12) occ[((y / S) | 0) * gw + ((x / S) | 0)] = 1
  // 每一行的前綴和：一段格子有沒有東西，O(1) 查到
  const pre = new Int32Array(gh * (gw + 1))
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) pre[y * (gw + 1) + x + 1] = pre[y * (gw + 1) + x] + occ[y * gw + x]
  const rowEmpty = (y, x0, x1) => pre[y * (gw + 1) + x1 + 1] - pre[y * (gw + 1) + x0] === 0
  const cx = (gw / 2) | 0
  const cy = (gh * 0.46) | 0
  if (!rowEmpty(cy, cx, cx)) throw new Error('畫面中間有東西：要叫 Gemini 重畫')
  let best = null
  for (let x0 = cx; x0 >= 0; x0--) {
    if (!rowEmpty(cy, x0, cx)) break
    for (let x1 = cx; x1 < gw; x1++) {
      if (!rowEmpty(cy, x0, x1)) break
      if (x1 - x0 + 1 < gw * 0.5) continue
      let y0 = cy
      let y1 = cy
      while (y0 > 0 && rowEmpty(y0 - 1, x0, x1)) y0--
      while (y1 < gh - 1 && rowEmpty(y1 + 1, x0, x1)) y1++
      const area = (x1 - x0 + 1) * (y1 - y0 + 1)
      if (!best || area > best.area) best = { area, x0, x1, y0, y1 }
    }
  }
  if (!best) throw new Error('中間的空位太窄')
  return { x: best.x0 * S, y: best.y0 * S, w: (best.x1 - best.x0 + 1) * S, h: (best.y1 - best.y0 + 1) * S }
}
