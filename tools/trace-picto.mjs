// 把 Gemini 畫的景點圖案（design/gemini/out/sNNN.jpg，白底墨藍線）描成章面用的線條路徑。
//
// 章面的圖案是「粗細一樣的線」（100 × 100 的格子，章上縮到 66 像素，見 StampArt.tsx），
// 凸紋、濕墨、乾墨都用同一條路徑，所以這裏要的是線的「中線」，不是外輪廓：
//   1. 縮到 400 × 400、轉黑白（深色 = 線）；去掉很小的污點
//   2. 把粗線一層層削薄成一像素寬（Zhang-Suen 細化）
//   3. 沿着一像素寬的線走，連成一條條折線；太短的毛刺丟掉
//   4. 折線簡化（道格拉斯-普克），縮放到 100 × 100 的格子（保持比例、居中、底部貼齊）
//
// 用法：node tools/trace-picto.mjs s001 s004 …  → 寫 src/lib/pictos-traced.ts（只放列出的景點）
//       加 --board 再出一張對比圖 design/gemini/traced-board.png（原圖 / 描出來的線，大圖 + 章上實際大小）
//       加 --sheet 出一張總覽 design/gemini/traced-sheet.png（全部描出來的線，約章上兩倍大）
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const S = Number(process.env.TRACE_S) || 600 // 處理用的解像度（小窗格在 400 上會被削成一點）
const U = S / 400 // 下面的像素數按 400 定，換解像度時跟着縮放
const THRESH = Number(process.env.TRACE_T) || 150 // 灰度低於這個算線
const MIN_BLOB = 40 * U * U // 小於這麼多像素的污點去掉
const MIN_STROKE = Math.round((Number(process.env.TRACE_MIN) || 8) * U) // 比這短的線段（像素）丟掉：章上會變成一點點
const SIMPLIFY = 1.1 * U // 簡化容差（400 × 400 上 1.1 像素）
const BOX = { x0: 3, x1: 97, y0: 3, y1: 98 } // 圖案在 100 × 100 格子裏的範圍

async function load(file) {
  const { data } = await sharp(file).greyscale().resize(S, S, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true })
  const img = new Uint8Array(S * S)
  for (let i = 0; i < S * S; i++) img[i] = data[i] < THRESH ? 1 : 0
  return img
}

/** 去掉小污點（8 連通） */
function dropBlobs(img) {
  const seen = new Uint8Array(S * S)
  for (let i = 0; i < S * S; i++) {
    if (!img[i] || seen[i]) continue
    const comp = [i]
    seen[i] = 1
    for (let k = 0; k < comp.length; k++) {
      const p = comp[k], x = p % S, y = (p / S) | 0
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy
          if (nx < 0 || ny < 0 || nx >= S || ny >= S) continue
          const q = ny * S + nx
          if (img[q] && !seen[q]) {
            seen[q] = 1
            comp.push(q)
          }
        }
    }
    if (comp.length < MIN_BLOB) for (const p of comp) img[p] = 0
  }
}

/** Zhang-Suen 細化：削成一像素寬 */
function thin(img) {
  const at = (x, y) => (x < 0 || y < 0 || x >= S || y >= S ? 0 : img[y * S + x])
  let changed = true
  while (changed) {
    changed = false
    for (const step of [0, 1]) {
      const del = []
      for (let y = 0; y < S; y++)
        for (let x = 0; x < S; x++) {
          if (!img[y * S + x]) continue
          const p = [at(x, y - 1), at(x + 1, y - 1), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1), at(x - 1, y + 1), at(x - 1, y), at(x - 1, y - 1)]
          const b = p.reduce((a, v) => a + v, 0)
          if (b < 2 || b > 6) continue
          let a = 0
          for (let i = 0; i < 8; i++) if (!p[i] && p[(i + 1) % 8]) a++
          if (a !== 1) continue
          if (step === 0 ? p[0] * p[2] * p[4] || p[2] * p[4] * p[6] : p[0] * p[2] * p[6] || p[0] * p[4] * p[6]) continue
          del.push(y * S + x)
        }
      if (del.length) changed = true
      for (const i of del) img[i] = 0
    }
  }
}

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]]
const ND = [[1, 1], [-1, 1], [1, -1], [-1, -1]]

