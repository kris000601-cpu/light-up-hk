// 海上的船，日夜同一隊（白天是白色小紙船，夜晚有燈。Chris 2026-12-30：「水面上也時不時多駛過幾個船，不然空空蕩蕩」）。照真的航線走（routes.ts）：
// 天星小輪兩頭一樣，到埗不掉頭；其他船到了停一停、慢慢轉身再出發。靠右行，前面有船就慢下來讓一讓。
import * as THREE from 'three'
import { Kit, cut, ink, move, type Ink, type P2 } from './kit'
import { ROUTES, smoothPath, type Pt } from './routes'
import { H, W } from './scale'

type Kind = 'ferry' | 'big' | 'jet' | 'barge' | 'coaster' | 'cargo' | 'junk' | 'yacht' | 'cruise'
/** size = 船有多長；rows = 甲板上一排排小燈的高度；mast = 桅燈 */
const KIND: Record<Kind, { size: number; rows: number[]; mast?: [number, number]; wide: number; reach?: number }> = {
  ferry: { size: 1.5, rows: [0.23, 0.38], wide: 0.42 },
  big: { size: 2.1, rows: [0.2, 0.34, 0.48], mast: [0.35, 0.78], wide: 0.5 },
  jet: { size: 1.7, rows: [0.26], mast: [0.2, 0.5], wide: 0.5 },
  barge: { size: 2.3, rows: [0.17], mast: [-0.2, 1.12], wide: 0.6 },
  coaster: { size: 2.7, rows: [], mast: [-1, 0.74], wide: 0.5, reach: 0.12 },
  cargo: { size: 4.6, rows: [], mast: [-1.72, 1.12], wide: 0.66, reach: 0.12 },
  junk: { size: 1.35, rows: [0.16], wide: 0.4 },
  yacht: { size: 0.8, rows: [0.1], wide: 0.2 },
  cruise: { size: 5.4, rows: [0.18, 0.44, 0.7, 0.96], wide: 0.7 },
}

interface Ship {
  kind: Kind
  /** 走過的點，和每點離起點多遠 */
  path: Pt[]
  far: number[]
  len: number
  s: number
  dir: 1 | -1
  v: number
  speed: number
  wait: number
  rest: [number, number]
  loop: boolean
  lane: number
  /** 渡輪各有自己的泊位：離航線中間多遠，來回都一樣 */
  berth: number
  yaw: number
  set: boolean
  /** 船身；影子（只在白天）；燈和倒影（只在夜晚） */
  on: THREE.Object3D[]
  day: THREE.Object3D[]
  dusk: THREE.Object3D[]
  geo: THREE.BufferGeometry
  m: THREE.Matrix4
  x: number
  z: number
  hx: number
  hz: number
  r: number
}

const WHITE = ink(0xf3f1ea), GLASS = (k = 2): Ink => ink(0xffd9a0, k)
const hull = (k: Kit, l: number, w: number, h: number, i: Ink, bow: number, z = 0) =>
  k.loft([[-0.06, move([[-l / 2, -w * 0.4], [l / 2 - bow * 1.2, -w * 0.4], [l / 2 - 0.05, 0], [l / 2 - bow * 1.2, w * 0.4], [-l / 2, w * 0.4]], 0, z)], [h, move([[-l / 2, -w / 2], [l / 2 - bow, -w / 2], [l / 2, 0], [l / 2 - bow, w / 2], [-l / 2, w / 2]], 0, z)]], i)

