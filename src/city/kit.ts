// 砌地標和船的小工具：全部是一塊塊平面，顏色寫在頂點上。
// 顏色的第四個數：0–1 = 夜晚自己發多少光；2 = 有窗的玻璃牆（夜晚窗會亮）；3 = 霓虹一層層變色（中環中心）
import * as THREE from 'three'

export type P3 = [number, number, number]
export type P2 = [number, number]
export type Ink = [number, number, number, number]

const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
/** 色號 → 顏色；g = 發光 / 牆的款式 */
export const ink = (hex: number, g = 0): Ink => [lin(((hex >> 16) & 255) / 255), lin(((hex >> 8) & 255) / 255), lin((hex & 255) / 255), g]
export const ngon = (n: number, r: number, turn = 0, rz = r): P2[] => Array.from({ length: n }, (_, i) => [Math.cos(turn + (i / n) * 2 * Math.PI) * r, Math.sin(turn + (i / n) * 2 * Math.PI) * rz])
export const rect = (w: number, d: number): P2[] => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
/** 切了角的方形 */
export const cut = (w: number, d: number, c: number): P2[] => [[-w / 2 + c, -d / 2], [w / 2 - c, -d / 2], [w / 2, -d / 2 + c], [w / 2, d / 2 - c], [w / 2 - c, d / 2], [-w / 2 + c, d / 2], [-w / 2, d / 2 - c], [-w / 2, -d / 2 + c]]
export const zoom = (p: P2[], k: number, kz = k): P2[] => p.map(([x, z]) => [x * k, z * kz])
export const move = (p: P2[], x: number, z: number): P2[] => p.map(([a, b]) => [a + x, b + z])

export class Kit {
  pos: number[] = []
  nor: number[] = []
  col: number[] = []
  place: number[] = []
  private o = { x: 0, y: 0, z: 0, c: 1, s: 0, k: 1, ky: 1, id: 0 }

