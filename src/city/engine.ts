// 首頁的沙盤（實景）：真的地形、真的樓，白天和夜晚兩套光。白模（engine-model.ts）借用這裏的鏡頭、手勢、影子和每一格的次序，
// 只換東西和光，所以 protected 的都是它要用的。只管畫面和手勢，不碰章和用戶數據（數據由 CityView 傳入）。
//
// 每一格怎樣畫：影子圖（鏡頭走遠了才重畫）→ 海面倒影（半解像度）→ 主畫面 → 移軸模糊 + 光暈 → 調色。
// 樓和樹每次鏡頭動了就只留看得見的（cull），所以全港 2.7 萬座樓都在，手機也畫得動。
import * as THREE from 'three'
import { CITY_FILES, breathe, loadCity, type CityData } from './data'
import { keepCity } from './load'
import { landmarks } from './landmarks'
import { H, W } from './scale'
import * as S from './shaders'

const HFOV = (20 * Math.PI) / 180
const TAN = Math.tan(HFOV / 2)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a), 0, 1)
  return t * t * (3 - 2 * t)
}
/** 粗略高度表的大小 */
export const HW = 200
export const HH = 147
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** 日夜的光是由這個方向看過去配的（DAY、NIGHT 的 sun） */
const LIT_FROM = -0.12
const UP = v3(0, 1, 0)

/** 鏡頭：看着哪裏（x、z）、橫着看到多闊（格）、方向 */
export interface Pose {
  x: number
  z: number
  wide: number
  az: number
  /** 比平時俯多少（兩指上下推） */
  tilt: number
}

export interface OpenOptions {
  night: boolean
  lit: Iterable<string>
  pose?: Partial<Pose>
  /** 不播「升起來」的開場 */
  still?: boolean
  /** 地方的名字（白模夜晚的招牌） */
  names?: Record<string, string>
  alive?: () => boolean
}

export interface Flight {
  from: Pose
  to: Pose
  t0: number
  ms: number
  lamp: [number, number]
  /** 由最遠直飛下去（白模的 18 塊紙 → 城市） */
  dive: boolean
}

interface Look {
  sun: THREE.Vector3
  sunCol: THREE.Vector3
  sky: THREE.Vector3
  bounce: THREE.Vector3
  fog: THREE.Vector3
  haze: THREE.Vector3
}
const DAY: Look = { sun: v3(-0.66, 0.66, 0.36).normalize(), sunCol: v3(1.52, 1.3, 1.0), sky: v3(0.42, 0.54, 0.72), bounce: v3(0.3, 0.27, 0.24), fog: v3(0.62, 0.77, 0.82), haze: v3(0.47, 0.68, 0.78) }
const NIGHT: Look = { sun: v3(0.52, 0.62, -0.58).normalize(), sunCol: v3(0.42, 0.58, 0.95), sky: v3(0.12, 0.19, 0.36), bounce: v3(0.05, 0.06, 0.11), fog: v3(0.014, 0.034, 0.085), haze: v3(0.012, 0.03, 0.08) }

/** 俯角：拉遠像看地圖，推近像站在山頂 */
export const pitch = (wide: number) => {
  const t = clamp(Math.log(wide / 40) / Math.log(900 / 40), 0, 1)
  return ((27 + 13 * smooth(0, 0.5, t) + 26 * smooth(0.45, 1, t)) * Math.PI) / 180
}
const EL_MIN = (11 * Math.PI) / 180
const EL_MAX = (78 * Math.PI) / 180
export const WIDE_MIN = 26
export const WIDE_MAX = 760

// ---------- 樓的形狀（底是 1×1，高 1；part = 1 的是天台機房） ----------
function solid(list: { poly: [number, number][]; y0: number; y1: number; part: number }[]) {
  const pos: number[] = [], nor: number[] = [], part: number[] = []
  for (const { poly, y0, y1, part: p } of list) {
    const n = poly.length
    for (let i = 0; i < n; i++) {
      const [ax, az] = poly[i], [bx, bz] = poly[(i + 1) % n], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l
      for (const [x, y, z] of [[ax, y0, az], [ax, y1, az], [bx, y1, bz], [ax, y0, az], [bx, y1, bz], [bx, y0, bz]]) pos.push(x, y, z), nor.push(nx, 0, nz), part.push(p)
      let cx = 0, cz = 0
      for (const [x, z] of poly) cx += x / n, cz += z / n
      for (const [x, z] of [[cx, cz], [bx, bz], [ax, az]]) pos.push(x, y1, z), nor.push(0, 1, 0), part.push(p)
    }
  }
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('part', new THREE.Float32BufferAttribute(part, 1))
  return g
}
const rect = (x0: number, z0: number, x1: number, z1: number): [number, number][] => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
const KINDS: Parameters<typeof solid>[0][] = [
  // 十字形住宅塔樓（香港最多的那種）
  [{ poly: [[-0.24, -0.5], [0.24, -0.5], [0.24, -0.24], [0.5, -0.24], [0.5, 0.24], [0.24, 0.24], [0.24, 0.5], [-0.24, 0.5], [-0.24, 0.24], [-0.5, 0.24], [-0.5, -0.24], [-0.24, -0.24]], y0: 0, y1: 1, part: 0 }, { poly: rect(-0.2, -0.2, 0.2, 0.2), y0: 0, y1: 1, part: 1 }],
  [{ poly: rect(-0.5, -0.5, 0.5, 0.5), y0: 0, y1: 1, part: 0 }, { poly: rect(-0.32, -0.3, -0.16, 0.3), y0: 0, y1: 0.8, part: 1 }, { poly: rect(0.16, -0.3, 0.32, 0.3), y0: 0, y1: 0.8, part: 1 }],
  [{ poly: [[-0.4, -0.5], [0.4, -0.5], [0.5, -0.4], [0.5, 0.4], [0.4, 0.5], [-0.4, 0.5], [-0.5, 0.4], [-0.5, -0.4]], y0: 0, y1: 1, part: 0 }, { poly: rect(-0.34, -0.34, 0.34, 0.34), y0: 0, y1: 1.3, part: 1 }],
  [{ poly: rect(-0.5, -0.5, 0.5, 0.5), y0: 0, y1: 1, part: 0 }, { poly: rect(-0.34, -0.3, 0.06, 0.16), y0: 0, y1: 0.8, part: 1 }],
  [{ poly: rect(-0.5, -0.5, 0.5, 0.5), y0: 0, y1: 1, part: 0 }, { poly: rect(-0.4, -0.38, -0.1, -0.06), y0: 0, y1: 0.55, part: 1 }, { poly: rect(0.06, -0.3, 0.4, 0.34), y0: 0, y1: 0.35, part: 1 }],
  [{ poly: rect(-0.5, -0.5, 0.5, 0.5), y0: 0, y1: 1, part: 0 }, { poly: rect(-0.42, -0.42, 0.02, 0.02), y0: 0, y1: 0.45, part: 1 }],
]

interface Batch {
  geo: THREE.InstancedBufferGeometry
  from: number
  to: number
  a: THREE.InstancedBufferAttribute
  b: THREE.InstancedBufferAttribute
}