/** 白天沒有的幾種船：離島渡輪、港澳快船、躉船、內河貨船 */
function build(): Record<'big' | 'jet' | 'barge' | 'coaster', THREE.BufferGeometry> {
  const big = new Kit()
  hull(big, 2.1, 0.5, 0.16, ink(0x2b5c8a), 0.4)
  for (let i = 0; i < 3; i++) {
    const l = 1.62 - i * 0.2, x = -0.12 - i * 0.04, y = 0.16 + i * 0.14
    big.loft([[y, move(cut(l, 0.44 - i * 0.04, 0.08), x, 0)], [y + 0.1, move(cut(l, 0.44 - i * 0.04, 0.08), x, 0)]], GLASS(), WHITE).loft([[y + 0.1, move(cut(l + 0.06, 0.47 - i * 0.04, 0.08), x, 0)], [y + 0.14, move(cut(l + 0.06, 0.47 - i * 0.04, 0.08), x, 0)]], WHITE)
  }
  big.box(-0.5, 0.58, 0, 0.2, 0.14, 0.16, ink(0xc4543c)).box(0.35, 0.58, 0, 0.02, 0.2, 0.02, WHITE)
  const jet = new Kit()
  for (const z of [-0.17, 0.17]) hull(jet, 1.7, 0.13, 0.12, WHITE, 0.36, z)
  const nose = (l: number, w: number, x: number): P2[] => [[x - l / 2, -w / 2], [x + l / 2 - 0.34, -w / 2], [x + l / 2, -w * 0.2], [x + l / 2, w * 0.2], [x + l / 2 - 0.34, w / 2], [x - l / 2, w / 2]]
  jet.loft([[0.12, nose(1.5, 0.48, -0.04)], [0.2, nose(1.46, 0.48, -0.05)]], ink(0xb8432f), WHITE).loft([[0.2, nose(1.3, 0.42, -0.08)], [0.31, nose(1.12, 0.38, -0.12)]], GLASS(), WHITE).loft([[0.31, nose(0.6, 0.28, 0)], [0.41, nose(0.44, 0.24, -0.03)]], GLASS(1), WHITE)
  const barge = new Kit()
  hull(barge, 2.3, 0.6, 0.14, ink(0x3a3f45), 0.2)
  barge.box(-0.85, 0.14, 0, 0.36, 0.24, 0.42, GLASS(), WHITE).box(-0.25, 0.14, 0, 0.2, 0.18, 0.2, ink(0xc08a35))
  barge.beam([-0.25, 0.3, 0], [0.55, 1.1, 0], 0.022, ink(0xd0a050)).beam([-0.25, 0.3, 0], [-0.2, 1.1, 0], 0.02, ink(0xd0a050)).beam([-0.2, 1.1, 0], [0.55, 1.1, 0], 0.008, ink(0xd0a050)).beam([0.55, 1.1, 0], [0.55, 0.4, 0], 0.007, ink(0xd0a050))
  for (const [x, z, h] of [[0.2, -0.13, 0.16], [0.2, 0.13, 0.08], [0.48, -0.13, 0.08], [0.48, 0.13, 0.16], [0.76, 0, 0.08]]) barge.box(x, 0.14, z, 0.26, h, 0.22, ink([0xa84b38, 0x3f6f8f, 0x4f8a6a][Math.round((x + z + 1) * 10) % 3]))
  const coaster = new Kit()
  hull(coaster, 2.7, 0.5, 0.2, ink(0x7a3328), 0.5)
  coaster.box(-1, 0.2, 0, 0.32, 0.4, 0.42, GLASS(), WHITE)
  for (let i = 0; i < 6; i++) for (const z of [-0.12, 0.12]) coaster.box(-0.62 + i * 0.27, 0.2, z, 0.25, 0.1 * (1 + ((i * 3 + (z > 0 ? 1 : 0)) % 3 > 0 ? 1 : 0)), 0.22, ink([0xb4533e, 0x3f6f8f, 0xd9a441, 0x4f8a6a, 0xd8d3c4][(i * 2 + (z > 0 ? 3 : 0)) % 5]))
  const out = { big: big.build(), jet: jet.build(), barge: barge.build(), coaster: coaster.build() }
  for (const g of Object.values(out)) g.translate(0, -0.27, 0)
  return out
}

/** 每條船：走哪條線、由哪裏開始（0–1）、去程還是回程、多快、到了停多少秒 */
const PLAN: [Kind, keyof typeof ROUTES, number, 1 | -1, number, [number, number]][] = [
  ['ferry', 'star', 0.3, 1, 0.36, [5, 11]], ['ferry', 'star', 0.75, -1, 0.36, [5, 11]], ['ferry', 'wan', 0.55, 1, 0.38, [6, 14]], ['ferry', 'hungHom', 0.4, 1, 0.38, [8, 18]],
  ['junk', 'junk', 0.52, 1, 0.24, [4, 9]], ['ferry', 'tour', 0.12, 1, 0.34, [0, 0]], ['yacht', 'causeway', 0.35, 1, 0.8, [12, 40]], ['yacht', 'west', 0.2, 1, 0.7, [10, 30]],
  ['big', 'cheungChau', 0.05, 1, 0.75, [10, 25]], ['big', 'cheungChau', 0.6, -1, 0.75, [10, 25]], ['big', 'lamma', 0.16, -1, 0.7, [10, 25]],
  ['jet', 'macau', 0.06, 1, 1.9, [6, 20]], ['jet', 'macau', 0.5, -1, 1.9, [6, 20]],
  ['barge', 'fairway', 0.665, 1, 0.42, [5, 20]], ['coaster', 'fairway', 0.735, -1, 0.5, [5, 20]], ['barge', 'fairway', 0.5, 1, 0.42, [5, 20]], ['coaster', 'fairway', 0.9, -1, 0.5, [5, 20]], ['coaster', 'fairway', 0.3, 1, 0.5, [5, 20]],
  ['cargo', 'cargo', 0.86, 1, 0.42, [20, 40]], ['cargo', 'cargo', 0.35, -1, 0.42, [20, 40]], ['coaster', 'river', 0.45, 1, 0.5, [5, 20]], ['barge', 'river', 0.15, -1, 0.45, [5, 20]],
  ['yacht', 'south', 0.4, 1, 0.55, [8, 25]], ['yacht', 'saiKung', 0.3, 1, 0.5, [8, 25]],
]
const smooth = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }

