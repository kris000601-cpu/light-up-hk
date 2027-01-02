// 首頁的「白模」：白天整個香港是暖白卡紙砌的建築模型，只有去過的地方是硃砂紅（Chris 2026-12-28 選的樣子）；
// 夜晚是港片的夜：天全黑，沒去過的地方只有零星的暖黃小燈，去過的地方亮起霓虹的顏色，掛上地名大招牌（2026-12-29 選的 C；樓身的小店招牌 12-30 他嫌醜，全部拿走）。日夜各一套材質（paper.ts、neon.ts），天色最暗那一刻對換。
// 夜晚要用的東西（光暈、招牌）第一次入夜才造，白天用的人不佔記憶體。
// 鏡頭、手勢、影子、每一格的次序全部沿用 engine.ts（實景那一份，留着隨時換回去），這裏只換東西、光和顏色。
import * as THREE from 'three'
import { CITY_FILES, breathe } from './data'
import { City, HH, HW, WIDE_MAX, pitch, type Flight, type OpenOptions, type Pose } from './engine'
import { landmarks } from './landmarks'
import { keepCity } from './load'
import { Fleet } from './fleet'
import { layerAt, loadModel, loadPieces, paperLand, roughHills, type ModelData } from './modelData'
import * as N from './neon'
import * as P from './paper'
import { BASE, FAR, H, W } from './scale'
import * as S from './shaders'
import { MOST, PlaceSigns, placeLooks, signName } from './signs'

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const smooth = (t: number) => t * t * (3 - 2 * t)
const part = (a: number, b: number, v: number) => Math.min(1, Math.max(0, (v - a) / (b - a)))
/** 起步和停下都很輕 */
const ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** 白天：斜斜的暖陽、偏冷的影子；夜晚：只有一點點月光，光全部來自霓虹 */
const DAY = { sun: v3(-0.71, 0.47, 0.47).normalize(), sunCol: v3(1.28, 1.165, 1.0), sky: v3(0.475, 0.495, 0.55), bounce: v3(0.49, 0.45, 0.415), fog: v3(...P.rgb(0xe3dbd0)) }
const NIGHT = { sun: v3(-0.42, 0.5, -0.66).normalize(), sunCol: v3(0.019, 0.021, 0.028), sky: v3(0.0042, 0.0046, 0.006), bounce: v3(0.0018, 0.0018, 0.0022), fog: v3(...P.rgb(0x010102)) }

export class ModelCity extends City {
  protected declare d: ModelData
  private fresh = new Float32Array(256)
  private freshTex!: THREE.DataTexture
  private tintRT!: THREE.WebGLRenderTarget
  private aoRT!: THREE.WebGLRenderTarget
  /** 由正上方看下去、算天光遮擋用的場景 */
  private above = new THREE.Scene()
  private painted = ''
  private floor = new Map<number, number>()
  private count = 0
  /** 白天紙做的海沒有倒影，前面一大片海只是空白 */
  protected override seaside = 0.03
  // ---------- 18 塊紙（白天拉到最遠） ----------
  /** 0 = 18 塊紙，1 = 城市 */
  private morph = 1
  /** 想變成哪一個；夜晚一直是城市 */
  private aimed = 1
  private byDay = this.night < 0.5
  /** 剛剛拉遠變成 18 塊紙，還未擺正 */
  private tidy = false
  private aoP!: THREE.WebGLRenderTarget
  private districts: number[][] = []
  private been = new Float32Array(32 * 4)
  private beenTex = new THREE.DataTexture(this.been, 32, 1, THREE.RGBAFormat, THREE.FloatType)
  private pieces: THREE.Object3D[] = []
  private town: THREE.Object3D[] = []
  // ---------- 夜晚 ----------
  /** 每件東西白天、夜晚各一套材質 */
  private coats: { m: THREE.Mesh; day: THREE.ShaderMaterial; night: THREE.ShaderMaterial }[] = []
  private dark = false
  private made = false
  private evening: Promise<void> | null = null
  private turn = 0
  private dt = 16
  private cols!: THREE.InstancedBufferGeometry
  private signs!: PlaceSigns
  private shine = new THREE.Scene()
  private glow!: THREE.WebGLRenderTarget[]
  private hueRT!: THREE.WebGLRenderTarget
  private glowOld = true
  private beat = 0
  private skip = false
  private names: Record<string, string> = {}
  /** 橋上、碼頭上每盞燈的位置 */
  private lamps: number[] = []
  /** 路燈和船上的燈（夜晚才看得見） */
  private dots: THREE.Points[] = []
  /** 海上的船，日夜同一隊 */
  private fleet!: Fleet

