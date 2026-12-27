// 拼貼圖用的 MaxRects：items [{id,w,h}] → {id: [x,y]}
export function pack(items, AW, AH, G = 6) {
  let free = [[G, G, AW - G, AH - G]], low = 0
  const pos = {}
  for (const p of [...items].sort((a, b) => Math.max(b.h, b.w) - Math.max(a.h, a.w))) {
    const W = p.w + G, H = p.h + G
    let pick = null, best = Infinity
    for (const [x, y, fw, fh] of free) if (fw >= W && fh >= H) { const k = Math.min(fw - W, fh - H) + y * 0.02; if (k < best) { best = k; pick = [x, y] } }
    if (!pick) throw new Error(`貼圖放不下 ${p.id} ${p.w}x${p.h}`)
    const [x, y] = (pos[p.id] = pick)
    low = Math.max(low, y + p.h)
    free = free.flatMap(([fx, fy, fw, fh]) => (x >= fx + fw || x + W <= fx || y >= fy + fh || y + H <= fy ? [[fx, fy, fw, fh]]
      : [[fx, fy, x - fx, fh], [x + W, fy, fx + fw - x - W, fh], [fx, fy, fw, y - fy], [fx, y + H, fw, fy + fh - y - H]].filter((r) => r[2] > 8 && r[3] > 8)))
    free = free.filter((r, i) => !free.some((q, j) => i !== j && q[0] <= r[0] && q[1] <= r[1] && q[0] + q[2] >= r[0] + r[2] && q[1] + q[3] >= r[1] + r[3] && (i > j || q.join() !== r.join())))
  }
  return { pos, low }
}
