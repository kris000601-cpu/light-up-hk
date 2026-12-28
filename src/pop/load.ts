// 立體書引擎（three.js，約 0.6 MB）只在要看立體書時才下載。
// 這是一個 import()，所以要守 updates.ts 的規則：新版本接管之前先載入好，舊頁面才照樣能用
import { POP } from './spots'

let wanted = false

export function loadEngine() {
  wanted = true
  return import('./engine')
}

const FILES = ['pop.glb', 'path.json', ...['cut', 'tram', 'bld', 'page', 'sky', 'lit-tram', 'lit-bld'].map((n) => `${n}.webp`)]
/**
 * 蓋章頁一打開：只把檔案下載到手機（瀏覽器自己的緩存），不拆開。
 * 拆模型、解貼圖是重活，不要跟按壓搶時間，留到蓋好之後的 warmPop
 */
export const fetchPop = (spot: string) => {
  const v = POP[spot].v
  return Promise.all([loadEngine(), ...FILES.map((f) => fetch(`${import.meta.env.BASE_URL}pop/${spot}/${f}?v=${v}`).then((r) => r.blob()))])
}

/** 蓋好、手指抬起之後才叫：拆好模型等着翻 */
export const warmPop = (spot: string) => loadEngine().then((m) => m.warm(spot, import.meta.env.BASE_URL))
export const dropPop = () => {
  if (wanted) loadEngine().then((m) => m.dropWarm(), () => {})
}

/** 新版開始下載時叫：這一次打開用過立體書才需要，其他人不用白下載 */
export function preloadPop() {
  if (wanted) loadEngine().catch(() => {})
}
