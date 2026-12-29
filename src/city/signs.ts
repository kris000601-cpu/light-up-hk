// 白模夜晚的招牌。兩種：
// 1. 樓身的小招牌（shops）：字是通用的行業（茶餐廳、大押…），不用真的店名；一次砌好全港的，去過的地方才亮。
// 2. 地名大招牌（PlaceSigns）：去過的地方很多，一次最多掛八塊，像地圖上的地名：互相不蓋住、不蓋住紅點和章，拉遠了少掛幾塊。
//    一直向着你，由高處看就向後仰，轉沙盤也看得清字。
import * as THREE from 'three'
import { AMBER, BLUE, CUT, HUES, JADE, PINK, RED, type Hue } from './neon'
import type { ModelData } from './modelData'

const css = (c: Hue, k = 1) => `rgb(${c.map((x) => Math.round(255 * Math.min(1, (x * k) ** (1 / 2.2)))).join(',')})`
/** 電話自己的字體：不用下載，沒有網絡也一樣 */
const FONT = '"PingFang HK", "PingFang TC", "Microsoft JhengHei UI", "Microsoft JhengHei", "Noto Sans TC", "Noto Sans CJK TC", sans-serif'

/** 畫一塊招牌：黑底、燈管邊、燈管字。row = 橫排 */
function paint(g: CanvasRenderingContext2D, X: number, Y: number, W: number, H: number, name: string, ink: Hue, rim: Hue, row: boolean, fit: number, twice = false) {
  const n = [...name].length, u = Math.min(W, H), pad = u * 0.12
  g.save()
  g.beginPath()
  g.rect(X, Y, W, H)
  g.clip()
  g.translate(X, Y)
  g.fillStyle = '#060507'
  g.fillRect(0, 0, W, H)
  g.lineJoin = g.lineCap = 'round'
  const bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.6)
  bg.addColorStop(0, css(ink, 0.022))
  bg.addColorStop(1, css(rim, 0.008))
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  const box = (p: number, r: number, col: Hue, w: number) => {
    const line = () => {
      g.beginPath()
      g.roundRect(p, p, W - p * 2, H - p * 2, r)
      g.stroke()
    }
    for (const [lw, a, b] of [[w * 1.5, 0.55, w * 2.6], [w * 1.15, 1, w * 1.1]]) {
      g.globalAlpha = a
      g.lineWidth = lw
      g.strokeStyle = css(col, 1.2)
      g.shadowColor = css(col)
      g.shadowBlur = b
      line()
    }
    g.globalAlpha = 1
    g.shadowBlur = 0
    g.lineWidth = w * 0.36
    g.strokeStyle = css(col.map((x) => x * 0.62 + 0.3) as unknown as Hue)
    line()
  }
  box(u * 0.062, u * 0.09, rim, u * 0.036)
  if (twice) box(u * 0.125, u * 0.06, ink, u * 0.016)
  const cw = row ? (W - pad * 2.2) / n : W, ch = row ? H : (H - pad * 2.2) / n, fs = Math.min(cw, ch) * fit - (row ? 0 : u * 0.05)
  g.font = `400 ${fs}px ${FONT}`
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  for (const [i, t] of [...name].entries()) {
    const x = row ? pad * 1.1 + cw * (i + 0.5) : W / 2, y = (row ? H / 2 : pad * 1.1 + ch * (i + 0.5)) + fs * 0.04
    g.shadowColor = css(ink)
    g.strokeStyle = g.fillStyle = css(ink, 1.3)
    g.shadowBlur = fs * 0.13
    g.lineWidth = fs * 0.05
    g.globalAlpha = 0.75
    g.strokeText(t, x, y)
    g.shadowBlur = fs * 0.07
    g.globalAlpha = 1
    g.lineWidth = fs * 0.03
    g.strokeText(t, x, y)
    g.shadowBlur = 0
    g.fillStyle = css(ink.map((q) => q * 0.56 + 0.46) as unknown as Hue)
    g.fillText(t, x, y)
  }
  g.restore()
}
const sheet = (w: number, h: number) => {
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  return cv
}
const texture = (cv: HTMLCanvasElement) => {
  const t = new THREE.CanvasTexture(cv)
  t.anisotropy = 4
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

// ---------- 小招牌 ----------
const V3 = ['茶餐廳', '大酒樓', '粥麵家', '海鮮城', '大戲院', '涼茶舖', '糖水舖', '燒臘店', '影相館', '車仔麵']
const V2 = ['冰室', '麻雀', '大押', '藥房', '金行', '夜市', '桌球', '酒家', '戲院', '茶樓']
const R2 = ['酒店', '海鮮', '燒味', '當舖', '飯店']
type Item = [x: number, y: number, w: number, h: number, row: boolean]

/** 全港每座樓四面牆的小招牌（一個物件）。次序打散了：手機慢的時候只畫前面一部分，處處都少一點，不會有一區全黑 */
export function shops(d: ModelData) {
  const B = 384, cv = sheet(B * 5, 512), g = cv.getContext('2d')!, item: Item[][] = []
  for (let h = 0; h < 5; h++) {
    const a = HUES[h], b = HUES[(h + 1 + (h & 1)) % 5], X = h * B
    const L: [...Item, string, Hue, Hue][] = [[X, 0, 128, 384, false, V3[h], a, b], [X + 128, 0, 128, 384, false, V3[h + 5], a, a], [X + 256, 0, 128, 256, false, V2[h], a, b], [X + 256, 256, 128, 256, false, V2[h + 5], b, a], [X, 384, 256, 128, true, R2[h], a, b]]
    item.push(L.map(([x, y, w, hh, row]) => [x, y, w, hh, row]))
    for (const [x, y, w, hh, row, t, i, r] of L) paint(g, x, y, w, hh, t, i, r, row, 0.92)
  }
  let seed = 5
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const quads: { k: number; pos: number[]; uv: number[]; home: number[] }[] = []
  for (let i = 0; i < d.bldPlace.length; i++) {
    const [x, y, z, w, h, dd, t] = d.bld.subarray(i * 8), cs = Math.cos(t), sn = Math.sin(t)
    if (h < 0.9 || !d.bldPlace[i]) continue
    const c = CUT.findIndex((v) => (d.dice[i] * 7.31) % 1 < v), own = c < 0 ? i % 5 : c
    for (const [k, [nx, nz, off, wide]] of [[cs, sn, w / 2, dd], [-cs, -sn, w / 2, dd], [-sn, cs, dd / 2, w], [sn, -cs, dd / 2, w]].entries()) {
      const many = h > 4 && k < 2 ? 2 : 1
      for (let m = 0; m < many; m++) {
        if (rnd() > 0.9) continue
        const L = item[m || k > 1 ? Math.floor(rnd() * 5) : own], [ix, iy, iw, ih, row] = L[h < 1.7 ? 4 : Math.floor(rnd() * 5)], asp = ih / iw
        let sw = Math.min(wide * (row ? 0.84 : 0.46), row ? 2.1 : 1.15), sh = sw * asp
        if (sh > h * 0.8) (sh = h * 0.8), (sw = sh / asp)
        const u0 = (rnd() - 0.5) * (wide - sw) * 0.9, yy = Math.min(y + Math.max(sh / 2 + 0.12, h * (many > 1 ? (m ? 0.74 : 0.3) : 0.3 + rnd() * 0.45)), y + h - sh / 2 - 0.06)
        const ox = x + nx * (off + 0.16), oz = z + nz * (off + 0.16), pos: number[] = [], uv: number[] = [], home: number[] = []
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          pos.push(ox + nz * (u0 + (a * sw) / 2), yy + (b * sh) / 2, oz - nx * (u0 + (a * sw) / 2))
          uv.push((ix + ((a + 1) / 2) * iw) / (B * 5), 1 - (iy + ((1 - b) / 2) * ih) / 512)
          home.push(x, y, z, d.bldPlace[i])
        }
        quads.push({ k: rnd(), pos, uv, home })
      }
    }
  }
  quads.sort((a, b) => a.k - b.k)
  const geo = new THREE.BufferGeometry(), all = (k: 'pos' | 'uv' | 'home') => Float32Array.from(quads.flatMap((q) => q[k]))
  geo.setAttribute('position', new THREE.BufferAttribute(all('pos'), 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(all('uv'), 2))
  geo.setAttribute('home', new THREE.BufferAttribute(all('home'), 4))
  geo.setIndex(quads.flatMap((_, i) => [0, 1, 2, 0, 2, 3].map((v) => v + i * 4)))
  return { geo, map: texture(cv) }
}

// ---------- 地名大招牌 ----------
/** 給 Chris 看的那幾張圖用的顏色；其餘按編號輪着來（相鄰的地方不會同色），郊野多數是綠 */
const INK: Record<string, Hue> = { p001: AMBER, p002: PINK, p007: JADE, p008: BLUE, p017: AMBER, p030: RED, p031: BLUE, p032: JADE, p036: PINK, p049: AMBER, p135: BLUE }
const ACROSS = new Set(['p007', 'p036', 'p031', 'p032'])
const RIM = new Map<Hue, Hue>([[RED, AMBER], [AMBER, RED], [PINK, BLUE], [BLUE, PINK], [JADE, AMBER]])
export const MOST = 8

/** 招牌上寫的短名：「中環 · 金鐘」→ 中環、「元朗市中心」→ 元朗 */
export const signName = (s: string) => s.split(' · ')[0].replace(/市中心$/, '')

export interface PlaceLook {
  ink: Hue
  /** 插在哪裏：樓頂（或者山頂）的一點、樓的一半闊 */
  at: THREE.Vector3
  half: number
  floor: number
  rural: boolean
}
/** 每個地方的顏色和掛招牌的那座樓；沒有樓的插在最高的山頭（rough = 快但粗略的高度，ground = 準的） */
export function placeLooks(d: ModelData, rough: (x: number, z: number) => number, ground: (x: number, z: number) => number) {
  const n = d.places.length + 1, best = new Int32Array(n).fill(-1), top = new Float32Array(n).fill(-1e9), many = new Int32Array(n), cells = new Int32Array(n), peak = new Float32Array(n * 3).fill(-1e9)
  for (let i = 0; i < d.bldPlace.length; i++) {
    const p = d.bldPlace[i], s = d.bld[i * 8 + 1] + d.bld[i * 8 + 4] + d.bld[i * 8 + 2] * 0.12
    many[p]++
    if (s > top[p]) (top[p] = s), (best[p] = i)
  }
  for (let b = 0; b < d.idh; b += 6)
    for (let a = 0; a < d.idw; a += 6) {
      const p = d.id[b * d.idw + a]
      if (!p) continue
      cells[p]++
      if (best[p] >= 0) continue
      const x = ((a + 0.5) / d.idw - 0.5) * 1000, z = ((b + 0.5) / d.idh - 0.5) * 733, y = rough(x, z)
      if (y > peak[p * 3 + 1]) peak.set([x, y, z], p * 3)
    }
  return Array.from({ length: n }, (_, p): PlaceLook | null => {
    if (!p || !cells[p]) return null
    const key = d.places[p - 1], i = best[p], rural = many[p] / cells[p] < 0.03, ink = INK[key] ?? (rural ? JADE : HUES[p % 5])
    if (i < 0) {
      const [x, , z] = peak.subarray(p * 3), y = ground(x, z)
      return { ink, at: new THREE.Vector3(x, y, z), half: 0, floor: y, rural }
    }
    const [x, y, z, w, h, dd] = d.bld.subarray(i * 8)
    return { ink, at: new THREE.Vector3(x, y + h, z), half: Math.max(w, dd) / 2, floor: y, rural }
  })
}

interface Sign {
  p: number
  row: boolean
  /** 直的掛在樓的右邊（1）還是左邊（-1）：掛起的時候定，之後不換邊 */
  side: number
  W: number
  H: number
  on: number
  want: boolean
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  twin: THREE.Mesh
  used: number
}
/** 每塊：正面 1 + 四條邊 4 + 支架最多 4 = 9 個四邊形 */
const QUADS = 9

export class PlaceSigns {
  /** 編號 = 地方 × 2 + 橫排 */
  private made = new Map<number, Sign>()
  private n = 0
  constructor(
    private looks: (PlaceLook | null)[],
    private names: (p: number) => string,
    private mat: (map: THREE.Texture) => THREE.ShaderMaterial,
    private scenes: THREE.Scene[],
  ) {}

  /** 橫排還是直排：每個地方固定；尖沙咀遠看橫（跨着那一帶）、近看直（海面有一條長長的倒影） */
  private across(p: number, wide: number) {
    const key = this.keyOf(p)
    return key === 'p030' ? wide > 75 : [...this.names(p)].length > 3 || this.looks[p]!.half === 0 || ACROSS.has(key) || (p % 3 === 2 && !INK[key])
  }
  private make(p: number, row: boolean): Sign {
    const L = this.looks[p]!, name = this.names(p), key = [...name].length
    const long = key * 262 + 110, W = row ? long : 350, H = row ? 350 : long, k = 0.6, cv = sheet(Math.round(W * k), Math.round(H * k))
    paint(cv.getContext('2d')!, 0, 0, cv.width, cv.height, name, L.ink, L.rural ? L.ink : RIM.get(L.ink)!, row, 0.86, L.ink === RED)
    const geo = new THREE.BufferGeometry(), uv: number[] = [], idx: number[] = []
    for (let q = 0; q < QUADS; q++) {
      uv.push(...(q ? [0.5, -1, 0.5, -1, 0.5, -1, 0.5, -1] : [0, 0, 1, 0, 1, 1, 0, 1]))
      idx.push(...[0, 1, 2, 0, 2, 3].map((v) => v + q * 4))
    }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(QUADS * 12), 3).setUsage(THREE.DynamicDrawUsage))
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    const mat = this.mat(texture(cv)), [mesh, twin] = this.scenes.map((s) => {
      const m = new THREE.Mesh(geo, mat)
      m.frustumCulled = m.visible = false
      s.add(m)
      return m
    })
    return { p, row, side: 1, W, H, on: 0, want: false, mesh, twin, used: 0 }
  }
  keyOf: (p: number) => string = () => ''

  /** 擺一塊：回傳正中和四角 */
  private lay(s: Sign, cam: THREE.Vector3, wide: number) {
    const L = this.looks[s.p]!, w = Math.max(7.2 * (wide / 118) ** 0.57, wide * 0.045) * (s.row ? 0.92 : 1), a = (w * s.W) / 700, b = (w * s.H) / 700
    const f = new THREE.Vector3(cam.x - L.at.x, 0, cam.z - L.at.z), el = Math.atan2(cam.y - L.at.y, f.length())
    f.normalize()
    // 由高處看下去：招牌向後仰，字不會被壓扁
    const lean = Math.max(0, el - 0.62), r = new THREE.Vector3(f.z, 0, -f.x), u = new THREE.Vector3(-f.x * Math.sin(lean), Math.cos(lean), -f.z * Math.sin(lean)), n = new THREE.Vector3(f.x * Math.cos(lean), Math.sin(lean), f.z * Math.cos(lean))
    const lift = s.row ? 0.5 + w * 0.12 : 0, mid = L.at.clone()
    if (s.row) mid.addScaledVector(u, b + lift)
    else {
      // 遠看高出樓頂，近看貼着樓身
      const over = 0.12 - 0.42 * Math.min(1, Math.max(0, (110 - wide) / 65))
      mid.addScaledVector(r, s.side * (L.half * 1.2 + a + 0.3)).addScaledVector(f, L.half).setY(Math.max(L.at.y + b * 2 * over, L.floor + b * u.y + 0.5))
    }
    const P = (x: number, y: number, z = 0) => mid.clone().addScaledVector(r, x).addScaledVector(u, y).addScaledVector(n, z)
    return { a, b, w, lift, mid, P, r }
  }

  /** 每一格：揀哪幾塊（已經掛着的不動，然後剛去過的先，再到近畫面中間的）、擺好、慢慢亮起或熄掉。lit = 那個地方現在有多亮；回傳還有沒有東西在變 */
  update(o: { cam: THREE.Vector3; wide: number; dt: number; focus: { x: number; z: number }; lit: (p: number, at: THREE.Vector3) => number; fresh: ArrayLike<number>; project: (x: number, y: number, z: number) => { x: number; y: number; ok: boolean }; hidden: (v: THREE.Vector3) => boolean; size: { w: number; h: number }; avoid: number[][]; lampP: THREE.Vector4[]; lampC: THREE.Vector3[] }) {
    const list = this.looks.map((L, p) => ({ L, p, k: L ? o.lit(p, L.at) : 0 })).filter((v) => v.k > 0.02).map((v) => {
      const row = this.across(v.p, o.wide), key = v.p * 2 + +row, s = this.made.get(key)
      return { ...v, row, key, rank: (s?.want ? -2 : 0) - o.fresh[v.p] + Math.min(0.99, Math.hypot(v.L!.at.x - o.focus.x, v.L!.at.z - o.focus.z) / o.wide / 3) }
    })
    list.sort((a, b) => a.rank - b.rank)
    for (const s of this.made.values()) s.want = false
    const taken = o.avoid.map(([x, y, w, h]) => [x, y, w / 2 + 4, h / 2 + 4]), shown: Sign[] = []
    for (const { p, L, row, key } of list) {
      if (shown.length >= MOST) break
      // 先粗略看看在不在畫面裏，才去造它的圖
      const q = o.project(L!.at.x, L!.at.y, L!.at.z)
      if (!q.ok || q.x < -80 || q.x > o.size.w + 80 || q.y < -60 || q.y > o.size.h + 160) continue
      let s = this.made.get(key)
      if (!s) this.made.set(key, (s = this.make(p, row)))
      if (!s.on) s.side = q.x > o.size.w * 0.62 ? -1 : 1
      const g = this.lay(s, o.cam, o.wide), c = [g.P(-g.a, -g.b), g.P(g.a, -g.b), g.P(g.a, g.b), g.P(-g.a, g.b)].map((v) => o.project(v.x, v.y, v.z))
      const x0 = Math.min(...c.map((v) => v.x)), x1 = Math.max(...c.map((v) => v.x)), y0 = Math.min(...c.map((v) => v.y)), y1 = Math.max(...c.map((v) => v.y))
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, old = s.on > 0.5
      // 新掛的要整塊看得見；已經掛着的，拖到一半出了畫面才收
      if (old ? cx < 0 || cx > o.size.w || cy < 0 || cy > o.size.h - 70 : x0 < 6 || x1 > o.size.w - 6 || y0 < 6 || y1 > o.size.h - 90) continue
      if (o.hidden(g.P(0, -g.b * 0.7))) continue
      const hw = (x1 - x0) / 2, hh = (y1 - y0) / 2, gap = old ? 3 : 10
      if (taken.some(([x, y, w, h]) => Math.abs(x - cx) < w + hw + gap && Math.abs(y - cy) < h + hh + gap)) continue
      taken.push([cx, cy, hw, hh])
      s.want = true
      shown.push(s)
    }
    let busy = false, lamps = 0
    this.n++
    for (const s of this.made.values()) {
      const goal = s.want ? 1 : 0
      if (s.on !== goal) {
        s.on = goal ? Math.min(1, s.on + o.dt / 320) : Math.max(0, s.on - o.dt / 180)
        busy = true
      }
      const vis = s.on > 0.02
      s.mesh.visible = s.twin.visible = vis
      if (!vis) continue
      s.used = this.n
      const L = this.looks[s.p]!, g = this.lay(s, o.cam, o.wide), k = s.on * o.lit(s.p, L.at)
      this.write(s, g, L)
      s.mesh.material.uniforms.uOn.value = k
      if (lamps < o.lampP.length) {
        const q = g.P(0, s.row ? -g.b * 0.6 : 0, g.w * 0.7), rim = L.rural ? L.ink : RIM.get(L.ink)!
        o.lampP[lamps].set(q.x, q.y, q.z, g.b)
        o.lampC[lamps++].set(...([0, 1, 2].map((i) => (L.ink[i] * 0.8 + rim[i] * 0.3 + [0.05, 0.04, 0.03][i]) * 1.9 * k) as [number, number, number]))
      }
    }
    // 很久沒掛過的收走，不佔手機的記憶體
    if (this.made.size > 28) for (const [k, s] of this.made) if (this.n - s.used > 600) this.drop(k, s)
    return { busy, lamps }
  }

  /** 天亮了：全部收起 */
  hide() {
    for (const s of this.made.values()) (s.on = 0), (s.want = false), (s.mesh.visible = s.twin.visible = false)
  }

  private write(s: Sign, { a, b, w, lift, P }: ReturnType<PlaceSigns['lay']>, L: PlaceLook) {
    const at = s.mesh.geometry.getAttribute('position') as THREE.BufferAttribute, T = -w * 0.08
    let i = 0
    const quad = (...v: THREE.Vector3[]) => v.forEach((q) => at.setXYZ(i++, q.x, q.y, q.z))
    quad(P(-a, -b), P(a, -b), P(a, b), P(-a, b))
    for (const x of [-a, a]) quad(P(x, -b), P(x, -b, T), P(x, b, T), P(x, b))
    for (const y of [-b, b]) quad(P(-a, y), P(a, y), P(a, y, T), P(-a, y, T))
    // 橫的站在樓頂的幾條腳上，直的由樓身伸兩條鐵架出來
    if (s.row) for (const x of [-0.7, -0.23, 0.23, 0.7]) quad(P(a * x - 0.06, -b - lift - 0.1, T), P(a * x + 0.06, -b - lift - 0.1, T), P(a * x + 0.06, -b, T), P(a * x - 0.06, -b, T))
    else for (const y of [-0.55, 0.55]) quad(P(s.side * (-a - L.half - 0.6), b * y - 0.07, T), P(-a * s.side, b * y - 0.07, T), P(-a * s.side, b * y + 0.07, T), P(s.side * (-a - L.half - 0.6), b * y + 0.07, T))
    s.mesh.geometry.setDrawRange(0, (i / 4) * 6)
    at.needsUpdate = true
  }
  private drop(key: number, s: Sign) {
    for (const m of [s.mesh, s.twin]) m.removeFromParent()
    ;(s.mesh.material.uniforms.uSign.value as THREE.Texture).dispose()
    s.mesh.material.dispose()
    s.mesh.geometry.dispose()
    this.made.delete(key)
  }
}