export class City {
  readonly canvas: HTMLCanvasElement
  onFrame: (() => void) | null = null
  onTap: ((x: number, y: number) => void) | null = null
  onMove: (() => void) | null = null
  /** 手機把 3D 畫面收走了、又一直不還 */
  onLost: (() => void) | null = null
  pose: Pose = { x: 22, z: 112, wide: 118, az: -0.12, tilt: 0 }
  private goal: Pose | null = null
  protected flight: Flight | null = null
  /** 光跟着哪個方向：App 自己換一邊看的時候光一齊轉過去，正面一定是亮的；手指轉沙盤，光不動 */
  protected lamp = LIT_FROM
  private vel = { x: 0, z: 0 }
  /** 有手指按着 */
  protected held = false
  protected r: THREE.WebGLRenderer
  private cam = new THREE.PerspectiveCamera(40, 1, 1, 4000)
  private mirrorCam = new THREE.PerspectiveCamera()
  private sunCam = new THREE.OrthographicCamera()
  protected main = new THREE.Scene()
  protected depth = new THREE.Scene()
  protected mirror = new THREE.Scene()
  private quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)))
  private quadScene = new THREE.Scene()
  protected U: Record<string, THREE.IUniform>
  private batches: Batch[] = []
  private treeGeo!: THREE.InstancedBufferGeometry
  private placeTex: THREE.DataTexture
  protected placeNow = new Float32Array(256)
  protected placeGoal = new Float32Array(256)
  protected rt: Record<string, THREE.WebGLRenderTarget> = {}
  private shadowRT: THREE.WebGLRenderTarget
  private litRT: THREE.WebGLRenderTarget[]
  protected mats: Record<string, THREE.ShaderMaterial> = {}
  protected night: number
  private nightGoal: number
  protected rise = 0
  private show = 0
  protected wave: { t0: number; place: number; reach: number } | null = null
  private raf = 0
  private last = 0
  protected clock = 0
  private dpr = 0
  protected size = { w: 0, h: 0 }
  protected stale = { cull: true, shadow: true, lit: true }
  private shadowAt = { x: 1e9, z: 0, wide: 0 }
  private slow = 0
  private every = 1
  protected lean = 0
  private odd = false
  private feet = new Map<number, number>()
  private asleep = true
  protected dead = false
  protected eyeY = 1
  protected hills!: Float32Array
  protected touched = 0
  /** 畫面上疊着的東西（紅點、章）佔了哪裏：[中心 x、y、闊、高]，招牌會讓開 */
  avoid: number[][] = []
  /** 夜晚的地名大招牌佔了哪裏（一樣的寫法）：景點的名字會讓開 */
  boxes: number[][] = []
  /** 揀角度時有多想前面是海 */
  protected seaside = 0.1
  protected boats: { m: THREE.Object3D; path: [number, number][]; len: number; speed: number; at: number; size: number }[] = []
  private ro: ResizeObserver
  private off: (() => void)[] = []

  static async open(host: HTMLElement, o: OpenOptions): Promise<City> {
    const d = await loadCity()
    if (o.alive && !o.alive()) throw new Error('gone')
    void keepCity(CITY_FILES)
    const c = new City(host, d, o)
    await c.build()
    return c
  }

  protected constructor(
    protected host: HTMLElement,
    protected d: CityData,
    o: OpenOptions,
  ) {
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'city-canvas'
    host.prepend(this.canvas)
    this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    this.r.autoClear = true
    this.r.debug.checkShaderErrors = import.meta.env.DEV // 逐個檢查要等顯示卡，載入會多卡一陣
    this.r.info.autoReset = false
    this.night = this.nightGoal = o.night ? 1 : 0
    Object.assign(this.pose, o.pose)
    this.lamp = this.pose.az
    if (o.still) this.rise = this.show = 1
    for (const p of o.lit) this.placeGoal[this.index(p)] = 1
    this.placeNow.set(this.placeGoal)
    this.placeTex = new THREE.DataTexture(this.placeNow, 256, 1, THREE.RedFormat, THREE.FloatType)
    this.placeTex.needsUpdate = true

    const plane = (im: ImageBitmap) => {
      const t = new THREE.Texture(im as unknown as HTMLImageElement)
      t.flipY = false
      t.generateMipmaps = false
      t.minFilter = t.magFilter = THREE.LinearFilter
      t.colorSpace = THREE.NoColorSpace
      t.needsUpdate = true
      return t
    }
    const id = new THREE.DataTexture(d.id, d.idw, d.idh, THREE.RedFormat, THREE.UnsignedByteType)
    id.minFilter = id.magFilter = THREE.NearestFilter
    id.unpackAlignment = 1
    id.needsUpdate = true

    this.shadowRT = new THREE.WebGLRenderTarget(2048, 2048, { format: THREE.RedFormat, depthBuffer: true })
    const dt = new THREE.DepthTexture(2048, 2048, THREE.UnsignedIntType)
    dt.compareFunction = THREE.LessEqualCompare
    dt.minFilter = dt.magFilter = THREE.LinearFilter
    this.shadowRT.depthTexture = dt
    this.litRT = [0, 1, 2].map(() => new THREE.WebGLRenderTarget(1000, 733, { depthBuffer: false }))

    const u = <T>(value: T) => ({ value })
    this.U = {
      uSun: u(v3(0, 1, 0)), uSunCol: u(v3(1, 1, 1)), uSky: u(v3(1, 1, 1)), uBounce: u(v3(0, 0, 0)), uFog: u(v3(1, 1, 1)), uHaze: u(v3(1, 1, 1)), uRay: u(new THREE.Matrix4()), uEye: u(v3(0, 0, 0)), uFocus: u(v3(0, 0, 0)), uLook: u(new THREE.Vector2()),
      uNight: u(this.night), uTime: u(0), uReach: u(176), uShadowSoft: u(0.001), uRise: u(this.rise), uShadow: u(dt), uShadowMat: u(new THREE.Matrix4()), uRelief: u(d.relief && plane(d.relief)), uMask: u(d.mask && plane(d.mask)), uLit: u(this.litRT[0].texture),
      uPlace: u(this.placeTex), uWave: u(new THREE.Vector4(0, 0, 0, -1)), uId: u(id), uIdSize: u(new THREE.Vector2(d.idw, d.idh)),
      uMirror: u(null), uMirrorMat: u(new THREE.Matrix4()), uMirrorOn: u(1), uWaves: u(waves()), uCloud: u(1),
      uBoat: u(Array.from({ length: 8 }, () => new THREE.Vector4(1e6, 0, 1, 0))), uBoatK: u(Array.from({ length: 8 }, () => new THREE.Vector2(1, 0))),
      uTex: u(null), uStep: u(new THREE.Vector2()), uKeep: u(new THREE.Vector4()), uCut: u(1), uHalf: u(null), uQuarter: u(null), uBloom: u(null), uTilt: u(1), uShow: u(this.show), uFocusY: u(0.48), uPaper: u(v3(1, 1, 1)),
    }
    this.quad.frustumCulled = false
    this.quadScene.add(this.quad)
    this.ro = new ResizeObserver(() => this.resize())
    this.ro.observe(host)
    this.resize()
    this.hands()
  }

  protected index(place: string) {
    return this.d.places.indexOf(place) + 1
  }

  protected mat(vs: string, fs: string, more: Record<string, THREE.IUniform> = {}, side: THREE.Side = THREE.DoubleSide) {
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...this.U, ...more }, side })
  }
  protected flat(fs: string) {
    return new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.QUAD_VERT, fragmentShader: fs, uniforms: this.U, depthTest: false, depthWrite: false })
  }

  /** 把東西放進三個場景：主畫面、影子、倒影 */
  protected put(g: THREE.BufferGeometry, m: THREE.ShaderMaterial, o: { cast?: boolean; mirror?: boolean; depth?: THREE.ShaderMaterial; order?: number } = {}) {
    const add = (s: THREE.Scene, mm: THREE.ShaderMaterial) => {
      const x = new THREE.Mesh(g, mm)
      x.frustumCulled = !!g.boundingSphere
      x.renderOrder = o.order ?? 0
      s.add(x)
      return x
    }
    const x = add(this.main, m)
    if (o.cast) add(this.depth, o.depth ?? this.mat(m.vertexShader, S.DEPTH_FRAG, pick(m.uniforms, ['uKind', 'uWall', 'uFree'])))
    if (o.mirror) add(this.mirror, m)
    return x
  }

  protected async build() {
    const d = this.d
    // 地勢的粗略高度：鏡頭要對準山上的地面（昂坪、太平山），不是山腳
    const h = new Float32Array(HW * HH), cnt = new Float32Array(HW * HH)
    for (let i = 0; i < d.pos.length; i += 3) {
      const o = clamp(((d.pos[i + 2] + H / 2) / H) * HH | 0, 0, HH - 1) * HW + clamp(((d.pos[i] + W / 2) / W) * HW | 0, 0, HW - 1)
      h[o] += d.pos[i + 1]
      cnt[o]++
    }
    for (let i = 0; i < h.length; i++) h[i] = cnt[i] ? h[i] / cnt[i] : 0
    this.hills = h
    this.eyeY = this.eyeAt()
    // 地形
    const pos = new THREE.BufferAttribute(d.pos, 3)
    const tm = this.mat(S.COMMON + S.TERRAIN_VERT, S.TERRAIN_FRAG, { uWall: { value: 0 } })
    const td = this.mat(S.COMMON + S.TERRAIN_VERT, S.DEPTH_FRAG, { uWall: { value: 0 } })
    for (const t of d.tiles) {
      const g = new THREE.BufferGeometry()
      g.setAttribute('position', pos)
      g.setIndex(new THREE.BufferAttribute(t.index, 1))
      g.boundingSphere = new THREE.Sphere(v3(t.x, 10, t.z), t.r + 22)
      this.put(g, tm, { cast: true, mirror: true, depth: td, order: 1 })
    }
    const wg = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(d.wall, 3))
    this.put(wg, this.mat(S.COMMON + S.TERRAIN_VERT, S.TERRAIN_FRAG, { uWall: { value: 1 } }), { mirror: true, order: 1 })
    await breathe()
    // 樓
    const n = d.bldPlace.length
    for (let k = 0, i = 0; k < 6; k++) {
      const from = i
      while (i < n && d.bld[i * 8 + 7] === k) i++
      if (i === from) continue
      const geo = solid(KINDS[k])
      const a = new THREE.InstancedBufferAttribute(new Float32Array((i - from) * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array((i - from) * 4), 4)
      a.setUsage(THREE.DynamicDrawUsage)
      b.setUsage(THREE.DynamicDrawUsage)
      geo.setAttribute('iA', a)
      geo.setAttribute('iB', b)
      this.batches.push({ geo, from, to: i, a, b })
      this.put(geo, this.mat(S.BLD_VERT, S.BLD_FRAG, { uKind: { value: k } }, THREE.FrontSide), { cast: true, mirror: k < 5, order: 0 })
    }
    // 樹
    const tg = (this.treeGeo = new THREE.InstancedBufferGeometry())
    {
      const P: number[] = [], B: number[] = []
      for (const [x, z, s, detail] of [[0, 0, 0.36, 1], [0.42, 0.12, 0.25, 0], [-0.3, 0.34, 0.27, 0], [-0.16, -0.42, 0.24, 0], [0.3, -0.38, 0.19, 0]]) {
        const a = new THREE.IcosahedronGeometry(1, detail).getAttribute('position').array
        for (let i = 0; i < a.length; i += 3) P.push(a[i], a[i + 1], a[i + 2]), B.push(x, z, 0, s)
      }
      tg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3))
      tg.setAttribute('normal', new THREE.Float32BufferAttribute(P, 3))
      tg.setAttribute('blob', new THREE.Float32BufferAttribute(B, 4))
    }
    tg.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(d.treePlace.length * 4), 4).setUsage(THREE.DynamicDrawUsage))
    tg.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(d.treePlace.length), 1).setUsage(THREE.DynamicDrawUsage))
    this.put(tg, this.mat(S.TREE_VERT, S.TREE_FRAG, {}, THREE.FrontSide), { cast: true, order: 0 })
    await breathe()
    // 地標、橋、船
    const lm = landmarks(d)
    this.put(lm.fixed, this.mat(S.SOLID_VERT, S.SOLID_FRAG, { uFree: { value: 0 } }), { cast: true, mirror: true })
    const free = this.mat(S.SOLID_VERT, S.SOLID_FRAG, { uFree: { value: 1 } }), freeD = this.mat(S.SOLID_VERT, S.DEPTH_FRAG, { uFree: { value: 1 } })
    for (const b of lm.boats) {
      const m = new THREE.Mesh(b.geo, free), s = new THREE.Mesh(b.geo, freeD), f = new THREE.Mesh(b.geo, free)
      m.matrixAutoUpdate = s.matrixAutoUpdate = f.matrixAutoUpdate = false
      s.matrix = f.matrix = m.matrix
      this.main.add(m)
      this.depth.add(s)
      this.mirror.add(f)
      let len = 0
      for (let i = 1; i < b.path.length; i++) len += Math.hypot(b.path[i][0] - b.path[i - 1][0], b.path[i][1] - b.path[i - 1][1])
      this.boats.push({ m, path: b.path, len, speed: b.speed, at: b.at * len, size: b.size })
    }
    // 深圳那邊：只有淡淡一片陸地，沒入霧裏
    const ng = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(d.north.pos, 3))
    ng.setIndex(new THREE.BufferAttribute(d.north.index, 1))
    this.put(ng, this.mat(S.NORTH_VERT, S.NORTH_FRAG), { order: 2 })
    // 海
    const sea = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-3000, 0, -3000, -3000, 0, 3000, 3000, 0, 3000, -3000, 0, -3000, 3000, 0, 3000, 3000, 0, -3000], 3))
    this.put(sea, this.mat(S.SEA_VERT, S.SEA_FRAG), { order: 2 })
    // 天
    const sky = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3))
    this.put(sky, this.mat(S.SKY_VERT, S.SKY_FRAG), { order: 9 })
    // 雲
    const cm = this.mat(S.CLOUD_VERT, S.CLOUD_FRAG, {}, THREE.FrontSide)
    cm.transparent = true
    cm.depthWrite = false
    this.put(clouds(), cm, { order: 3 })
    for (const [k, fs] of Object.entries({ lit: S.LIT_FRAG, blur: S.BLUR_FRAG, bright: S.BRIGHT_FRAG, final: S.FINAL_FRAG })) this.mats[k] = this.flat(fs)
  }

  // ---------- 尺寸 ----------
  private resize() {
    const w = this.host.clientWidth, h = this.host.clientHeight
    if (!w || !h) return
    if (w !== this.size.w || h !== this.size.h || !this.rt.scene) {
      this.size = { w, h }
      this.dpr ||= Math.min(window.devicePixelRatio || 1, 2)
      this.targets()
    }
  }
  private targets() {
    const { w, h } = this.size, W1 = Math.round(w * this.dpr), H1 = Math.round(h * this.dpr)
    // 大小沒變就不要重設：一設畫面就會空一下
    if (this.canvas.width !== W1 || this.canvas.height !== H1) {
      this.r.setPixelRatio(1)
      this.r.setSize(W1, H1, false)
    }
    for (const t of Object.values(this.rt)) t.dispose()
    const mk = (k: number, o: THREE.RenderTargetOptions = {}) => new THREE.WebGLRenderTarget(Math.max(2, Math.round(W1 * k)), Math.max(2, Math.round(H1 * k)), { type: THREE.HalfFloatType, depthBuffer: false, ...o })
    this.rt = { scene: mk(1, { samples: 4, depthBuffer: true }), mirror: mk(0.5, { depthBuffer: true }), m2: mk(0.5), mirror2: mk(0.5), h1: mk(0.5), h2: mk(0.5), q1: mk(0.25), q2: mk(0.25), b1: mk(0.25), b2: mk(0.25) }
    this.cam.aspect = w / h
    this.cam.fov = (2 * Math.atan(TAN * Math.max(h / w, 0.62)) * 180) / Math.PI
    this.cam.updateProjectionMatrix()
    this.stale.cull = this.stale.shadow = true
    this.kick()
  }

  // ---------- 鏡頭 ----------
  private aim() {
    const p = this.pose, el = clamp(pitch(p.wide) + p.tilt, EL_MIN, EL_MAX), dist = p.wide / 2 / TAN, y = this.eyeY
    const e = this.U.uEye.value as THREE.Vector3
    e.set(p.x + Math.sin(p.az) * Math.cos(el) * dist, y + Math.sin(el) * dist, p.z + Math.cos(p.az) * Math.cos(el) * dist)
    this.cam.position.copy(e)
    this.cam.near = dist * 0.25
    this.cam.far = dist * 7 + 900
    this.cam.up.set(0, 1, 0)
    this.cam.lookAt(p.x, y, p.z)
    this.cam.updateProjectionMatrix()
    this.cam.updateMatrixWorld()
    ;(this.U.uRay.value as THREE.Matrix4).multiplyMatrices(this.cam.matrixWorld, this.cam.projectionMatrixInverse)
    ;(this.U.uFocus.value as THREE.Vector3).set(p.x, 0, p.z)
    ;(this.U.uLook.value as THREE.Vector2).set(-Math.sin(p.az), -Math.cos(p.az))
    this.U.uReach.value = p.wide
    this.U.uTilt.value = lerp(0.9, 0.45, smooth(260, 600, p.wide))
    this.U.uCloud.value = smooth(70, 150, p.wide) * (1 - smooth(290, 420, p.wide))
  }
  protected hill(x: number, z: number) {
    const u = clamp(((x + W / 2) / W) * HW - 0.5, 0, HW - 1.001), v = clamp(((z + H / 2) / H) * HH - 0.5, 0, HH - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, h = this.hills, o = j * HW + i
    return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[o + HW] * (1 - a) + h[o + HW + 1] * a) * b
  }
  protected eyeAt() {
    const p = this.pose
    return Math.max(clamp(p.wide * 0.012, 0.5, 4), (this.hill(p.x, p.z) + 1.2) * smooth(190, 60, p.wide))
  }
  /** 沙盤上一點在畫面哪裏（CSS 像素） */
  project(x: number, y: number, z: number) {
    const v = v3(x, y, z).project(this.cam)
    return { x: ((v.x + 1) / 2) * this.size.w, y: ((1 - v.y) / 2) * this.size.h, ok: v.z < 1 }
  }
  /** 畫面上一點對着沙盤哪裏（鏡頭對準的那個高度） */
  ground(sx: number, sy: number): [number, number] | null {
    const v = v3((sx / this.size.w) * 2 - 1, 1 - (sy / this.size.h) * 2, 0.5).unproject(this.cam).sub(this.cam.position)
    if (v.y > -1e-4) return null
    const t = (this.eyeY - this.cam.position.y) / v.y
    return [this.cam.position.x + v.x * t, this.cam.position.z + v.z * t]
  }
  /** 地面有多高（標籤的腳插在哪裏）：問過的記住 */
  groundAt(x: number, z: number) {
    const key = Math.round(x * 8) * 10000 + Math.round(z * 8)
    const old = this.feet.get(key)
    if (old !== undefined) return old
    const p = this.d.pos
    let best = 1e9, y = 0.5
    for (let i = 0; i < p.length; i += 3) {
      const q = (p[i] - x) ** 2 + (p[i + 2] - z) ** 2
      if (q < best) (best = q), (y = p[i + 1])
    }
    if (best > 100) y = 0.4
    this.feet.set(key, y)
    return y
  }
  /** 地面在畫面上被壓扁多少（波紋要躺在地上） */
  get squash() {
    return Math.sin(clamp(pitch(this.pose.wide) + this.pose.tilt, EL_MIN, EL_MAX))
  }
  get moving() {
    return !!this.flight || !!this.goal
  }
  flyTo(to: Partial<Pose>, ms = 1400) {
    const from = { ...this.pose }, t = this.bounds({ ...this.pose, ...to })
    t.az = from.az + wrap(t.az - from.az)
    const lamp = Math.abs(t.az - from.az) > 0.01 ? this.lamp + wrap(t.az - this.lamp) : this.lamp
    this.vel.x = this.vel.z = 0
    this.goal = null
    this.flight = ms > 0 ? { from, to: t, t0: this.clock, ms, lamp: [this.lamp, lamp], dive: this.dives(from, t) } : null
    if (ms <= 0) {
      this.pose = t
      this.lamp = lamp
      this.eyeY = this.eyeAt()
      this.stale.shadow = true
    }
    this.stale.cull = true
    this.kick()
  }
  private bounds(p: Pose): Pose {
    return { ...p, x: clamp(p.x, -430, 430), z: clamp(p.z, -300, 310), wide: clamp(p.wide, WIDE_MIN, this.widest) }
  }
  /** 最遠拉到多闊 */
  protected get widest() {
    return WIDE_MAX
  }
  /** 正在看最遠那個樣子（白模白天的 18 塊紙） */
  get far() {
    return false
  }
  get diving() {
    return !!this.flight?.dive
  }
  protected dives(_from: Pose, _to: Pose) {
    return false
  }
  protected dive(_f: Flight, _t: number) {}

  // ---------- 手勢（跟地圖 App 一樣：一指移、兩指放大和轉、連按兩下推近） ----------
  private hands() {
    const on = new Map<number, { x: number; y: number }>()
    const el = this.host
    let start = { x: 0, y: 0, t: 0, moved: false, multi: false, mode: 0, d: 0, a: 0, my: 0 }, onCanvas = false, lastTap = { t: 0, x: 0, y: 0 }, hist: { t: number; x: number; z: number }[] = []
    const box = () => el.getBoundingClientRect()
    const mid = () => {
      const a = [...on.values()]
      return a.length > 1 ? { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2, d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), a: Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x) } : { x: a[0].x, y: a[0].y, d: 0, a: 0 }
    }
    // 手指按住的那一點一直跟着手指
    const drag = (x0: number, y0: number, x1: number, y1: number) => {
      const far = this.pose.wide * 2.2, near = (g: [number, number] | null) => g && Math.hypot(g[0] - this.pose.x, g[1] - this.pose.z) < far
      const a = this.ground(x0, y0), b = this.ground(x1, y1)
      if (near(a) && near(b)) {
        this.pose.x += a![0] - b![0]
        this.pose.z += a![1] - b![1]
      } else {
        const k = (this.pose.wide / this.size.w) * 1.6, dx = (x0 - x1) * k, dz = ((y0 - y1) * k) / Math.sin(pitch(this.pose.wide)), c = Math.cos(this.pose.az), s = Math.sin(this.pose.az)
        this.pose.x += dx * c + dz * s
        this.pose.z += -dx * s + dz * c
      }
    }
    const listen = (t: EventTarget, k: string, f: (e: never) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f as EventListener, o)
      this.off.push(() => t.removeEventListener(k, f as EventListener, o))
    }
    // 拖完、捏完之後，手指落在章上面也不算按了它
    listen(el, 'click', (e: MouseEvent) => {
      if (!start.moved && !start.multi) return
      e.stopPropagation()
      e.preventDefault()
    }, { capture: true })
    listen(el, 'pointerdown', (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button) return
      // 第一隻手指：之前萬一有漏了「抬起」的（按着的章被收走），一律作廢
      if (e.isPrimary) on.clear()
      const b = box()
      if (!on.size) start = { x: e.clientX, y: e.clientY, t: e.timeStamp, moved: false, multi: false, mode: 0, d: 0, a: 0, my: 0 }
      on.set(e.pointerId, { x: e.clientX - b.left, y: e.clientY - b.top })
      this.held = true
      if (on.size > 1) {
        const m = mid()
        Object.assign(start, { multi: true, mode: 0, d: m.d, a: m.a, my: m.y })
      }
      this.flight = this.goal = null
      this.vel.x = this.vel.z = 0
      hist = []
      onCanvas = e.target === this.canvas
      this.kick()
    })
    listen(window, 'pointermove', (e: PointerEvent) => {
      const p = on.get(e.pointerId)
      if (!p) return
      const b = box(), a0 = mid(), keep = { ...p }
      p.x = e.clientX - b.left
      p.y = e.clientY - b.top
      if (!start.moved && !start.multi && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 7) {
        p.x = keep.x
        p.y = keep.y
        return
      }
      if (!start.moved) this.onMove?.()
      start.moved = true
      const a1 = mid()
      if (on.size > 1 && a0.d > 8 && a1.d > 8) {
        const g = this.ground(a0.x, a0.y)
        this.pose.wide = clamp(this.pose.wide * (a0.d / a1.d), WIDE_MIN * 0.8, this.widest * 1.15)
        // 兩隻手指一齊上下推、距離差不多不變、又差不多打橫放：改俯角（跟地圖 App 一樣）
        const flat = Math.abs(Math.cos(a1.a)) > 0.7
        if (!start.mode) {
          // 兩隻手指的移動是一前一後報上來的，要跟剛按下時比，不能一步步累加
          const turn = Math.abs(Math.atan2(Math.sin(a1.a - start.a), Math.cos(a1.a - start.a))), far = Math.abs(a1.d - start.d) + turn * a1.d * 0.6
          if (far > 18) start.mode = 1
          else if (flat && Math.abs(a1.y - start.my) > 16 && far < 11) start.mode = 2
        }
        if (start.mode === 2) {
          this.pose.tilt = clamp(this.pose.tilt + (a1.y - a0.y) * -0.0052, EL_MIN - pitch(this.pose.wide), EL_MAX - pitch(this.pose.wide))
          this.stale.cull = true
          this.kick()
          return
        }
        let t = a1.a - a0.a
        if (t > Math.PI) t -= 2 * Math.PI
        if (t < -Math.PI) t += 2 * Math.PI
        this.pose.az -= -t
        this.aim()
        const g2 = this.ground(a1.x, a1.y)
        if (g && g2 && Math.hypot(g[0] - this.pose.x, g[1] - this.pose.z) < this.pose.wide * 2.5) {
          this.pose.x += g[0] - g2[0]
          this.pose.z += g[1] - g2[1]
        }
      } else drag(a0.x, a0.y, a1.x, a1.y)
      this.aim()
      hist.push({ t: e.timeStamp, x: this.pose.x, z: this.pose.z })
      if (hist.length > 8) hist.shift()
      this.stale.cull = true
      this.kick()
    })
    const up = (e: PointerEvent) => {
      if (!on.delete(e.pointerId)) return
      if (on.size) {
        hist = []
        return
      }
      this.held = false
      const h = hist.filter((q) => e.timeStamp - q.t < 110)
      if (h.length > 1 && !start.multi) {
        const a = h[0], z = h[h.length - 1], dt = Math.max(12, z.t - a.t), cap = this.pose.wide * 0.006
        this.vel.x = clamp((z.x - a.x) / dt, -cap, cap)
        this.vel.z = clamp((z.z - a.z) / dt, -cap, cap)
      }
      if (e.type === 'pointerup' && onCanvas && !start.moved && !start.multi && e.timeStamp - start.t < 500) {
        const b = box(), x = e.clientX - b.left, y = e.clientY - b.top
        if (e.timeStamp - lastTap.t < 320 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40) {
          const g = this.ground(x, y)
          lastTap.t = 0
          if (g) this.flyTo(this.bounds({ ...this.pose, x: lerp(this.pose.x, g[0], 0.6), z: lerp(this.pose.z, g[1], 0.6), wide: this.pose.wide * 0.52 }), 520)
        } else {
          lastTap = { t: e.timeStamp, x, y }
          this.onTap?.(x, y)
        }
      }
      this.settle()
      this.kick()
    }
    listen(window, 'pointerup', up)
    listen(window, 'pointercancel', up)
    listen(el, 'wheel', (e: WheelEvent) => {
      e.preventDefault()
      const b = box(), x = e.clientX - b.left, y = e.clientY - b.top, g = this.ground(x, y)
      this.flight = null
      this.pose.wide = clamp(this.pose.wide * Math.exp(e.deltaY * 0.0012), WIDE_MIN, this.widest)
      this.aim()
      const g2 = this.ground(x, y)
      if (g && g2) (this.pose.x += g[0] - g2[0]), (this.pose.z += g[1] - g2[1])
      this.stale.cull = true
      this.onMove?.()
      this.kick()
    }, { passive: false })
    listen(document, 'visibilitychange', () => (document.visibilityState === 'visible' ? this.kick() : this.pause()))
    // iPhone 在後台太久會把 3D 畫面收走：還回來就重畫；回到前台兩秒還沒還就重造
    let lost = 0
    const wait = () => {
      clearTimeout(lost)
      if (this.r.getContext().isContextLost() && document.visibilityState === 'visible') lost = window.setTimeout(() => this.r.getContext().isContextLost() && this.onLost?.(), 2000)
    }
    listen(this.canvas, 'webglcontextlost', wait)
    listen(document, 'visibilitychange', wait)
    listen(this.canvas, 'webglcontextrestored', () => {
      clearTimeout(lost)
      this.stale.cull = this.stale.shadow = this.stale.lit = true
      this.kick()
    })
    this.off.push(() => clearTimeout(lost))
  }
  /** 移出了香港：放手後慢慢滑回來 */
  private settle() {
    const b = this.bounds(this.pose)
    this.goal = b.x !== this.pose.x || b.z !== this.pose.z || b.wide !== this.pose.wide ? b : null
  }

  // ---------- 亮哪些地方、白天夜晚 ----------
  setLit(ids: Iterable<string>, instant = false) {
    this.placeGoal.fill(0)
    for (const p of ids) this.placeGoal[this.index(p)] = 1
    this.placeGoal[0] = 0
    if (instant) this.placeNow.set(this.placeGoal)
    this.placeTex.needsUpdate = this.stale.lit = this.stale.cull = this.stale.shadow = true
    this.kick()
  }
  /** 那一塊先變回石膏白（等着長出顏色） */
  hold(place: string) {
    const i = this.index(place)
    this.placeGoal[i] = this.placeNow[i] = 0
    this.placeTex.needsUpdate = this.stale.lit = this.stale.cull = this.stale.shadow = true
    this.kick()
  }
  /** 那一塊由這一點起，最遠去到哪裏 */
  protected reachOf(i: number, x: number, z: number) {
    let reach = 20
    const d = this.d
    for (let k = 0; k < d.bldPlace.length; k++) if (d.bldPlace[k] === i) reach = Math.max(reach, Math.hypot(d.bld[k * 8] - x, d.bld[k * 8 + 2] - z))
    for (let k = 0; k < d.treePlace.length; k++) if (d.treePlace[k] === i) reach = Math.max(reach, Math.hypot(d.tree[k * 4] - x, d.tree[k * 4 + 2] - z))
    return reach
  }
  /** 每個地方有多新（0–1）：只有白模用（剛蓋的整塊紅，舊的地面褪淡） */
  setFresh(_: ReadonlyMap<string, number>) {}
  /** 剛亮的地方：顏色由那一點往外漫，樓彈一彈，樹長出來 */
  bloom(place: string, x: number, z: number) {
    const i = this.index(place)
    if (!i) return
    const reach = this.reachOf(i, x, z)
    this.placeGoal[i] = this.placeNow[i] = 1
    this.placeTex.needsUpdate = true
    ;(this.U.uWave.value as THREE.Vector4).set(x, z, 0, i)
    this.wave = { t0: this.clock, place: i, reach: reach + 18 }
    this.stale.lit = this.stale.cull = true
    this.kick()
  }
  /** 蓋完章回來看哪裏、多近 */
  frameOf(_place: string, x: number, z: number): Pick<Pose, 'x' | 'z' | 'wide'> {
    return { x, z, wide: 40 }
  }
  /** 由哪個方向看那一塊最清楚（不被山擋住），又不用轉太多 */
  bestSide(place: string, x: number, z: number, wide: number, tilt: number) {
    const i = this.index(place), d = this.d, pts: number[][] = [], rise = Math.tan(clamp(pitch(wide) + tilt, EL_MIN, EL_MAX))
    for (let k = 0; k < d.bldPlace.length; k++) if (d.bldPlace[k] === i && Math.hypot(d.bld[k * 8] - x, d.bld[k * 8 + 2] - z) < wide * 0.6) pts.push([d.bld[k * 8], d.bld[k * 8 + 1] + d.bld[k * 8 + 4] * 0.6, d.bld[k * 8 + 2]])
    for (let k = 0; k < d.treePlace.length; k += 9) if (d.treePlace[k] === i) pts.push([d.tree[k * 4], d.tree[k * 4 + 1] + 0.4, d.tree[k * 4 + 2]])
    const now = this.pose.az, step = Math.max(1, Math.floor(pts.length / 90))
    let best = now, top = -1e9
    for (let a = 0; a < 24; a++) {
      const turn = ((a - 12) / 12) * Math.PI, az = now + turn, sx = Math.sin(az), sz = Math.cos(az)
      let seen = 0, n = 0, sea = 0
      for (let k = 0; k < pts.length; k += step) {
        const [px, py, pz] = pts[k]
        let ok = 1
        for (let s = 1; s < 26 && ok; s++) if (this.hill(px + sx * s, pz + sz * s) > py + rise * s) ok = 0
        seen += ok
        n++
      }
      // 前面是海更好看：樓的倒影
      for (let s = 4; s < 24; s += 2) if (this.hill(x + sx * s, z + sz * s) < 0.3) sea += this.seaside
      const score = (n ? seen / n : 0) * 2 + sea * 0.35 - Math.abs(turn) * 0.16
      if (score > top) (top = score), (best = az)
    }
    return best
  }
  /** 一打開、讀到位置之後由哪一邊看：看得見你（第一個）和附近的景點，前面沒有山擋着；差不多就照平時那一邊（usual） */
  openSide(pts: [number, number][], wide: number, usual: number) {
    const rise = Math.tan(clamp(pitch(wide), EL_MIN, EL_MAX)), [x, z] = pts[0], foot = this.hill(x, z)
    let best = usual, top = -1e9
    for (let a = -12; a < 12; a++) {
      const turn = (a / 12) * Math.PI, az = usual + turn, sx = Math.sin(az), sz = Math.cos(az)
      let seen = 0, all = 0, front = 0, n = 0
      for (const [i, [px, pz]] of pts.entries()) {
        const w = i ? 1 : 2, y = this.hill(px, pz) + 1
        let ok = true
        for (let s = 2; s < wide && ok; s += 2) ok = this.hill(px + sx * s, pz + sz * s) < y + rise * s
        seen += ok ? w : 0
        all += w
      }
      // 你前面那一片：山越高越礙眼
      for (const f of [-0.4, -0.2, 0, 0.2, 0.4]) for (let s = 4; s < wide * 0.6; s += 4, n++) front += Math.max(0, this.hill(x + Math.sin(az + f) * s, z + Math.cos(az + f) * s) - foot)
      const score = (seen / all) * 2 - Math.min(1.5, (front / n) * 0.25) - Math.abs(turn) * 0.12
      if (score > top) (top = score), (best = az)
    }
    return best
  }
  setNight(on: boolean, instant = false) {
    this.nightGoal = on ? 1 : 0
    if (instant) this.night = this.nightGoal
    this.stale.shadow = true
    this.kick()
  }

  // ---------- 每一格 ----------
  start() {
    if (!this.asleep || this.dead) return
    this.asleep = false
    if (!this.rt.scene) this.resize()
    this.last = 0
    this.draw()
    this.onFrame?.()
    this.kick()
  }
  pause() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    this.last = 0
  }
  /** 看不見的時候：停下，並且把畫面用的記憶體還給手機（立體書也要用） */
  sleep() {
    this.asleep = true
    this.pause()
    for (const t of Object.values(this.rt)) t.dispose()
    this.rt = {}
  }
  protected kick() {
    this.touched = performance.now()
    if (!this.raf && !this.asleep && !this.dead && document.visibilityState === 'visible') this.raf = requestAnimationFrame(this.tick)
  }
  private tick = (now: number) => {
    this.raf = this.asleep || this.dead ? 0 : requestAnimationFrame(this.tick)
    const idle = now - this.touched > 400 && !this.flight && !this.wave && this.rise >= 1
    // 沒有人碰：海浪和船一秒 30 格就夠，省電
    if (idle && this.last && now - this.last < 30) return
    const dt = this.last ? Math.min(60, now - this.last) : 16
    if (this.last && !idle) this.pace(now - this.last)
    this.last = now
    this.step(dt)
    this.draw()
    this.onFrame?.()
  }
  /** 一直慢過 26 毫秒才降清晰度 */
  private pace(ms: number) {
    this.slow = lerp(this.slow || 16, Math.min(ms, 120), 0.05)
    if (this.rise < 1 || this.slow <= 27) return
    if (this.dpr > 1.25) {
      this.dpr = Math.max(1.25, this.dpr * 0.84)
      this.targets()
    } else if (this.lean < 2) {
      // 清晰度到底了還是慢：少畫小房子和樹、倒影隔一格才更新
      this.lean++
      this.stale.cull = true
    } else return
    this.slow = 16
  }
  step(dt: number) {
    this.clock += dt
    const U = this.U, p = this.pose
    U.uTime.value += dt / 1000
    if (this.flight?.dive) {
      const f = this.flight, t = clamp((this.clock - f.t0) / f.ms, 0, 1)
      this.dive(f, t)
      if (t >= 1) (this.flight = null), (this.pose = { ...f.to })
      this.stale.cull = this.stale.shadow = true
    } else if (this.flight) {
      const f = this.flight, t = clamp((this.clock - f.t0) / f.ms, 0, 1), e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2
      // 飛得遠就先升高一點再落下，像飛機
      const far = Math.hypot(f.to.x - f.from.x, f.to.z - f.from.z), hop = Math.min(1.1, (far / Math.max(f.from.wide, f.to.wide)) * 0.35)
      p.x = lerp(f.from.x, f.to.x, e)
      p.z = lerp(f.from.z, f.to.z, e)
      p.az = lerp(f.from.az, f.to.az, e)
      p.tilt = lerp(f.from.tilt, f.to.tilt, e)
      p.wide = Math.exp(lerp(Math.log(f.from.wide), Math.log(f.to.wide), e)) * (1 + hop * Math.sin(Math.PI * e) ** 2)
      if (f.lamp[0] !== f.lamp[1]) (this.lamp = lerp(f.lamp[0], f.lamp[1], e)), (this.stale.shadow = true)
      if (t >= 1) this.flight = null
      this.stale.cull = true
    } else {
      if (Math.abs(this.vel.x) + Math.abs(this.vel.z) > p.wide * 2e-6) {
        p.x += this.vel.x * dt
        p.z += this.vel.z * dt
        const k = Math.exp(-dt / 300)
        this.vel.x *= k
        this.vel.z *= k
        this.touched = performance.now()
        this.stale.cull = true
        if (!this.goal) this.settle()
      }
      if (this.goal) {
        const g = this.goal, k = 1 - Math.exp(-dt / 130)
        p.x = lerp(p.x, g.x, k)
        p.z = lerp(p.z, g.z, k)
        p.wide = lerp(p.wide, g.wide, k)
        if (Math.abs(p.x - g.x) + Math.abs(p.z - g.z) < 0.05 && Math.abs(p.wide - g.wide) < 0.1) this.goal = null
        this.touched = performance.now()
        this.stale.cull = true
      }
    }
    // 對準的高度慢慢跟上，過山時不會跳
    const ey = this.eyeAt()
    if (Math.abs(ey - this.eyeY) > 0.004) {
      this.eyeY = lerp(this.eyeY, ey, 1 - Math.exp(-dt / 260))
      this.stale.cull = true
      this.touched = performance.now()
    }
    if (this.show < 1) this.show = Math.min(1, this.show + dt / 450)
    if (this.rise < 1) {
      this.rise = Math.min(1, this.rise + dt / 1500)
      this.stale.shadow = true
    }
    U.uRise.value = 1 - (1 - this.rise) ** 2.2
    U.uShow.value = this.show
    if (this.night !== this.nightGoal) {
      this.night = clamp(this.night + (Math.sign(this.nightGoal - this.night) * dt) / 1100, 0, 1)
      this.stale.shadow = true
      this.touched = performance.now()
    }
    let moving = false
    for (let i = 1; i < 256; i++)
      if (this.placeNow[i] !== this.placeGoal[i]) {
        const v = this.placeGoal[i] - this.placeNow[i]
        this.placeNow[i] = Math.abs(v) < 0.02 ? this.placeGoal[i] : this.placeNow[i] + v * (1 - Math.exp(-dt / 220))
        moving = true
      }
    if (moving) this.placeTex.needsUpdate = this.stale.lit = this.stale.shadow = true
    if (this.wave) {
      const t = (this.clock - this.wave.t0) / 1000, w = U.uWave.value as THREE.Vector4
      w.z = this.wave.reach * Math.min(1, t / 1.9) ** 0.8
      if (t > 1.95) {
        this.wave = null
        w.w = -1
      }
      this.stale.lit = this.stale.shadow = true
    }
    this.sail(dt)
  }

  /** 船 */
  protected sail(dt: number) {
    const U = this.U
    for (const [n, b] of this.boats.entries()) {
      b.at = (b.at + (b.speed * dt) / 1000) % (b.len * 2)
      let s = b.at < b.len ? b.at : b.len * 2 - b.at, i = 1
      for (; i < b.path.length - 1; i++) {
        const l = Math.hypot(b.path[i][0] - b.path[i - 1][0], b.path[i][1] - b.path[i - 1][1])
        if (s <= l) break
        s -= l
      }
      const [ax, az] = b.path[i - 1], [bx, bz] = b.path[i], l = Math.hypot(bx - ax, bz - az), t = Math.min(1, s / l), back = b.at >= b.len
      const want = Math.atan2(-(bz - az), bx - ax) + (back ? Math.PI : 0)
      let turn = want - b.m.rotation.y
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      b.m.rotation.y += b.m.userData.on ? turn * (1 - Math.exp(-dt / 900)) : turn
      b.m.userData.on = true
      b.m.position.set(lerp(ax, bx, t), Math.sin(this.clock / 900 + b.len) * 0.012, lerp(az, bz, t))
      b.m.updateMatrix()
      if (n < 8) {
        ;(U.uBoat.value as THREE.Vector4[])[n].set(b.m.position.x, b.m.position.z, Math.cos(b.m.rotation.y), -Math.sin(b.m.rotation.y))
        ;(U.uBoatK.value as THREE.Vector2[])[n].set(b.size || 1, b.size ? Math.min(1, b.speed * 2) : 0)
      }
    }
  }

  protected shineFrom(sun: THREE.Vector3) {
    ;(this.U.uSun.value as THREE.Vector3).copy(sun).applyAxisAngle(UP, this.lamp - LIT_FROM)
  }
  protected light() {
    const n = smooth(0, 1, this.night), U = this.U
    const mix = (k: keyof Look, u: string) => (U[u].value as THREE.Vector3).lerpVectors(DAY[k], NIGHT[k], n)
    U.uNight.value = n
    // 太陽落、月亮升：中間一刻光最弱，影子換邊就看不出來
    this.shineFrom(n < 0.5 ? DAY.sun : NIGHT.sun)
    mix('sunCol', 'uSunCol')
    ;(U.uSunCol.value as THREE.Vector3).multiplyScalar(n > 0 && n < 1 ? Math.abs(n - 0.5) * 2 : 1)
    mix('sky', 'uSky')
    mix('bounce', 'uBounce')
    mix('fog', 'uFog')
    mix('haze', 'uHaze')
    ;(U.uPaper.value as THREE.Vector3).lerpVectors(v3(0.5, 0.68, 0.73), v3(0.012, 0.028, 0.07), n)
  }

  /** 只留畫面上看得見的樓和樹 */
  protected cull() {
    const d = this.d, m = new THREE.Matrix4().multiplyMatrices(this.cam.projectionMatrix, this.cam.matrixWorldInverse).elements, wide = this.pose.wide
    const seen = (x: number, y: number, z: number, r: number) => {
      const w = m[3] * x + m[7] * y + m[11] * z + m[15]
      if (w < 1) return false
      const e = w + r * 5
      return Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) < e && Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) < e
    }
    for (const b of this.batches) {
      const a = b.a.array as Float32Array, c = b.b.array as Float32Array
      let k = 0
      const tiny = d.bld[b.from * 8 + 7] === 5
      if (!(tiny && wide > [330, 110, 60][this.lean]))
        for (let i = b.from; i < b.to; i++) {
          const o = i * 8, x = d.bld[o], y = d.bld[o + 1], z = d.bld[o + 2]
          if (!seen(x, y + d.bld[o + 4] * 0.5, z, tiny ? 1 : 5 + d.bld[o + 4] * 0.6)) continue
          a[k] = x
          a[k + 1] = y
          a[k + 2] = z
          a[k + 3] = d.bld[o + 6]
          c[k] = d.bld[o + 3]
          c[k + 1] = d.bld[o + 4]
          c[k + 2] = d.bld[o + 5]
          c[k + 3] = d.bldPlace[i]
          k += 4
        }
      b.geo.instanceCount = k / 4
      for (const q of [b.a, b.b]) {
        q.clearUpdateRanges()
        q.addUpdateRange(0, k)
        q.needsUpdate = true
      }
    }
    const a = this.treeGeo.getAttribute('iA') as THREE.InstancedBufferAttribute, p = this.treeGeo.getAttribute('iP') as THREE.InstancedBufferAttribute, A = a.array as Float32Array, Q = p.array as Float32Array
    let k = 0, all = 0
    const every = this.every
    for (let i = 0; i < d.treePlace.length; i++) {
      const o = i * 4
      if (!this.placeGoal[d.treePlace[i]] && !this.placeNow[d.treePlace[i]]) continue
      if (!seen(d.tree[o], d.tree[o + 1], d.tree[o + 2], 1.5)) continue
      all++
      if (every > 1 && i % every) continue
      A[k * 4] = d.tree[o]
      A[k * 4 + 1] = d.tree[o + 1]
      A[k * 4 + 2] = d.tree[o + 2]
      A[k * 4 + 3] = d.tree[o + 3] * every ** 0.4
      Q[k++] = d.treePlace[i]
    }
    this.treeGeo.instanceCount = k
    // 太多就疏一點、大一點（樹冠的樣子地面本身也有）
    const most = [7000, 3500, 2000][this.lean]
    if (all / every > most || (every > 1 && all / (every - 1) < most * 0.86)) {
      this.every = Math.max(1, Math.ceil(all / (most * 0.93)))
      this.stale.cull = true
    }
    a.clearUpdateRanges()
    p.clearUpdateRanges()
    a.addUpdateRange(0, k * 4)
    p.addUpdateRange(0, k)
    a.needsUpdate = p.needsUpdate = true
  }

  protected pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = m
    this.r.setRenderTarget(to)
    this.r.render(this.quadScene, this.cam)
  }
  protected blur(from: THREE.WebGLRenderTarget, a: THREE.WebGLRenderTarget, b: THREE.WebGLRenderTarget, k = 1) {
    const U = this.U, s = U.uStep.value as THREE.Vector2
    U.uTex.value = from.texture
    s.set(k / b.width, 0)
    this.pass(this.mats.blur, a)
    U.uTex.value = a.texture
    s.set(0, k / b.height)
    this.pass(this.mats.blur, b)
  }

  private shadows() {
    const p = this.pose, U = this.U
    // 影子圖蓋住看得見的地方；鏡頭走開一段、放大縮小夠多才重畫
    const reach = clamp(p.wide * 1.15, 40, 520)
    if (!this.stale.shadow && Math.hypot(p.x - this.shadowAt.x, p.z - this.shadowAt.z) < reach * 0.12 && Math.abs(Math.log(reach / this.shadowAt.wide)) < 0.12) return
    this.stale.shadow = false
    this.shadowAt = { x: p.x, z: p.z, wide: reach }
    const c = this.sunCam, s = U.uSun.value as THREE.Vector3, fx = p.x - Math.sin(p.az) * reach * 0.35, fz = p.z - Math.cos(p.az) * reach * 0.35
    c.left = c.bottom = -reach
    c.right = c.top = reach
    c.near = 1
    c.far = 2000
    c.position.set(fx + s.x * 1000, s.y * 1000, fz + s.z * 1000)
    c.up.set(0, 0, -1)
    c.lookAt(fx, 0, fz)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    ;(U.uShadowMat.value as THREE.Matrix4).multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    U.uShadowSoft.value = Math.max(0.0011, 0.26 / reach)
    const keep = U.uShadow.value
    U.uShadow.value = null
    this.r.setRenderTarget(this.shadowRT)
    this.r.render(this.depth, c)
    U.uShadow.value = keep
  }

  protected reflect() {
    const m = this.mirrorCam, c = this.cam, U = this.U, p = this.pose
    m.fov = c.fov
    m.aspect = c.aspect
    m.near = c.near
    m.far = c.far
    m.position.set(c.position.x, -c.position.y, c.position.z)
    m.up.set(0, -1, 0)
    m.lookAt(p.x, -this.eyeY, p.z)
    m.updateProjectionMatrix()
    m.updateMatrixWorld()
    ;(U.uMirrorMat.value as THREE.Matrix4).multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse)
    // 只要水面以上的（斜的近裁面）
    const pl = new THREE.Plane(v3(0, 1, 0), 0.02).applyMatrix4(m.matrixWorldInverse), e = m.projectionMatrix.elements
    const q = new THREE.Vector4((Math.sign(pl.normal.x) + e[8]) / e[0], (Math.sign(pl.normal.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14])
    const cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant)
    cp.multiplyScalar(2 / cp.dot(q))
    e[2] = cp.x
    e[6] = cp.y
    e[10] = cp.z + 1
    e[14] = cp.w
    const eye = (U.uEye.value as THREE.Vector3).clone()
    ;(U.uEye.value as THREE.Vector3).copy(m.position)
    U.uMirror.value = null
    const f = lerpv(lerpv(U.uSky.value, U.uFog.value, 0.55), v3(0.012, 0.03, 0.075), U.uNight.value)
    this.r.setClearColor(new THREE.Color(f.x, f.y, f.z), 1)
    this.r.setRenderTarget(this.rt.mirror)
    this.r.render(this.mirror, m)
    ;(U.uEye.value as THREE.Vector3).copy(eye)
    // 水面把倒影上下拉長
    const s = U.uStep.value as THREE.Vector2
    for (const [from, to, k] of [['mirror', 'm2', 1.2], ['m2', 'mirror2', 3.4]] as const) {
      U.uTex.value = this.rt[from].texture
      s.set(0, k / this.rt.m2.height)
      this.pass(this.mats.blur, this.rt[to])
    }
    U.uMirror.value = this.rt.mirror2.texture
  }

  /** 畫一張「哪裏亮了」的圖 */
  protected tint() {
    const U = this.U
    U.uLit.value = null
    this.pass(this.mats.lit, this.litRT[1])
    // 亮的邊界保持清楚，街燈才往外漫
    const keep = U.uKeep.value as THREE.Vector4
    keep.set(1, 0, 0, 0)
    this.blur(this.litRT[1], this.litRT[2], this.litRT[0], 1.6)
    keep.set(0, 0, 0, 0)
    U.uLit.value = this.litRT[0].texture
  }

  draw() {
    if (!this.rt.scene || this.dead || this.r.getContext().isContextLost()) return
    const U = this.U, rt = this.rt
    this.r.info.reset()
    this.aim()
    this.light()
    if (this.stale.cull) {
      this.stale.cull = false
      this.cull()
    }
    if (this.stale.lit) {
      this.stale.lit = false
      this.tint()
    }
    this.shadows()
    this.odd = !this.odd
    if (!this.lean || this.odd || !U.uMirror.value) this.reflect()
    const f = U.uFog.value as THREE.Vector3
    this.r.setClearColor(new THREE.Color(f.x, f.y, f.z), 1)
    this.r.setRenderTarget(rt.scene)
    this.r.render(this.main, this.cam)
    this.blur(rt.scene, rt.h1, rt.h2, 1)
    this.blur(rt.h2, rt.q1, rt.q2, 1.5)
    U.uTex.value = rt.h2.texture
    U.uCut.value = lerp(1.15, 0.62, U.uNight.value)
    this.pass(this.mats.bright, rt.b1)
    this.blur(rt.b1, rt.b2, rt.b1, 1.4)
    this.blur(rt.b1, rt.b2, rt.b1, 3.2)
    U.uTex.value = rt.scene.texture
    U.uHalf.value = rt.h2.texture
    U.uQuarter.value = rt.q2.texture
    U.uBloom.value = rt.b1.texture
    this.pass(this.mats.final, null)
  }

  stats() {
    return { dpr: this.dpr, tri: this.r.info.render.triangles, calls: this.r.info.render.calls, bld: this.batches.map((b) => b.geo.instanceCount), tree: this.treeGeo?.instanceCount, ms: this.slow }
  }

  dispose() {
    this.dead = true
    this.pause()
    this.ro.disconnect()
    this.off.forEach((f) => f())
    for (const t of [...Object.values(this.rt), ...this.litRT, this.shadowRT]) t.dispose()
    this.r.dispose()
    this.r.forceContextLoss()
    this.canvas.remove()
  }
}

