// 讀 public/city/model.bin（由 tools/build-model.mjs 生成），砌成白模要用的形狀：一層層卡紙的山、一根根方柱的樓
import { ShapeUtils, Vector2 } from 'three'
import { breathe, idMap, northOf, undelta, unpack, type CityData } from './data'
import { BASE, H, W } from './scale'

/** 一圈閉合線：點在 xz 裏由第幾個到第幾個 */
type Ring = [number, number]

export interface ModelData extends CityData {
  lh: number
  /** 每層：每塊紙 = [外圈, 洞, 洞…]；外圈逆時針、洞順時針（沿着走，右手邊是外面） */
  layers: Ring[][][]
  xz: Float32Array
  /** 每根柱一個隨機數 */
  dice: Float32Array
}

export async function loadModel(): Promise<ModelData> {
  const pack = await unpack('model.bin')
  const { head, u8, u16 } = pack, lh = head.lh!
  const x = undelta(u16('x')), y = undelta(u16('y')), xz = new Float32Array(x.length * 2)
  for (let i = 0; i < x.length; i++) (xz[i * 2] = x[i] / 64 - W / 2), (xz[i * 2 + 1] = y[i] / 64 - H / 2)
  const pr = u16('pr'), rn = u16('rn')
  let p = 0, r = 0, at = 0
  const layers = Array.from(u16('lp'), (n) => Array.from({ length: n }, () => Array.from({ length: pr[p++] }, (): Ring => [at, (at += rn[r++])])))
  await breathe()
  const cx = u16('cx'), cy = u16('cy'), ch = u16('ch'), cw = u16('cw'), cd = u16('cd'), ct = u16('ct'), cl = u8('cl'), n = cx.length
  const bld = new Float32Array(n * 8)
  for (let i = 0; i < n; i++) bld.set([cx[i] / 64 - W / 2, BASE + cl[i] * lh, cy[i] / 64 - H / 2, cw[i] / 256, ch[i] / 256, cd[i] / 256, ct[i] / 20000, 0], i * 8)
  const none = new Float32Array(0)
  return {
    lh, layers, xz, bld, bldPlace: u8('cp').slice(), dice: Float32Array.from(u8('cr'), (v) => v / 256),
    id: idMap(pack), idw: head.idw, idh: head.idh, places: head.places, north: northOf(pack),
    pos: none, tiles: [], wall: none, tree: none, treePlace: new Uint8Array(0), relief: null, mask: null,
  }
}

/** 山和地：每層一塊平面 + 一圈立面。nrm 的第四個數沒有用（湊夠四個才對齊） */
export async function paperLand({ layers, xz, lh }: ModelData) {
  const pts = xz.length / 2, pos = new Float32Array(pts * 5 * 3), nrm = new Int8Array(pts * 5 * 4), idx: number[] = []
  let n = 0
  const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    pos[n * 3] = x
    pos[n * 3 + 1] = y
    pos[n * 3 + 2] = z
    nrm[n * 4] = nx * 127
    nrm[n * 4 + 1] = ny * 127
    nrm[n * 4 + 2] = nz * 127
    return n++
  }
  for (const [l, blocks] of layers.entries()) {
    const y = BASE + l * lh, y0 = l ? y - lh : -1.4
    for (const rings of blocks) {
      const [face, ...holes] = rings.map(([a, b]) => Array.from({ length: b - a }, (_, i) => new Vector2(xz[(a + i) * 2], xz[(a + i) * 2 + 1])))
      const from = n
      for (const v of [face, ...holes].flat()) vert(v.x, y, v.y, 0, 1, 0)
      for (const t of ShapeUtils.triangulateShape(face, holes)) idx.push(from + t[0], from + t[1], from + t[2])
      // 立面：轉角圓滑的共用一對點，尖角的分開兩對
      for (const r of [face, ...holes]) {
        const k = r.length, N = r.map((a, i) => {
          const b = r[(i + 1) % k], d = Math.hypot(b.x - a.x, b.y - a.y) || 1
          return [(b.y - a.y) / d, -(b.x - a.x) / d]
        })
        const out: number[] = [], into: number[] = []
        for (let i = 0; i < k; i++) {
          const a = N[(i + k - 1) % k], b = N[i], v = r[i], mx = a[0] + b[0], mz = a[1] + b[1], m = Math.hypot(mx, mz)
          if (m > 1) into[i] = out[i] = (vert(v.x, y, v.y, mx / m, 0, mz / m), vert(v.x, y0, v.y, mx / m, 0, mz / m) - 1)
          else {
            into[i] = (vert(v.x, y, v.y, a[0], 0, a[1]), vert(v.x, y0, v.y, a[0], 0, a[1]) - 1)
            out[i] = (vert(v.x, y, v.y, b[0], 0, b[1]), vert(v.x, y0, v.y, b[0], 0, b[1]) - 1)
          }
        }
        for (let i = 0; i < k; i++) {
          const a = out[i], b = into[(i + 1) % k]
          idx.push(a, a + 1, b + 1, a, b + 1, b)
        }
      }
    }
    if (l < 4) await breathe()
  }
  return { pos: pos.slice(0, n * 3), nrm: nrm.slice(0, n * 4), index: Uint32Array.from(idx) }
}

