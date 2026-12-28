// 離線副本（Service Worker）的更新。
//
// 2026-12-14 改（Chris：「轉出來之後過幾秒，不管在哪個界面都會直接跳回去」）：
// 以前新版本一裝好就整頁重新載入 → 打開 App、按了點、出了結果，幾秒後新版下載好就刷新，跳回一點。
// 每次推送都會觸發（連每晚的文檔提交也會），所以幾乎每次打開都撞上。
//
// 現在的規則：新版本照樣在後台悄悄下載、接管，但**絕不在用戶用着的時候重新載入**——
//   · 打開 App 之後還沒碰過畫面（還是一張白紙、正中一點）→ 立刻換上：畫面一樣，看不出來
//   · 碰過了 → 這次不換，舊版照樣用到底；下次打開 App 就是新版（新的 Service Worker 已經接管，打開時直接給新版）
//   · 「我的」頁版本號下面出現「有新版本，按這裏換上」，自己按才重新載入（回到「我的」頁）
//
// 舊頁面在新 Service Worker 底下繼續跑是安全的，前提是它要用的檔案都已經載入：
// 新版接管時會清走舊版的緩存，伺服器上舊檔案也沒有了。現在「用到時才載入」的只有 places.json、立體書的引擎、沙盤的引擎（後兩個只有 3D 版），
// 所以一發現有新版在下載就先把它載入（preload）。**以後加任何 import()，都要加進 preload()。**
import { useSyncExternalStore } from 'react'
import { registerSW } from 'virtual:pwa-register'
import { preloadCity } from '../city/load'
import { preloadPop } from '../pop/load'
import { BOOKS } from './edition'
import { loadPlaces } from './places'

let busy = 0
let reloadPending = false
/** 打開 App 之後碰過畫面沒有 */
let touched = false
/** 新版本已經接管，這個頁面還是舊版 */
let ready = false
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())

/** 按「換上」重新載入之後回到哪一頁（只在這次分頁裏記住） */
const REOPEN = 'lhk.reopen'

function reloadNow() {
  // 重新載入前先擋住手指：剛好在這一刻按下的那一下不會開始做事、再被刷新吞掉
  document.getElementById('root')?.setAttribute('inert', '')
  window.location.reload()
}

function reloadWhenFree() {
  if (busy) reloadPending = true
  else reloadNow()
}

/** 正在寫入（蓋章、補錄、還原、存相片）時調用，做完調用它回傳的函數；期間不重新載入 */
export function holdUpdates(): () => void {
  busy++
  let released = false
  return () => {
    if (released) return
    released = true
    busy--
    if (busy === 0 && reloadPending) reloadNow()
  }
}

/** 「我的」頁：新版本已經準備好（這個頁面還是舊版） */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => ready,
  )
}

/** 用戶自己按「換上」：重新載入，載入後回到 back 那一頁 */
export function applyUpdate(back: 'me') {
  try {
    sessionStorage.setItem(REOPEN, back)
  } catch {
    // 存不到就回首頁，不要緊
  }
  reloadWhenFree()
}

/** App 一打開時調用：如果是按「換上」重新載入的，回到哪一頁（讀一次就清掉） */
export function takeReopen(): 'me' | null {
  try {
    const v = sessionStorage.getItem(REOPEN)
    sessionStorage.removeItem(REOPEN)
    return v === 'me' ? v : null
  } catch {
    return null
  }
}

/** 新版開始下載：先把舊版「用到時才載入」的檔案載入，新版接管之後舊頁面照樣完整可用 */
function preload() {
  loadPlaces().catch(() => {})
  preloadPop()
  preloadCity()
}

/** 新版本已經接管了這個頁面：還沒碰過畫面就馬上換上，碰過就等下次打開（或用戶自己按「換上」） */
function tookOver() {
  if (BOOKS) return // 3D 試用版每次打開已經是最新的（vite.config.ts 的 NetworkFirst），不用換
  if (ready) return
  ready = true
  if (!touched) reloadWhenFree()
  else emit()
}

export function startUpdates() {
  // 3D 試用版：頁面不在預先緩存裏，存一份給沒網絡時用
  if (BOOKS && import.meta.env.PROD && 'caches' in window) {
    caches.open('page-3d').then((c) => c.add(import.meta.env.BASE_URL)).catch(() => {})
  }
  // 碰過畫面就不再自動換新版（任何地方按下都算；capture：比頁面自己的處理更早）
  const events = ['pointerdown', 'touchstart', 'keydown'] as const
  const mark = () => {
    touched = true
    for (const t of events) window.removeEventListener(t, mark, true)
  }
  for (const t of events) window.addEventListener(t, mark, { capture: true, passive: true })

  // 換了接管的 Service Worker = 新版本接管（第一次安裝時由「沒有」變「有」不算）。
  // workbox-window 在同一次打開裏第二次有新版時不再通知，所以自己也聽着
  const sw = navigator.serviceWorker
  if (sw?.controller) sw.addEventListener('controllerchange', tookOver)

  registerSW({
    immediate: true,
    // 新版本已經接管（一定要給這個函數：不給的話插件會自己直接重新載入）
    onNeedReload: tookOver,
    // 除了打開時檢查，App 從後台回到前台、或一直開着每小時也檢查一次（只是在後台下載，不會打斷）
    onRegisteredSW(_url, reg) {
      if (!reg) return
      reg.addEventListener('updatefound', preload)
      if (reg.installing) preload()
      const check = () => {
        if (navigator.onLine) reg.update().catch(() => {})
      }
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check())
      setInterval(check, 60 * 60 * 1000)
    },
  })
}
