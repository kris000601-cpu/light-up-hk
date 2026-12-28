// 立體書引擎（three.js，約 0.6 MB）只在要看立體書時才下載。
// 這是一個 import()，所以要守 updates.ts 的規則：新版本接管之前先載入好，舊頁面才照樣能用
let wanted = false

export function loadEngine() {
  wanted = true
  return import('./engine')
}

/** 在蓋章頁先靜靜載入好，蓋完就可以馬上翻起來 */
export const warmPop = (spot: string) => loadEngine().then((m) => m.warm(spot, import.meta.env.BASE_URL))
export const dropPop = () => {
  if (wanted) loadEngine().then((m) => m.dropWarm(), () => {})
}

/** 新版開始下載時叫：這一次打開用過立體書才需要，其他人不用白下載 */
export function preloadPop() {
  if (wanted) loadEngine().catch(() => {})
}