const lerpv = (a: THREE.Vector3, b: THREE.Vector3, t: number) => new THREE.Vector3().lerpVectors(a, b, t)
const pick = (u: Record<string, THREE.IUniform>, k: string[]) => Object.fromEntries(k.filter((x) => u[x]).map((x) => [x, u[x]]))

/** 海浪：一張可以無限重複的凹凸圖（幾十個方向的正弦波疊起來） */
function waves() {
  const N = 256, h = new Float32Array(N * N), out = new Uint8Array(N * N * 4)
  let s = 3
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  for (let k = 0; k < 34; k++) {
    const a = rnd() * 6.28, f = 1.5 + rnd() * rnd() * 15, fx = Math.round(Math.cos(a) * f), fy = Math.round(Math.sin(a) * f), ph = rnd() * 6.28, am = 1 / (1 + Math.hypot(fx, fy))
    if (!fx && !fy) continue
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) h[y * N + x] += am * Math.sin(((x * fx + y * fy) / N) * 6.2832 + ph)
  }
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const o = y * N + x, dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x]
      out[o * 4] = clamp(dx * 420 + 128, 0, 255)
      out[o * 4 + 1] = clamp(dy * 420 + 128, 0, 255)
      out[o * 4 + 2] = clamp(h[o] * 50 + 128, 0, 255)
      out[o * 4 + 3] = 255
    }
  const t = new THREE.DataTexture(out, N, N)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

