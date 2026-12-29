// 沙盤的引擎（three.js + 沙盤）和數據用到時才下載。
// 有 import()，所以要守 updates.ts 的規則：新版本接管之前先載入好，舊頁面才照樣能用
import { BOOKS } from '../lib/edition'
import type { CityStyle } from '../lib/cityStyle'
import type { City, OpenOptions } from './engine'

// 直接寫 __BOOKS__（打包時換成 true / false）：正式版連這一塊代碼都不會帶
const real = () => (__BOOKS__ ? import('./engine') : Promise.reject(new Error('3d only')))
const model = () => (__BOOKS__ ? import('./engine-model') : Promise.reject(new Error('3d only')))

/** 打開首頁的沙盤：白模或者實景（src/lib/cityStyle.ts） */
export const openCity = (style: CityStyle, host: HTMLElement, o: OpenOptions): Promise<City> => (style === 'model' ? model().then((m) => m.ModelCity.open(host, o)) : real().then((m) => m.City.open(host, o)))

/** 新版開始下載時叫 */
export function preloadCity() {
  if (!BOOKS) return
  real().catch(() => {})
  model().catch(() => {})
}

/** 第一次打開時離線副本還未接管，下載了的數據沒有存下來：補存一份，之後沒網絡也打得開 */
export async function keepCity(files: string[]) {
  if (!import.meta.env.PROD || !('caches' in window)) return
  try {
    const c = await caches.open('city')
    await Promise.all(files.map(async (f) => (await c.match(f)) || c.add(f)))
    // 引擎的代碼（規則見 vite.config.ts，跟立體書同一個地方）
    const code = performance.getEntriesByType('resource').map((r) => r.name).filter((u) => /\/assets\/engine-[^/]+\.js$/.test(u)), e = await caches.open('pop')
    await Promise.all(code.map(async (u) => (await e.match(u)) || e.add(u)))
    // 舊一版的數據不要了
    for (const k of await c.keys()) if (/\/city\//.test(k.url) && !files.some((f) => k.url.endsWith(f))) await c.delete(k)
  } catch {
    // 存不到：下次有網絡再存
  }
}