export class Fleet {
  ships: Ship[] = []
  private seed = 20261230
  /** 船放大多少：拉遠了照真的比例就看不見 */
  zoom = 1
  dark = false

  /** make：把船身和影子放進畫面，回傳跟着船走的東西；燈和倒影入夜才加（dress） */
  constructor(old: Record<'ferry' | 'junk' | 'cargo' | 'yacht' | 'cruise', THREE.BufferGeometry>, make: (geo: THREE.BufferGeometry, m: THREE.Matrix4) => { on: THREE.Object3D[]; day: THREE.Object3D[] }) {
    const geo = { ...old, ...build() }
    const add = (kind: Kind, path: Pt[], s: number, dir: 1 | -1, speed: number, rest: [number, number], loop: boolean, berth = 0) => {
      const far = [0]
      for (let i = 1; i < path.length; i++) far.push(far[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]))
      const len = far[far.length - 1], m = new THREE.Matrix4()
      this.ships.push({ kind, path, far, len, s: s * len, dir, v: speed, speed, wait: 0, rest, loop, lane: kind === 'ferry' || loop ? 0 : (kind === 'jet' ? 1.2 : 0.35) + KIND[kind].wide, berth, yaw: 0, set: false, ...make(geo[kind], m), dusk: [], geo: geo[kind], m, x: 0, z: 0, hx: 1, hz: 0, r: 0 })
    }
    const xz = (p: readonly Pt[]) => p.map(([x, z]): Pt => [x - W / 2, z - H / 2]), cache = new Map<string, Pt[]>()
    for (const [kind, name, at, dir, speed, rest] of PLAN) {
      if (!cache.has(name)) cache.set(name, xz(smoothPath(ROUTES[name])))
      add(kind, cache.get(name)!, at, dir, speed, rest, name === 'tour', name === 'star' ? dir * 0.42 : 0)
    }
    // 泊在啟德的郵輪
    add('cruise', xz([[612.6, 459.4], [612.7, 459.5]]), 0, 1, 0, [1e9, 1e9], false)
  }
  private rnd() {
    return (this.seed = (this.seed * 16807) % 2147483647) / 2147483647
  }
  private lights(kind: Kind) {
    const k = KIND[kind], L = k.size, out: number[] = [], a = -0.36 * L, b = 0.32 * L
    for (const y of k.rows) for (let x = a; x <= b; x += Math.max(0.2, L / 12)) for (const s of [-1, 1]) out.push(x, y - 0.27, s * k.wide * 0.5)
    if (k.reach) for (let y = 0.3; y < (k.mast?.[1] ?? 0.6) - 0.1; y += 0.16) for (const s of [-1, 1]) out.push(-0.374 * L, y - 0.27, s * k.wide * 0.45)
    if (k.mast) out.push(k.mast[0], k.mast[1] - 0.27, 0)
    return out
  }
  dress(make: (geo: THREE.BufferGeometry, lamps: number[], m: THREE.Matrix4) => THREE.Object3D[]) {
    const lamps = Object.fromEntries((Object.keys(KIND) as Kind[]).map((k) => [k, this.lights(k)])) as Record<Kind, number[]>
    for (const b of this.ships) for (const o of (b.dusk = make(b.geo, lamps[b.kind], b.m))) o.visible = false
  }
  step(dt: number, clock: number, wide: number, fx: number, fz: number) {
    const z = (this.zoom = this.dark ? Math.min(2.2, Math.max(1, (wide / 60) ** 0.5)) : Math.min(2, Math.max(1.35, 1.2 * (wide / 60) ** 0.5))), sec = dt / 1000
    for (const [n, b] of this.ships.entries()) {
      const L = KIND[b.kind].size * z, edge = b.loop ? 1e3 : Math.min(b.s, b.len - b.s)
      let want = b.speed * z * (0.1 + 0.9 * smooth(0, L * 2.2, edge))
      // 再走八秒會不會撞上：編號大的讓編號小的；停下來反而擋路，就繼續走
      for (let k = 0; k < n; k++) {
        const o = this.ships[k], dx = o.x - b.x, dz = o.z - b.z, room = (L + KIND[o.kind].size * z) * 0.46 + 0.25
        if (Math.abs(dx) > 26 || Math.abs(dz) > 26 || !o.set) continue
        const near = (v: number) => {
          const vx = o.hx * o.v - b.hx * v, vz = o.hz * o.v - b.hz * v, t = Math.min(8, Math.max(0, -(dx * vx + dz * vz) / (vx * vx + vz * vz || 1)))
          return Math.hypot(dx + vx * t, dz + vz * t)
        }
        if (near(b.speed * z) < room && near(0) > room * 0.8) want *= 0.03
      }
      if (b.wait > 0) (b.wait -= sec), (b.v = 0)
      else {
        b.v += (want - b.v) * (1 - Math.exp(-dt / (want < b.v ? 700 : 1300)))
        b.s += b.dir * b.v * sec
        if (b.loop) b.s = (b.s + b.len) % b.len
        else if (b.s <= 0 || b.s >= b.len) {
          b.s = Math.min(b.len, Math.max(0, b.s))
          b.dir = b.s <= 0 ? 1 : -1
          b.wait = b.rest[0] + (b.rest[1] - b.rest[0]) * this.rnd()
          b.v = 0
        }
      }
      let i = Math.min(b.path.length - 2, Math.floor((b.s / b.len) * (b.path.length - 1)))
      while (i > 0 && b.far[i] > b.s) i--
      while (i < b.path.length - 2 && b.far[i + 1] < b.s) i++
      const [ax, az] = b.path[i], [bx, bz] = b.path[i + 1], l = b.far[i + 1] - b.far[i] || 1, t = (b.s - b.far[i]) / l, tx = (bx - ax) / l, tz = (bz - az) / l
      b.hx = tx * b.dir
      b.hz = tz * b.dir
      const off = b.lane * Math.min(z, 1.4) * smooth(0, 5, edge)
      b.x = ax + (bx - ax) * t - b.hz * off - tz * b.berth * z
      b.z = az + (bz - az) * t + b.hx * off + tx * b.berth * z
      // 天星小輪兩頭一樣，回程不轉身
      const both = b.kind === 'ferry' && !b.loop, goal = both ? Math.atan2(-tz, tx) : Math.atan2(-b.hz, b.hx), turn = Math.atan2(Math.sin(goal - b.yaw), Math.cos(goal - b.yaw))
      b.yaw += b.set ? turn * (1 - Math.exp(-dt / (700 + L * 420))) : turn
      b.set = true
      const see = Math.hypot(b.x - fx, b.z - fz) < wide * 2.1 + 12, roll = Math.sin(clock / 1100 + n * 1.7) * 0.02 / (1 + L * 0.4)
      for (const o of b.on) o.visible = see
      for (const o of b.day) o.visible = see && !this.dark
      for (const o of b.dusk) o.visible = see && this.dark
      if (see) b.m.compose(new THREE.Vector3(b.x, (z - 1) * 0.3 + Math.sin(clock / 900 + n * 2.3) * 0.012, b.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, b.yaw, roll * 0.5, 'YXZ')), new THREE.Vector3(z, z, z))
      b.r = see ? Math.hypot(b.x - fx, b.z - fz) / L : 1e9
    }
  }
  /** 離畫面中間最近、又正在走的八條船，交給海面畫船尾的浪 */
  wakes(at: THREE.Vector4[], how: THREE.Vector2[]) {
    const near = this.ships.filter((b) => b.r < 1e8 && b.v > 0.02).sort((a, b) => a.r - b.r).slice(0, at.length)
    for (let i = 0; i < at.length; i++) {
      const b = near[i]
      if (!b) { how[i].set(1, 0); at[i].set(1e6, 0, 1, 0); continue }
      at[i].set(b.x, b.z, b.hx, b.hz)
      how[i].set(KIND[b.kind].size * this.zoom, Math.min(1, b.v / (b.speed * this.zoom)) * Math.min(1, 0.55 + b.speed * 0.4))
    }
  }
}
