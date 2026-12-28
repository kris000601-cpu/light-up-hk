// 立體書引擎（three.js）：合着的書 → 翻開、紙片立起 → 電車由遠處開來、兜一圈停下、窗一格格亮 → 用手指轉着看
// 只有要看立體書時才載入（dynamic import），平時不佔地方。模型、貼圖怎樣造見 design/popup/README.md
import {
  AdditiveBlending, BoxGeometry, CanvasTexture, DirectionalLight, Group, HemisphereLight, Mesh, MeshBasicMaterial, MeshLambertMaterial,
  PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping, Scene, ShadowMaterial, Sprite, SpriteMaterial, SRGBColorSpace, NoColorSpace,
  Texture, TextureLoader, Vector2, Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { POP } from './spots'
import { PopSound } from './sound'
import { MARK_H, MARK_W } from './size'
import { Sheet, skySheet, type Curl } from './sheet'
import { coverCanvas, destCanvas, edgeCanvas, flipped, fontsReady, glowCanvas, hubCanvas, labelCanvas, signCanvas, stopCanvas } from './paint'

type Path = { spur: [number, number, number, number][]; spurLen: number; join: number; r: number; cx: number; cy1: number; cy2: number }
interface Pop {
  node: Object3D
  at: number
  kind: 'fold' | 'shear' | 'rise' | 'sky'
  dir: number
  x: number
  y: number
  z: number
  i: number
  done: boolean
  extra: Record<string, number>
}

const RAD = Math.PI / 180
/** 電車出場的街口（鏡頭湊近看的地方） */
const STREET = new Vector3(-1.5, 1.1, 2.6)
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const inOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const smooth = (t: number) => t * t * (3 - 2 * t)
const swing = (t: number) => (1 - Math.cos(Math.PI * t)) / 2
const outCubic = (t: number) => 1 - (1 - t) ** 3
const outBack = (t: number, s = 1.25) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2

// 時間表（秒）
const T_COVER = 1.5 // 封面掀起
// 由蓋章那一頁掀開（Chris 2026-12-28 選的「掀開」）：停一停 → 紙由手指那邊捲起、翻過去 → 背面就是天空，定住 → 一層層立起
const T_HOLD = 0.36 // 甚麼都不動，看清楚自己蓋的章；畫面也趁這時由蓋章頁換成 3D
const T_LAND = 1.7 // 紙翻過去、立直，換成書的硬背板
const T_LATE = 0.5 // 之後的事（電車、鏡頭）全部順延
const T_MARK = 0.24 // 郵戳落下
const T_POP = 0.62 // 第一片紙開始立
const T_SPAN = 2.5 // 各片先後相差
const T_EACH = 0.95
const T_TRAM = 3.0 // 電車出場
const T_SWING = 4.3 // 鏡頭開始跟着車轉
const T_END = T_POP + T_SPAN + T_EACH
const BACK_ANGLE = 95 * RAD
const VMAX = 2.75

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** 畫布是一個大畫面（W × H，比例 a）裏的一扇窗，窗的左上角在大畫面的 x、y */
interface View {
  W: number
  H: number
  x: number
  y: number
  a: number
}

export interface PopOptions {
  spot: string
  base: string
  date?: string
  reduced?: boolean
  /** 系統收走了 3D 畫面又不還（iPhone 放在後台久了會這樣）；opened = 當時書是打開的 */
  onLost?: (opened: boolean) => void
  /** 一開始就是打開好的樣子（接回被收走的那一本） */
  opened?: boolean
  /** 先造好、不動，等 open() 才開始（蓋章頁：按壓之前就準備好） */
  standby?: boolean
  /** 每做一步重活之前等一等（例如手指正在按壓，就等他放手） */
  rest?: () => Promise<unknown>
  /** 電車第一次停下 */
  onSettle?: () => void
  /** 嵌在印章冊那一頁裏：打開好的書要剛好放在畫布的這個位置（跟 still.webp 疊得一樣）；null = 佔滿整個畫面 */
  box?: () => Rect | null
  /** 背景透明，疊在頁上面 */
  clear?: boolean
  /** 嵌在頁裏時，按了一下書（不是電車） */
  onTap?: () => void
  /** 已經由用戶的手指解了鎖的聲音（蓋完章自動翻開時，iPhone 要預先在放手那一刻解鎖） */
  sound?: PopSound
  /** 還要不要（載入途中已經離開就不用再造） */
  alive?: () => boolean
}

/** 蓋好的那一頁：封面 = 那張紙，由它本來的位置彈開；mark = 落在書角的郵戳 */
export interface PopPage {
  cover?: HTMLCanvasElement
  rect?: { x: number; y: number; w: number; h: number }
  mark?: HTMLCanvasElement
}

type Assets = [Group, Path, Record<'cut' | 'tram' | 'bld' | 'page' | 'sky' | 'litTram' | 'litBld', Texture>]

export async function createPop(host: HTMLElement, opt: PopOptions): Promise<PopBook> {
  const left = () => {
    if (opt.alive && !opt.alive()) throw new Error('已經離開')
  }
  const [scene, path, tex] = await loadAssets(opt.spot, opt.base)
  left()
  await opt.rest?.()
  left()
  const book = new PopBook(host, opt, scene, path, tex)
  try {
    await book.prepare(left)
  } catch (e) {
    book.dispose()
    throw e
  }
  return book
}


async function loadAssets(spot: string, base: string): Promise<Assets> {
  const info = POP[spot]
  if (!info) throw new Error('沒有這個景點的立體書')
  const dir = `${base}pop/${spot}/`
  const tl = new TextureLoader()
  const tex = async (n: string, color = true) => {
    const t = await tl.loadAsync(`${dir}${n}.webp?v=${info.v}`)
    t.flipY = false
    t.colorSpace = color ? SRGBColorSpace : NoColorSpace
    return t
  }
  const [gltf, path, cut, tram, bld, page, sky, litTram, litBld] = await Promise.all([
    new GLTFLoader().loadAsync(`${dir}pop.glb?v=${info.v}`),
    fetch(`${dir}path.json?v=${info.v}`).then((r) => {
      if (!r.ok) throw new Error('path')
      return r.json() as Promise<Path>
    }),
    tex('cut'), tex('tram'), tex('bld'), tex('page'), tex('sky'), tex('lit-tram', false), tex('lit-bld', false),
    fontsReady(info.name + info.district + info.dest + info.signs.map((s) => s.text).join('') + '點亮香港電車站0123456789.'),
  ])
  return [gltf.scene, path, { cut, tram, bld, page, sky, litTram, litBld }]
}

export class PopBook {
  readonly sound: PopSound
  private renderer: WebGLRenderer
  private scene = new Scene()
  private cam = new PerspectiveCamera(30, 1, 1, 120)
  private sun: DirectionalLight
  private hemi: HemisphereLight
  private uLit = { value: 0 }
  private pops: Pop[] = []
  private back = new Group()
  private skyRoot = new Group()
  private spine!: Mesh
  private sheet!: Sheet
  private boards: Object3D[] = []
  private cover!: MeshLambertMaterial
  private coverFront!: Texture
  private coverBack!: Texture
  private tram!: Object3D
  private wheels: Object3D[] = []
  private hitBox!: Mesh
  private glows: { s: Sprite; k: number }[] = []
  private poolGlow: { m: MeshBasicMaterial; k: number }[] = []
  private ground!: Mesh
  private shade!: ShadowMaterial
  private contact!: Mesh
  private trash: { dispose(): void }[] = []

  private w = 1
  private h = 1
  private page: PopPage | null = null
  private mark!: Mesh
  private markTex!: Texture
  private marked = false
  private markT = -1 // 郵戳：-1 = 未落，之後是幾多秒
  private poseS = { az: 0, el: 89 * RAD, d: 30, t: new Vector3() } // 正上方：書的封面剛好疊在畫面上那張紙
  private T = -1 // -1 = 書還合着；≥ 0 = 打開了幾多秒
  private held = false // 掀起之前停着，等 peel() 才繼續
  private clock = 0 // 閒着時的擺動用
  private last = 0
  private raf = 0
  private frame = 0
  private slow = 0
  private dead = false
  private hidden = false
  private asleep = false
  private inline: Rect | null = null // 嵌在頁裏（書平時佔的那一塊）：只接按在書上的手指
  private view: View = { W: 1, H: 1, x: 0, y: 0, a: 1 }
  private gliding: { from: View; to: View; t: number; done?: () => void } | null = null // 在頁裏和整個畫面之間移
  private bookBox: Mesh[] = [] // 手指有沒有按在書上，用兩個隱形大盒量

  // 電車：走了多遠（支線 + 環線）、車速、要走到哪
  private d = 1.02
  private v = 0
  private goal = 0
  private stopAt = 0
  private nextClack = 0
  private nextBell = Infinity
  private runStart = 0
  private first = true

  // 鏡頭：兩個基本位置 + 用戶轉了多少、放大多少
  private poseA = { az: 0, el: 58 * RAD, d: 30, t: new Vector3() }
  private poseP = { az: -3 * RAD, el: 52 * RAD, d: 30, t: new Vector3() } // 紙翻過去、天空定住那一刻
  private poseC = { az: -34 * RAD, el: 31 * RAD, d: 30, t: new Vector3() } // 看電車由遠處出來
  private poseB = { az: 14 * RAD, el: 26 * RAD, d: 30, t: new Vector3() }
  private az = 0
  private el = 0
  private vaz = 0
  private vel = 0
  private k = 1
  private px = 0
  private py = 0
  private resetting = 0
  private from = { az: 0, el: 0, k: 1, px: 0, py: 0 }
  private touching = false
  private off: (() => void)[] = []

  constructor(
    private host: HTMLElement,
    private opt: PopOptions,
    root: Group,
    private path: Path,
    t: Record<'cut' | 'tram' | 'bld' | 'page' | 'sky' | 'litTram' | 'litBld', Texture>,
  ) {
    this.sound = opt.sound ?? new PopSound()
    const r = (this.renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }))
    r.setClearColor('#f3eddf', opt.clear ? 0 : 1)
    r.shadowMap.enabled = true
    r.shadowMap.type = PCFShadowMap
    r.shadowMap.autoUpdate = false
    r.domElement.className = 'pop-canvas'
    r.domElement.setAttribute('role', 'img')
    r.domElement.setAttribute('aria-label', `${POP[opt.spot].name}立體書`)
    host.appendChild(r.domElement)
    const max = Math.min(8, r.capabilities.getMaxAnisotropy())
    for (const x of Object.values(t)) x.anisotropy = max

    // 光：右前上方暖一點的太陽 + 帶紫藍的天光，影子就不會死黑
    this.hemi = new HemisphereLight('#f3ecff', '#e9d2c4', 1.42)
    const fill = new DirectionalLight('#dfe3ff', 0.85) // 背後一點補光，轉到書背也看得清
    fill.position.set(-7, 7, -12)
    this.sun = new DirectionalLight('#fff0d8', 2.35)
    this.sun.position.set(6.5, 13, 15.5)
    this.sun.target.position.set(0, 0.6, 4.6)
    this.sun.castShadow = true
    const s = this.sun.shadow
    s.mapSize.set(2048, 2048)
    s.camera.left = -8.6
    s.camera.right = 8.6
    s.camera.top = 9.6
    s.camera.bottom = -8.2
    s.camera.near = 2
    s.camera.far = 34
    s.bias = -0.0004
    s.normalBias = 0.022
    s.radius = 3.2
    this.scene.add(this.hemi, fill, this.sun, this.sun.target)

    this.build(root, t)
    this.buildMark()
    this.goal = this.d
    const half = Math.PI * path.r
    this.stopAt = path.spurLen - path.join + half / 2 + (path.cy2 - path.cy1) + 0.62
    this.listen()
    this.resize()
    this.pose(this.T)
    if (opt.opened) this.finish()
  }

  /** 直接跳到最後的樣子：全部立好、電車停在站、燈都亮了 */
  private finish() {
    this.T = T_END + 8
    this.d = this.goal = this.stopAt
    this.uLit.value = 1
    this.first = false
  }

  /** 電車第一次停下：郵戳落在書角 */
  private settle() {
    this.markT = 0
    this.opt.onSettle?.()
  }

  // ---------- 搭場景 ----------
  private canvasTex(c: HTMLCanvasElement) {
    const t = new CanvasTexture(c)
    t.flipY = false
    t.colorSpace = SRGBColorSpace
    t.anisotropy = 4
    this.trash.push(t)
    return t
  }

  private build(root: Group, t: Record<string, Texture>) {
    const info = POP[this.opt.spot]
    const L = (o: ConstructorParameters<typeof MeshLambertMaterial>[0]) => {
      const m = new MeshLambertMaterial(o)
      this.trash.push(m)
      return m
    }
    const lit = (map: Texture, litMap: Texture) => {
      const m = L({ map })
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uLit = this.uLit
        sh.uniforms.litMap = { value: litMap }
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uLit;\nuniform sampler2D litMap;')
          // 亮燈：只染黃有窗的地方，保留蠟筆筆觸；每個窗有自己的次序（綠色通道）
          .replace('#include <map_fragment>', `#include <map_fragment>
            vec3 lm = texture2D(litMap, vMapUv).rgb;
            float lampOn = lm.r * smoothstep(lm.g - 0.03, lm.g + 0.03, uLit * 1.12 - 0.04);
            vec3 warm = mix(vec3(1.0, 0.50, 0.07), vec3(1.0, 0.86, 0.36), dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 1.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, warm, lampOn * 0.9);`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += warm * lampOn * 0.42;')
      }
      return m
    }
    const edge = this.canvasTex(edgeCanvas())
    edge.wrapS = RepeatWrapping
    this.coverFront = this.canvasTex(coverCanvas(info.name, info.district))
    this.coverBack = this.canvasTex(flipped(this.coverFront.image as HTMLCanvasElement))
    this.cover = L({ map: this.coverFront })
    const text = (c: HTMLCanvasElement) => L({ map: this.canvasTex(c) })
    const mats: Record<string, Material> = {
      cut: L({ map: t.cut }),
      tram: lit(t.tram, t.litTram),
      bld: lit(t.bld, t.litBld),
      page: L({ map: t.page }),
      sky: L({ map: t.sky }),
      edge: L({ map: edge }),
      board: L({ color: '#2d3e5c' }),
      cover: this.cover,
      paper: this.backPrint(L({ map: t.cut })),
      navy: L({ color: '#26325a' }),
      wood: L({ color: '#a8743f' }),
      red: L({ color: '#c8402f' }),
      hub: text(hubCanvas()),
      dest: text(destCanvas(info.dest)),
      label: text(labelCanvas(info.name, this.opt.date ?? info.district)),
    }
    const stopT = L({ map: this.canvasTex(stopCanvas()), transparent: true, depthWrite: false })
    mats.stopt = stopT
    info.signs.forEach((s, i) => (mats[`sign${i}`] = text(signCanvas(s.text, s.bg, s.ink))))
    this.trash.push(...Object.values(t))

    const byName = new Map<string, Object3D>()
    for (const o of [...root.children]) byName.set(o.name, o)
    root.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh) return
      m.material = mats[(m.material as Material).name] ?? mats.paper
      m.castShadow = m.receiveShadow = true
      this.trash.push(m.geometry)
    })
    this.scene.add(root)

    // 封面 + 背景頁：繞書脊轉
    this.boards = ['back_pages', 'back_cover'].map((n) => byName.get(n)!)
    this.back.add(...this.boards)
    this.sheet = new Sheet(this.coverFront, this.canvasTex(skySheet(t.sky.image as CanvasImageSource)))
    this.trash.push(this.sheet)
    this.scene.add(this.sheet.group)
    this.skyRoot.rotation.x = Math.PI / 2
    this.back.add(this.skyRoot)
    this.scene.add(this.back)
    const spineGeo = new BoxGeometry(8.36, 1, 0.1)
    this.trash.push(spineGeo)
    this.spine = new Mesh(spineGeo, mats.board)
    this.spine.castShadow = this.spine.receiveShadow = true
    this.scene.add(this.spine)

    let i = 0
    for (const [name, o] of byName) {
      const u = o.userData as Record<string, number> & { pop?: string; on?: string }
      if (u.on) {
        // 招牌掛在樓上，跟樓一起立起
        const b = byName.get(u.on)!
        o.position.sub(b.position)
        b.add(o)
        continue
      }
      if (!u.pop) continue
      const kind = u.pop === 'fold' && name.startsWith('bld_') ? 'shear' : (u.pop as Pop['kind'])
      if (kind === 'sky') this.skyRoot.add(o)
      this.pops.push({ node: o, at: u.at, kind, dir: u.dir ?? 1, x: o.position.x, y: o.position.y, z: o.position.z, i: i++, done: false, extra: u })
      if (kind === 'shear') o.matrixAutoUpdate = false
    }

    this.tram = byName.get('tram')!
    this.tram.children.forEach((c) => c.name.startsWith('wheel') && this.wheels.push(c))
    // 手指按電車用的隱形大盒（比車大一圈，好按）
    const hitGeo = new BoxGeometry(1.7, 2.9, 3.1)
    const hitMat = new MeshBasicMaterial({ visible: false })
    this.trash.push(hitGeo, hitMat)
    this.hitBox = new Mesh(hitGeo, hitMat)
    this.hitBox.position.y = 1.3
    this.tram.add(this.hitBox)
    const around = (w: number, h: number, d: number, y: number, z: number, lean = 0) => {
      const g = new BoxGeometry(w, h, d)
      this.trash.push(g)
      const m = new Mesh(g, hitMat)
      m.position.set(0, y, z)
      m.rotation.x = lean
      this.scene.add(m)
      this.bookBox.push(m)
    }
    around(9, 4.1, 10.9, 1.5, 5.1) // 底頁和街上的樓
    around(9, 10.6, 0.9, 5.1, -0.45, Math.PI / 2 - BACK_ANGLE) // 天空

    // 光暈：街燈、車頭燈
    const glowT = this.canvasTex(glowCanvas('255,170,62'))
    const glow = (parent: Object3D, x: number, y: number, z: number, size: number, k: number) => {
      const m = new SpriteMaterial({ map: glowT, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })
      const s = new Sprite(m)
      s.position.set(x, y, z)
      s.scale.setScalar(size)
      parent.add(s)
      this.trash.push(m)
      this.glows.push({ s, k })
    }
    const poolGeo = new PlaneGeometry(1, 1)
    this.trash.push(poolGeo)
    for (const n of ['lamp0', 'lamp1']) {
      const o = byName.get(n)
      if (!o) continue
      glow(o, 0.14, 1.4, 0.06, 1.05, 0.5)
      const m = new MeshBasicMaterial({ map: glowT, blending: AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })
      const p = new Mesh(poolGeo, m)
      p.rotation.x = -Math.PI / 2
      p.position.set(o.position.x + 0.12, 0.02, o.position.z)
      p.scale.setScalar(2.4)
      this.scene.add(p)
      this.trash.push(m)
      this.poolGlow.push({ m, k: 0.32 })
    }
    glow(this.tram, 0, 0.53, 1.45, 0.8, 0.75)

    // 書放在桌上的影
    const gGeo = new PlaneGeometry(60, 60)
    const gMat = this.shade = new ShadowMaterial({ color: '#3a3550', opacity: 0.13 })
    // 影子離書越遠越淡，融進紙裏（不然天空的長影會在桌上切出硬邊）
    gMat.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vGround;\nvoid main() {\nvGround = position.xy;')
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec2 vGround;\nvoid main() {').replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= 1.0 - smoothstep(4.6, 9.0, length((vGround - vec2(0.0, -5.1)) * vec2(1.0, 0.82)));\n#include <tonemapping_fragment>')
    }
    this.ground = new Mesh(gGeo, gMat)
    this.ground.rotation.x = -Math.PI / 2
    this.ground.position.y = -0.445
    this.ground.receiveShadow = true
    const cGeo = new PlaneGeometry(1, 1)
    const cMat = new MeshBasicMaterial({ map: this.canvasTex(glowCanvas('74,62,60')), transparent: true, opacity: 0.42, depthWrite: false })
    this.contact = new Mesh(cGeo, cMat)
    this.contact.rotation.x = -Math.PI / 2
    this.contact.position.set(0.1, -0.44, 5.2)
    this.contact.scale.set(14.5, 17.5, 1)
    this.trash.push(gGeo, gMat, cGeo, cMat)
    this.scene.add(this.contact, this.ground)
  }

  /** 紙片背面印着同一幅畫（像透過來那樣），立起途中就不會見到白紙；只有切口是白的（切口沒有貼圖位置，全部是 0,0） */
  private backPrint(m: MeshLambertMaterial) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `
        vec4 ink = texture2D(map, vMapUv);
        diffuseColor.rgb = mix(vec3(0.965, 0.939, 0.871), ink.rgb, step(0.0005, vMapUv.x + vMapUv.y));`)
    }
    return m
  }

  async prepare(left: () => void) {
    const rest = async () => {
      await this.opt.rest?.()
      left()
    }
    for (const p of this.pops) p.node.visible = true
    this.tram.visible = true
    this.sheet.group.visible = this.back.visible = this.spine.visible = true
    if (this.opt.rest) await this.renderer.compileAsync(this.scene, this.cam)
    else this.renderer.compile(this.scene, this.cam)
    const maps = new Set<Texture>([this.coverBack])
    this.scene.traverse((o) => {
      const m = (o as Mesh).material as MeshLambertMaterial | undefined
      if (m?.map) maps.add(m.map)
    })
    for (const m of maps) {
      await rest()
      this.renderer.initTexture(m)
    }
    await rest()
    this.draw(true) // 全部東西（連郵戳和影子）先畫一次，之後翻開不會停
    this.mark.visible = false
    await rest()
    this.pose(this.T)
    this.draw(true)
    if (!this.opt.standby) this.wake()
  }
  private wake() {
    if (this.raf || this.dead) return
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.tick)
  }

  /** 郵戳先造好、藏着（到時才造的話，顯示卡要現場編譯，會停近一秒） */
  private buildMark() {
    const c = document.createElement('canvas')
    c.width = MARK_W
    c.height = MARK_H
    this.markTex = this.canvasTex(c)
    this.markTex.flipY = true // 其他貼圖跟模型的方向，這一片是普通的平面
    const g = new PlaneGeometry(2.05, (2.05 * MARK_H) / MARK_W)
    const m = new MeshLambertMaterial({ map: this.markTex, transparent: true, alphaTest: 0.4 })
    this.trash.push(g, m)
    this.mark = new Mesh(g, m)
    this.mark.castShadow = true
    this.mark.rotation.set(-Math.PI / 2, 0, -0.16)
    this.mark.position.set(2.72, 0.3, 9.35)
    this.scene.add(this.mark)
  }

  /** 蓋好了：封面換成那張紙，鏡頭對準它在畫面上的位置；郵戳等電車停下才落 */
  setPage(p: PopPage) {
    this.page = p
    if (p.cover) {
      this.coverFront.image = p.cover
      this.coverBack.image = flipped(p.cover)
      for (const t of [this.coverFront, this.coverBack]) {
        t.needsUpdate = true
        this.renderer.initTexture(t)
      }
    }
    if (p.mark) {
      this.markTex.image = p.mark
      this.markTex.needsUpdate = true
      this.renderer.initTexture(this.markTex)
      this.marked = true
      if (!this.first) this.markT = T_MARK
    }
    this.resize()
    this.pose(this.T)
    this.draw(true)
  }

  /** 書在畫面上佔哪裏（像素）：印章冊由那張圖無縫接到這本 */
  bounds(): Rect {
    const s = this.span()
    return { x: s.x * this.w, y: s.y * this.h, w: s.w * this.w, h: s.h * this.h }
  }
  /** 同上，佔畫面的比例（0–1） */
  private span(): Rect {
    const p = new Vector3()
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9
    for (const x of [-4.18, 4.18])
      for (const [y, z] of [[-0.44, 0], [-0.44, 10.2], [10.2 * Math.sin(BACK_ANGLE), 10.2 * Math.cos(BACK_ANGLE)]]) {
        p.set(x, y, z).project(this.cam)
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y)
      }
    return { x: (x0 + 1) / 2, y: (1 - y1) / 2, w: (x1 - x0) / 2, h: (y1 - y0) / 2 }
  }

  // ---------- 狀態 ----------
  get opened() {
    return this.T >= 0
  }
  get running() {
    return this.v > 0.001 || this.goal - this.d > 0.01
  }

  /** 翻開（只有合着時有用；由用戶按一下叫，才准出聲） */
  open() {
    if (this.T >= 0) return
    this.wake()
    this.sound.unlock()
    if (this.opt.reduced) {
      this.T = 0
      this.finish()
      this.settle()
      this.sound.bell(0.8)
      return
    }
    this.lift()
  }

  /** 封面開始掀起 */
  private lift() {
    this.T = 0
    if (this.page?.rect) {
      this.held = true
      return
    }
    this.sound.puff(520, 0.75, 0.5, 0, 2.4)
    this.sound.puff(1600, 0.4, 0.2, 0.7, 0.5)
  }

  /** 下面那一頁收拾好了，可以掀（慢的手機就多停一點點，不會掀到一半才頓） */
  peel() {
    this.held = false
  }

  /** 按電車：停着 = 再開一圈，行駛中 = 只響鈴。quiet = 不是用戶按的（翻到這一頁時自己開一圈），不出聲 */
  ring(quiet = false) {
    if (!quiet) {
      this.sound.unlock()
      this.sound.bell(1)
    }
    if (this.T < T_END + this.late || this.running) return
    this.runStart = this.d
    this.goal = this.d + this.loopLen
  }

  /** 由蓋章那一頁掀開：多了停一停、翻過去，之後的事順延 */
  private get late() {
    return this.page?.rect ? T_LATE : 0
  }

  private get loopLen() {
    return 2 * Math.PI * this.path.r + 2 * (this.path.cy2 - this.path.cy1)
  }

  /** 走了 d 單位時的位置（x、z、比例） */
  private at(d: number): [number, number, number] {
    const p = this.path
    if (d < p.spurLen) {
      const f = clamp(d / p.spurLen) * (p.spur.length - 1)
      const i = Math.min(p.spur.length - 2, Math.floor(f))
      const a = p.spur[i]
      const b = p.spur[i + 1]
      return [mix(a[0], b[0], f - i) - 4, mix(a[1], b[1], f - i), mix(a[3], b[3], f - i)]
    }
    let s = (d - p.spurLen + p.join) % this.loopLen
    const q = Math.PI * p.r
    const st = p.cy2 - p.cy1
    if (s < q / 2) return [p.cx + p.r * Math.sin(s / p.r) - 4, p.cy1 - p.r * Math.cos(s / p.r), 1]
    s -= q / 2
    if (s < st) return [p.cx + p.r - 4, p.cy1 + s, 1]
    s -= st
    if (s < q) return [p.cx + p.r * Math.cos(s / p.r) - 4, p.cy2 + p.r * Math.sin(s / p.r), 1]
    s -= q
    if (s < st) return [p.cx - p.r - 4, p.cy2 - s, 1]
    s -= st
    return [p.cx - p.r * Math.cos(s / p.r) - 4, p.cy1 - p.r * Math.sin(s / p.r), 1]
  }

  // ---------- 每一格 ----------
  private tick = (now: number) => {
    if (this.dead) return
    this.raf = requestAnimationFrame(this.tick)
    if (this.hidden || this.asleep) return
    const raw = (now - this.last) / 1000
    const busy = this.touching || !!this.gliding || this.resetting > 0 || (this.T >= 0 && (this.T < T_END + this.late + 0.2 || this.running || (this.markT >= 0 && this.markT < T_MARK))) || Math.abs(this.vaz) + Math.abs(this.vel) > 0.002
    // 閒着時一秒 30 格就夠，省電
    if (!busy && raw < 0.031) return
    this.last = now
    const dt = clamp(raw, 0, 0.05) // 切走再回來：接着做，不會一下跳到尾。剛開始那一格的時間可以比 last 早（負數），不擋住就永遠合着
    this.step(dt)
    this.draw(busy || this.frame % 2 === 0)
    // 跟不上就降低清晰度，寧願順
    if (busy && raw < 0.2) {
      this.slow = mix(this.slow, raw, 0.06)
      if (this.slow > 0.038 && this.renderer.getPixelRatio() > 1.2) { // 33 毫秒 = iPhone 省電模式本身限一秒 30 格，不算慢
        this.renderer.setPixelRatio(Math.max(1.2, this.renderer.getPixelRatio() * 0.8))
        this.slow = 0
      }
    }
  }

  /** 每片紙幾時開始立：由蓋章那一頁掀開時，天空定住了才由遠到近一片片起 */
  private starts(at: number) {
    return this.page?.rect ? T_LAND - 0.16 + at * 1.05 : T_POP + at * T_SPAN
  }

  private step(dt: number) {
    this.clock += dt
    this.frame++
    if (this.T >= 0) {
      const before = this.T
      this.T += dt
      if (this.held) this.T = Math.min(this.T, T_HOLD)
      if (this.page?.rect && before <= T_HOLD && this.T > T_HOLD) {
        this.sound.puff(900, 0.55, 0.16, 0.05, 1.5) // 紙邊離開
        this.sound.puff(480, 0.6, 0.5, 0.66, 2.3) // 翻過去
        this.sound.puff(300, 0.14, 0.45, T_LAND - T_HOLD - 0.03, 0.7) // 定住
      }
      for (const p of this.pops) {
        const t0 = this.starts(p.at)
        if (before < t0 && this.T >= t0 && this.T < t0 + 1) this.sound.puff(p.kind === 'sky' ? 2600 : 900 + (p.i % 5) * 230, 0.15, 0.2, 0, 1.7)
      }
      const tram = T_TRAM + this.late
      if (this.first && before < tram && this.T >= tram) {
        this.runStart = this.d
        this.goal = this.stopAt + this.loopLen
        this.sound.bell(0.75)
        this.nextBell = this.path.spurLen + 1.2
      }
      this.drive(dt)
    }
    if (this.markT >= 0 && this.markT < T_MARK) {
      this.markT += dt
      if (this.markT >= T_MARK && this.marked) {
        this.sound.puff(320, 0.12, 0.5, 0, 1.2)
        this.sound.clack(0.7)
      }
    }
    this.moveCamera(dt)
    this.slide(dt)
    this.pose(this.T)
  }

  private drive(dt: number) {
    const left = this.goal - this.d
    const s = this.at(this.d)[2]
    if (left > 0.002) {
      const want = Math.min(VMAX, Math.sqrt(2 * 1.5 * left) + 0.03)
      this.v = want > this.v ? Math.min(want, this.v + 1.9 * dt) : want
      this.d = Math.min(this.goal, this.d + this.v * s * dt)
      if (this.goal - this.d <= 0.002) this.v = 0
      if (this.d >= this.nextBell) {
        this.sound.bell(1)
        this.nextBell = Infinity
      }
      if (this.d >= this.nextClack) {
        this.nextClack = this.d + 1.9
        this.sound.clack(clamp(this.v / VMAX) * this.near())
      }
      if (this.first) this.uLit.value = clamp((this.d - this.runStart) / (this.goal - this.runStart) / 0.85 - 0.14)
    } else {
      this.v = 0
      if (this.first && this.goal > this.path.spurLen) {
        this.first = false
        this.uLit.value = 1
        this.settle()
      }
    }
    this.sound.rolling(clamp(this.v / VMAX) * this.near())
  }

  /** 電車離觀眾多近（0.25–1），聲音大小用 */
  private near() {
    const [, z, s] = this.at(this.d)
    return clamp(0.2 + (z / 8.3) * 0.8, 0.2, 1) * s
  }

  /** 那張紙掀到哪：下邊慢慢翹起 → 捲着翻過去 → 立直，跟背板重疊 */
  private curl(T: number): Curl {
    const u = clamp((T - T_HOLD) / (T_LAND - T_HOLD))
    const lift = swing(clamp(u / 0.55)) ** 0.75
    const flip = swing(clamp((u - 0.36) / 0.64)) ** 1.25
    return {
      s0: 10.2 * (1 - 0.36 * lift) * (1 - flip),
      r: mix(mix(1.5, 2.6, flip), 0.03, smooth(clamp((u - 0.66) / 0.34))),
      phi: mix(2.6, BACK_ANGLE, smooth(clamp((u - 0.5) / 0.5))),
      skew: 0.9 * Math.sin(Math.PI * clamp(u / 0.85)),
      lag: -0.4 * Math.sin(Math.PI * clamp((u - 0.45) / 0.55)) ** 2,
    }
  }

  /** 按時間擺好每一件東西 */
  private pose(T: number) {
    // 封面
    const c = clamp(T / T_COVER)
    const peel = !!this.page?.rect
    const flying = peel && T < T_LAND
    const e0 = clamp((T - T_LAND) / 0.55)
    const ang = T < 0 ? 0 : peel ? BACK_ANGLE + (Math.sin(e0 * Math.PI * 2) * 0.022 * (1 - e0)) : BACK_ANGLE * inOut(c) + Math.sin(clamp((T - T_COVER) / 0.7) * Math.PI * 2) * 0.018 * (1 - clamp((T - T_COVER) / 0.7))
    this.back.rotation.x = -ang
    const up = ang > 0.12
    this.skyRoot.visible = up
    this.back.visible = this.spine.visible = !flying
    this.sheet.group.visible = flying
    this.shade.opacity = peel ? mix(0.05, 0.13, smooth(clamp((T - T_HOLD) / 1.4))) : 0.13 // 剛換成 3D 時只是一張紙，影子很淡
    if (flying) {
      this.sheet.bend(this.curl(T))
      this.sheet.glow(1 - smooth(clamp((T - T_LAND + 0.4) / 0.4)))
    }
    // 一換成硬背板，厚度由紙那麼薄長出來（天空那一面不動）
    const thick = peel ? Math.max(0.02, outCubic(clamp((T - T_LAND) / 0.3))) : 1
    for (const b of this.boards) b.scale.y = thick
    if (ang > 100 * 0.0162 && this.cover.map !== this.coverBack) this.cover.map = this.coverBack // 轉到看不見的一刻，換成由後面看是正的那張
    // 書脊：連着兩邊書殼
    const y0 = -0.39
    const y1 = 0.31 * Math.cos(ang)
    const z1 = -0.31 * Math.sin(ang)
    const len = Math.hypot(y1 - y0, z1)
    this.spine.position.set(0, (y0 + y1) / 2, z1 / 2 - 0.05)
    this.spine.scale.y = len + 0.08
    this.spine.scale.z = thick
    this.spine.rotation.x = Math.atan2(z1, y1 - y0)

    const w = this.clock
    for (const p of this.pops) {
      const t = clamp((T - this.starts(p.at)) / T_EACH)
      const n = p.node
      const live = t >= 1 ? 1 : 0
      if (p.kind === 'sky') {
        n.visible = t > 0
        if (n.name === 'sun') {
          const e = outCubic(clamp((T - this.starts(p.at)) / 2.2))
          n.visible = e > 0
          n.position.set(p.x, mix(1.7, p.y, e), p.z)
          n.rotation.z = (1 - e) * 1.6 - w * 0.05
        } else {
          const e = t <= 0 ? 0.001 : outBack(t, 1.6)
          n.scale.setScalar(Math.max(0.001, e))
          const dr = p.extra.drift ?? 0
          const g = p.extra.gull ?? 0
          n.position.set(p.x + dr * Math.sin(w * 0.22 + p.i) * 0.16 + (g ? Math.sin(w * 0.5 + g * 2) * 0.22 : 0), p.y + (g ? Math.sin(w * 1.1 + g) * 0.12 : Math.sin(w * 0.4 + p.i) * 0.03), p.z)
          n.rotation.z = g ? Math.sin(w * 0.9 + g * 1.7) * 0.09 : 0
        }
        continue
      }
      if (p.kind === 'rise') {
        n.visible = t > 0
        n.scale.y = Math.max(0.001, outBack(t, 0.9))
        continue
      }
      const a = Math.PI / 2 * (t <= 0 ? 0 : outBack(t)) // 0 = 平躺，90° = 立好
      n.visible = peel ? t > 0 : up // 掀開時一片片來，未輪到就不露面
      const g = peel ? 0.02 + 0.98 * smooth(clamp(t / 0.45)) : 1 // 由摺線長出來，不會一下子整片出現
      const lift = (1 - t) * (0.03 + p.i * 0.011)
      if (p.kind === 'shear') {
        // 摺紙盒：底不動，直邊一齊由平躺斜着立起（四邊形），跟真的立體書一樣
        const sy = Math.max(0.0015, Math.sin(a) * g)
        const cz = p.dir * Math.cos(a) * g
        n.matrix.set(1, 0, 0, p.x, 0, sy, 0, p.y + lift, 0, cz, 1, p.z, 0, 0, 0, 1)
        n.matrixWorldNeedsUpdate = true
        continue
      }
      n.rotation.x = p.dir * (Math.PI / 2 - a) * (p.extra.amt ?? 1)
      n.scale.y = g
      n.position.set(p.x, p.y + lift, p.z)
      // 立好之後輕輕動
      if (live) {
        const e = clamp(T - this.starts(p.at) - T_EACH)
        const sw = p.extra.sway ?? 0
        const f = p.extra.float ?? 0
        if (sw) {
          n.position.x = p.x + sw * Math.sin(w * 0.75 + p.i) * 0.09 * e
          n.position.y = p.y + Math.sin(w * 1.05 + p.i * 2) * 0.03 * e - 0.012 * e
        } else if (f) {
          n.position.x = p.x + (f === 2 ? Math.sin(w * 0.16) * 0.42 : 0) * e
          n.position.y = p.y + (Math.sin(w * 1.2 + f * 1.9) * 0.035 - 0.02) * e
          n.rotation.z = Math.sin(w * 0.95 + f) * 0.026 * e
        } else if (n.name === 'cat') n.rotation.z = Math.sin(w * 0.8) * 0.02 * e
      }
    }

    // 電車：車身跟着前後兩個轉向架的位置
    const [x, z, s] = this.at(this.d)
    const [ax, az] = this.at(this.d + 0.55 * s)
    const [bx, bz] = this.at(Math.max(0, this.d - 0.55 * s))
    this.tram.visible = T > T_TRAM + this.late - 0.4 || (T >= 0 && !this.first)
    const v = this.v / VMAX
    this.tram.position.set(mix(x, (ax + bx) / 2, 0.6), 0.026 * s + Math.abs(Math.sin(this.d * 3.3)) * 0.014 * v, mix(z, (az + bz) / 2, 0.6))
    this.tram.rotation.set(Math.sin(this.d * 2.1) * 0.006 * v, Math.atan2(ax - bx, az - bz), Math.sin(this.d * 1.7) * 0.012 * v, 'YXZ')
    this.tram.scale.setScalar(s)
    for (const q of this.wheels) q.rotation.x = this.d / 0.175

    // 郵戳
    if (this.marked) {
      const t = clamp(this.markT / T_MARK)
      this.mark.visible = this.markT >= 0
      this.mark.position.set(2.72, mix(2.6, 0.3, t * t), 9.35)
      this.mark.scale.setScalar(mix(1.35, 1, t))
    }

    // 燈
    const lit = this.uLit.value
    for (const [i, g] of this.glows.entries()) (g.s.material as SpriteMaterial).opacity = g.k * (i === 2 ? (this.running ? 1 : 0.55) * (this.tram.visible ? 1 : 0) : clamp(lit * 2 - i * 0.5)) * (0.94 + Math.sin(w * 7 + i) * 0.03)
    for (const [i, g] of this.poolGlow.entries()) g.m.opacity = g.k * clamp(lit * 2 - i * 0.5)
    this.sun.intensity = 2.35 - lit * 0.3
    this.hemi.intensity = 1.42 - lit * 0.1
  }

  draw(shadow: boolean) {
    if (shadow) this.renderer.shadowMap.needsUpdate = true
    this.renderer.render(this.scene, this.cam)
  }

  // ---------- 鏡頭 ----------
  private place(az: number, el: number, d: number, t: Vector3) {
    this.cam.position.set(t.x + Math.sin(az) * Math.cos(el) * d, t.y + Math.sin(el) * d, t.z + Math.cos(az) * Math.cos(el) * d)
    this.cam.lookAt(t)
  }

  /** 求一個距離和中心，令這些點剛好全部在畫面內 */
  private fit(p: { az: number; el: number; d: number; t: Vector3 }, pts: Vector3[], mx: number, top: number, bottom: number) {
    const v = new Vector3()
    const r = new Vector3()
    const u = new Vector3()
    p.t.set(0, 1.5, 5)
    p.d = 30
    for (let n = 0; n < 14; n++) {
      this.place(p.az, p.el, p.d, p.t)
      this.cam.updateMatrixWorld()
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9
      for (const q of pts) {
        v.copy(q).project(this.cam)
        x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y)
      }
      const hh = p.d * Math.tan((this.cam.fov / 2) * RAD)
      this.cam.matrixWorld.extractBasis(r, u, v)
      p.t.addScaledVector(r, ((x0 + x1) / 2) * hh * this.cam.aspect).addScaledVector(u, ((y0 + y1) / 2 - (top - bottom) / -2) * hh)
      p.d *= Math.max((x1 - x0) / (2 * mx), (y1 - y0) / (2 - top - bottom)) ** 0.85
    }
  }

  resize = () => {
    const box = this.opt.box?.() ?? null
    this.inline = box
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2.5))
    this.renderer.setSize(this.host.clientWidth || 1, this.host.clientHeight || 1)
    this.slow = 0
    this.layout(this.host.clientWidth || 1, this.host.clientHeight || 1, box)
  }

  private layout(w: number, h: number, box: Rect | null) {
    this.w = w
    this.h = h
    const a = box ? 390 / 844 : w / h // 嵌在頁裏：照 still.webp 拍的那個畫面（390 × 844），只是只露出一扇窗
    this.lens(a)
    const r = this.page?.rect
    if (r) {
      const u = 8.36 / r.w // 畫面上一個像素 = 場景幾多單位
      this.poseS.d = (h * u) / (2 * Math.tan((this.cam.fov / 2) * RAD))
      this.poseS.t.set(-(r.x + r.w / 2 - w / 2) * u, 0.05, 5.1 - (r.y + r.h / 2 - h / 2) * u)
    }
    this.view = { W: w, H: h, x: 0, y: 0, a }
    if (box) {
      const p = this.poseB
      this.place(p.az, p.el, p.d, p.t)
      this.cam.updateMatrixWorld()
      const s = this.span()
      const W = box.w / s.w
      const H = W / a
      this.view = { W, H, x: s.x * W - box.x, y: (s.y + s.h) * H - box.y - box.h, a }
    }
    this.applyCamera()
  }

  /** 鏡頭：按畫面的比例定廣角，再算好每個基本位置 */
  private lens(a: number) {
    this.cam.clearViewOffset()
    this.cam.aspect = a
    // 直向：橫向視角固定約 24°，看起來像拿在手上的模型，不會太廣角
    this.cam.fov = clamp((2 * Math.atan(Math.tan(12 * RAD) / this.cam.aspect)) / RAD, 24, 50)
    this.cam.updateProjectionMatrix()
    const base = [-4.18, 4.18].flatMap((x) => [0, 10.2].map((z) => new Vector3(x, -0.44, z)))
    const back = [-4.18, 4.18].map((x) => new Vector3(x, 10.2 * Math.sin(BACK_ANGLE), 10.2 * Math.cos(BACK_ANGLE)))
    this.fit(this.poseA, base, 0.74, 0.2, 0.2)
    this.fit(this.poseP, [...base, ...back], 0.93, 0.1, 0.12)
    this.fit(this.poseC, [...base, ...back], 0.95, 0.12, 0.12)
    this.fit(this.poseB, [...base, ...back], 0.95, 0.12, 0.12)
  }

  applyCamera() {
    // 合着 → 翻開時繞到左邊（看得到遠處的街口）→ 電車出來就跟着它轉到海旁那邊
    const still = this.opt.reduced
    const peel = !!this.page?.rect
    const T = this.T - this.late
    const e1 = this.T < 0 ? 0 : still ? 1 : peel ? inOut(clamp((this.T - T_LAND + 0.1) / 1.9)) : inOut(clamp((T - 0.1) / 2.7))
    const e2 = this.T < 0 ? 0 : still ? 1 : swing(clamp((T - T_SWING) / 4))
    const [b, c] = [this.poseC, this.poseB]
    let a: typeof b = this.poseA
    if (peel && !(still && this.T >= 0)) {
      const s = this.poseS
      const p = this.poseP
      const e = swing(clamp((this.T - T_HOLD - 0.25) / 1.3)) // 紙翹起了才開始放低
      a = { az: mix(s.az, p.az, e), el: mix(s.el, p.el, e), d: mix(s.d, p.d, e), t: s.t.clone().lerp(p.t, e) }
    }
    const m = (x: number, y: number, z: number) => mix(mix(x, y, e1), z, e2)
    const el = clamp(m(a.el, b.el, c.el) + this.el, 1.5 * RAD, 89 * RAD)
    // 電車在遠處出現時湊近那個街口，它開過來再退開
    const near = this.T < 0 || still ? 0 : swing(clamp((T - 2.2) / 2.1)) * (1 - swing(clamp((T - 5.1) / 2.9)))
    this.place(m(a.az, b.az, c.az) + this.az, el, m(a.d, b.d, c.d) * mix(1, 0.56, near), a.t.clone().lerp(b.t, e1).lerp(c.t, e2).lerp(STREET, near))
    // 放大、移動：像放大一張相那樣，手指按着的地方不會走開
    const { W, H, x, y } = this.view
    if (this.k !== 1 || this.px || this.py || W !== this.w || H !== this.h) {
      const w = this.w / this.k
      const h = this.h / this.k
      this.cam.setViewOffset(W, H, x + (this.w - w) / 2 - this.px / this.k, y + (this.h - h) / 2 - this.py / this.k, w, h)
    } else this.cam.clearViewOffset()
    this.cam.updateMatrixWorld()
  }

  private moveCamera(dt: number) {
    if (this.resetting > 0) {
      this.resetting = Math.max(0, this.resetting - dt / 0.55)
      const e = inOut(1 - this.resetting)
      const f = this.from
      this.az = mix(f.az, 0, e)
      this.el = mix(f.el, 0, e)
      this.k = Math.exp(mix(Math.log(f.k), 0, e))
      this.px = mix(f.px, 0, e)
      this.py = mix(f.py, 0, e)
      if (!this.resetting) this.k = 1
    } else if (!this.touching) {
      this.az += this.vaz * dt
      this.tilt(this.vel * dt)
      const f = Math.exp(-dt * 3.6)
      this.vaz *= f
      this.vel *= f
    }
    this.applyCamera()
  }

  /** 上下轉：不可以轉到地底；記住的是真的轉到的角度，反方向一拖就即刻跟手 */
  private tilt(d: number) {
    const base = this.T < 0 ? this.poseA.el : this.poseB.el
    this.el = clamp(base + this.el + d, 1.5 * RAD, 89 * RAD) - base
  }

  /** 回到原來的角度 */
  reset() {
    this.az = ((((this.az + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI // 走近的一邊
    this.from = { az: this.az, el: this.el, k: this.k, px: this.px, py: this.py }
    this.vaz = this.vel = 0
    this.resetting = 1
  }

  // ---------- 頁裏 ⇄ 整個畫面：同一本書，角度留着，由鏡頭移過去（不是縮放畫面，所以邊上不會切掉、不會糊） ----------
  /** 現在看到的（連放大、移開），換成沒有放大的一扇窗，再還原放大 */
  private take(): View {
    const { W, H, x, y, a } = this.view
    const k = this.k
    const v = { W: W * k, H: H * k, x: x * k + ((k - 1) * this.w) / 2 - this.px, y: y * k + ((k - 1) * this.h) / 2 - this.py, a }
    this.k = 1
    this.px = this.py = 0
    return v
  }
  private glide(from: View, to: View, done?: () => void) {
    this.gliding = { from, to, t: this.opt.reduced ? 1 : 0, done }
    this.slide(0)
    this.draw(true)
  }
  private slide(dt: number) {
    const g = this.gliding
    if (!g) return
    g.t = Math.min(1, g.t + dt / 0.5)
    const e = 1 - (1 - smooth(g.t)) ** 1.6
    const { from: p, to: q } = g
    if (Math.abs(p.a - q.a) > 1e-4) this.lens(mix(p.a, q.a, e))
    this.view = { W: mix(p.W, q.W, e), H: mix(p.H, q.H, e), x: mix(p.x, q.x, e), y: mix(p.y, q.y, e), a: mix(p.a, q.a, e) }
    this.applyCamera()
    if (g.t < 1) return
    this.gliding = null
    g.done?.()
  }
  /** 已經搬到整個畫面：由頁裏（左上角在畫面的 r）移過來 */
  rise(r: { x: number; y: number }) {
    const from = this.take()
    from.x -= r.x
    from.y -= r.y
    this.asleep = false
    this.resize()
    this.glide(from, this.view)
  }
  /** 縮回頁裏的 box（那一頁的畫布在畫面的 r）；done = 移到了，可以搬回去 */
  sink(r: Rect, box: Rect, done: () => void) {
    const from = this.take()
    const { w, h } = this
    this.layout(r.w, r.h, box)
    const to = { ...this.view, x: this.view.x - r.x, y: this.view.y - r.y }
    this.layout(w, h, null)
    this.glide(from, to, done)
  }

  /** 看不見（捲走了、翻到相片那面）就停，省電 */
  sleep(on: boolean) {
    if (this.asleep === on) return
    this.asleep = on
    this.last = performance.now()
    this.sound.pause(on)
  }

  /** 書還未造好就已經按着的手指：造好就接着跟手 */
  adopt: (pts: { id: number; x: number; y: number; moved: boolean }[]) => void = () => {}

  /** 第一次翻開的動畫還未演完（電車未停） */
  private get showing() {
    return this.first && this.T >= 0
  }

  // ---------- 手勢（像 iPhone 看 3D 物件：拖 = 轉，兩指 = 放大和移動，連按兩下 = 還原） ----------
  // 動畫途中隨時可以碰：書跟着手指輕輕讓一讓，放手彈回，不打亂動畫（像 iPhone 捲到盡頭）；
  // 電車一停就可以真的把玩，手指一直沒放開的話直接接手（2026-12-28 Chris：隨時都能觸碰屏幕，只是動畫結束了才能玩）
  private listen() {
    type P = { x: number; y: number }
    const pts = new Map<number, P>()
    let down: { x: number; y: number; t: number; moved: boolean } | null = null
    let lastTap = 0
    let vt = 0
    let tap = 0
    let touched = -1e9 // 手指最後一次碰的時間
    const mine = new Set<number>() // 這本書接了的手指：不再交給印章冊（左右掃 = 翻頁）
    this.off.push(() => clearTimeout(tap))
    const soft = (v: number, max: number) => (max * v) / (max + Math.abs(v)) // 越拖越重，最多去到 max
    let give = { x: 0, y: 0, s: 1, az: 0, el: 0 } // 動畫途中：手指拖了多少、由哪個角度開始

    // at = 手指真正落下、離開的時間（事件自己的），不是輪到我們處理的時間：手機忙一忙，按兩下也不會認錯
    const start = (id: number, x: number, y: number, at = performance.now()) => {
      pts.set(id, { x, y })
      if (pts.size === 1) down = { x, y, t: at, moved: false }
      else if (down) down.moved = true // 兩隻手指：不算按
      this.touching = true
      this.resetting = 0
      this.vaz = this.vel = 0
      if (pts.size === 1) give = { x: 0, y: 0, s: 1, az: clamp(this.az, -0.1, 0.1), el: clamp(this.el, -0.05, 0.05) }
    }
    this.adopt = (list) => {
      for (const t of list) {
        start(t.id, t.x, t.y)
        mine.add(t.id)
        if (down && t.moved) down.moved = true
      }
    }
    const move = (id: number, x: number, y: number) => {
      const p = pts.get(id)
      if (!p) return
      const dx = x - p.x
      const dy = y - p.y
      if (down && !down.moved && Math.hypot(x - down.x, y - down.y) > 7) down.moved = true
      if (pts.size === 1) {
        p.x = x
        p.y = y
        if (!down?.moved) return
        const g = 2.3 / (Math.min(this.w, 620) * Math.max(1, this.k))
        if (this.showing) {
          give.x += dx
          give.y += dy
          this.az = give.az - soft(give.x * g, 0.32)
          this.el = give.el + soft(give.y * g, 0.16)
          return
        }
        this.az -= dx * g
        this.tilt(dy * g)
        const now = performance.now()
        const dt = clamp((now - vt) / 1000, 0.008, 0.05)
        vt = now
        this.vaz = mix(this.vaz, (-dx * g) / dt, 0.4)
        this.vel = mix(this.vel, (dy * g) / dt, 0.4)
        return
      }
      const [a, b] = [...pts.values()]
      const d0 = Math.hypot(a.x - b.x, a.y - b.y)
      const m0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      p.x = x
      p.y = y
      if (p !== a && p !== b) return
      const d1 = Math.hypot(a.x - b.x, a.y - b.y)
      const m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
      if (this.showing) {
        if (d0 > 4) give.s *= d1 / d0
        this.k = Math.exp(soft(Math.log(give.s), 0.13))
        return
      }
      this.zoomAt(d0 > 4 ? d1 / d0 : 1, m0, m1)
    }
    const end = (id: number, cancelled = false, at = performance.now()) => {
      if (!pts.delete(id)) return
      if (pts.size) {
        this.vaz = this.vel = 0
        return
      }
      this.touching = false
      if (this.showing && down?.moved) return this.reset() // 彈回
      const now = performance.now()
      if (now - vt > 60) this.vaz = this.vel = 0 // 停了才放手：不甩
      if (!down || down.moved || cancelled || at - down.t > 450) return
      const p = down
      down = null
      this.vaz = this.vel = 0
      if (this.T < 0) return this.open()
      if (this.hitTram(p.x, p.y)) {
        lastTap = 0
        return this.ring()
      }
      if (at - lastTap < 320) {
        lastTap = 0
        clearTimeout(tap)
        this.reset()
        return
      }
      lastTap = at
      if (!this.inline || !this.opt.onTap) return
      // 頁裏按一下書 = 放大到整個畫面。轉過、放大過就等一等，可能是連按兩下（還原）
      this.sound.unlock()
      const same = this.k === 1 && !this.px && !this.py && Math.abs(this.az) + Math.abs(this.el) < 0.03
      tap = window.setTimeout(() => this.opt.onTap?.(), same ? 0 : 330)
    }

    const el = this.host
    const on = <K extends keyof HTMLElementEventMap>(t: HTMLElement | Window | Document, k: K | string, f: (e: never) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f as EventListener, o)
      this.off.push(() => t.removeEventListener(k, f as EventListener, o))
    }
    // 手機：開始只看書上的手指，之後的移動、放手掛在 window（手指滑出去也收到）。
    // 一定要 capture：PopOver 會停住觸摸事件（不讓印章冊跟着翻頁），不搶先收就只有「按下」，轉不動、放不大
    on(el, 'touchstart', (e: TouchEvent) => {
      touched = e.timeStamp
      if ((e.target as HTMLElement).closest?.('button, a')) return
      if (this.inline) {
        // 按在書旁邊的紙上：不接，照舊翻頁、捲動
        if (!pts.size && ![...e.changedTouches].some((t) => this.hitBook(t.clientX, t.clientY))) return
        e.stopPropagation()
      }
      if (e.cancelable) e.preventDefault()
      // targetTouches：先有一隻按在紙上、另一隻才按到書，兩隻都算（放大）
      for (const t of e.targetTouches) if (!pts.has(t.identifier)) { start(t.identifier, t.clientX, t.clientY, e.timeStamp); mine.add(t.identifier) }
    }, { passive: false })
    const keep = (e: TouchEvent) => {
      let own = false
      for (const t of e.changedTouches) own = mine.delete(t.identifier) || own
      if (own && this.inline) e.stopPropagation()
    }
    on(el, 'touchend', keep)
    on(el, 'touchcancel', keep)
    on(window, 'touchmove', (e: TouchEvent) => { for (const t of e.changedTouches) move(t.identifier, t.clientX, t.clientY) }, { passive: true, capture: true })
    on(window, 'touchend', (e: TouchEvent) => { touched = e.timeStamp; for (const t of e.changedTouches) end(t.identifier, false, e.timeStamp) }, { capture: true })
    on(window, 'touchcancel', (e: TouchEvent) => { for (const t of e.changedTouches) end(t.identifier, true) }, { capture: true })
    // 電腦：滑鼠拖、滾輪放大
    on(el, 'mousedown', (e: MouseEvent) => {
      // 手機忙的時候，瀏覽器會在觸摸之後補一套滑鼠事件（攔了也照補）：不擋就會把按一下當成連按兩下
      if (e.timeStamp - touched < 800) return
      if (e.button || (e.target as HTMLElement).closest?.('button, a')) return
      if (this.inline && !this.hitBook(e.clientX, e.clientY)) return
      start(-1, e.clientX, e.clientY)
    })
    on(window, 'mousemove', (e: MouseEvent) => {
      if (pts.has(-1)) return move(-1, e.clientX, e.clientY)
      if (e.target === this.renderer.domElement) el.style.cursor = this.T < 0 || this.hitTram(e.clientX, e.clientY) ? 'pointer' : this.inline && !this.hitBook(e.clientX, e.clientY) ? '' : 'grab'
    })
    on(window, 'mouseup', () => end(-1))
    on(el, 'wheel', (e: WheelEvent) => {
      if (this.inline && !e.ctrlKey) return // 頁裏：滾輪照舊捲頁，觸控板兩指捏才放大
      e.preventDefault()
      if (this.showing) return
      this.resetting = 0
      const m = { x: e.clientX, y: e.clientY }
      this.zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016)), m, m)
    }, { passive: false })
    on(document, 'visibilitychange', () => {
      this.hidden = document.visibilityState !== 'visible'
      this.last = performance.now()
      this.sound.pause(this.hidden)
      if (this.hidden) { for (const id of [...pts.keys()]) end(id, true) }
    })
    const ro = new ResizeObserver(() => { if (this.host.clientWidth !== this.w || this.host.clientHeight !== this.h) { this.resize(); this.draw(true) } })
    ro.observe(el)
    this.off.push(() => ro.disconnect())
    // 3D 畫面被系統收走：通常回到前台就會還，three.js 會自己重新上載，畫面照舊；
    // 看得見的時候等 2.5 秒還沒還，就叫外面重新造一本
    let wait = 0
    const check = () => {
      clearTimeout(wait)
      if (this.renderer.getContext().isContextLost() && document.visibilityState === 'visible') wait = window.setTimeout(() => !this.dead && this.renderer.getContext().isContextLost() && this.opt.onLost?.(this.opened), 2500)
    }
    const restored = () => {
      clearTimeout(wait)
      this.last = performance.now()
      this.draw(true)
    }
    const c = this.renderer.domElement
    on(c, 'webglcontextlost', (e: Event) => { e.preventDefault(); check() })
    on(c, 'webglcontextrestored', restored)
    on(document, 'visibilitychange', check)
    this.off.push(() => clearTimeout(wait))
  }

  /** 以 m0 為中心放大 f 倍，再跟着兩指中點移到 m1 */
  private zoomAt(f: number, m0: { x: number; y: number }, m1: { x: number; y: number }) {
    const r = this.host.getBoundingClientRect()
    const cx = r.left + this.w / 2
    const cy = r.top + this.h / 2
    const k = clamp(this.k * f, 0.4, 9)
    const g = k / this.k
    this.px = m1.x - cx - (m0.x - cx - this.px) * g
    this.py = m1.y - cy - (m0.y - cy - this.py) * g
    // 書的中心最多走到畫面邊，不會整本不見了
    const lx = (this.w / 2) * Math.max(1, k)
    const ly = (this.h / 2) * Math.max(1, k)
    this.px = clamp(this.px, -lx, lx)
    this.py = clamp(this.py, -ly, ly)
    this.k = k
  }

  private hitTram(x: number, y: number) {
    return this.T >= T_TRAM + this.late && this.tram.visible && this.hit(x, y, [this.hitBox])
  }
  private hitBook(x: number, y: number) {
    // 書平時佔的那一塊一直算書：轉開了、露出紙的地方再拖，照樣是轉，不會突然翻頁
    const r = this.host.getBoundingClientRect()
    const b = this.inline
    if (b && x - r.left > b.x && x - r.left < b.x + b.w && y - r.top > b.y && y - r.top < b.y + b.h) return true
    return this.hit(x, y, this.bookBox)
  }
  private hit(x: number, y: number, boxes: Mesh[]) {
    const r = this.host.getBoundingClientRect()
    const ray = new Raycaster()
    ray.setFromCamera(new Vector2(((x - r.left) / this.w) * 2 - 1, 1 - ((y - r.top) / this.h) * 2), this.cam)
    for (const b of boxes) b.updateWorldMatrix(true, false)
    return ray.intersectObjects(boxes, false).length > 0
  }

  /** 測試用：跳到打開後第 t 秒（聲音不補播） */
  seek(t: number) {
    if (this.T < 0) this.T = 0
    this.held = false
    const n = Math.round((t - this.T) * 60)
    for (let i = 0; i < n; i++) this.step(1 / 60)
    this.draw(true)
    this.last = performance.now()
  }
  get debug() {
    return { T: this.T, d: this.d, v: this.v, running: this.running, az: this.az, el: this.el, k: this.k, px: this.px, py: this.py, lit: this.uLit.value, ratio: this.renderer.getPixelRatio(), info: this.renderer.info.render, slow: this.slow }
  }

  dispose() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    for (const f of this.off) f()
    this.sound.close()
    for (const t of this.trash) t.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss() // 馬上還給系統：印章冊翻到這一頁就造一本，不還的話翻多幾次，iPhone 會關掉正在看的那一本
    this.renderer.domElement.remove()
  }
}
