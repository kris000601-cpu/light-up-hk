// 讀 public/city/（由 tools/build-city.mjs、build-model.mjs 生成）
import Delaunator from 'delaunator'
import { BASE, H, MU, W, ZB, ZT } from './scale'

/** 改了 public/city/ 的檔案一定要 +1：手機存着舊的不會自己換 */
export const CITY_V = 1
/** 白模那一份（model.bin）自己數 */
export const MODEL_V = 1
/** 18 塊紙（pieces.bin，tools/build-pieces.mjs）自己數 */
export const PIECES_V = 1
export const cityUrl = (f: string) => `${import.meta.env.BASE_URL}city/${f}?v=${f === 'model.bin' ? MODEL_V : f === 'pieces.bin' ? PIECES_V : CITY_V}`

type Arr = Uint8Array | Uint16Array
export interface Head {
  hash: number
  idw: number
  idh: number
  places: string[]
  /** 18 塊紙：前面幾塊是區（其餘是地方）、每區有幾個地方 */
  slabs?: number
  districts?: number[]
  /** 白模：每層卡紙多厚 */
  lh?: number
  sec: Record<string, [string, number, number]>
}

export interface CityData {
  /** 地方編號圖（0 = 海） */
  id: Uint8Array
  idw: number
  idh: number
  places: string[]
  /** 地形：每點 x、y（高）、z；三角形按格分組 */
  pos: Float32Array
  tiles: { index: Uint32Array; x: number; z: number; r: number }[]
  wall: Float32Array
  /** 樓：每座 8 個數（x、底、z、闊、高、深、方向、款式）+ 地方 */
  bld: Float32Array
  /** 深圳那邊的平地：點（x, z）和三角形 */
  north: { pos: Float32Array; index: Uint16Array }
  bldPlace: Uint8Array
  /** 樹：每棵 4 個數（x、底、z、大小）+ 地方 */
  tree: Float32Array
  treePlace: Uint8Array
  /** 白模沒有這兩張 */
  relief: ImageBitmap | null
  mask: ImageBitmap | null
}

export const undelta = <T extends Arr>(a: T): T => {
  let p = 0
  for (let i = 0; i < a.length; i++) p = a[i] = a[i] + p
  return a
}

/** 先用手機裏存着的那份（keepCity 存的）：剛換新版時，舊的離線副本還不認識這些檔案，不能靠它 */
async function get(f: string) {
  const u = cityUrl(f), kept = import.meta.env.PROD && 'caches' in window ? await caches.match(u, { cacheName: 'city' }).catch(() => undefined) : undefined
  const r = kept ?? (await fetch(u))
  if (!r.ok) throw new Error(f + ' ' + r.status)
  return r
}

async function image(f: string) {
  const r = await get(f)
  return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
}

/** 解開一個 .bin：開頭是目錄，後面一段段數字 */
export async function unpack(f: string) {
  const r = await get(f)
  if (!r.body) throw new Error(f)
  const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const n = new DataView(buf).getUint32(0, true)
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Head
  const at = 4 + Math.ceil(n / 4) * 4
  return {
    head,
    u8: (k: string) => new Uint8Array(buf, at + head.sec[k][1], head.sec[k][2]),
    u16: (k: string) => new Uint16Array(buf, at + head.sec[k][1], head.sec[k][2]),
    f32: (k: string) => new Float32Array(buf, at + head.sec[k][1], head.sec[k][2]),
  }
}
type Pack = Awaited<ReturnType<typeof unpack>>

/** 地方編號圖：每行 [編號, 長度] 接着寫 */
export function idMap({ head, u16 }: Pack) {
  const id = new Uint8Array(head.idw * head.idh), runs = u16('id')
  for (let i = 0, o = 0; i < runs.length; i += 2) {
    if (runs[i]) id.fill(runs[i], o, o + runs[i + 1])
    o += runs[i + 1]
  }
  return id
}
/** 深圳那邊 */
export function northOf({ u16, f32 }: Pack) {
  const nv = f32('nv'), pos = new Float32Array((nv.length / 2) * 3)
  for (let i = 0; i < nv.length / 2; i++) pos.set([nv[i * 2] - W / 2, BASE - 0.02, nv[i * 2 + 1] - H / 2], i * 3)
  return { pos, index: u16('ni').slice() }
}

/** 兩個樣子的首頁用到的全部檔案：一次過存好，換來換去、沒網絡都打得開 */
export const CITY_FILES = ['model.bin', 'pieces.bin', 'city.bin', 'relief.webp', 'mask.webp'].map(cityUrl)