  /** 之後砌的東西放在哪裏、轉多少、放大多少、屬於哪個地方 */
  at(x: number, y: number, z: number, rot = 0, k = 1, id = 0, ky = k) {
    this.o = { x, y, z, c: Math.cos(rot), s: Math.sin(rot), k, ky, id }
    return this
  }
  private put(p: P3, n: P3, i: Ink) {
    const o = this.o, x = p[0] * o.k, z = p[2] * o.k
    this.pos.push(o.x + x * o.c + z * o.s, o.y + p[1] * o.ky, o.z - x * o.s + z * o.c)
    const nx = n[0] / o.k, ny = n[1] / o.ky, nz = n[2] / o.k, X = nx * o.c + nz * o.s, Z = -nx * o.s + nz * o.c, l = Math.hypot(X, ny, Z) || 1
    this.nor.push(X / l, ny / l, Z / l)
    this.col.push(...i)
    this.place.push(o.id)
  }
  /** 三角形；from = 物件裏面的一點，用來分清哪邊朝外 */
  tri(a: P3, b: P3, c: P3, i: Ink, from?: P3) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    let n: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (Math.hypot(...n) < 1e-9) return this
    if (from && n[0] * (a[0] - from[0]) + n[1] * (a[1] - from[1]) + n[2] * (a[2] - from[2]) < 0) n = [-n[0], -n[1], -n[2]]
    for (const p of [a, b, c]) this.put(p, n, i)
    return this
  }
  quad(a: P3, b: P3, c: P3, d: P3, i: Ink, from?: P3) {
    return this.tri(a, b, c, i, from).tri(a, c, d, i, from)
  }
  /** 一層層疊上去（每層同樣多的角） */
  loft(list: [number, P2[]][], i: Ink, top: Ink | null = i) {
    for (let k = 1; k < list.length; k++) {
      const [y0, p] = list[k - 1], [y1, q] = list[k], n = p.length
      const cx = p.reduce((a, b) => a + b[0], 0) / n, cz = p.reduce((a, b) => a + b[1], 0) / n
      for (let j = 0; j < n; j++) {
        const m = (j + 1) % n, mid: P3 = [cx, (y0 + y1) / 2, cz]
        this.quad([p[j][0], y0, p[j][1]], [p[m][0], y0, p[m][1]], [q[m][0], y1, q[m][1]], [q[j][0], y1, q[j][1]], i, mid)
      }
    }
    const [y, t] = list[list.length - 1], n = t.length
    if (top) {
      const c: P3 = [t.reduce((a, b) => a + b[0], 0) / n, y, t.reduce((a, b) => a + b[1], 0) / n]
      for (let j = 0; j < n; j++) this.tri(c, [t[j][0], y, t[j][1]], [t[(j + 1) % n][0], y, t[(j + 1) % n][1]], top, [c[0], y - 1, c[2]])
    }
    return this
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, i: Ink, top: Ink = i) {
    return this.loft([[y, move(rect(w, d), x, z)], [y + h, move(rect(w, d), x, z)]], i, top)
  }
  /** 由一點到另一點的一條柱 / 纜 */
  beam(a: P3, b: P3, r: number, i: Ink, r2 = r, n = 4) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), u = new THREE.Vector3(0, 1, 0)
    if (Math.abs(d.y) > 0.95) u.set(1, 0, 0)
    const s = new THREE.Vector3().crossVectors(d, u).normalize(), t = new THREE.Vector3().crossVectors(s, d)
    const ring = (p: P3, q: number) => Array.from({ length: n }, (_, k): P3 => { const w = ((k + 0.5) / n) * 2 * Math.PI, c = Math.cos(w) * q, e = Math.sin(w) * q; return [p[0] + s.x * c + t.x * e, p[1] + s.y * c + t.y * e, p[2] + s.z * c + t.z * e] })
    const A = ring(a, r), B = ring(b, r2), mid: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    for (let k = 0; k < n; k++) this.quad(A[k], A[(k + 1) % n], B[(k + 1) % n], B[k], i, mid)
    return this
  }
  path(p: P3[], r: number, i: Ink, n = 4) {
    for (let k = 1; k < p.length; k++) this.beam(p[k - 1], p[k], r, i, r, n)
    return this
  }
  /** 一塊平滑的曲面（u、v 由 0 到 1） */
  skin(f: (u: number, v: number) => P3, nu: number, nv: number, i: Ink | ((u: number, v: number) => Ink), flip = false) {
    const e = 1e-3, N = (u: number, v: number): P3 => {
      const a = f(Math.min(1, u + e), v), b = f(Math.max(0, u - e), v), c = f(u, Math.min(1, v + e)), d = f(u, Math.max(0, v - e))
      const p = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], q = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], s = flip ? -1 : 1
      return [s * (p[1] * q[2] - p[2] * q[1]), s * (p[2] * q[0] - p[0] * q[2]), s * (p[0] * q[1] - p[1] * q[0])]
    }
    const at = (u: number, v: number) => this.put(f(u, v), N(u, v), typeof i === 'function' ? i(u, v) : i)
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) {
      const u0 = a / nu, u1 = (a + 1) / nu, v0 = b / nv, v1 = (b + 1) / nv
      at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v0), at(u1, v1), at(u0, v1)
    }
    return this
  }
  /** 車床：輪廓 [半徑, 高度] 轉一圈 */
  lathe(prof: P2[], n: number, i: Ink | ((v: number) => Ink), sx = 1, sz = 1, x = 0, y = 0, z = 0) {
    const m = prof.length - 1
    return this.skin((u, v) => {
      const k = Math.min(m - 1, Math.floor(v * m)), t = v * m - k, r = prof[k][0] + (prof[k + 1][0] - prof[k][0]) * t, h = prof[k][1] + (prof[k + 1][1] - prof[k][1]) * t, a = u * 2 * Math.PI
      return [x + Math.cos(a) * r * sx, y + h, z + Math.sin(a) * r * sz]
    }, n, m, typeof i === 'function' ? (_, v) => i(v) : i, true)
  }
  ball(x: number, y: number, z: number, rx: number, ry: number, rz: number, i: Ink, n = 12) {
    return this.lathe(Array.from({ length: 9 }, (_, k): P2 => [Math.max(0.001, Math.sin((k / 8) * Math.PI)), -Math.cos((k / 8) * Math.PI) * ry]), n, i, rx, rz, x, y, z)
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 4))
    g.setAttribute('place', new THREE.Float32BufferAttribute(this.place, 1))
    return g
  }
}
