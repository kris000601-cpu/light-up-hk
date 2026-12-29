// 認得出的地標、大橋和船。位置和高度用地政總署的官方數據（中銀、IFC、ICC、橋塔都量過），
// 底座放大 1.3 至 1.5 倍，細小的（摩天輪、鐘樓、大佛）放得更大，跟真的城市模型一樣。
// 這裏砌了的，tools/build-city.mjs 的 SKIP 要剔走原本那座，不然兩座疊在一起。
import type { BufferGeometry } from 'three'
import type { CityData } from './data'
import { Kit, cut, ink, move, ngon, rect, zoom, type Ink, type P2, type P3 } from './kit'
import { H, MU, W, ZB } from './scale'

export interface Boat {
  geo: BufferGeometry
  path: P2[]
  speed: number
  at: number
  size: number
}

const GLASS = ink(0x8fb0c4, 2), STEEL = ink(0xc9d3d8), WHITE = ink(0xf3f1ea), GOLD = ink(0xc9a45c)
/** 米 → 高度 */
const m = (v: number) => (v / MU) * ZB

/** ground：地面有多高（白模的山是一層層的，跟真地形不同） */
export function landmarks(d: CityData, ground?: (x: number, z: number) => number): { fixed: BufferGeometry; boats: Boat[] } {
  const k = new Kit()
  const X = (mx: number) => mx - W / 2, Z = (my: number) => my - H / 2
  const idAt = (x: number, z: number) => {
    for (let r = 0; r < 14; r++) for (let a = 0; a < 16; a++) {
      const px = Math.round(((x + W / 2 + Math.cos(a * 0.3927) * r * 0.5) / W) * d.idw), py = Math.round(((z + H / 2 + Math.sin(a * 0.3927) * r * 0.5) / H) * d.idh), v = d.id[py * d.idw + px]
      if (v) return v
    }
    return 0
  }
  const groundAt = ground ?? ((x: number, z: number) => {
    let best = 1e9, y = 0.5
    for (let i = 0; i < d.pos.length; i += 3) {
      const q = (d.pos[i] - x) ** 2 + (d.pos[i + 2] - z) ** 2
      if (q < best) (best = q), (y = d.pos[i + 1])
    }
    return y
  })
  /** 站在地圖上某一點砌 */
  const on = (mx: number, my: number, rot = 0, s = 1, ky = s, y?: number) => k.at(X(mx), (y ?? groundAt(X(mx), Z(my))) - 0.1, Z(my), rot, s, idAt(X(mx), Z(my)), ky)

  // ---------- 環球貿易廣場 ICC（484 米）：四面牆像四塊鱗片，頂上收開口 ----------
  on(532.4, 464.4, 0.2, 1.45, 1)
  {
    const h = m(484), core = cut(0.98, 0.98, 0.14)
    k.loft([[0, zoom(core, 1.1)], [h * 0.06, core], [h * 0.7, zoom(core, 0.97)], [h * 0.955, zoom(core, 0.88)]], GLASS, STEEL)
    for (let a = 0; a < 4; a++) {
      const c = Math.cos((a * Math.PI) / 2), s = Math.sin((a * Math.PI) / 2), q = (x: number, y: number, z: number): P3 => [x * c - z * s, y, x * s + z * c]
      const w = 0.345, z = 0.5
      for (const [y0, y1, z0, z1, w0, w1] of [[0, h * 0.05, z + 0.2, z + 0.06, w * 1.12, w], [h * 0.05, h * 0.7, z + 0.06, z + 0.03, w, w], [h * 0.7, h, z + 0.03, z - 0.045, w, w * 0.92]]) {
        k.quad(q(-w0, y0, z0), q(w0, y0, z0), q(w1, y1, z1), q(-w1, y1, z1), ink(0x9dbccd, 2), [0, h / 2, 0])
        for (const g of [-1, 1]) k.quad(q(g * w0, y0, z0), q(g * w1, y1, z1), q(g * w1, y1, z1 - 0.1), q(g * w0, y0, z0 - 0.1), STEEL, [0, h / 2, 0])
      }
      k.quad(q(-w * 0.92, h, z - 0.045), q(w * 0.92, h, z - 0.045), q(w * 0.92, h, z - 0.12), q(-w * 0.92, h, z - 0.12), ink(0xdfe8ec, 0.7), [0, 0, 0])
      k.quad(q(-w * 0.92, h, z - 0.12), q(w * 0.92, h, z - 0.12), q(w * 0.95, h * 0.95, z - 0.12), q(-w * 0.95, h * 0.95, z - 0.12), STEEL)
    }
  }

  // ---------- 國際金融中心二期（415 米）、一期（210 米）：一級級收窄，頂上一圈爪 ----------
  const ifc = (mx: number, my: number, h: number, s: number) => {
    on(mx, my, 0.42, s, 1)
    const p = cut(1, 1, 0.16)
    k.loft([[0, p], [h * 0.55, p]], ink(0xa9bfca, 2), STEEL)
    k.loft([[h * 0.55, zoom(p, 0.95)], [h * 0.74, zoom(p, 0.95)]], ink(0xa9bfca, 2), STEEL)
    k.loft([[h * 0.74, zoom(p, 0.89)], [h * 0.88, zoom(p, 0.88)]], ink(0xb4c8d2, 2), STEEL)
    k.loft([[h * 0.88, zoom(p, 0.8)], [h * 0.95, zoom(p, 0.72)]], ink(0xdce9ee, 0.55), STEEL)
    for (let a = 0; a < 20; a++) {
      const t = (a / 20) * 2 * Math.PI, r = 0.47 / Math.max(Math.abs(Math.cos(t)), Math.abs(Math.sin(t))) ** 0.8, c = Math.cos(t), e = Math.sin(t)
      k.beam([c * r * 0.93, h * 0.87, e * r * 0.93], [c * r * 0.8, h * (0.985 + 0.015 * Math.cos(4 * t)), e * r * 0.8], 0.026, ink(0xf2f6f7, 0.85), 0.012)
    }
    for (const x of [-0.26, 0, 0.26]) for (const [c, e] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) k.beam([c * 0.505 - e * x, 0, e * 0.505 + c * x], [c * 0.505 - e * x, h * 0.55, e * 0.505 + c * x], 0.014, STEEL)
  }
  ifc(530.8, 496.4, m(415), 1.32)
  ifc(529.1, 499.0, m(210), 1.0)

  // ---------- 中銀大廈（頂 315 米，天線 367 米）：四支三角柱，一支比一支高，白色交叉骨架 ----------
  on(534.5, 507.4, 0.62, 1.34, 1)
  {
    const s = 0.5, mod = m(315) / 6.1, c: P2[] = [[-s, -s], [s, -s], [s, s], [-s, s]], tops = [2.2, 5.1, 3.2, 4.2], glass = ink(0x7ea3bb, 2), bone = ink(0xf4f7f8, 0.8)
    k.box(0, 0, 0, 1.12, mod * 0.3, 1.12, ink(0xb9b2a6))
    for (let a = 0; a < 4; a++) {
      const A = c[a], B = c[(a + 1) % 4], h = tops[a] * mod, up = h + mod, mid: P3 = [(A[0] + B[0]) / 4, h / 2, (A[1] + B[1]) / 4]
      k.quad([A[0], 0, A[1]], [B[0], 0, B[1]], [B[0], h, B[1]], [A[0], h, A[1]], glass, mid)
      k.quad([A[0], 0, A[1]], [0, 0, 0], [0, up, 0], [A[0], h, A[1]], glass, mid)
      k.quad([B[0], 0, B[1]], [0, 0, 0], [0, up, 0], [B[0], h, B[1]], glass, mid)
      k.tri([A[0], h, A[1]], [B[0], h, B[1]], [0, up, 0], ink(0xa7c4d4, 0.12), [0, 0, 0])
      const o = 1.012, a3 = (p: P2, y: number): P3 => [p[0] * o, y, p[1] * o]
      for (let y = 0; y < h - 0.01; y += mod) {
        const y1 = Math.min(h, y + mod), t = (y1 - y) / mod, M = (p: P2, q: P2): P2 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]
        k.beam(a3(A, y), a3(M(A, B), y1), 0.019, bone).beam(a3(B, y), a3(M(B, A), y1), 0.019, bone)
      }
      k.beam(a3(A, 0), a3(A, h), 0.022, bone).beam(a3(B, 0), a3(B, h), 0.022, bone)
      k.beam(a3(A, h), a3(B, h), 0.017, bone).beam([A[0], h, A[1]], [0, up, 0], 0.019, bone).beam([B[0], h, B[1]], [0, up, 0], 0.019, bone)
    }
    const t = 6.1 * mod
    for (const x of [-0.075, 0.075]) k.beam([x, t - mod * 0.35, x], [x, m(367), x], 0.017, bone, 0.008)
  }

  // ---------- 滙豐總行（179 米）：灰色，外露的衣架形鋼架 ----------
  on(531.1, 505.7, 0.62, 1.15, 1)
  {
    const grey = ink(0x8c979c, 2), rod = ink(0xaab4b8, 0.15), h = m(179)
    k.box(0, 0, -0.18, 0.92, h * 0.78, 0.26, grey, STEEL).box(0, 0, 0.06, 0.92, h, 0.24, grey, STEEL).box(0, 0, 0.27, 0.92, h * 0.64, 0.2, grey, STEEL)
    for (const [z, H1] of [[-0.32, 0.78], [0.385, 0.64]]) {
      for (const x of [-0.3, 0.3]) k.beam([x, 0, z], [x, h * H1, z], 0.024, rod)
      for (let y = 0.2; y < H1; y += 0.145) for (const g of [-1, 1]) k.beam([g * 0.3, h * (y + 0.04), z], [0, h * y, z], 0.014, ink(0xc8453a, 0.5)).beam([g * 0.3, h * (y + 0.04), z], [g * 0.46, h * y, z], 0.014, ink(0xc8453a, 0.5))
    }
  }

  // ---------- 中環廣場（374 米）：三角形，金色尖頂 ----------
  on(554.1, 505.6, 0.3, 1.3, 1)
  {
    const h = m(309), tri: P2[] = []
    for (let a = 0; a < 3; a++) for (const e of [-0.2, 0.2]) tri.push([Math.cos((a * 2 * Math.PI) / 3 + e) * 0.62, Math.sin((a * 2 * Math.PI) / 3 + e) * 0.62])
    k.loft([[0, zoom(tri, 1.12)], [h * 0.12, zoom(tri, 1.12)]], ink(0xb7a98f, 2), STEEL)
    k.loft([[h * 0.12, tri], [h * 0.93, tri]], ink(0xb3b9b4, 2), GOLD)
    k.loft([[h * 0.93, zoom(tri, 0.86)], [h * 0.965, zoom(tri, 0.86)], [m(325), zoom(tri, 0.04)]], ink(0xd8b35e, 0.6))
    k.beam([0, m(318), 0], [0, m(374), 0], 0.024, ink(0xffd98a, 0.95), 0.008)
    for (const p of tri) k.beam([p[0] * 1.01, h * 0.12, p[1] * 1.01], [p[0] * 1.01, h * 0.93, p[1] * 1.01], 0.015, ink(0xe3c98d, 0.35))
  }

  // ---------- 中環中心（346 米）：星形，夜晚一條條霓虹 ----------
  on(523.2, 497.6, 0.35, 1.25, 1)
  {
    const h = m(302), star: P2[] = Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 0.45 : 0.56, a = (i / 16) * 2 * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r] })
    k.loft([[0, star], [h * 0.9, star]], ink(0xa4b4bd, 3), STEEL)
    for (let i = 0; i < 4; i++) k.loft([[h * (0.9 + i * 0.03), zoom(star, 0.84 - i * 0.18)], [h * (0.93 + i * 0.03), zoom(star, 0.84 - i * 0.18)]], ink(0xc3d2da, 3), STEEL)
    k.beam([0, h, 0], [0, m(346), 0], 0.022, ink(0xffffff, 0.8), 0.008)
  }

  // ---------- 合和中心（216 米）：圓柱 ----------
  on(551.0, 515.3, 0, 1.25, 1)
  k.loft([[0, ngon(24, 0.4)], [m(200), ngon(24, 0.4)]], ink(0xd7d3c8, 2), ink(0xb9b6ad)).loft([[m(200), ngon(24, 0.44)], [m(212), ngon(24, 0.44)]], ink(0xc9c4b7, 0.35)).loft([[m(212), ngon(12, 0.24)], [m(222), ngon(12, 0.24)]], ink(0xb9b6ad))

  // ---------- 會展新翼：海鳥展翅 ----------
  on(553.6, 499.9, 0.12, 1)
  {
    const roof = ink(0xd5dde0, 0.1), under = ink(0x9db6c2, 2)
    k.loft([[0, cut(3.3, 2.7, 0.5)], [m(26), cut(3.3, 2.7, 0.5)]], under, ink(0xcfd4d2))
    k.loft([[m(26), move(cut(2.5, 2.2, 0.5), 0, 0.1)], [m(46), move(cut(2.1, 1.9, 0.5), 0, 0.1)]], under, STEEL)
    for (const [w, dz, h, dp] of [[3.9, -0.62, 1.55, 1.35], [3.1, 0.12, 2.2, 1.25], [2.1, 0.78, 2.7, 1.05]]) {
      const f = (u: number, v: number): P3 => { const a = u * 2 - 1, c = 1 - Math.abs(a) ** 1.7; return [a * w * 0.5, h * (0.62 + 0.38 * c) + 0.26 * Math.sin(v * Math.PI) - 0.3 * v * Math.abs(a), dz + (v - 0.5) * dp * (0.35 + 0.65 * c) - 0.34 * (1 - c)] }
      k.skin(f, 18, 6, roof, true)
      k.skin((u, v) => { const p = f(u, v); return [p[0], p[1] - 0.05, p[2]] }, 18, 6, ink(0x9aa7ad))
    }
  }

  // ---------- 香港摩天輪 ----------
  on(534.9, 495.9, 0.45, 1.25)
  {
    const r = 1.05, y = 1.32, rim = ink(0xf5f5f2, 0.75), n = 28
    for (const z of [-0.07, 0.07]) k.path(Array.from({ length: n + 1 }, (_, i): P3 => [Math.cos((i / n) * 6.2832) * r, y + Math.sin((i / n) * 6.2832) * r, z]), 0.026, rim)
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.2832; k.beam([0, y, 0], [Math.cos(a) * r, y + Math.sin(a) * r, 0], 0.008, ink(0xe8ecee, 0.5)) }
    for (let i = 0; i < 21; i++) { const a = (i / 21) * 6.2832; k.box(Math.cos(a) * r * 1.07, y + Math.sin(a) * r * 1.07 - 0.05, 0, 0.1, 0.1, 0.13, ink(0xffffff, 0.95)) }
    for (const z of [-0.3, 0.3]) for (const x of [-0.5, 0.5]) k.beam([x, 0, z], [0, y, z * 0.35], 0.034, WHITE, 0.024)
    k.beam([0, y, -0.16], [0, y, 0.16], 0.075, STEEL, 0.075, 8)
    k.box(0, 0, 0, 1.5, 0.12, 0.8, ink(0xd9d2c4, 0.25))
  }

  // ---------- 尖沙咀鐘樓、文化中心 ----------
  on(547.7, 481.3, 0.15, 2.1)
  {
    const brick = ink(0xa8503a, 0.05), stone = ink(0xe9dfcc, 0.3)
    k.box(0, 0, 0, 0.2, 0.08, 0.2, stone).box(0, 0.08, 0, 0.15, 0.62, 0.15, brick).box(0, 0.7, 0, 0.18, 0.035, 0.18, stone).box(0, 0.735, 0, 0.14, 0.15, 0.14, stone)
    for (const [x, z] of [[0.071, 0], [-0.071, 0], [0, 0.071], [0, -0.071]]) k.box(x, 0.775, z, z ? 0.075 : 0.006, 0.075, z ? 0.006 : 0.075, ink(0xfff6df, 1))
    k.loft([[0.885, ngon(8, 0.075)], [0.965, ngon(8, 0.07)]], stone).lathe([[0.075, 0.965], [0.062, 1.005], [0.03, 1.035], [0.004, 1.05]], 8, stone).beam([0, 1.04, 0], [0, 1.15, 0], 0.006, STEEL)
  }
  on(549.6, 480.6, 0.1, 1.25)
  {
    const tile = ink(0xd9b9a0, 0.16), roofY = (u: number) => 0.42 + 1.15 * Math.abs(u - 0.42) ** 1.35 * (u < 0.42 ? 1.25 : 1.5)
    const w = 1.9, dd = 0.8
    for (const s of [-1, 1]) k.skin((u, v) => [(u - 0.5) * w, v * roofY(u), s * dd * 0.5 * (1 + 0.28 * (1 - v))], 16, 1, tile, s > 0)
    k.skin((u, v) => [(u - 0.5) * w, roofY(u), (v - 0.5) * dd], 16, 2, ink(0xe4cbb6, 0.05), true)
    for (const u of [0, 1]) k.quad([(u - 0.5) * w, 0, -dd * 0.64], [(u - 0.5) * w, 0, dd * 0.64], [(u - 0.5) * w, roofY(u), dd * 0.5], [(u - 0.5) * w, roofY(u), -dd * 0.5], tile, [0, 0.5, 0])
  }

  // ---------- M+：橫的底座、直的大屏幕 ----------
  on(530.6, 468.3, -0.35, 1)
  k.box(0, m(6), 0, 2.1, m(22), 1.7, ink(0x6f746f, 0.08), ink(0x8b8f88)).box(0, 0, 0, 1.7, m(6), 1.3, ink(0xb7b0a0, 0.5)).box(0, m(28), 0.1, 1.85, m(66), 0.27, ink(0x5f6a6c, 2), ink(0x8b8f88))

  // ---------- 朗豪坊（255 米） ----------
  on(546.0, 437.0, 0.1, 1.25, 1)
  k.loft([[0, cut(0.7, 0.62, 0.1)], [m(228), cut(0.7, 0.62, 0.1)]], ink(0xa7b9c0, 2), STEEL).lathe([[0.31, m(228)], [0.3, m(238)], [0.22, m(249)], [0.01, m(255)]], 16, ink(0xcfe4ee, 0.75))

  // ---------- 紅磡體育館：倒轉的金字塔 ----------
  on(568.4, 467.7, 0.5, 1.25)
  k.loft([[0, rect(0.95, 0.95)], [0.62, rect(1.5, 1.5)]], ink(0xcac2b4, 0.12), ink(0x8f9ba1)).loft([[0.62, rect(1.4, 1.4)], [0.78, rect(1.1, 1.1)]], ink(0x9fabb0, 0.1), ink(0x7e8b92))

  // ---------- 啟德主場館：珍珠色的橢圓 ----------
  on(594.1, 428.4, 0.75, 1)
  k.lathe([[1.62, 0], [1.9, 0.45], [1.96, 0.9], [1.82, 1.28], [1.45, 1.5], [1.02, 1.56]], 36, (v) => (v < 0.75 ? ink(0xcfc6d8, 0.35) : ink(0xe9e7ea, 0.15)), 1, 0.76).lathe([[1.02, 1.5], [0.95, 0.7], [0.8, 0.28], [0.01, 0.26]], 36, (v) => (v < 0.7 ? ink(0x8d7fa6, 0.25) : ink(0x4f8a45, 0.6)), 1, 0.76)

  // ---------- 山頂凌霄閣：半月形的鑊 ----------
  on(515.5, 521.4, 0.9, 2)
  k.box(-0.13, 0, 0, 0.09, 0.34, 0.2, ink(0xc9c5bb)).box(0.13, 0, 0, 0.09, 0.34, 0.2, ink(0xc9c5bb)).box(0, 0, 0, 0.42, 0.13, 0.3, ink(0xbfb9ac, 0.35))
  k.skin((u, v) => { const a = (u * 2 - 1) * 0.42; return [a, 0.3 + 0.16 * (a / 0.42) ** 2, (v - 0.5) * 0.3] }, 12, 1, ink(0xd8dbdc, 0.3)).skin((u, v) => { const a = (u * 2 - 1) * 0.42; return [a, (0.3 + 0.16 * (a / 0.42) ** 2) * (1 - v) + 0.465 * v, 0.15] }, 12, 1, ink(0xc8d6dc, 0.6)).skin((u, v) => { const a = (u * 2 - 1) * 0.42; return [a, (0.3 + 0.16 * (a / 0.42) ** 2) * (1 - v) + 0.465 * v, -0.15] }, 12, 1, ink(0xc8d6dc, 0.6), true).box(0, 0.46, 0, 0.86, 0.02, 0.32, ink(0xe4e2da))

  // ---------- 天壇大佛：三層壇、蓮座、坐佛，面向北 ----------
  on(113.9, 552.0, 0, 1.9)
  {
    const stone = ink(0xded6c6, 0.12), bronze = ink(0x7f7148, 0.22), dark = ink(0x6a5f3f, 0.12)
    for (const [r, y, h] of [[1.05, 0, 0.13], [0.84, 0.13, 0.13], [0.62, 0.26, 0.14]]) k.loft([[y, ngon(32, r)], [y + h, ngon(32, r)]], stone, ink(0xebe5d8, 0.1)).loft([[y + h, ngon(32, r)], [y + h + 0.03, ngon(32, r)]], WHITE)
    for (let a = 0; a < 14; a++) { const t = (a / 14) * 6.2832; k.ball(Math.cos(t) * 0.4, 0.5, Math.sin(t) * 0.4, 0.1, 0.1, 0.1, dark, 6) }
    k.lathe([[0.4, 0.42], [0.46, 0.5], [0.42, 0.6], [0.01, 0.6]], 20, dark)
    k.ball(0, 0.68, -0.04, 0.4, 0.13, 0.27, bronze, 16) // 盤腿
    k.lathe([[0.27, 0.62], [0.26, 0.8], [0.235, 0.98], [0.2, 1.1], [0.09, 1.17], [0.07, 1.22]], 16, bronze, 1, 0.72)
    for (const s of [-1, 1]) k.beam([s * 0.21, 1.08, 0], [s * 0.3, 0.86, -0.05], 0.075, bronze, 0.065, 8)
    k.beam([-0.3, 0.86, -0.05], [-0.13, 0.76, -0.24], 0.06, bronze, 0.045, 8) // 左手放在膝上
    k.beam([0.3, 0.86, -0.05], [0.2, 0.98, -0.25], 0.06, bronze, 0.04, 8).ball(0.19, 1.05, -0.27, 0.045, 0.075, 0.03, bronze, 8) // 右手舉起
    k.ball(0, 1.31, -0.02, 0.105, 0.135, 0.11, bronze, 14).ball(0, 1.43, 0.0, 0.055, 0.045, 0.055, dark, 10)
    for (const s of [-1, 1]) k.ball(s * 0.107, 1.28, 0, 0.014, 0.055, 0.022, bronze, 6)
  }

  // ---------- 大橋 ----------
  const road = ink(0x9aa0a0, 0.1), lamp = ink(0xffc27a, 0.9)
  /** 橋面：跟着幾個點走，兩邊有燈 */
  const deck = (pts: P3[], w: number, i: Ink = road, lamps = true) => {
    for (let q = 1; q < pts.length; q++) {
      const a = pts[q - 1], b = pts[q], l = Math.hypot(b[0] - a[0], b[2] - a[2]), nx = (-(b[2] - a[2]) / l) * w, nz = ((b[0] - a[0]) / l) * w, t = 0.13, mid: P3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - t / 2, (a[2] + b[2]) / 2]
      const c = (p: P3, s: number, y: number): P3 => [p[0] + nx * s, p[1] + y, p[2] + nz * s]
      k.quad(c(a, -1, 0), c(b, -1, 0), c(b, 1, 0), c(a, 1, 0), i, mid).quad(c(a, -1, -t), c(b, -1, -t), c(b, 1, -t), c(a, 1, -t), i, mid)
      for (const s of [-1, 1]) k.quad(c(a, s, 0), c(b, s, 0), c(b, s, -t), c(a, s, -t), WHITE, mid)
      if (lamps) for (let e = 0.25; e < l; e += 0.55) { const f = e / l, p: P3 = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; for (const s of [-1, 1]) k.box(p[0] + nx * s, p[1], p[2] + nz * s, 0.05, 0.05, 0.05, lamp) }
    }
  }
  const span = (a: P2, b: P2, n: number, y: (t: number) => number): P3[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [X(a[0] + (b[0] - a[0]) * t), y(t), Z(a[1] + (b[1] - a[1]) * t)] })
  const own = (mx: number, my: number) => k.at(0, 0, 0, 0, 1, idAt(X(mx), Z(my)))
  {
    // 青馬大橋：主跨 1377 米，塔高 206 米
    own(404, 370)
    const A: P2 = [371.2, 384.9], B: P2 = [406.6, 374.6], y = m(66), pts = span(A, B, 24, (t) => y - 0.5 * (Math.abs(t - 0.5) * 2) ** 3), top = m(206)
    deck(pts, 0.32)
    const dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz), nx = (-dz / l) * 0.32, nz = (dx / l) * 0.32, T = [0.17, 0.79], P = (t: number, yy: number, s: number): P3 => [X(A[0] + dx * t) + nx * s, yy, Z(A[1] + dz * t) + nz * s]
    for (const t of T) {
      for (const s of [-1.05, 1.05]) k.beam(P(t, 0, s * 1.08), P(t, top, s), 0.135, ink(0xd9dcda, 0.35), 0.1)
      for (const h of [0.3, 0.52, 0.76, 0.97]) k.beam(P(t, top * h, -1), P(t, top * h, 1), 0.085, ink(0xd9dcda, 0.35))
    }
    for (const s of [-1, 1]) {
      const cable = (t: number) => (t < T[0] ? y + (top - y) * (t / T[0]) ** 1.15 : t > T[1] ? y + (top - y) * ((1 - t) / (1 - T[1])) ** 1.15 : y + 0.35 + (top - y - 0.35) * (((t - (T[0] + T[1]) / 2) / ((T[1] - T[0]) / 2)) ** 2))
      k.path(Array.from({ length: 49 }, (_, i): P3 => P(i / 48, cable(i / 48), s)), 0.045, ink(0xe9ecec, 0.55))
      for (let i = 1; i < 60; i++) { const t = i / 60; if (cable(t) - y > 0.15) k.beam(P(t, cable(t), s), P(t, y, s), 0.012, ink(0xe9ecec, 0.25)) }
    }
  }
  /** 斜拉橋：每座塔向兩邊拉纜 */
  const stay = (A: P2, B: P2, towers: { t: number; h: number; reach: number }[], y: number, w: number, single: boolean, n = 9, dip = 0.4) => {
    const pts = span(A, B, 24, (t) => y - dip * (Math.abs(t - 0.5) * 2) ** 3), dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz), P = (t: number, yy: number, s: number): P3 => [X(A[0] + dx * t) - (dz / l) * s, yy, Z(A[1] + dz * t) + (dx / l) * s]
    deck(pts, w)
    for (const q of towers) {
      const top = m(q.h), tower = ink(0xe2e4e0, 0.4)
      if (single) k.beam(P(q.t, 0, 0), P(q.t, top * 0.6, 0), 0.24, tower, 0.17, 10).beam(P(q.t, top * 0.6, 0), P(q.t, top, 0), 0.17, ink(0xd2dade, 0.75), 0.07, 10)
      else for (const s of [-1, 1]) k.beam(P(q.t, 0, s * w * 1.25), P(q.t, top, s * w * 0.7), 0.12, tower, 0.08).beam(P(q.t, top * 0.75, -w), P(q.t, top * 0.75, w), 0.06, tower)
      for (let i = 1; i <= n; i++) for (const g of [-1, 1]) for (const s of [-1, 1]) {
        const t = q.t + (g * q.reach * i) / n / l
        if (t > 0.002 && t < 0.998) k.beam(P(q.t, top * (0.62 + 0.36 * (i / n)), s * (single ? 0.05 : w * 0.72)), P(t, y - dip * (Math.abs(t - 0.5) * 2) ** 3, s * w), 0.011, ink(0xf2f4f3, 0.45))
      }
    }
  }
  own(362, 392)
  stay([352.5, 396.6], [366, 388.2], [{ t: 0.28, h: 150, reach: 3.4 }, { t: 0.76, h: 150, reach: 3.4 }], m(52), 0.3, false, 7) // 汲水門大橋
  own(404, 370)
  stay([397.2, 347.6], [406.6, 368.6], [{ t: 0.16, h: 170, reach: 3 }, { t: 0.5, h: 194, reach: 3.7 }, { t: 0.84, h: 158, reach: 3 }], m(64), 0.34, false, 7) // 汀九橋
  own(452, 412)
  {
    // 昂船洲大橋：塔的位置用官方數據，主跨 1018 米
    const A: P2 = [446, 409.68], B: P2 = [476.6, 435.14], T = (x: number) => (x - A[0]) / (B[0] - A[0])
    stay(A, B, [{ t: T(457.8), h: 298, reach: 7.9 }, { t: T(470.3), h: 298, reach: 7.9 }], m(76), 0.42, true, 13, 1.2)
  }

  // ---------- 機場：跑道、停機坪上的飛機 ----------
  for (const [ax, ay, bx, by] of [[98, 451.6, 160.5, 430.2], [101.5, 477, 164.5, 455.4]]) {
    const x = (ax + bx) / 2, y = (ay + by) / 2, l = Math.hypot(bx - ax, by - ay)
    on(x, y, Math.atan2(ay - by, bx - ax), 1, 1, groundAt(X(x), Z(y)) + 0.1)
    k.box(0, 0.02, 0, l, 0.02, 0.95, ink(0x6b7072, 0.03))
    for (let i = -l / 2 + 1.5; i < l / 2 - 1; i += 1.3) k.box(i, 0.041, 0, 0.6, 0.004, 0.05, ink(0xf1efe8, 0.9))
    for (const s of [-1, 1]) for (let i = -l / 2; i < l / 2; i += 1.6) k.box(i, 0.041, s * 0.44, 0.07, 0.02, 0.05, ink(0xffd79a, 1))
  }
  for (const [x, z, r] of [[141, 447.4, 0.3], [144.5, 446, 0.3], [148, 444.6, 0.3], [139, 452.6, 3.4], [142.6, 451.4, 3.4], [128, 446.4, 1.9], [131.5, 445, 1.9], [112, 452.6, -1.24], [152.5, 455.5, 3.4]]) {
    on(x, z, r, 1.5, 1.5, 0.62)
    const b = ink(0xf6f7f6, 0.3), g = ink(0x1d6b5f, 0.1)
    k.beam([-0.4, 0.1, 0], [0.4, 0.1, 0], 0.062, b, 0.055, 8).beam([0.4, 0.1, 0], [0.5, 0.085, 0], 0.055, b, 0.008, 8).beam([-0.4, 0.1, 0], [-0.56, 0.135, 0], 0.062, b, 0.014, 8)
    for (const s of [-1, 1]) k.quad([0.13, 0.08, s * 0.03], [-0.08, 0.08, s * 0.03], [-0.25, 0.11, s * 0.5], [-0.18, 0.11, s * 0.5], ink(0xdfe4e6, 0.1)).quad([-0.42, 0.13, s * 0.02], [-0.53, 0.13, s * 0.02], [-0.6, 0.14, s * 0.19], [-0.55, 0.14, s * 0.19], ink(0xdfe4e6, 0.1))
    k.quad([-0.38, 0.13, 0], [-0.54, 0.13, 0], [-0.61, 0.34, 0], [-0.52, 0.34, 0], g)
  }

  return { fixed: k.build(), boats: boats(X, Z) }
}

