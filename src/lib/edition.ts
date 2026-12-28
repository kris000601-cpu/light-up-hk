// 同一套代碼打包兩個 App（2026-12-28 Chris 要兩個圖標並排比較）：
//   · 原來的（正式）：沒有立體書
//   · 3D 版（vite --mode 3d → check/3d/）：蓋章 = 打開立體書。試用版：一開就當在堅尼地城海旁，蓋的都是測試章，
//     資料庫另外一個，不碰正式版的章
export const BOOKS = typeof __BOOKS__ !== 'undefined' && __BOOKS__
/** 3D 試用版一打開假裝在哪（網址加 ?at=off 就用真的定位） */
export const TRIAL_SPOT = BOOKS ? 's005' : null
/** 景點插畫放在哪（3D 版不另外帶一份，用正式版的） */
export const ART_BASE = `${import.meta.env?.BASE_URL ?? '/'}${BOOKS && import.meta.env.PROD ? '../../' : ''}share-art/`
/** 安卓和電腦上兩個 App 共用同一份 localStorage：關乎「這個 App 的章」的記錄要分開（iPhone 每個圖標本來就分開） */
export const OWN = BOOKS ? '-3d' : ''
