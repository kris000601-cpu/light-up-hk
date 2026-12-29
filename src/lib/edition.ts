// 同一套代碼打包兩個 App（2026-12-28 Chris 要兩個圖標並排比較）：
//   · 原來的（正式）：沒有立體書
//   · 3D 版（vite --mode 3d → check/3d/）：蓋章 = 打開立體書。試用版：一開就當在堅尼地城海旁，蓋的都是測試章，
//     資料庫另外一個，不碰正式版的章
export const BOOKS = typeof __BOOKS__ !== 'undefined' && __BOOKS__
/** 3D 試用版一打開假裝在哪（網址加 ?at=off 就用真的定位） */
export const TRIAL_SPOT = BOOKS ? 's005' : null
/** 3D 試用版的沙盤先亮着的地方（試用版裏只有測試章，不先亮一些就整個香港都是白的，看不出去過之後的樣子） */
export const TRIAL_LIT: readonly string[] = BOOKS
  ? ['p001', 'p002', 'p003', 'p006', 'p007', 'p008', 'p009', 'p016', 'p017', 'p023', 'p029', 'p030', 'p031', 'p032', 'p033', 'p035', 'p036', 'p049', 'p060', 'p064', 'p106', 'p113', 'p116', 'p126', 'p135', 'p138', 'p143', 'p145', 'p147']
  : []
/** 白模首頁先亮着的：少一些，紅的地方才跳得出來（2026-12-28 給 Chris 看的那張圖就是這幾個）；TRIAL_NEW 是「剛蓋完」的樣子 */
export const TRIAL_LIT_MODEL: readonly string[] = BOOKS ? ['p001', 'p002', 'p007', 'p030', 'p031', 'p049', 'p017', 'p036', 'p135'] : []
export const TRIAL_NEW: readonly string[] = BOOKS ? ['p030'] : []
/** 景點插畫放在哪（3D 版不另外帶一份，用正式版的） */
export const ART_BASE = `${import.meta.env?.BASE_URL ?? '/'}${BOOKS && import.meta.env.PROD ? '../../' : ''}share-art/`
/** 安卓和電腦上兩個 App 共用同一份 localStorage：關乎「這個 App 的章」的記錄要分開（iPhone 每個圖標本來就分開） */
export const OWN = BOOKS ? '-3d' : ''