function boats(X: (v: number) => number, Z: (v: number) => number): Boat[] {
  const hull = (k: Kit, l: number, w: number, h: number, i: Ink, bow = 0.3) => k.loft([[-0.06, [[-l / 2, -w * 0.4], [l / 2 - bow * 1.2, -w * 0.4], [l / 2 - 0.05, 0], [l / 2 - bow * 1.2, w * 0.4], [-l / 2, w * 0.4]]], [h, [[-l / 2, -w / 2], [l / 2 - bow, -w / 2], [l / 2, 0], [l / 2 - bow, w / 2], [-l / 2, w / 2]]]], i, ink(0xc8b690))
  // 天星小輪：綠身白頂，兩頭一樣
  const ferry = new Kit()
  ferry.loft([[-0.06, cut(1.3, 0.36, 0.17)], [0.13, cut(1.5, 0.44, 0.2)]], ink(0x1f6b45)).loft([[0.13, cut(1.5, 0.44, 0.2)], [0.165, cut(1.5, 0.44, 0.2)]], WHITE)
  ferry.loft([[0.165, cut(1.2, 0.38, 0.12)], [0.29, cut(1.2, 0.38, 0.12)]], ink(0x2c7d53, 2)).loft([[0.29, cut(1.34, 0.43, 0.14)], [0.315, cut(1.34, 0.43, 0.14)]], WHITE).loft([[0.315, cut(1.05, 0.35, 0.1)], [0.43, cut(1.05, 0.35, 0.1)]], ink(0xf6f1e2, 2)).loft([[0.43, cut(1.2, 0.41, 0.12)], [0.455, cut(1.2, 0.41, 0.12)]], WHITE)
  ferry.loft([[0.455, ngon(10, 0.06)], [0.62, ngon(10, 0.055)]], ink(0xf1ead8)).loft([[0.62, ngon(10, 0.058)], [0.65, ngon(10, 0.058)]], ink(0x20242a))
  for (const x of [-0.42, 0.42]) ferry.box(x, 0.455, 0, 0.13, 0.08, 0.16, ink(0xf6f1e2, 0.8))
  // 紅帆船
  const junk = new Kit()
  hull(junk, 1.35, 0.4, 0.17, ink(0x6b3f26)).box(-0.46, 0.16, 0, 0.38, 0.16, 0.34, ink(0x7c4b2d, 0.35), ink(0x9a6b43)).box(-0.6, 0.31, 0, 0.14, 0.07, 0.34, ink(0x7c4b2d), ink(0x9a6b43))
  for (const [x, h, w] of [[-0.4, 0.85, 0.42], [0.02, 1.25, 0.6], [0.42, 0.82, 0.38]]) {
    junk.beam([x, 0.1, 0], [x, h + 0.2, 0], 0.016, ink(0x5a3a22))
    for (let i = 0; i < 6; i++) {
      const f = (t: number): [number, number] => [w * (0.42 + 0.5 * t - 0.62 * t ** 5), 0.26 + (h - 0.2) * t], [w0, y0] = f(i / 6), [w1, y1] = f((i + 1) / 6), z = (t: number) => 0.05 * Math.sin(t * Math.PI)
      const c = ink(i % 2 ? 0xc23a2a : 0xb23023, 0.42)
      junk.quad([x - w0 * 0.75, y0, z(0)], [x + w0 * 0.4, y0, z(0.5) + 0.02], [x + w1 * 0.4, y1, z(0.5) + 0.02], [x - w1 * 0.75, y1, z(0)], c, [x, (y0 + y1) / 2, -2])
      junk.beam([x - w0 * 0.76, y0, 0.012], [x + w0 * 0.41, y0, 0.07], 0.009, ink(0x5a3a22))
    }
  }
  // 貨櫃船
  const cargo = new Kit()
  hull(cargo, 4.6, 0.66, 0.36, ink(0x2f4a63), 0.8).box(0, -0.04, 0, 3.6, 0.1, 0.62, ink(0x8f3a2e))
  const tones = [0xb4533e, 0x3f6f8f, 0xd9a441, 0x4f8a6a, 0xd8d3c4, 0x8f4b3a, 0x5a7f9c]
  let s = 5
  for (let x = -1.2; x < 1.5; x += 0.27) for (let z = -0.24; z <= 0.25; z += 0.12) { s = (s * 16807) % 2147483647; const h = 2 + (s % 3); for (let y = 0; y < h; y++) cargo.box(x, 0.36 + y * 0.09, z, 0.25, 0.085, 0.112, ink(tones[(s >> (y * 3 + 2)) % 7])) }
  cargo.box(-1.72, 0.36, 0, 0.36, 0.62, 0.58, ink(0xf2efe6, 2), WHITE).box(-1.72, 0.98, 0, 0.3, 0.09, 0.72, ink(0xf2efe6, 0.6)).box(-2.02, 0.36, 0, 0.18, 0.55, 0.24, ink(0xc9893a))
  // 郵輪
  const cruise = new Kit()
  hull(cruise, 5.4, 0.72, 0.4, ink(0xf4f4f0), 0.9).box(-0.2, -0.05, 0, 4.4, 0.12, 0.7, ink(0x27425f))
  for (let i = 0; i < 6; i++) cruise.loft([[0.4 + i * 0.13, move(cut(4.2 - i * 0.24, 0.66 - i * 0.012, 0.16), -0.28 - i * 0.03, 0)], [0.51 + i * 0.13, move(cut(4.2 - i * 0.24, 0.66 - i * 0.012, 0.16), -0.28 - i * 0.03, 0)]], ink(0xf6f6f2, 2), WHITE)
  cruise.box(-1.3, 1.18, 0, 0.42, 0.34, 0.26, ink(0x2f5f94, 0.3)).box(0.4, 1.18, 0, 0.7, 0.03, 0.4, ink(0x5fb7cf, 0.7))
  // 快船、遊艇
  const yacht = new Kit()
  hull(yacht, 0.72, 0.2, 0.09, WHITE, 0.24).box(-0.06, 0.09, 0, 0.3, 0.075, 0.14, ink(0xdfe6ea, 0.7)).box(-0.09, 0.165, 0, 0.18, 0.05, 0.12, WHITE)

  const F = ferry.build(), Y = yacht.build(), p = (l: [number, number][]): P2[] => l.map(([a, b]) => [X(a), Z(b)])
  const star = p([[545.4, 483.2], [541.5, 486.6], [536.2, 491.6]]), wan = p([[546.6, 483.4], [551.5, 488.5], [556.6, 494.4]])
  return [
    { geo: F, path: star, speed: 0.42, at: 0.15, size: 1.5 },
    { geo: F, path: star, speed: 0.42, at: 1.2, size: 1.5 },
    { geo: F, path: wan, speed: 0.42, at: 0.6, size: 1.5 },
    { geo: junk.build(), path: p([[512, 482], [528, 486], [543, 488], [560, 488], [577, 486], [592, 484]]), speed: 0.24, at: 0.47, size: 1.35 },
    { geo: cargo.build(), path: p([[404, 560], [428, 520], [447, 478], [460, 446]]), speed: 0.3, at: 0.62, size: 4.6 },
    { geo: Y, path: p([[486, 470], [508, 478], [520, 484]]), speed: 0.8, at: 0.3, size: 0.8 },
    { geo: Y, path: p([[540, 548], [528, 562], [545, 578]]), speed: 0.6, at: 0.2, size: 0.8 },
    { geo: cruise.build(), path: p([[612.6, 459.4], [612.7, 459.5]]), speed: 0, at: 0, size: 0 },
  ]
}