/** 幾朵雲：一堆圓球疊成 */
function clouds() {
  const ico = new THREE.IcosahedronGeometry(1, 4), g = new THREE.InstancedBufferGeometry(), a: number[] = [], b: number[] = []
  g.setAttribute('position', ico.getAttribute('position'))
  g.setAttribute('normal', ico.getAttribute('normal'))
  let s = 11
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
  for (const [x, z, y, k] of [[-70, -95, 46, 1], [92, -150, 52, 1.2], [-190, 30, 44, 1.1], [210, -20, 46, 1.1], [150, 170, 40, 0.9], [-330, -60, 50, 1.2], [330, -170, 50, 1.3], [-120, 230, 40, 0.9], [20, -300, 60, 1.6]]) {
    const n = 9
    for (let i = 0; i < n; i++) {
      const u = (i - (n - 1) / 2) / ((n - 1) / 2), r = k * (5.2 - 3 * Math.abs(u)) * (0.75 + rnd() * 0.5)
      a.push(x + u * 13 * k, y + r * 0.45 + rnd() * 0.8, z + (rnd() - 0.5) * 5 * k, r)
      b.push(x, 1)
    }
  }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(Float32Array.from(a), 4))
  g.setAttribute('iB', new THREE.InstancedBufferAttribute(Float32Array.from(b), 2))
  g.instanceCount = b.length / 2
  return g
}
