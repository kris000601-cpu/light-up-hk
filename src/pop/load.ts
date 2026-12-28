// 立體書引擎（three.js，約 0.6 MB）只在要看立體書時才下載。
// 這是一個 import()，所以要守 updates.ts 的規則：新版本接管之前先載入好，舊頁面才照樣能用
import { BOOKS } from '../lib/edition'

let wanted = false

export function loadEngine() {
  wanted = true
  return import('./engine')
}

/** 新版開始下載時叫：這一次打開用過立體書才需要，其他人不用白下載 */
export function preloadPop() {
  if (BOOKS && wanted) loadEngine().catch(() => {})
}

/** 印章冊翻到有立體書的那一頁：先把要用的文件下載好，按下去就快 */
export function preloadBook(spot: string) {
  loadEngine()
    .then((m) => m.fetchAssets(spot, import.meta.env.BASE_URL))
    .catch(() => {})
}