/** 18 塊紙：每點 own = [0 = 一區 / 1 = 一個地方, 編號]；高度在著色器裏算（去過的升高），y 只分頂 1、底 0 */
export async function loadPieces(index: (place: string) => number) {
  const { head, u8, u16 } = await unpack('pieces.bin'), x = undelta(u16('x')), y = undelta(u16('y')), ow = u8('ow'), pr = u16('pr'), rn = u16('rn')
  const pos: number[] = [], nrm: number[] = [], own: number[] = [], idx: number[] = []
  let r = 0, at = 0, kind = 0, who = 0
  const vert = (p: Vector2, top: number, nx: number, ny: number, nz: number) => (pos.push(p.x, top, p.y), nrm.push(nx * 127, ny * 127, nz * 127, 0), own.push(kind, who), pos.length / 3 - 1)
  for (let b = 0; b < pr.length; b++) {
    kind = b < head.slabs! ? 0 : 1
    who = kind ? index(head.places[ow[b]]) : ow[b]
    const rings = Array.from({ length: pr[b] }, () => Array.from({ length: rn[r++] }, () => new Vector2(x[at] / 64 - W / 2, y[at++] / 64 - H / 2))), [face, ...holes] = rings, from = pos.length / 3
    for (const p of rings.flat()) vert(p, 1, 0, 1, 0)
    for (const t of ShapeUtils.triangulateShape(face, holes)) idx.push(from + t[0], from + t[1], from + t[2])
    for (const [h, ring] of rings.entries()) {
      const s = ShapeUtils.area(ring) > 0 === !h ? 1 : -1
      for (const [i, a] of ring.entries()) {
        const c = ring[(i + 1) % ring.length], l = Math.hypot(c.x - a.x, c.y - a.y) || 1, nx = ((c.y - a.y) / l) * s, nz = (-(c.x - a.x) / l) * s
        const q = [vert(a, 1, nx, 0, nz), vert(a, 0, nx, 0, nz), vert(c, 0, nx, 0, nz), vert(c, 1, nx, 0, nz)]
        idx.push(q[0], q[1], q[2], q[0], q[2], q[3])
      }
    }
    if (b % 40 === 39) await breathe()
  }
  let n = 0
  const districts = head.districts!.map((k) => head.places.slice(n, (n += k)).map(index))
  return { pos: Float32Array.from(pos), nrm: Int8Array.from(nrm), own: Float32Array.from(own), index: Uint32Array.from(idx), districts }
}

/** 某一點在第幾層（海 = -1）：由上往下找第一層蓋得住它的 */
export function layerAt({ layers, xz }: ModelData, x: number, z: number) {
  for (let l = layers.length - 1; l >= 0; l--) {
    let on = false
    for (const [a, b] of layers[l].flat())
      for (let i = a, j = b - 1; i < b; j = i++) {
        const zi = xz[i * 2 + 1], zj = xz[j * 2 + 1]
        if (zi > z !== zj > z && x < ((xz[j * 2] - xz[i * 2]) * (z - zi)) / (zj - zi) + xz[i * 2]) on = !on
      }
    if (on) return l
  }
  return -1
}

/** 粗略的高度表（鏡頭用）：逐行掃過每一層的輪廓 */
export function roughHills({ layers, xz, lh }: ModelData, w: number, h: number) {
  const out = new Float32Array(w * h)
  for (const [l, blocks] of layers.entries()) {
    const cross: number[][] = Array.from({ length: h }, () => [])
    for (const [a, b] of blocks.flat())
      for (let i = a, j = b - 1; i < b; j = i++) {
        const zi = xz[i * 2 + 1], zj = xz[j * 2 + 1], row = (z: number) => ((z + H / 2) / H) * h - 0.5
        for (let r = Math.max(0, Math.ceil(Math.min(row(zi), row(zj)))); r < h && r < Math.max(row(zi), row(zj)); r++) cross[r].push(xz[i * 2] + ((xz[j * 2] - xz[i * 2]) * (r - row(zi))) / (row(zj) - row(zi)))
      }
    for (const [r, c] of cross.entries()) {
      c.sort((a, b) => a - b)
      for (let k = 0; k + 1 < c.length; k += 2) {
        const col = (x: number) => Math.max(0, Math.min(w, Math.ceil(((x + W / 2) / W) * w - 0.5)))
        out.fill(BASE + l * lh, r * w + col(c[k]), r * w + col(c[k + 1]))
      }
    }
  }
  return out
}