/** 沿着一像素寬的線走，連成折線。先從線頭（只有一個鄰居）開始，剩下的（圈）再隨便找一點開始 */
function trace(img) {
  const on = (x, y) => x >= 0 && y >= 0 && x < S && y < S && img[y * S + x] === 1
  const deg = (x, y) => [...N4, ...ND].filter(([dx, dy]) => on(x + dx, y + dy)).length
  const used = new Uint8Array(S * S)
  const lines = []
  const walk = (sx, sy) => {
    const pts = [[sx, sy]]
    used[sy * S + sx] = 1
    let x = sx, y = sy, pdx = 0, pdy = 0
    for (;;) {
      let next = null
      // 先走上下左右，再走斜角；同類裏優先保持方向
      for (const group of [N4, ND]) {
        const cand = group.filter(([dx, dy]) => on(x + dx, y + dy) && !used[(y + dy) * S + x + dx])
        if (cand.length) {
          cand.sort((a, b) => b[0] * pdx + b[1] * pdy - (a[0] * pdx + a[1] * pdy))
          next = cand[0]
          break
        }
      }
      if (!next) {
        // 走到盡頭：旁邊是別的線（交叉點）就接上去，線才會連起來
        const join = [...N4, ...ND].find(([dx, dy]) => on(x + dx, y + dy) && !(pts.length > 1 && pts.at(-2)[0] === x + dx && pts.at(-2)[1] === y + dy))
        if (join && pts.length > 2) pts.push([x + join[0], y + join[1]])
        break
      }
      ;[pdx, pdy] = next
      x += pdx
      y += pdy
      used[y * S + x] = 1
      pts.push([x, y])
    }
    return pts
  }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (on(x, y) && !used[y * S + x] && deg(x, y) === 1) lines.push(walk(x, y))
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (on(x, y) && !used[y * S + x]) lines.push(walk(x, y))
  return lines.filter((l) => l.length >= MIN_STROKE)
}

/** 道格拉斯-普克簡化 */
function simplify(pts, tol) {
  if (pts.length < 3) return pts
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack = [[0, pts.length - 1]]
  while (stack.length) {
    const [i, j] = stack.pop()
    const [ax, ay] = pts[i], [bx, by] = pts[j]
    const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy)
    let best = -1, bi = -1
    for (let k = i + 1; k < j; k++) {
      // 首尾是同一點（一個圈，例如窗格）：量到起點的距離；不然量到首尾連線的距離
      // （以前首尾重合時距離全是 0，整個圈被簡化成一點）
      const d = L < 1e-9 ? Math.hypot(pts[k][0] - ax, pts[k][1] - ay) : Math.abs((pts[k][0] - ax) * dy - (pts[k][1] - ay) * dx) / L
      if (d > best) {
        best = d
        bi = k
      }
    }
    if (best > tol) {
      keep[bi] = 1
      stack.push([i, bi], [bi, j])
    }
  }
  return pts.filter((_, k) => keep[k])
}

/** 一張圖 → 章面用的路徑（100 × 100 格子） */
export async function tracePicto(file) {
  const img = await load(file)
  dropBlobs(img)
  // 內容的範圍（細化前量：線的外緣）
  let minX = S, minY = S, maxX = 0, maxY = 0
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      if (img[y * S + x]) {
        minX = Math.min(minX, x)
        maxX = Math.max(maxX, x)
        minY = Math.min(minY, y)
        maxY = Math.max(maxY, y)
      }
  thin(img)
  const lines = trace(img).map((l) => simplify(l, SIMPLIFY))
  // 保持比例縮進格子：橫向居中，底部貼齊（底座在下面）
  const w = maxX - minX, h = maxY - minY
  const k = Math.min((BOX.x1 - BOX.x0) / w, (BOX.y1 - BOX.y0) / h)
  const ox = (BOX.x0 + BOX.x1) / 2 - ((minX + maxX) / 2) * k
  const oy = BOX.y1 - maxY * k
  const f = (v) => Math.round(v * 10) / 10
  const d = lines
    .map((l) => 'M' + l.map(([x, y], i) => (i ? 'L' : '') + f(x * k + ox) + ' ' + f(y * k + oy)).join(''))
    .join('')
    .replace(/L/g, ' ')
    .replace(/M/g, 'M')
  return { d, segments: lines.length, points: lines.reduce((a, l) => a + l.length, 0), lineWidthPx: null }
}