/** 讓一讓畫面：重活分段做，波紋不會停住 */
export const breathe = () => new Promise<void>((r) => setTimeout(r, 0))

export async function loadCity(): Promise<CityData> {
  const [pack, relief, mask] = await Promise.all([unpack('city.bin'), image('relief.webp'), image('mask.webp')])
  const { head, u8, u16 } = pack

  // 地形的點
  const px = undelta(u16('px')), py = undelta(u16('py')), ph = u16('ph')
  const N = px.length
  const pos = new Float32Array(N * 3), flat = new Float64Array(N * 2)
  for (let i = 0; i < N; i++) {
    flat[i * 2] = px[i] / 64
    flat[i * 2 + 1] = py[i] / 64
    pos[i * 3] = px[i] / 64 - W / 2
    pos[i * 3 + 1] = BASE + (ph[i] / 10 / MU) * ZT
    pos[i * 3 + 2] = py[i] / 64 - H / 2
  }
  await breathe()
  // 三角形在手機上連（省 0.7 MB 下載）；結果跟生成時不同就用三角形正中在不在陸地來判斷
  const tri = new Delaunator(flat).triangles
  await breathe()
  let hash = 0
  for (let i = 0; i < tri.length; i++) hash = (Math.imul(hash, 31) + tri[i]) >>> 0
  const id = idMap(pack)
  const keep = u8('keep'), same = hash === head.hash
  const T = 100, tw = Math.ceil(W / T), th = Math.ceil(H / T)
  const lists: number[][] = Array.from({ length: tw * th }, () => [])
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i], b = tri[i + 1], c = tri[i + 2]
    const x = (flat[a * 2] + flat[b * 2] + flat[c * 2]) / 3, y = (flat[a * 2 + 1] + flat[b * 2 + 1] + flat[c * 2 + 1]) / 3
    const k = i / 3
    if (same ? !(keep[k >> 3] & (1 << (k & 7))) : !id[Math.floor((y * head.idh) / H) * head.idw + Math.floor((x * head.idw) / W)]) continue
    lists[Math.min(th - 1, Math.floor(y / T)) * tw + Math.min(tw - 1, Math.floor(x / T))].push(a, c, b)
  }
  const tiles = lists.flatMap((l, k) => (l.length ? [{ index: Uint32Array.from(l), x: ((k % tw) + 0.5) * T - W / 2, z: (Math.floor(k / tw) + 0.5) * T - H / 2, r: T * 0.75 }] : []))
  await breathe()

  // 岸邊的立面
  const ring = undelta(u16('ring')), len = u16('ringLen')
  const wall: number[] = []
  for (let r = 0, o = 0; r < len.length; o += len[r++])
    for (let i = 0; i < len[r]; i++) {
      const a = ring[o + i] * 3, b = ring[o + ((i + 1) % len[r])] * 3
      if (Math.hypot(pos[a] - pos[b], pos[a + 2] - pos[b + 2]) > 3) continue
      wall.push(pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[a], -1.2, pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[b], -1.2, pos[b + 2], pos[a], -1.2, pos[a + 2])
    }

  const bx = u16('bx'), by = u16('by'), bg = u16('bg'), bh = u16('bh'), bw = u8('bw'), bd = u8('bd'), ba = u8('ba'), bt = u8('bt')
  const bld = new Float32Array(bx.length * 8)
  for (let i = 0; i < bx.length; i++) bld.set([bx[i] / 64 - W / 2, BASE + (bg[i] / 10 / MU) * ZT, by[i] / 64 - H / 2, bw[i] / 32, (bh[i] / 10 / MU) * ZB, bd[i] / 32, (ba[i] / 256) * Math.PI, bt[i]], i * 8)
  const tx = u16('tx'), ty = u16('ty'), tg = u16('tg'), ts = u8('ts')
  const tree = new Float32Array(tx.length * 4)
  for (let i = 0; i < tx.length; i++) tree.set([tx[i] / 64 - W / 2, BASE + (tg[i] / 10 / MU) * ZT, ty[i] / 64 - H / 2, ts[i] / 100], i * 4)

  return { north: northOf(pack), id, idw: head.idw, idh: head.idh, places: head.places, pos, tiles, wall: Float32Array.from(wall), bld, bldPlace: u8('bp').slice(), tree, treePlace: u8('tp').slice(), relief, mask }
}
