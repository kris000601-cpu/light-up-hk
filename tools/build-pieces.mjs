// 白模首頁拉到最遠的樣子：18 塊紙（每區一塊，中間留一條縫），上面每個地方一片薄紙（去過才升起來，硃砂紅）。
// node tools/build-pieces.mjs → public/city/pieces.bin。改了要把 src/city/data.ts 的 PIECES_V 加一
import fs from 'node:fs'
import zlib from 'node:zlib'
import mapshaper from 'mapshaper'
import pc from 'polygon-clipping'

const Q = 64, GAP = 1.7 // 坐標精度；縫的一半有多闊（格）
const map = JSON.parse(fs.readFileSync('src/data/hkmap.json', 'utf8')), places = JSON.parse(fs.readFileSync('src/data/places.json', 'utf8')).places
const area = (r) => r.reduce((s, p, i) => { const q = r[(i + r.length - 1) % r.length]; return s + q[0] * p[1] - p[0] * q[1] }, 0) / 2
const inside = (p, r) => { let on = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on; return on }
const open = (r) => { const a = r[0], b = r.at(-1); return a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r }
const rings = (d) => d.split('Z').filter((x) => x.trim()).map((s) => open([...s.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((q) => [+q[1], +q[2]]))).filter((p) => p.length > 2)
/** SVG 路徑 → [[外圈, 洞…]…]：由大到小，在別人裏面的是洞 */
const poly = (d) => { const out = []; for (const q of rings(d).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)))) { const host = out.find((o) => inside(q[0], o[0]) && !o.slice(1).some((h) => inside(q[0], h))); host ? host.push(q) : out.push([q]) } return out }

// 拉到最遠才看，海岸線簡化；相鄰的地方仍然是同一條邊
const gj = { type: 'FeatureCollection', features: places.map((p) => ({ type: 'Feature', properties: { id: p.id, dc: p.dc }, geometry: { type: 'MultiPolygon', coordinates: poly(p.d).map((g) => g.map((r) => [...r, r[0]])) } })) }
const res = await mapshaper.applyCommands('-i p.json snap -simplify weighted 9% keep-shapes -clean -filter-islands min-area=16 remove-empty -o places.json format=geojson precision=0.01 -dissolve2 dc -o dist.json format=geojson precision=0.01', { 'p.json': JSON.stringify(gj) })
const read = (n, k) => new Map(JSON.parse(res[n]).features.map((f) => [f.properties[k], (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map((g) => g.map(open))]))
const byPlace = read('places.json', 'id'), byDist = read('dist.json', 'dc')

// 區界：兩區共用的線段，鋪成一條帶，由每一塊剪走
const seen = new Map()
for (const g of byDist.values()) for (const r of g.flat()) r.forEach((a, i) => { const b = r[(i + 1) % r.length], k = [a.join(), b.join()].sort().join('|'); seen.set(k, [...(seen.get(k) ?? []), [a, b]]) })
const band = [...seen.values()].filter((v) => v.length > 1).flatMap(([[a, b]]) => {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = ((b[0] - a[0]) / l) * GAP, y = ((b[1] - a[1]) / l) * GAP
  const disc = ([u, v]) => [Array.from({ length: 8 }, (_, i) => [u + GAP * Math.cos(i * 0.7854 + 0.2), v + GAP * Math.sin(i * 0.7854 + 0.2)])]
  return [[[[a[0] - y, a[1] + x], [b[0] - y, b[1] + x], [b[0] + y, b[1] - x], [a[0] + y, a[1] - x]]], disc(a), disc(b)]
})
const cut = (mp) => {
  const all = mp.flat(2), x0 = Math.min(...all.map((p) => p[0])) - 4, x1 = Math.max(...all.map((p) => p[0])) + 4, y0 = Math.min(...all.map((p) => p[1])) - 4, y1 = Math.max(...all.map((p) => p[1])) + 4
  const near = band.filter((b) => b[0].some(([x, y]) => x > x0 && x < x1 && y > y0 && y < y1))
  return near.length ? pc.difference(mp, pc.union(...near.map((b) => [b]))) : mp
}
const snap = (mp) => mp.map((g) => g.map((r) => open(r).map((p) => p.map((v) => Math.round(v * Q) / Q)).filter((p, i, a) => { const q = a[(i + 1) % a.length]; return p[0] !== q[0] || p[1] !== q[1] })).filter((r) => r.length > 2)).filter((g) => g[0] && Math.abs(area(g[0])) > 1.2)
/** 轉角磨圓兩次；幾塊交界的那一點不動，鄰居之間才不會裂開 */
const round = (r, fixed) => {
  let q = r.map((p) => [p, fixed(p)])
  for (let k = 0; k < 2; k++) q = q.flatMap(([p, f], i) => {
    if (f) return [[p, f]]
    const a = q[(i + q.length - 1) % q.length][0], b = q[(i + 1) % q.length][0], at = (o) => [p[0] + (o[0] - p[0]) * 0.25, p[1] + (o[1] - p[1]) * 0.25]
    return [[at(a), false], [at(b), false]]
  })
  return q.map((x) => x[0])
}

const order = map.districts.flatMap((d) => d.places), slabs = [], chips = []
for (const [i, d] of map.districts.entries()) {
  slabs.push(...snap(cut(byDist.get(d.code))).map((g) => ({ own: i, g: g.map((r) => round(r, () => false)) })))
  const mine = d.places.filter((p) => byPlace.has(p)).map((p) => [p, snap(cut(byPlace.get(p)))]), ends = new Map(), add = (a, b) => ends.set(a.join(), (ends.get(a.join()) ?? new Set()).add(b.join()))
  for (const [, mp] of mine) for (const r of mp.flat()) r.forEach((a, k) => { const b = r[(k + 1) % r.length]; add(a, b); add(b, a) })
  for (const [p, mp] of mine) chips.push(...mp.map((g) => ({ own: order.indexOf(p), g: g.map((r) => round(r, (v) => ends.get(v.join()).size > 2)) })))
}

// ---------- 寫出（格式跟 model.bin 一樣，由 data.ts 的 unpack 解開） ----------
const all = [...slabs, ...chips], flat = all.flatMap((b) => b.g), pts = flat.flat(), head = { v: 1, slabs: slabs.length, places: order, districts: map.districts.map((d) => d.places.length), sec: {} }, parts = []
let pos = 0
const sec = (k, a) => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4; head.sec[k] = [a.constructor.name, pos, a.length]; parts.push(b, Buffer.alloc(pad)); pos += b.length + pad }
const delta = (a) => a.map((v, i) => v - (i ? a[i - 1] : 0)), q16 = (k) => delta(Int32Array.from(pts, (p) => Math.round(p[k] * Q)))
sec('ow', Uint8Array.from(all, (b) => b.own)); sec('pr', Uint16Array.from(all, (b) => b.g.length)); sec('rn', Uint16Array.from(flat, (r) => r.length))
sec('x', Uint16Array.from(q16(0))); sec('y', Uint16Array.from(q16(1)))
const js = Buffer.from(JSON.stringify(head)), len = Buffer.alloc(4); len.writeUInt32LE(js.length)
fs.writeFileSync('public/city/pieces.bin', zlib.gzipSync(Buffer.concat([len, js, Buffer.alloc((4 - (js.length % 4)) % 4, 32), ...parts]), { level: 9 }))
console.log('18 塊紙', slabs.length, '塊', chips.length, '片', pts.length, '點', (fs.statSync('public/city/pieces.bin').size / 1024).toFixed(0) + ' KB；不見了的地方', order.filter((p) => !byPlace.has(p)).join() || '無')