  /** 一串小燈，主畫面和倒影各一份；on = 跟着哪隻船走 */
  private string(pts: number[], size: number, on?: THREE.Matrix4, keep = this.dots) {
    const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)).setAttribute('k', new THREE.BufferAttribute(Float32Array.from({ length: pts.length / 3 }, (_, i) => (on ? 1 : 0.45 + 0.55 * ((i * 0.618034) % 1) ** 1.5)), 1)), m = this.mat(N.DOT_VERT, N.DOT_FRAG, { uPxH: { value: 1000 }, uSize: { value: size } })
    Object.assign(m, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })
    for (const s of [this.main, this.mirror]) {
      const p = new THREE.Points(g, m)
      p.frustumCulled = false
      p.renderOrder = 5
      if (on) (p.matrixAutoUpdate = p.matrixWorldAutoUpdate = false), (p.matrixWorld = on)
      p.onBeforeRender = (r) => {
        m.uniforms.uPxH.value = (r.getRenderTarget()?.height ?? 1000) / 2
        m.uniformsNeedUpdate = true
      }
      s.add(p)
      keep.push(p)
    }
  }
  /** 市區的海邊每隔約五十米一盞路燈（附近沒有樓的岸是郊野，不點） */
  private shore() {
    const { bld, layers, xz } = this.d, near = new Set<number>(), out = [...this.lamps], K = 3, key = (x: number, z: number) => Math.floor(x / K) * 1000 + Math.floor(z / K)
    for (let i = 0; i < bld.length; i += 8) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) near.add(key(bld[i] + a * K, bld[i + 2] + b * K))
    for (const [ring] of layers[0]) {
      const [a, b] = ring
      let left = 0, r = 11
      const gap = () => 0.42 + 1.15 * ((r = (r * 16807) % 2147483647) / 2147483647) ** 1.6
      for (let i = a; i < b; i++) {
        const j = i + 1 < b ? i + 1 : a, x = xz[i * 2], z = xz[i * 2 + 1], dx = xz[j * 2] - x, dz = xz[j * 2 + 1] - z, l = Math.hypot(dx, dz)
        for (; left < l; left += gap()) if (near.has(key(x + (dx * left) / l, z + (dz * left) / l))) out.push(x + (dx * left) / l + (dz / l) * -0.12, BASE + 0.16, z + (dz * left) / l + (dx / l) * 0.12)
        left -= l
      }
    }
    this.string(out, 0.2)
    const mat = this.mat(N.BOAT_VERT, N.BOAT_FRAG)
    this.fleet.dress((geo, lamps, m) => {
      const on: THREE.Object3D[] = [this.afloat(geo, mat, m, this.mirror)]
      this.string(lamps, 0.13, m, on as THREE.Points[])
      return on
    })
  }
  /** 跟着船走的一件東西 */
  private afloat(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4, to: THREE.Scene, order = 0) {
    const x = new THREE.Mesh(geo, mat)
    x.frustumCulled = x.matrixAutoUpdate = x.matrixWorldAutoUpdate = false
    x.matrixWorld = m
    x.renderOrder = order
    to.add(x)
    return x
  }

  static override async open(host: HTMLElement, o: OpenOptions) {
    const d = await loadModel(), flat = await loadPieces((p) => d.places.indexOf(p) + 1)
    if (o.alive && !o.alive()) throw new Error('gone')
    void keepCity(CITY_FILES)
    const c = new ModelCity(host, d, o)
    c.flat18 = flat
    c.names = o.names ?? {}
    await c.build()
    return c
  }

  private flat18!: Awaited<ReturnType<typeof loadPieces>>
  /** 這段時間放進場景的東西 */
  private grab(f: () => void) {
    const all = [this.main, this.depth, this.mirror, this.above], n = all.map((s) => s.children.length)
    f()
    return all.flatMap((s, i) => s.children.slice(n[i]))
  }

  protected override async build() {
    const d = this.d, U = this.U
    this.morph = this.aimed = this.choose()
    this.hills = roughHills(d, HW, HH)
    this.eyeY = this.eyeAt()
    this.freshTex = new THREE.DataTexture(this.fresh, 256, 1, THREE.RedFormat, THREE.FloatType)
    this.freshTex.needsUpdate = true
    this.tintRT = new THREE.WebGLRenderTarget(d.idw, d.idh, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    this.aoRT = new THREE.WebGLRenderTarget(2048, 1501, { depthBuffer: false, format: THREE.RedFormat })
    Object.assign(U, { uFar: { value: 0 }, uDrift: { value: 0 }, uTint: { value: null }, uAO: { value: null }, uNew: { value: this.freshTex }, uTop: { value: null },
      uMorph: { value: 1 }, uDip: { value: 0 }, uAOP: { value: null }, uDist: { value: this.beenTex }, uLamp: { value: 0 }, uPal: { value: null }, uHue: { value: null }, uGlowA: { value: null }, uGlowB: { value: null },
      uSignN: { value: 0 }, uSignP: { value: Array.from({ length: MOST }, () => new THREE.Vector4()) }, uSignC: { value: Array.from({ length: MOST }, () => v3(0, 0, 0)) } })
    for (const [k, fs] of Object.entries({ tint: P.TINT_FRAG, ao: P.AO_FRAG, blur: S.BLUR_FRAG, bright: S.BRIGHT_FRAG, final: P.FINAL_PAPER })) this.mats[k] = this.flat(fs)

    this.aoP = this.aoRT.clone()
    // 18 塊紙
    {
      const { pos, nrm, own, index, districts } = this.flat18, g = new THREE.BufferGeometry()
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
      g.setAttribute('nrm', new THREE.BufferAttribute(nrm, 4, true))
      g.setAttribute('own', new THREE.BufferAttribute(own, 2))
      g.setIndex(new THREE.BufferAttribute(index, 1))
      this.districts = districts
      this.count18()
      this.pieces = this.grab(() => {
        this.put(g, this.mat(P.PIECE_VERT, P.PIECE_FRAG), { cast: true, depth: this.mat(P.PIECE_VERT, S.DEPTH_FRAG) })
        const top = new THREE.Mesh(g, this.mat(P.PIECE_VERT, P.TOP_FRAG))
        top.frustumCulled = false
        this.above.add(top)
      })
      await breathe()
    }
    // 山和地
    const land = await paperLand(d), g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(land.pos, 3))
    g.setAttribute('nrm', new THREE.BufferAttribute(land.nrm, 4, true))
    g.setIndex(new THREE.BufferAttribute(land.index, 1))
    this.town.push(...this.grab(() => this.add(g, P.LAND_VERT, P.landFrag(d.lh), N.landFrag(d.lh), 1)))
    await breathe()

    // 樓：高的有些頂上多一小塊
    const n = d.bldPlace.length, A: number[] = [], B: number[] = [], C: number[] = [], box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    for (let i = 0; i < n; i++) {
      const [x, y, z, w, h, dd, t] = d.bld.subarray(i * 8), r = d.dice[i], id = d.bldPlace[i]
      A.push(x, y, z, t)
      B.push(w, h, dd, id)
      C.push(r)
      if (h < 5 || r > 0.32) continue
      A.push(x, y + h - 0.01, z, t)
      B.push(w * 0.55, 0.5 + r, dd * 0.55, id)
      C.push(r)
    }
    this.count = C.length
    const cols = new THREE.InstancedBufferGeometry()
    cols.index = box.index
    for (const k of ['position', 'normal']) cols.setAttribute(k, box.getAttribute(k))
    for (const [k, a, s] of [['iA', A, 4], ['iB', B, 4], ['iC', C, 1]] as const) cols.setAttribute(k, new THREE.InstancedBufferAttribute(Float32Array.from(a), s))
    cols.instanceCount = C.length
    this.cols = cols
    this.town.push(...this.grab(() => this.add(cols, P.COL_VERT, P.COL_FRAG, N.COL_FRAG, 0, {}, THREE.FrontSide, N.COL_VERT)))

    // 地標和橋：太幼的（吊索、欄杆）在白紙上只會變成雜點，不要
    const lm = landmarks(d, (x, z) => this.groundAt(x, z)), at = lm.fixed.getAttribute('position').array, own = lm.fixed.getAttribute('place').array, keep: number[] = []
    for (let i = 0; i < at.length / 3; i += 3) {
      const e = (a: number, b: number) => Math.hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2])
      const a = e(i, i + 1), b = e(i + 1, i + 2), c = e(i, i + 2), long = Math.max(a, b, c), s = (a + b + c) / 2, thin = (2 * Math.sqrt(Math.max(0, s * (s - a) * (s - b) * (s - c)))) / Math.max(long, 1e-6)
      if (thin > (own[i] ? 0.045 : 0.13) || long < 0.4) keep.push(i, i + 1, i + 2)
    }
    // 橋和碼頭的燈太幼，白天當雜點拿走了；夜晚用一點光代替
    const ink = lm.fixed.getAttribute('color').array, seen = new Set<string>(), lamps: number[] = []
    for (let i = 0; i < at.length / 3; i += 3) {
      if (ink[i * 4 + 3] < 0.85 || ink[i * 4 + 3] > 1.5) continue
      const c = [0, 1, 2].map((k) => (at[i * 3 + k] + at[i * 3 + 3 + k] + at[i * 3 + 6 + k]) / 3), key = c.map((v, k) => Math.round(v / (k === 1 ? 0.6 : 0.3))).join()
      if (!seen.has(key)) seen.add(key), lamps.push(...c)
    }
    this.lamps = lamps
    lm.fixed.setIndex(keep)
    this.town.push(...this.grab(() => this.add(lm.fixed, P.MARK_VERT, P.MARK_FRAG, N.MARK_FRAG, 0, { uFree: { value: 0 } }, THREE.DoubleSide, N.MARK_VERT)))
    // 船：照真的航線走。白模的海低一點，露出岸邊那一刀紙的厚度：船也跟着低
    for (const geo of new Set(lm.boats.map((b) => b.geo))) geo.translate(0, -0.27, 0)
    const [ferry, , , junk, cargo, yacht, , cruise] = lm.boats.map((b) => b.geo), white = this.mat(P.MARK_VERT, P.MARK_FRAG, { uFree: { value: 1 } }), lit = this.mat(N.BOAT_VERT, N.BOAT_FRAG), shade = this.mat(P.SHADE_VERT, P.SHADE_FRAG)
    // 影子：疊在一起也不會越疊越深（取較暗的一個）
    Object.assign(shade, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MinEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })
    this.fleet = new Fleet({ ferry, junk, cargo, yacht, cruise }, (geo, m) => {
      const x = this.afloat(geo, white, m, this.main)
      this.coats.push({ m: x, day: white, night: lit })
      return { on: [x], day: [this.afloat(geo, shade, m, this.main, 3)] }
    })

    // 深圳那邊、海、天
    const ng = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(d.north.pos, 3))
    ng.setIndex(new THREE.BufferAttribute(d.north.index, 1))
    const far = this.mat(P.FLAT_VERT, P.NORTH_FRAG)
    far.transparent = true
    this.wear(this.put(ng, far, { order: 2 }), P.FLAT_VERT, N.NORTH_FRAG)
    const y = -0.3
    this.wear(this.put(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-3000, y, -3000, -3000, y, 3000, 3000, y, 3000, -3000, y, -3000, 3000, y, 3000, 3000, y, -3000], 3)), this.mat(P.FLAT_VERT, P.SEA_FRAG), { order: 2 }), P.FLAT_VERT, N.SEA_FRAG)
    this.put(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), this.mat(S.SKY_VERT, P.SKY_FRAG), { order: 9 })
    await breathe()

    for (const next of this.bake()) if (next) await breathe()
    if (this.night) await this.dusk()
    // 一打開只看到 18 塊紙：城市的著色器先編譯好，飛下去那一刻才不會卡
    if (!this.morph) {
      this.r.setRenderTarget(this.tintRT)
      const done = [this.main, this.depth].map((x) => this.r.compileAsync(x, new THREE.PerspectiveCamera()))
      this.r.setRenderTarget(null)
      await Promise.all(done)
    }
    // 手機收走 3D 畫面再還回來：算好的圖沒有了，重算一次
    this.canvas.addEventListener('webglcontextrestored', () => {
      this.painted = ''
      for (const _ of this.bake());
      if (this.made) this.carve()
    })
  }

  /** 放進主畫面、影子圖、和由正上方看的那一張 */
  private add(g: THREE.BufferGeometry, vs: string, day: string, night: string, order: number, more: Record<string, THREE.IUniform> = {}, side: THREE.Side = THREE.DoubleSide, nvs = vs) {
    const x = this.put(g, this.mat(vs, day, more, side), { cast: true, depth: this.mat(vs, S.DEPTH_FRAG, more), order })
    // 只有夜晚的海有倒影
    const t = new THREE.Mesh(g, this.wear(x, nvs, night, more, side))
    t.frustumCulled = false
    this.mirror.add(t)
    const m = new THREE.Mesh(g, this.mat(vs, P.TOP_FRAG, more))
    m.frustumCulled = false
    this.above.add(m)
  }

  private wear(m: THREE.Mesh, vs: string, fs: string, more: Record<string, THREE.IUniform> = {}, side: THREE.Side = THREE.DoubleSide) {
    const night = this.mat(vs, fs, more, side)
    this.coats.push({ m, day: m.material as THREE.ShaderMaterial, night })
    return night
  }

  // ---------- 入夜 ----------
  /** 夜晚要用的東西：第一次入夜才造（連按幾下日夜也只造一次） */
  private dusk() {
    return (this.evening ??= this.makeNight())
  }
  private async makeNight() {
    const d = this.d, U = this.U, looks = placeLooks(d, (x, z) => this.hill(x, z), (x, z) => BASE + Math.max(0, layerAt(d, x, z)) * d.lh)
    await breathe()
    if (this.dead) return
    const pal = new Float32Array(1024), hf = { depthBuffer: false, type: THREE.HalfFloatType }
    looks.forEach((L, i) => L && pal.set(L.ink.map((v) => v * (L.rural ? 0.62 : 1)), i * 4))
    U.uPal.value = new THREE.DataTexture(pal, 256, 1, THREE.RGBAFormat, THREE.FloatType)
    U.uPal.value.needsUpdate = true
    this.glow = [0, 1, 2, 3].map((i) => new THREE.WebGLRenderTarget(i < 2 ? 1000 : 500, i < 2 ? 733 : 366, { ...hf, depthBuffer: i === 0 }))
    this.hueRT = new THREE.WebGLRenderTarget(1000, 733, { depthBuffer: false })
    this.mats.hue = this.flat(N.HUE_FRAG)
    const lamp = new THREE.Mesh(this.cols, this.mat(N.GLOW_VERT, N.GLOW_FRAG))
    lamp.frustumCulled = false
    this.shine.add(lamp)

    await breathe()
    if (this.dead) return
    this.signs = new PlaceSigns(looks, (p) => signName(this.names[d.places[p - 1]] ?? ''), (t) => this.mat(N.SIGN_VERT, N.SIGN_FRAG, { uSign: { value: t }, uOn: { value: 0 } }), [this.main, this.mirror])
    this.signs.keyOf = (p) => d.places[p - 1] ?? ''
    await breathe()
    if (this.dead) return
    this.shore()
    for (const p of this.dots) p.visible = this.dark
    await breathe()
    if (this.dead) return
    this.carve()
    this.made = true
  }
  /** 每一點的燈色（不會變，算一次） */
  private carve() {
    this.U.uHue.value = null
    this.pass(this.mats.hue, this.hueRT)
    this.U.uHue.value = this.hueRT.texture
    this.glowOld = true
  }
  /** 灑在街上的顏色：由正上方看每座樓放出的光，近的抹一抹、遠的抹得很開 */
  private spill() {
    const U = this.U, r = this.r, g = this.glow, cam = new THREE.OrthographicCamera(-W / 2, W / 2, -H / 2, H / 2, 1, 200)
    cam.position.set(0, 100, 0)
    cam.up.set(0, 0, -1)
    cam.lookAt(0, 0, 0)
    cam.updateMatrixWorld()
    U.uGlowA.value = U.uGlowB.value = null
    r.setClearColor(0x000000, 1)
    r.setRenderTarget(g[0])
    r.render(this.shine, cam)
    this.blur(g[0], g[1], g[0], 1)
    this.blur(g[0], g[2], g[3], 1.6)
    for (const k of [2.6, 4.5, 2]) this.blur(g[3], g[2], g[3], k)
    U.uGlowA.value = g[0].texture
    U.uGlowB.value = g[3].texture
  }
  /** 換日夜之前先把另一套材質編譯好，轉的時候才不會卡一下 */
  private async warm(on: boolean) {
    if (on) await this.dusk()
    if (this.dead) return
    const s = new THREE.Scene()
    for (const c of this.coats) s.add(new THREE.Mesh(c.m.geometry, on ? c.night : c.day))
    if (on && this.dots[0]) s.add(new THREE.Points(this.dots[0].geometry, this.dots[0].material))
    const shade = !on && (this.fleet.ships[0].day[0] as THREE.Mesh)
    if (shade) s.add(new THREE.Mesh(shade.geometry, shade.material))
    this.r.setRenderTarget(this.tintRT) // 畫進圖裏和直接上畫面是兩個版本，要編譯前者
    const done = this.r.compileAsync(s, new THREE.PerspectiveCamera())
    this.r.setRenderTarget(null)
    await done
  }
  override setNight(on: boolean, instant = false) {
    this.byDay = !on
    const my = ++this.turn
    if (on === this.dark && (on ? this.made : true)) return super.setNight(on, instant)
    void this.warm(on).then(() => my === this.turn && !this.dead && super.setNight(on, instant))
  }

  /** 城市和 18 塊紙各算一張天光遮擋 */
  private *bake() {
    const U = this.U
    for (const m of [1, 0]) {
      for (const x of [...this.pieces, ...this.town]) x.visible = this.pieces.includes(x) !== !!m
      U.uMorph.value = m
      U.uDip.value = 0
      yield* this.shade(m ? this.aoRT : this.aoP)
    }
    U.uAO.value = this.aoRT.texture
    U.uAOP.value = this.aoP.texture
    this.blend()
    yield false
  }
  /** 由正上方量一次高度，再算每一點被四周擋住多少。分幾段做，手機不會卡住 */
  private *shade(to: THREE.WebGLRenderTarget) {
    const U = this.U, r = this.r, w = to.width, h = to.height, half = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), tmp = to.clone()
    const cam = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, 1, 200), rise = U.uRise.value
    cam.position.set(0, 100, 0)
    cam.up.set(0, 0, -1)
    cam.lookAt(0, 0, 0)
    U.uRise.value = 1
    r.setClearColor(0x000000, 1)
    r.setRenderTarget(half)
    r.render(this.above, cam)
    U.uRise.value = rise
    yield true
    U.uTop.value = half.texture
    const N = 6
    to.scissorTest = true
    for (let i = 0; i < N; i++) {
      const y0 = Math.floor((h * i) / N)
      to.scissor.set(0, y0, w, Math.floor((h * (i + 1)) / N) - y0)
      this.pass(this.mats.ao, to)
      yield true
    }
    to.scissorTest = false
    to.scissor.set(0, 0, w, h)
    U.uAO.value = U.uAOP.value = null
    this.blur(to, tmp, to, 0.6)
    U.uTop.value = U.uTex.value = null
    half.dispose()
    tmp.dispose()
  }

  /** 紅色的圖：地方的亮暗、新舊真的變了才重畫（顏色漫開的時候不用，那是畫的時候按距離切的） */
  protected override tint() {
    const U = this.U, key = `${this.placeNow.join()}|${this.fresh.join()}|${U.uWave.value.w}`
    if (key !== this.painted) {
      this.painted = key
      this.count18()
      U.uTint.value = null
      this.pass(this.mats.tint, this.tintRT)
      U.uTint.value = this.tintRT.texture
      this.glowOld = true
    }
    // 街上的光跟着顏色一齊漫開：隔一格算一次就夠
    if (this.dark && (this.glowOld || (this.wave && ++this.beat % 2))) {
      this.glowOld = false
      this.spill()
    }
  }

  override setFresh(m: ReadonlyMap<string, number>) {
    this.fresh.fill(0)
    for (const [p, v] of m) this.fresh[this.index(p)] = v
    this.fresh[0] = 0
    this.freshTex.needsUpdate = this.stale.lit = true
    this.kick()
  }
  override bloom(place: string, x: number, z: number) {
    this.fresh[this.index(place)] = 1
    this.freshTex.needsUpdate = true
    super.bloom(place, x, z)
  }
  /** 逐點走一遍某個地方（疏一點，夠準） */
  private each(i: number, f: (x: number, z: number) => void) {
    const { id, idw, idh } = this.d
    for (let b = 0; b < idh; b += 3) for (let a = 0; a < idw; a += 3) if (id[b * idw + a] === i) f((a / idw) * W - W / 2, (b / idh) * H - H / 2)
  }
  /** 整塊地面都要漫到（郊野公園沒有樓） */
  protected override reachOf(i: number, x: number, z: number) {
    let q = 400
    this.each(i, (a, b) => (q = Math.max(q, (a - x) ** 2 + (b - z) ** 2)))
    return Math.sqrt(q)
  }
  /** 整塊變紅的地方都要看得見：對準它的中間（偏向你站的地方），大的就站遠一點 */
  override frameOf(place: string, x: number, z: number) {
    const i = this.index(place)
    let n = 0, cx = 0, cz = 0, q = 0
    this.each(i, (a, b) => (n++, (cx += a), (cz += b)))
    if (!n) return super.frameOf(place, x, z)
    cx /= n
    cz /= n
    this.each(i, (a, b) => (q += (a - cx) ** 2 + (b - cz) ** 2))
    const wide = Math.min(110, Math.max(38, Math.sqrt(q / n) * 4.6)), far = Math.hypot(x - cx, z - cz), k = far > wide * 0.3 ? (far - wide * 0.3) / far : 0
    return { x: cx + (x - cx) * k, z: cz + (z - cz) * k, wide }
  }

  override groundAt(x: number, z: number) {
    const key = Math.round(x * 8) * 10000 + Math.round(z * 8), old = this.floor.get(key)
    if (old !== undefined) return old
    const y = BASE + Math.max(0, layerAt(this.d, x, z)) * this.d.lh
    this.floor.set(key, y)
    return y
  }

  // ---------- 18 塊紙 ↔ 城市 ----------
  /** 每區去過沒有、是不是全部去過 */
  private count18() {
    for (const [i, ps] of this.districts.entries()) {
      this.been[i * 4] = Math.max(...ps.map((p) => this.placeNow[p]))
      this.been[i * 4 + 1] = Math.min(...ps.map((p) => this.placeNow[p]))
    }
    this.beenTex.needsUpdate = true
  }
  /** 拉遠過了這條線就變成紙，推近就變回城市；兩條線分開，停在中間不會變來變去 */
  private choose() {
    return !this.byDay ? 1 : this.pose.wide > (this.aimed ? 470 : 380) ? 0 : 1
  }
  protected override get widest() {
    return this.byDay ? FAR.wide : WIDE_MAX
  }
  override get far() {
    return this.aimed === 0
  }
  protected override dives(from: Pose, to: Pose) {
    return this.morph < 0.5 && to.wide < from.wide / 3
  }
  /** 直飛下去：目的地在畫面上一直往中間走，不會甩出去；先看着紙放大，再轉過來、俯低，城市長出來 */
  protected override dive({ from, to, ms, lamp }: Flight, t: number) {
    const p = this.pose, s = (t * ms) / 1000, all = ms / 1000, e = ease(t), turn = ease(part(all * 0.095, all * 0.973, s)), low = smooth(part(0.15, 1, e))
    const wide = Math.exp(Math.log(from.wide) + (Math.log(to.wide) - Math.log(from.wide)) * e), k = (from.wide - wide) / (from.wide - to.wide), mix = (a: number, b: number, v: number) => a + (b - a) * v
    p.x = mix(from.x, to.x, k)
    p.z = mix(from.z, to.z, k)
    p.wide = wide
    p.az = mix(from.az, to.az, turn)
    p.tilt = mix(pitch(from.wide) + from.tilt, pitch(to.wide) + to.tilt, low) - pitch(wide)
    this.lamp = mix(lamp[0], lamp[1], turn)
    this.aimed = 1
    this.morph = Math.max(this.morph, part(all * 0.257, all, s))
  }
  override flyTo(to: Partial<Pose>, ms = 1400) {
    super.flyTo(to, ms)
    if (ms <= 0) (this.morph = this.aimed = this.choose()), (this.stale.shadow = true)
  }
  /** 現在變到哪裏，交給著色器 */
  private blend() {
    const U = this.U, m = this.morph
    U.uMorph.value = m
    U.uDip.value = -3 * (1 - smooth(part(0, 0.3, m)))
    U.uRise.value = (1 - (1 - this.rise) ** 2.2) * (1 - (1 - part(0.2, 1, m)) ** 2.2)
    for (const x of this.pieces) x.visible = m < 1
    for (const x of this.town) x.visible = m > 0
  }

  protected override light() {
    if (this.dark) this.morph = this.aimed = 1
    this.blend()
    // 前半程：太陽落，紙慢慢沉到黑；最暗那一刻換成夜晚那一套；後半程：霓虹亮起。天亮就倒過來
    const n = smooth(this.night), U = this.U, dark = n >= 0.5 && this.made, dim = Math.min(1, n * 2), mix = (k: keyof typeof DAY, u: string) => (U[u].value as THREE.Vector3).lerpVectors(DAY[k], NIGHT[k], dim)
    U.uNight.value = n
    U.uLamp.value = smooth(Math.max(0, n * 2 - 1))
    this.shineFrom(dark ? NIGHT.sun : DAY.sun)
    // 拉到很遠：沒去過的地方佔滿畫面，月光再收一點，天地仍然是黑的
    const off = smooth(Math.min(1, Math.max(0, (this.pose.wide - 140) / 260)))
    mix('sunCol', 'uSunCol').multiplyScalar(n < 0.5 ? 1 - dim : (n * 2 - 1) * (1 - 0.5 * off))
    U.uFar.value = off
    mix('sky', 'uSky')
    mix('bounce', 'uBounce')
    for (const u of ['uFog', 'uHaze', 'uPaper']) mix('fog', u)
    if (dark !== this.dark) {
      this.dark = dark
      for (const c of this.coats) c.m.material = dark ? c.night : c.day
      for (const p of this.dots) p.visible = dark
      this.fleet.dark = dark
      this.stale.shadow = this.stale.lit = true
      this.seaside = dark ? 0.1 : 0.03
      if (!dark) this.signs?.hide(), (this.boxes = [])
    }
    if (dark) this.hang()
  }
  /** 地名大招牌 */
  private hang() {
    const U = this.U, w = U.uWave.value as THREE.Vector4, was = U.uSignN.value as number
    const { busy, lamps, boxes } = this.signs.update({
      cam: U.uEye.value, wide: this.pose.wide, dt: this.dt, focus: this.pose, size: this.size, avoid: this.avoid, lampP: U.uSignP.value, lampC: U.uSignC.value,
      project: (x, y, z) => this.project(x, y, z),
      hidden: (v) => this.behind(v),
      fresh: this.fresh,
      // 剛蓋完章的地方：顏色漫到掛招牌那座樓才亮
      lit: (p, at) => (this.rise < 0.9 ? 0 : this.placeNow[p] * (w.w === p ? Math.min(1, Math.max(0, (w.z - Math.hypot(at.x - w.x, at.z - w.y)) / 5)) : 1)),
    })
    U.uSignN.value = lamps
    this.boxes = boxes
    if (busy || lamps !== was) this.touched = performance.now()
  }
  /** 由鏡頭望過去，中間有沒有山擋住 */
  private behind(v: THREE.Vector3) {
    const e = this.U.uEye.value as THREE.Vector3, d = e.clone().sub(v), l = Math.hypot(d.x, d.z)
    d.divideScalar(l || 1)
    for (let s = this.pose.wide * 0.28; s < Math.min(l, 90); s += 2) if (this.hill(v.x + d.x * s, v.z + d.z * s) > v.y + d.y * s) return true
    return false
  }
  override step(dt: number) {
    this.dt = dt
    super.step(dt)
    if (this.flight?.dive) return
    const was = this.aimed
    this.aimed = this.choose()
    if (was !== this.aimed) this.tidy = !this.aimed
    // 由城市拉遠：可能是由北望向南，18 塊會倒轉，認不出香港。手指放開就擺正，之後怎樣拖都可以
    if (this.tidy && !this.held) (this.tidy = false), this.flyTo(FAR, 1300)
    if (this.morph === this.aimed) return
    this.morph = this.aimed ? Math.min(1, this.morph + dt / 1200) : Math.max(0, this.morph - dt / 1200)
    this.stale.shadow = true
    this.touched = performance.now()
  }
  protected override sail(dt: number) {
    // 白天的浪：推近時慢一點，不然放大了會顯得急
    this.U.uDrift.value += (dt / 1000) * Math.min(1, this.pose.wide / 118) ** 0.35
    this.fleet.step(dt, this.clock, this.pose.wide, this.pose.x, this.pose.z)
    this.fleet.wakes(this.U.uBoat.value, this.U.uBoatK.value)
    if (this.morph < 0.95) for (const k of this.U.uBoatK.value as THREE.Vector2[]) k.y = 0
  }
  /** 只有不到兩千根柱，全部畫，不用逐座挑 */
  protected override cull() {}
  /** 紙做的海沒有倒影；夜晚的海是黑石，照得見岸上的光 */
  protected override reflect() {
    if (!this.dark) return
    // 倒影本來就是一片長長的光：隔一格更新一次就夠（已經慢下來的手機，engine.ts 自己會隔）
    this.skip = !this.skip && !this.lean && this.U.uMirror.value === this.rt.mirror2.texture
    if (this.skip) return
    const u = this.U.uNight, n = u.value
    u.value = 0 // 實景那份入夜會用藍色做底，這裏要全黑
    super.reflect()
    u.value = n
  }

  override stats() {
    return { ...super.stats(), bld: [this.count], tree: 0 }
  }
  override dispose() {
    super.dispose()
    this.tintRT.dispose()
    this.aoRT.dispose()
    this.aoP.dispose()
    this.beenTex.dispose()
    for (const t of [...(this.glow ?? []), this.hueRT]) t?.dispose()
  }
}
