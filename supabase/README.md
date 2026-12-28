# 朋友功能（M5）：開通步驟

代碼已經在 App 裏，但 `src/lib/friendsConfig.ts` 的網址空着，所以**用戶看不到任何東西**。填上兩個值就開通。
先看樣子（假朋友，不連伺服器）：https://kris000601-cpu.github.io/light-up-hk/?mock=1&tab=map&friends=1 （`friends=start` 還沒開始、`friends=invite` 收到邀請）

| 檔案 | 做甚麼 |
|---|---|
| `setup.sql` | 數據庫：表、權限、App 可以叫的 8 個函數。`tests/friends.test.mjs` 用真的 Postgres（PGlite）跑它 |
| `keep-alive.yml` | 每星期叫兩次，免費項目才不會自動暫停；開通時搬到 `.github/workflows/` |
| `../src/lib/friends.ts` | 手機那邊：身份、同步、邀請碼 |
| `../src/components/FriendsSheet.tsx` | 「朋友」面板 |
| `../tools/friends-server.mjs` | `npm run friends`：本機試用（假 Supabase） |
| `../tools/check-friends.mjs` | 開通後對着真的伺服器走一遍 |

## 開通

**Chris 做**（帳號和密碼只能他自己來）
1. 打開 https://supabase.com/dashboard ，用 GitHub 登入（免費，不用填信用卡；要填卡就停下來）。

**之後 Claude 可以在他的 Chrome 裏幫忙**（每一步先跟他說）
2. New project：名字 `light-up-hk`，地區選新加坡或東京，方案 Free。數據庫密碼由他自己產生和保存，App 用不到。
3. 左邊 SQL Editor → 貼上整份 `setup.sql` → Run。
4. Project Settings → API Keys：抄下 Project URL 和 **publishable key**（`sb_publishable_` 開頭）。**絕不可以抄 secret key。**
5. `node tools/check-friends.mjs <URL> <key>`，全部 ✓ 才往下。
6. 把兩個值填進 `src/lib/friendsConfig.ts` 的 `?? ''`；`keep-alive.yml` 填好，搬到 `.github/workflows/`。
7. `npm run build`、推送。Chris 用 iPhone 主畫面的 App 加一個朋友試試。

Supabase 的 Security Advisor 會提醒「anon 可以執行 SECURITY DEFINER 函數」：是故意的，這 8 個函數就是唯一的入口，每個都先認密鑰。

## 規矩（改之前先看）

- 送上伺服器的只有：名字、亮了哪些區、哪些區全亮了。**位置、時間、「地方」、章、相片一律不送**（Chris 定的）。
- 沒有帳號：手機自己產生 256 位密鑰，伺服器只存 SHA-256。丟了手機又沒有備份 = 重新開始、請朋友再加一次。密鑰跟着備份檔走。
- 不排名：名單按加入的先後，也不寫「幾 / 18」（免得變成比數字）。
- 測試章、假位置點亮的永遠不送；章還沒讀到、讀取失敗時不送（不然會把伺服器上的抹掉）。
- 暫停了、連不上：面板照樣看得到上次的樣子，蓋章和地圖完全不受影響。
- 已知的取捨：沒有防灌水的登記關卡，靠總人數上限（2 萬）保住免費空間；真的有人搞亂再加。