// ---------- 命令行 ----------
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const args = process.argv.slice(2)
  const board = args.includes('--board')
  const sheet = args.includes('--sheet')
  const ids = args.filter((a) => /^s\d{3}$/.test(a))
  if (!ids.length) {
    console.error('用法：node tools/trace-picto.mjs s001 s004 … [--board]')
    process.exit(1)
  }
  const out = {}
  for (const id of ids) {
    const file = path.join(root, 'design', 'gemini', 'out', id + '.jpg')
    if (!fs.existsSync(file)) {
      console.error(`${id}：找不到 ${path.relative(root, file)}`)
      continue
    }
    const r = await tracePicto(file)
    out[id] = r.d
    console.log(`${id}：${r.segments} 條線、${r.points} 個點、${r.d.length} 字`)
  }
  const ts = `// 自動生成（node tools/trace-picto.mjs …），不要手改：由 design/gemini/out/sNNN.jpg 描出來的景點專屬圖案。
// 路徑在 100 × 100 的格子裏，跟 pictos.ts 的通用圖案一樣用粗細一樣的線畫。
export const TRACED: Record<string, string> = ${JSON.stringify(out, null, 1)}
`
  fs.writeFileSync(path.join(root, 'src', 'lib', 'pictos-traced.ts'), ts)
  console.log('→ src/lib/pictos-traced.ts')

  if (sheet) {
    const C = 120, L = 16, cols = 9
    const list = Object.keys(out)
    const W = cols * C, H = Math.ceil(list.length / cols) * (C + L)
    const body = list
      .map((id, i) => {
        const x = (i % cols) * C, y = Math.floor(i / cols) * (C + L)
        return `<text x="${x + 6}" y="${y + 13}" font-size="12" font-family="Consolas, monospace" fill="#5C667A">${id}</text><g transform="translate(${x + 10} ${y + L})"><path d="${out[id]}" fill="none" stroke="#B9473A" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></g>`
      })
      .join('')
    const file = path.join(root, 'design', 'gemini', 'traced-sheet.png')
    await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#F3EDDF"/>${body}</svg>`)).png().toFile(file)
    console.log('→ ' + path.relative(root, file))
  }
  if (board) {
    const CELL = 220, SMALL = 66, PAD = 16, LABEL = 22
    const cols = 4
    const rows = Math.ceil(ids.length / 2)
    const W = cols * (CELL + PAD) + PAD, H = rows * (CELL + SMALL + LABEL + PAD * 2) + PAD
    const svgOf = (d, size, sw) =>
      Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100"><rect width="100" height="100" fill="#F3EDDF"/><path d="${d}" fill="none" stroke="#B9473A" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/></svg>`)
    const comps = []
    let i = 0
    for (const id of ids) {
      if (!out[id]) continue
      const col = (i % 2) * 2, row = Math.floor(i / 2)
      const x = PAD + col * (CELL + PAD), y = PAD + row * (CELL + SMALL + LABEL + PAD * 2)
      const orig = await sharp(path.join(root, 'design', 'gemini', 'out', id + '.jpg')).resize(CELL, CELL).toBuffer()
      const origSmall = await sharp(path.join(root, 'design', 'gemini', 'out', id + '.jpg')).resize(SMALL, SMALL).toBuffer()
      comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${CELL * 2 + PAD}" height="${LABEL}"><text x="0" y="16" font-size="15" font-family="Microsoft JhengHei, sans-serif" fill="#5C667A">${id}　左：Gemini 原圖　右：描出來的線（章上的紅、粗細一樣）</text></svg>`), left: x, top: y })
      comps.push({ input: orig, left: x, top: y + LABEL })
      comps.push({ input: await sharp(svgOf(out[id], CELL, 2.3)).png().toBuffer(), left: x + CELL + PAD, top: y + LABEL })
      comps.push({ input: origSmall, left: x, top: y + LABEL + CELL + PAD })
      comps.push({ input: await sharp(svgOf(out[id], SMALL, 2.3)).png().toBuffer(), left: x + CELL + PAD, top: y + LABEL + CELL + PAD })
      i++
    }
    const file = path.join(root, 'design', 'gemini', 'traced-board.png')
    await sharp({ create: { width: W, height: H, channels: 3, background: '#FFFFFF' } }).composite(comps).png().toFile(file)
    console.log('→ ' + path.relative(root, file))
  }
}
