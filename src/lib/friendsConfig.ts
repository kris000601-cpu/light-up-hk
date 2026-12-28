// 朋友功能（M5）用的 Supabase 項目。url 空着 = 整個功能不出現（截圖模式 ?mock=1 除外，用假朋友）。
// 開通的步驟見 supabase/README.md。這條 key 是 publishable key，本來就是公開的（任何人打開網頁都看得到）：
// 能做甚麼由 supabase/setup.sql 管，不靠藏着它。**絕不可以放 secret / service_role key。**
// 本機試用：npm run friends（tools/friends-server.mjs）會用環境變數蓋過這兩個值。
export const FRIENDS_URL: string = import.meta.env.VITE_FRIENDS_URL ?? ''
export const FRIENDS_KEY: string = import.meta.env.VITE_FRIENDS_KEY ?? ''
