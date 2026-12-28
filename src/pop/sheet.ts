// 會彎的那張紙：正面 = 剛蓋好章的那一頁，背面 = 整片天空。由下邊捲起、翻過去，定住之後換成書的硬背板
import {
  BackSide, BufferAttribute, BufferGeometry, Color, FrontSide, Group, Mesh, MeshLambertMaterial, type Texture,
} from 'three'

const W = 8.36
const L = 10.2
const R = 0.42 // 圓角，跟書殼一樣
const NX = 14
const NZ = 72
const Y = 0.05 // 平躺時離底頁這麼高

/** 紙的姿勢 */
export interface Curl {
  /** 由書脊起，多遠之前還是平的 */
  s0: number
  /** 捲起那一段的半徑 */
  r: number
  /** 捲起之後最多轉到幾多（弧度） */
  phi: number
  /** 右下角比左下角先起多少 */
  skew: number
  /** 紙尾慢了半拍（弧度，負 = 還未跟上） */
  lag: number
}

export class Sheet {
  readonly group = new Group()
  private under: MeshLambertMaterial
  private geo = new BufferGeometry()
  private pos: Float32Array
  private nor: Float32Array
  /** 每一行沿着紙的距離 */
  private rows: number[] = []
  private trash: { dispose(): void }[] = []

  constructor(front: Texture, back: Texture) {
    // 兩端圓角的地方密一點
    for (let j = 0; j <= NZ; j++) {
      const t = j / NZ
      this.rows.push(t < 0.1 ? (t / 0.1) * R : t > 0.86 ? L - R + ((t - 0.86) / 0.14) * R : R + ((t - 0.1) / 0.76) * (L - 2 * R))
    }
    const n = (NX + 1) * (NZ + 1)
    this.pos = new Float32Array(n * 3)
    this.nor = new Float32Array(n * 3)
    const uv = new Float32Array(n * 2)
    const idx: number[] = []
    for (let j = 0; j <= NZ; j++)
      for (let i = 0; i <= NX; i++) {
        const k = j * (NX + 1) + i
        uv[k * 2] = this.x(i, j) / W + 0.5
        uv[k * 2 + 1] = this.rows[j] / L
        if (i < NX && j < NZ) idx.push(k, k + NX + 1, k + 1, k + 1, k + NX + 1, k + NX + 2)
      }
    this.geo.setAttribute('position', new BufferAttribute(this.pos, 3))
    this.geo.setAttribute('normal', new BufferAttribute(this.nor, 3))
    this.geo.setAttribute('uv', new BufferAttribute(uv, 2))
    this.geo.setIndex(idx)
    // 紙會透光：大半亮度來自本身，捲起、背光時才不會變成水泥灰。平躺時剛好等於 App 的紙色 #f3eddf
    const own = 0.76
    const a = new MeshLambertMaterial({ map: front, color: new Color(1 - own, 1 - own, 1 - own), emissiveMap: front, emissive: new Color(own * 1.01, own * 0.918, own * 0.923), side: FrontSide })
    const b = (this.under = new MeshLambertMaterial({ map: back, emissiveMap: back, side: BackSide }))
    this.glow(1)
    const A = new Mesh(this.geo, a)
    const B = new Mesh(this.geo, b)
    A.castShadow = B.castShadow = true
    A.receiveShadow = true
    A.frustumCulled = B.frustumCulled = false
    this.group.add(A, B)
    this.trash.push(this.geo, a, b)
    this.bend({ s0: L, r: 1, phi: 0, skew: 0, lag: 0 })
  }

  /** 第 j 行第 i 點的左右位置（圓角的地方收窄） */
  private x(i: number, j: number) {
    const e = Math.max(0, this.rows[j] - (L - R)) // 書脊那邊是直角
    const half = W / 2 - (R - Math.sqrt(Math.max(0, R * R - e * e)))
    return ((i / NX) * 2 - 1) * half
  }

  bend(c: Curl) {
    const { pos, nor, rows } = this
    for (let i = 0; i <= NX; i++) {
      const s0 = c.s0 - c.skew * (i / NX - 0.5) * 2
      let y = Y
      let z = 0
      let s = 0
      for (let j = 0; j <= NZ; j++) {
        // 沿着紙一小步一小步走，捲起的地方慢慢轉向
        const to = rows[j]
        const steps = Math.max(1, Math.ceil((to - s) / 0.08))
        const ds = (to - s) / steps
        for (let q = 0; q < steps; q++) {
          const a = this.at(c, s0, s + ds / 2)
          y += Math.sin(a) * ds
          z += Math.cos(a) * ds
          s += ds
        }
        const a = this.at(c, s0, to)
        const k = (j * (NX + 1) + i) * 3
        pos[k] = this.x(i, j)
        pos[k + 1] = y
        pos[k + 2] = z
        nor[k] = 0
        nor[k + 1] = Math.cos(a)
        nor[k + 2] = -Math.sin(a)
      }
    }
    this.geo.attributes.position.needsUpdate = true
    this.geo.attributes.normal.needsUpdate = true
  }
  private at(c: Curl, s0: number, s: number) {
    const up = Math.max(0, s - s0)
    return Math.max(0, Math.min(c.phi, up / c.r) + c.lag * (up / L) ** 2)
  }

  /** 天空那一面自己發光多少：掀起時 1（背光也鮮豔），定住時 0（跟硬背板一樣亮，換過去看不出） */
  glow(k: number) {
    this.under.color.setScalar(1 - 0.45 * k)
    this.under.emissive.setScalar(0.45 * k)
  }

  dispose() {
    for (const t of this.trash) t.dispose()
  }
}

/** 紙的背面：天空（四邊一圈書殼的墨藍，跟定住後的背板一樣）。y = 離書脊幾遠，天空那張圖本來就是這個方向 */
export function skySheet(sky: CanvasImageSource) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = Math.round((1024 * L) / W)
  const g = c.getContext('2d')!
  const k = c.width / W
  g.fillStyle = '#2d3e5c'
  g.fillRect(0, 0, c.width, c.height)
  g.scale(k, k)
  g.beginPath()
  g.roundRect((W - 8) / 2, 0, 8, 10, 0.3)
  g.clip()
  g.drawImage(sky, (W - 8) / 2, 0, 8, 10)
  return c
}
