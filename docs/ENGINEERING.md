# 點亮香港 · 工程交接文檔

> 給接手的工程師：讀完這一份，就能理解整個項目的架構、數據、現狀和所有文件，並且安全地改代碼。
> **這是活文件**：改了架構、數據、存儲就在同一個提交裏更新（見最後一節「這份文件怎樣維護」）。
> 最後全面重寫：2026-11-23 ｜ 最後更新：2026-12-27

---

## 0. 文件地圖：先讀哪份

| 文件 | 用途 | 誰維護 |
|---|---|---|
| **`docs/ENGINEERING.md`**（本文） | 工程全貌：架構、數據、流程、坑、決策、風險 | 改架構時同一個提交裏更新 |
| `docs/PROGRESS.md` | 開頭一週（2026-11-17～23）的進展日誌，之後停寫；之後的看 git 記錄和 `DECISIONS.md` | 不再更新 |
| `docs/FILES.md` | **自動生成**的全部文件清單（每個受版本控制的文件：大小、行數、用途） | `node tools/gen-files-doc.mjs` |
| `CLAUDE.md` | 現在有效的規則 + 進度（短；給 AI 助手每次都讀） | 每完成一步就更新 |
| `docs/DECISIONS.md` | 每個決定的經過、日期和 Chris 的原話，最詳細的「為甚麼」（2026-12-27 由 CLAUDE.md 原樣搬出） | 有新決定時 |
| `docs/HANDOFF.md` | 2026-11-17 開工前的需求文檔（背景、調研、最初決定）；部分已被取代，以 CLAUDE.md 為準 | 不再更新 |
| `docs/friend-guide.md` | 給試用朋友的使用說明草稿（港式繁體） | 按需 |
| `design/gemini/prompt.md`、`design/gemini/out/README.md` | 每個景點專屬圖案的畫圖說明和逐張狀態表 | 畫圖時更新 |

**衝突時的優先次序**：代碼 > CLAUDE.md > 本文 > DECISIONS.md（歷史，日期較新的為準）> HANDOFF.md。本文是整理過的摘要，「當時為甚麼這樣定」看 DECISIONS.md 的原話。

---

## 1. 產品與現狀快照

**一句話**：竪屏手機網頁 App（PWA）。香港 18 區地圖一開始是空的，人實際到了某個景點，在現場「蓋章」，把地圖一塊塊點亮，慢慢集齊全港。目標是讓住在香港的人走出自己常去的幾個區。不做排行榜、積分；定位只在用戶按按鈕時讀一次，不在後台追蹤。

**項目負責人**：Chris（產品決定者；**沒有開發和設計經驗**，見第 15 節「與 Chris 合作」）。代碼目前全部由 Claude（AI）寫。

| 項目 | 狀態 |
|---|---|
| 正式網址 | https://kris000601-cpu.github.io/light-up-hk/ |
| 3D 試用版（另一個 App） | https://kris000601-cpu.github.io/light-up-hk/check/3d/ |
| 倉庫 | https://github.com/kris000601-cpu/light-up-hk （推送 `main` 即自動部署） |
| 景點核對頁（內部） | https://kris000601-cpu.github.io/light-up-hk/check/index.html |
| 地方核對頁（內部） | https://kris000601-cpu.github.io/light-up-hk/check/places.html |
| 後端 | **沒有**。純靜態網頁，數據只存在用戶手機（IndexedDB）。朋友功能（M5）寫好了但未開通：開通後會接 Supabase，見 5.6 |
| 用戶 | Chris 和幾個朋友（2026-11-23 起試用） |
| 自動化測試 | 存儲、備份還原、「到了沒有」、朋友功能（連數據庫權限）有（`npm test`）；介面和手勢沒有（見第 10 節） |

**里程碑**（詳細見第 12 節）：M0 搭架子 ✅ → M1 全港地圖 ✅ → M2 蓋章 ✅（2026-11-23，朋友試過）→ M3 區內「地方」+ 點區推進 ✅（2026-12-10；霧不做）→ M4 補錄 / 拍照 / 分享卡片 → M5 朋友（Supabase）。

---

## 2. 快速上手

### 環境
- **Node 26**（CI 用 26；本機 Windows 上也是 26.x），npm。
- Windows 上 Chris 的電腦開了「智能應用控制」，會擋沒簽名的原生 `.node` 文件，所以 `package.json` 用 `overrides` 把 rollup 換成 `@rollup/wasm-node`。**不要刪這個 override**，也不要叫 Chris 關掉這個安全功能。
- Git Bash 與 PowerShell 都有；本機沒有 Python、沒有 `gh` CLI。

### 常用命令
| 命令 | 做甚麼 |
|---|---|
| `npm ci` | 安裝依賴 |
| `npm run dev` | 本機開發（Vite，`--host` 方便手機在同一 Wi-Fi 打開） |
| `npm run build` | **先跑數據檢查**（`tools/check-spots.mjs`）→ `tsc --noEmit` → `npm test` → `vite build`。任何一步失敗，CI 部署就失敗 |
| `npm run preview` | 預覽打包結果（測 Service Worker、效能用這個，不要用 dev） |
| `npm run spots` | `data/spots.csv` → `data/spots.json`（App）+ `public/check/data.js`（核對頁）。**改了 CSV 一定要跑** |
| `npm run map` | 選區 → 152 個「地方」→ 拼成 18 區 − 海岸線 → `src/data/hkmap.json`（區 + 每個景點在哪個地方）+ `src/data/places.json`（地方的形狀）。**改了景點或地方都要跑** |
| `npm run places` | 選區 → 「地方」→ `public/check/places-data.js`（只給地方核對頁，比 App 的精細） |
| `npm run check` | 只跑數據檢查 |
| `npm test` | 自動測試（約 5 秒）：存章、數據庫升級、備份還原、「到了沒有」、朋友功能。`npm run build` 也會跑，不過就不能部署 |
| `npm run friends` | 朋友功能的本機試用（http://localhost:5174/ ，假 Supabase；`b.localhost:5174` 是另一部手機；`?ua=ios` 假裝 iPhone Safari） |
| `npm run icons` | 由 `public/favicon.svg` 生成 PWA 圖示 |
| `node tools/gen-files-doc.mjs` | 重新生成 `docs/FILES.md` |

`.claude/launch.json` 定義了 `dev`（5173）、`preview`（4173）和 `friends`（5174）三個伺服器，給 Claude 桌面 App 的預覽窗格用。

### 測試用網址參數（全部只影響當前頁面，不在 App 裏露出）
| 參數 | 作用 |
|---|---|
| `?mock=1` | 用一套假印章（`src/lib/mockData.ts`），**不讀寫真數據庫**，並關掉動畫（截圖用） |
| `?mock=1&many=1` | 每個景點兩個章（174 個），壓力測試 |
| `?at=s026` 或 `?at=緯度,經度` | 假位置（蓋的是測試章；印章冊、地圖也看得到，iPhone 的 Safari 也可以蓋） |
| `?tab=map` / `book` / `me` | 直接打開那一格 |
| `?d=E`、`&sheet=district`、`?region=九龍` | 地圖選中某區 / 打開區詳情 / 打開分組列表 |
| `?here=done&lat=..&lng=..&sel=s001`、`here=locating`、`here=error` | 首頁雷達各狀態的截圖 |
| `?page=s023`、`&toc=1` | 印章冊翻到某頁 / 打開目錄 |
| `?stamps=preview` | 章面圖案預覽頁（每景點描線試做 + 8 個通用圖案） |
| `?mock=1&tab=map&friends=1` | 朋友面板（假朋友；`friends=start` 還沒開始、`friends=invite` 收到邀請）。`?f=邀請碼` 是真的邀請連結，未開通時沒有作用 |
| `?pop=s005` | 立體書試看（`&popdebug=1` 會把引擎放在 `window.__pop`，測試用） |
| `&anim=1`（配 `?mock=1`） | 截圖模式照樣播動畫（在手機上用假數據試動畫） |

**隱藏測試模式**：「我的」頁連按版本號 5 下（2 秒內）開關。可以「假裝在某景點」、設假定位誤差、蓋「測試章」、一鍵清走測試章。測試章帶 `test: true`，不佔 No.，只在測試模式開着時算進度。

---

## 3. 架構總覽

```
            離線（本機 / CI 打包前）                                 執行時（用戶手機，純前端）
 ┌──────────────────────────────────────────┐        ┌─────────────────────────────────────────────┐
 │ data/spots.csv ──npm run spots──▶ data/spots.json ─┼──import──▶ src/lib/catalog.ts（景點、區）  │
 │       │                     └──▶ public/check/data.js（核對頁）                                    │
 │ data/dcca2019.geojson + places.csv + place-splits.csv ─┐                                          │
 │ OSM 海岸線（tools/.cache）+ hk18-official（補河套區）──┼─npm run map─▶ src/data/hkmap.json ─▶ HKMap.tsx │
 │                                                       │            └▶ src/data/places.json（用到時才載入）│
 │                                                       └─npm run places─▶ public/check/places-data.js │
 └──────────────────────────────────────────┘        │  navigator.geolocation（按一下才讀）           │
                                                     │        ▼                                     │
                                                     │  locate.ts ─▶ radar.ts / range.ts ─▶ HerePage │
                                                     │        ▼                                     │
                                                     │  StampPage（按住 0.7 秒）─▶ stamps.ts ─▶ IndexedDB │
                                                     │        ▼                                     │
                                                     │  BookPage / DistrictSheet / MapPage 讀同一份章  │
                                                     │  Service Worker（vite-plugin-pwa）：離線 + 自動更新 │
                                                     └─────────────────────────────────────────────┘
```

- **沒有路由庫**。`App.tsx` 用一個 `tab` 狀態切四個頁面（底部導航「蓋章 · 地圖 · 印章冊 · 我的」）。**只有首頁一直掛着**（切走時用 `hidden` 藏起來，回來時雷達結果還在）；地圖、印章冊、我的是切過去才掛載、切走就卸載。跨頁跳轉（例如區詳情 → 印章冊某頁）用 `src/lib/nav.ts` 的小型全局事件。
- **沒有狀態管理庫**。共享狀態用模組級變量 + `useSyncExternalStore`（`stamps.ts`、`testMode.ts`、`install.ts`、`nav.ts`、`backup.ts` 的 `useLastBackup`）。
- **地圖是自繪 SVG**（不用地圖服務）。投影在打包前做好（`tools/build-map.mjs`），App 只畫路徑。
- **所有地理計算在手機上做**：本地平面近似（經緯度 → 米），香港範圍小，誤差遠小於 GPS。
- 依賴極少：執行時只有 `react` / `react-dom`。開發依賴：vite、vite-plugin-pwa、@vite-pwa/assets-generator、typescript、mapshaper（數據腳本用；`proj4`、`@turf/*` 是它帶進來的間接依賴，腳本沒有直接依賴它們）。

---

## 4. 代碼結構與模組職責

完整文件清單（含每個文件的用途）見自動生成的 **`docs/FILES.md`**。這裏只講重要模組和它們的約束。

### 代碼分層（2026-12-10 整理，Chris 要求「改一處不要牽一髮動全身」）
```
pages/（四個分頁；首頁拆在 pages/here/）
   ▼ 可以用
components/（共用畫面零件：地圖、蓋章頁、章面、面板……）
   ▼ 可以用
lib/（數據、規則、計算，不碰畫面）
   catalog.ts   靜態資料：景點、區、地方（打包時定好，不碰手機裏的數據）
   stamps.ts / lit.ts / testMode.ts   手機裏的數據（各管一張表 / 一個開關）
   progress.ts  收集進度的規則（甚麼算亮、幾成算深色、測試章算不算）
   backup.ts / testData.ts   跨兩張表的寫入（備份還原、清測試數據）各自一個檔案
```
- **方向只能往下**：`lib` 不可以 import `components` / `pages`；`components` 不可以 import `pages`；`catalog.ts` 不可以碰章 / 點亮記錄 / 測試模式；模塊之間不可以循環 import。`tools/check-deps.mjs` 在 `npm run check` / `npm run build` 自動檢查，違反就部署失敗。
- **改甚麼動哪裏**：改收集規則 → `progress.ts`；改點亮地方的條件（精度、哪一塊）→ `lit.ts` 的 `lightAtFix`；改「到了沒有」→ `range.ts`；改首頁讀位置的流程 → `pages/here/session.ts`；改雷達排版 → `radar.ts`；改首頁文字 → `pages/here/text.ts`；改章面寫甚麼 → `face.ts`、怎樣畫 → `StampArt.tsx`；改備份格式 → `backup.ts`。
- **樣式**：`src/index.css` 只是入口，按次序 `@import` `src/styles/` 下的分檔（base、map、sheet、common、me、stamp、book、mock、backup、home、links）。**次序不要隨便改**（後面的蓋過前面的）；拆檔時核對過打包出來的 CSS 跟拆之前逐字節相同。
- **讀取狀態**：頁面判斷「進度數字準不準」用 `progress.ts` 的 `useProgressReady()`（章和點亮記錄都讀到），「再試一次」用 `reloadProgress()`（兩者一起重讀）。

### `src/pages/`（四個分頁 + 一個內部頁）
| 文件 | 職責 | 要點 |
|---|---|---|
| `HerePage.tsx`（約 260 行）+ `here/` | 首頁「蓋章」：空白紙 + 正中一點；按一下讀位置 → 雷達浮現最近 10 個景點的長條章；在範圍內的落在正中「你已到達」。`here/session.ts` 讀位置的流程（過期、切後台停止、測試假位置、`?at=`、截圖狀態）；`here/seals.tsx` 長條章；`here/useEmerge.ts` 浮現動畫；`here/text.ts` 文字 | 最複雜的頁面。排版用的位置（`basis`）和判斷能不能蓋的最新位置（`fix`）是**兩份**：章一出來就定住，只有「正中換了」（變準後發現到了）才重排。浮現動畫用 Web Animations，等待寫進關鍵幀（不要用 `delay + fill: backwards`，iPhone 上會閃）。位置 5 分鐘過期 |
| `MapPage.tsx` | 全港 18 區地圖 + 「港島 / 九龍 / 新界」分組 + 區詳情 | 「先加到主畫面」「還沒備份」兩個提示放這頁（首頁要保持空白） |
| `BookPage.tsx` | 印章冊：每個景點一頁，左右掃翻頁；目錄是完整一頁 | 目錄分批畫（先四行，之後每 16ms 補四行）+ `content-visibility: auto`，174 個章時第一屏約 20ms |
| `MePage.tsx` | 「我的」：保存狀態、備份卡、版本號、測試工具 | 版本號連按 5 下開測試模式 |
| `StampPreview.tsx` | `?stamps=preview` 內部預覽 8 個通用圖案 | |

### `src/components/`
| 文件 | 職責 |
|---|---|
| `StampPage.tsx`（約 570 行） | 全屏蓋章頁。手指就是印章：按住 0.7 秒，鋼印凸紋浮現、紅墨滲入、「咔嗒」定型；壓到底那一下才存章。移植自 `design/prototype/emboss-logic.js`，**數字以原型為準**。iPhone 上只用 `touchstart/touchend/touchcancel` 驅動，紙面最上一層透明 `.sp-hit` 擋住 SVG（否則系統長按選單會取消按壓） |
| `StampArt.tsx` | 八角入境章章面（210×170 SVG）+ 各層：凸紋陰影 / 高光 / 表面、濕墨、7 層乾墨（噪聲門檻逐層變乾）、乾透舊章、縮圖 `lite`（不加濾鏡） |
| `BookPaper.tsx` | 印章冊的紙（358×372 邏輯尺寸整張縮放）、小章、空章位、一頁內容（含「逐個看」疊章） |
| `HKMap.tsx` | SVG 地圖，三墨上色；配合 `useMapZoom` 的捏合 / 拖動 / 慣性 |
| `DistrictSheet.tsx`、`RegionSheet.tsx`、`Sheet.tsx` | 從底部彈出的面板 |
| `Backup.tsx` | 備份卡（匯出 / 從備份還原）和首頁「還沒備份」提示 |
| `PhotoBack.tsx` | 紀念冊那一頁 `AlbumPage`：相片直接鋪在紙上（擺法見 `lib/album.ts`，沒有框）、沒有相時紙中間「＋ 加相片」；有相時按紙上空白的地方就揀相（透明的 `.album-tap` 墊在相片下面），加緊 / 滿了只在紙底淡淡寫一行、過一陣消失；`usePhotoPicker`（揀相加進紀念冊）；看大圖（刪除要按兩次；返回手勢關大圖） |
| `AlbumEdit.tsx` | 紀念冊相片像 IG 限時動態那樣擺（2026-12-13）：長按約 0.3 秒提起、拖；兩指縮放 + 轉（不用先長按，接近水平即時吸正 `snapRot`；**只要有一隻手指按在相片上就算**，兩隻同時落下、先後落下、另一隻在紙外都可以——監聽掛在 `window`（capture），因為觸摸事件只送到手指落下時按着的元素，紙外那隻手指的移動不會經過紙。2026-12-14 Chris 放大到出界後縮不回來就是這個）；兩隻手指落在兩張不同的相上時捏「兩指中點下面那張」，中點不在這兩張上就捏上面那張（`pickPhoto`；同日 Chris「只有最上面的圖片正常，底下的呢」：以前誰排在 touches 第一個就捏誰，常常捏到疊在上面那張）；長按不動（一隻手指、提起後晃不到 5 像素 `STILL`）= 換層（`AlbumEditResult.still`）：PhotoBack 的 onMove 先試 z = 最大 + 1，用 `albumLayout` 算畫面上的疊法有沒有變；沒變（已在上面、或上來會蓋死別的相被 reachableOrder 放回去）就試 z = 最小 − 1；都沒變就照舊。**放手時看到相片在哪裏就停在哪裏**（2026-12-14 Chris「拖動後直接彈回去」）：長按、短拖、被系統打斷（touchcancel）都照放手的位置存，任何情況都不放回原位；紙的位置在放手那一刻重新量（萬一頁面捲過，照畫面上相片對着紙的位置放）。測試模式紙頂有一行除錯（`.album-debug`）：拖 / 長按不動 / 兩指、動了幾像素、被系統打斷、拉回幾像素、紙移了幾像素、放上面 / 換到下面、已存 / 未存到。拖過、捏過的放到最上面；提起時下面出現垃圾桶，拖上去放手 = 刪除。**不設限制**（2026-12-14 Chris）：位置隨便、大小 MIN_W～MAX_W（3 倍紙闊），伸出紙外由紙邊裁掉，放手不彈不縮，只有整張拖出紙外才由 `tidyPlace` 挪回露出一截。用原生 touch 監聽（非 passive，提起後擋住捲動；放手時 stopPropagation，不會當成翻頁）；拖的是 position: fixed 的替身，只改 transform（translate3d + rotate，顯卡）；紙的範圍提起時量一次（`paperBox`，紙的內框），每一格和放手時再量（`now`）；提起時紙以外蒙一層紙色（`.album-veil`，box-shadow 挖空紙），伸出紙外的部分變淡；放手：替身 0.18 秒放下（`.settle`）再換回紙上那張，紙色 0.2 秒退去（`.album-veil.out`）；刪除：縮進垃圾桶淡出（`.drop`），數據庫刪完之前紙上那張先藏着（PhotoBack 的 `dropping`） |
| `PageTurn.tsx` | 印章冊的真實翻頁（2026-12-13）：章那一頁右下角微微摺起，拉住紙角紙跟手卷起翻過去，向哪裏拉都跟（包括向下拉出紙外、拉到螢幕底）；放手時紙角過了一半、或翻起了一半以上、或向左用力一揮就翻，否則落回；手指拉出螢幕被系統取消時當放手；按一下自己翻，下面是紀念冊那一頁（翻起那一塊的盒子只包住翻起的部分：clip-path 不影響頁面大小，以前鏡像後整張紙的盒子令頁面可以向右、向下捲出一大片空白）。翻回來是同一套的鏡像（2026-12-13）：兩頁疊着一直都在（`.turn-a` 章、`.turn-b` 紀念冊，`is-top` 決定誰在上面），紀念冊在上面時紙角在左下，計算照用「右下角」模型、手指 x 和畫出來的座標左右反過來（`mirrorFrame`）；翻完換上下，新的上面那頁從平的輕輕提起角。每一格直接改 style（不經 React）；第一次見到時紙角自己提起一下示範（每次打開 App 一次）；減少動態效果時不播動畫。拉紙角時攔住 touch 事件，免得印章冊當成「掃去下一個景點」 |
| `ShareSheet.tsx` | 分享面板（2026-12-16，取代舊的 `ShareCard.tsx`）：一排 9:16 卡片左右掃着揀邊框，停在哪張就分享哪張。三個入口：地圖頁（地圖）、印章冊標題右邊的分享圖示（那一枚章，測試章不可以）、看大圖時的「分享」（那一張相）。一個工作循環逐張畫：正在看的預覽 → 它的 1080 × 1920 大圖 → 旁邊的預覽；大圖未畫好就按「分享」，畫好馬上送。打開時加一格歷史記錄（返回鍵只關面板）；touch 事件在這裏截住（React 事件會穿過 portal，後面的印章冊會翻頁） |
| `FriendsSheet.tsx` | 「朋友」面板（M5，未開通）：還沒開始 / 名單 / 看一個朋友 / 改名 / 貼邀請碼 / 收到邀請，見 5.6 |
| `Backfill.tsx` | 「我的」頁「補錄以前去過的地方」卡：揀相 → 讀位置（顯示進度）→ 列出找到的景點讓用戶揀 → 寫進手機。`accept="image/*"`（理由見第 11 節「揀相慢」）；測試模式下卡底寫出每一步用了多久、收到甚麼格式（`diagText`） |
| `BrowserWarn.tsx` | iPhone 瀏覽器 / App 內置瀏覽器：一律要先加到主畫面才能蓋（只有「知道了」） |
| `InstallHint.tsx` | 教加到主畫面（安卓可一鍵安裝） |
| `TabBar.tsx`、`Dots.tsx` | 底部導航；進度小格 |

### `src/lib/`
| 文件 | 職責 | 約束 |
|---|---|---|
| `db.ts` | IndexedDB 連接、升級（v1 → v5）、`transact(表名[], …)`（可以一個交易用幾個表） | 見第 6 節。iPhone 從後台回來連接會被關，有斷線重開 |
| `stamps.ts` | 存章；`useStamps()`；`addStamp`；申請持久儲存 | No. 在寫入交易裏數；寫入期間 `holdUpdates()` |
| `testData.ts` | `clearTestData()`：測試章 + 測試點亮的地方同一個交易清走；清完沒有正式章的景點，背面的相片一起清走 | |
| `lit.ts` | 點亮的地方（M3）：`lightPlace`、`lightAtFix`（按位置點亮：誤差 ≤100m、人在哪一塊）、`useLit`（含讀取失敗 `error`）、`mergeLit`（真的蓋過測試的；同類留較早那次） | 只存地方編號 + 時間，不存位置 |
| `places.ts` | 地方的形狀（動態載入 `places.json`）；`placeAt(lat, lng)`：投影到地圖座標 → 點在多邊形內；不在任何地方裏時 150 米內算最近那個 | 每次查約 0.04ms |
| `catalog.ts` | 靜態資料：景點表 `SPOTS`、18 區 `DISTRICT_BASE`、地方名、景點 → 地方 `SPOT_PLACE`、`label` | 景點 → 地方用 `hkmap.json` 的 `spotPlace`（建圖時算好）；不 import 任何手機數據 |
| `progress.ts` | 進度：`useDistricts`、`useLitPlaces`（按點亮的 + 蓋過章的景點所在的地方）、`frac` / `Level` 按「亮了幾塊地方」、`useCountedStamps`（測試模式關時排除測試章）、`useProgressReady`、`reloadProgress` | 收集規則只在這裏改 |
| `face.ts` | 章面寫甚麼（區名、日子、No.、名字）：`faceOf` | 畫法在 `StampArt.tsx` |
| `locate.ts` | `startLocate()`：「先出結果，再悄悄變準」 | 第一個 ≤100m 的位置（約 1 秒）就交；1.5 秒有 ≤300m 也先交；4 秒交最好的；之後同一次按壓繼續讀，≤30m 或 10 秒停。`ACC_LIMIT=100`（誤差 >100m 不給蓋），`FIX_TTL=5 分鐘` |
| `range.ts` | 「站在這裏算不算到了」：到景點形狀（點 / 線 / 面）的距離 − 範圍米 − min(定位誤差, 50) | `MAX_COMP=50`。用戶看到的距離只有一種：到形狀本身的距離 |
| `radar.ts` | 選最近 10 個、算方向（上北下南，不用指南針）、對數壓縮距離、排版不重疊、章的尺寸（用 canvas 量真字寬） | 章的框必須落在整數像素（iPhone 半像素會令虛線缺邊） |
| `book.ts` | 印章冊分頁、`placeStamps`（章在紙上的位置；沒記位置的舊章按固定位置分散） | |
| `exif.ts` | 讀相片的拍攝時間（含時區，沒有就當香港時間）、GPS、定位誤差；JPEG 和 HEIC 都找「Exif\0\0」**＋後面緊接 TIFF 頭**（HEIC 開頭的 infe 盒也拼得出「Exif\0\0」，只認這幾個字會永遠讀不到 HEIC 原檔的位置；2026-12-13 修）；先只讀開頭 512 KB，開頭找不到 EXIF 才讀整張（有 EXIF 沒位置 = 拍的時候沒記位置，不再讀） | 相片不上傳、不存 |
| `pageTurn.ts` | 翻頁幾何：紙角拉到 P → 沿 C、P 的垂直平分線摺；正面 / 翻起那塊的多邊形（clip-path）、背面的鏡像 matrix、沿摺線的漸變（摺痕暗、紙頂柔光、下頁影子）；`clampCorner`（紙連着書脊不會被拉長：取範圍裏離手指最近的一點）；`followFinger`（向下拉時按已向左拉開多少慢慢放寬，免得在角落向下拉幾個像素，摺線就甩成對角線、半張紙突然翻起）；`foldedShare`（翻起了幾成，放手時用）；`mirrorFrame`（左右反過來的一格，翻回去用） |
| `album.ts` | 紀念冊擺法 `albumLayout`：1 張正中、2 張左右岔開（左朝左上、右朝右上）、3–6 張按固定位置；保持相片比例，角度按相片編號定（每次一樣）；超過 6 張（舊資料）排格子。一頁裏有任何一張人手擺過（`place`），全頁按記下的位置畫、不再自動重排，之後加的放紙中間疊在最上面（`freeLayout`）；`snapRot`（化成 ±180、接近水平吸正）；`tidyPlace`（放手：位置大小照放手時的樣子，只有整張拖出紙外才挪回露出 16 單位；`ph` = 紙實際露出來的高） |。**每一張相都一定按得到**（2026-12-14 Chris「下去的就上不來了」）：`reachableOrder` 畫之前再排一次次序——把紙切成 4 單位的格子，看每張相露出來的地方放不放得下一隻手指（36 單位見方，紙左下翻頁紙角不算）；由下而上一層層定：每層揀「其他未定的相全部壓在上面也還有手指位」的，能揀幾張就揀 z 最低那張（放最下面的不擋任何相、少一張壓着其他只會露得更多，所以只要有可行疊法一定找得到；本來可行就原樣不改）；怎樣疊都不行時，由少到多試收起哪幾張（同張數先收 z 低的）放最底，其他照樣排——看不見的張數是理論最少（400 組隨機擺法跟逐個疊法對照過）；6 張一般 1–3 毫秒。兩張都蓋滿整張紙時一定有一張看不見，靠「長按不動 = 換層」對調。`tidyPlace` 另外保證紙上至少剩 3 格見方（12 單位；斜放的相外框碰到紙、相片本身只剩小尖角時，一點點挪向紙中間）——**只管這麼小**：2026-12-14 曾要求 36 單位，拖到紙邊只剩 20 多像素的相片放手會被拉回一截，Chris 以為「彈回去」；現在只有剩不到約 15 像素（整張差不多拖出紙外）才挪回露出一小截。`freeLayout` 畫存下的位置時也過一次（疊放時的「按得到」仍先要 36、再 20、再 12 單位，`GRAB_K`）
| `useWidth.ts` | 量元素寬度（紙整張縮放用） |
| `photos.ts` | 紀念冊相片：`usePhotos(spotId)`（用到哪個景點才讀）、`addPhotos`（讀拍攝時間、按方向轉正、縮到長邊 1600 的 JPEG，連着拍攝那天的章）、`deletePhoto`、`savePlaces`（記下拖過 / 縮放過的位置：先改畫面，再只寫 `places` 表；寫不進就 2、4、8… 秒後再寫、回到前台再寫，**永遠不把畫面退回去**；未寫進的放在 `pending`，讀數據庫時蓋在上面）、`keepForUndo` + `restorePhoto`（拖去刪除後「復原」：刪之前先把相片讀進記憶體，復原時寫新的 Blob）、備份用的 `photosForBackup` / `photoFromBackup` / `putPhotos` | 每個景點最多 6 張（2026-12-13 由 12 減：一頁紙鋪得下） |
| `shareCard.ts` | 分享的內容（`mapContent` 地圖、`photoContent` 相片）和動作 `shareCard`（圖 + 一句帶網址的字；同時把網址複製好，複製最多等 0.8 秒；沒有分享選單就下載） | 要在按鈕的 onClick 裏直接叫分享（iPhone 限制），所以面板先把大圖畫好 |
| `shareStamp.ts` | 一枚章 → 透明底的圖（`stampContent`）；章面跟 `StampArt.tsx` 一樣，分開用 canvas 畫（SVG 變圖片後用不到網頁字體）。共用的幾何在 `face.ts`（`oct`、`fitName`） | 改章面要兩邊一起改 |
| `shareFrames.ts` / `shareArt.ts` / `shareOptions.ts` | 六款通用邊框 / 景點插畫邊框（`public/share-art/*.webp` + `src/data/share-art.json`，怎樣畫見 `design/share-art/README.md`）/ 面板裏有哪些可以揀、記住上次用哪一款（localStorage `lhk.shareFrame`） | 插畫不預先緩存，用到才下載，Service Worker 留最近 20 張（網址帶 `?v=檔案大小`，重畫過會重新下載） |
| `backfill.ts` | 補錄：`planBackfill`（相片位置落在哪些景點範圍、哪些地方，按景點分組，標出已蓋過 / 已補錄）、`writeBackfill`（補錄章 + 地方同一個交易，交易裏再查一次重複）、`deleteBackfill`（只刪補錄章；景點沒有別的章就連相片一起刪；點亮的地方不熄） | 相片沒記誤差時當 20 米；**相片記下的誤差 > 100 米不算**（跟現場蓋章同一條線）；香港範圍外的相略過；已亮的地方只算正式的（不算測試） |
| `backup.ts` | 備份檔格式、匯出（iPhone 用分享選單）、讀檔驗證、導入計劃 `planImport`、寫入 `importBackup`（章 + 點亮的地方同一個交易；計劃和寫入用同一套 `mergeLit` 規則；補錄章照樣「一個景點最多一個、已有章不補錄」；相片逐張解碼，壞的 / 寫不進的照實報幾張）。匯出時檔案由一段段文字拼成（`makeBackup` 的 parts，相片一張一段），不先拼成一條大字串；只匯出跟匯出的章同一批景點的相片 | 見第 6 節 |
| `friends.ts` / `friendsConfig.ts` | 朋友功能（M5）：身份、同步、邀請碼 / 伺服器網址（空着 = 關） | `read()` 在檔案一載入就跑，它叫到的都要是 `function`（用 `const` 寫在後面的話會悄悄讀成「沒有身份」，2026-12-28 試過） |
| `pictos.ts` | 8 個按類型的通用章面圖案（100×100 線條路徑）+ 尖沙咀鐘樓專屬 | 將被每景點專屬圖案取代（見第 12 節） |
| `updates.ts` | Service Worker 更新（2026-12-14 改）：新版在後台下載、接管，**絕不在用戶用着時重新載入**——打開後還沒碰過畫面才馬上換上，碰過就等下次打開；「我的」頁出現「有新版本，按這裏換上」可以自己換。新版開始下載時先 `preload()` 舊版用到時才載入的檔案（現在只有 places.json；**以後加 `import()` 要加進去**）。`holdUpdates()`：寫入期間連這兩種重新載入也延後 | |
| `testMode.ts` | 測試模式、假位置（localStorage） | |
| `install.ts` | 判斷平台（installed / ios / android / inapp / desktop）、安卓安裝事件 | |
| `nav.ts` | 跨分頁跳轉請求；底部四格的 `Tab` 型別 | |
| `useMapZoom.ts`（約 410 行） | 地圖捏合縮放 / 拖動 / 橡皮筋 / 慣性；`fit`（點區時鏡頭推進到它）、`flyHome` | 移動中只改 CSS transform，停下才重畫 viewBox |
| `where.ts`、`format.ts`、`mockData.ts` | 小工具（`where.ts` = Google 地圖導航連結）；假數據 | |

### `src/pop/`（立體書，2026-12-27）
自成一格，不碰章和用戶數據；怎樣造模型和貼圖見 `design/popup/README.md`。
- **兩個 App（2026-12-28，Chris 要兩個圖標並排比較）**：同一套代碼打包兩次，開關是 `src/lib/edition.ts` 的 `BOOKS`（打包時定死，`__BOOKS__`）。
  - 正式版 `/light-up-hk/`：沒有立體書（貼圖和圖標也不放進去）。舊網址 `?pop=s005` 轉去 3D 版。
  - 3D 版 `/light-up-hk/check/3d/`（`vite --mode 3d`，本機 `npm run dev:3d` → 5176）：自己的名字「點亮 3D」、圖標（`public/icon-3d/`）、Service Worker 範圍、資料庫（`light-up-hk-3d`）和 `OWN` 後綴的記錄，**不碰正式版的章**。放在 `check/` 下面，是因為手機裏存着的正式版從不接管 `/check/`，一定開得到。試用版一開就當在堅尼地城海旁（`TRIAL_SPOT`），蓋的都是測試章；`?at=off` 用真的定位。插畫用正式版那一份，分享出去的網址也是正式版。
  - **3D 版每次打開先問網絡拿最新的頁面**（Workbox `NetworkFirst`，4 秒拿不到才用存着的；頁面不進預先緩存，`updates.ts` 另外存一份給斷網用），所以不會像正式版那樣「碰了畫面就一直是舊版」，也不會自動重新載入。2026-12-28 Chris 一打開就碰畫面，停在有 bug 的舊版，以為沒修好，才改成這樣。
  - 將來定了用哪一邊：把 `BOOKS` 改成永遠 true（或刪掉立體書），`vite.config.ts` 的 `books` 分支、`TRIAL_SPOT` 一齊拿走。
- **3D 版的蓋章 = 打開立體書**：
  - 蓋章頁一打開，`PopOver` 就在下面看不見地造好書（`standby`；每一步重活之前用 `rest` 看手指是不是正在按壓，是就等）。壓到底那一刻 `setPage` 把封面換成那張紙、對準畫面位置；存好章 + 手指抬起就 `open()`，約 0.1 秒內接手（之後怎樣掀見下一條）。放手 7 秒還未造好就不彈，照舊停在蓋章頁。
  - 掀開（2026-12-28，`src/pop/sheet.ts` + `engine.ts` 的 `curl()`、`T_HOLD` / `T_LAND`）：① 停住 0.36 秒，3D 那張紙跟蓋章頁疊得差不到 1 像素、紙色一樣，淡入時只覺得旁邊的字淡掉；`PopOver` 等淡完、把下面那頁收起，才叫 `peel()` 放行（慢的手機就多停一點，不會掀到一半頓）。② 一張會彎的紙（73 行網格，每格沿着紙算彎度）由右下角翹起、捲着翻過去，背面印着整片天空。③ 1.7 秒立直，換成硬背板（位置、亮度一樣，厚度由薄長出來）。④ 紙片由遠到近一片片起，約 2.7 秒全部立好；電車和鏡頭比平時順延 0.5 秒（`T_LATE`）。紙片背面印同一幅畫（`backPrint`），立起途中不會露白。
  - 三個拖慢彈開的坑，都修了：郵戳臨時才造（顯示卡現場編譯，停約 1 秒）→ 先造好藏着，造書時全部東西先畫一次；章的「變乾」幾層紋理很重 → 有書就不畫，書沒彈出來 3 秒後才照舊變乾；同頁舊章疊着重畫 → 有書的景點每次都是乾淨的紙。
  - 開始動那一格的時間可以是負數（`requestAnimationFrame` 的時間比 `performance.now()` 早），不擋住書就永遠合着。
  - 把玩（一指轉、兩指放大、連按兩下還原、按電車再開一圈）：`PopOver` 停住觸摸事件不讓印章冊跟着翻頁，所以引擎在 `window` 收移動、放手一定要用 `capture`。2026-12-28 漏了，手機上只收到「按下」，轉不動也放不大（Chris 發現；電腦的滑鼠沒事，所以沒測出來）。`tools/check-trial.mjs` 現在用真的觸摸檢查這四樣。
  - 動畫途中隨時可以碰（Chris 2026-12-28：「應該我隨時都能觸碰屏幕只是動畫結束了才能玩」）：書跟着手指輕輕讓一讓（越拖越重），放手彈回，不打亂動畫；電車一停就能把玩，手指一直沒放的話直接接手。在印章冊打開的，一開始就能把玩。
  - 電車停下（`onSettle`）郵戳才落在書角，最下面淡淡出現「中西 1 / 5」。返回 = 直接回首頁。
  - 印章冊那一頁 = `PopPage.tsx`：打開好的書的圖（`still.webp`）+ 書角的郵戳（最新那次，按下面的日子換）。按一下由原位長成整個畫面，電車再開一圈。圖由 `tools/make-pop-still.mjs` 從真的書「拍」出來，改了模型要重拍，數字抄進 `spots.ts` 的 `still`。
  - 聲音：iPhone 只准在手指動作裏解鎖，所以 `PopSound` 由外面傳入，蓋章放手那一刻 `unlock()`。
- **給人試新版一律用 `check/try.html`**（例如 `check/try.html?at=s005`，網址後面的參數照搬）：手機開過這個網站就會先出舊版（離線副本），碰了畫面那次就一直是舊版。`/check/` 不經離線副本，由它先換好新版再跳過去。2026-12-28 Chris 在 Safari 直接開 `?at=s005` 就撞上舊版，被「先加到主畫面」擋住。檢查：`tools/check-trial.mjs`（扮 iPhone Safari，存着上一版，重演正式版和 3D 版，連斷網；隱藏 Chrome 第一次畫章紋很慢，要按久一點才蓋得成，跟真手機無關）。
- `PopView.tsx` 是接進頁面的元件（給景點編號就行）；`load.ts` 管引擎的 `import()`，`updates.ts` 的 `preload()` 會叫它（這次打開用過立體書才預先載入）。
- `engine.ts` 連 three.js 約 0.66 MB（gzip 167 KB），是獨立的 chunk，**不進預先緩存**；貼圖和模型在 `public/pop/<編號>/`（約 2.8 MB），看過才留在 `pop` 緩存。改了貼圖或模型，`spots.ts` 的 `v` 一定要 +1，不然手機一直用舊的（CacheFirst）。
- 閒着時一秒畫 30 格、放後台就停；平均一格慢過 38 毫秒才降清晰度（33 毫秒是 iPhone 省電模式本身的上限，不算慢）。
- iPhone 會收走後台頁面的 WebGL：先等系統還（three.js 自己重新上載），2.5 秒不還就由 `PopView` 重造一本打開好的。

### `tools/`（Node 腳本，打包前在本機跑，輸出入庫）
`build-spots.mjs`、`check-spots.mjs`（也核對每個景點都有地方、`places.csv` 的名字和區跟地圖數據一致）、`check-deps.mjs`（代碼分層，見上）、`spots-lib.mjs`（CSV 解析、距離、Overpass）、`find-spots.mjs`（OSM 地名搜索找候選座標）、`build-map.mjs`、`coast-lib.mjs`（海岸線連成陸地多邊形，18 區和地方共用）、`places-lib.mjs`（地方的核對 + 幾何，地圖和核對頁共用）、`build-places.mjs`、`picto-board.mjs`（圖案對比板）、`gen-files-doc.mjs`（生成 `docs/FILES.md`）、`decode_echarts_map.py`（舊，解碼最初的低精度區界，已不用）。

---

## 5. 數據

### 5.1 景點 `data/spots.csv`（真相來源）
87 個景點，18 區每區 3–6 個。欄位：`編號, 區, 小地名, 景點, 一句推薦, 緯度, 經度, 類型, 範圍, 範圍米, 座標已核對`。
- **`編號`（s001…）一旦用過就永遠不改、不重用**：手機裏存的章靠它認景點。新景點接着用下一個號，刪掉的號空着。
- `類型`：觀景 / 文化 / 海濱 / 行山 / 地標 / 街區 / 自然 / 海島（決定通用圖案）。
- `範圍`：空白 = 點；否則是 OSM 地物（`way/…` `relation/…` `node/…`，可多個；長山徑 `@米數` 只取景點座標附近一段；也可寫 `緯度,經度`）。`build-spots.mjs` 從 Overpass 取形狀，寫進 `spots.json` 的 `range: { r, points?, lines?, areas? }`。
- `範圍米`三檔（Chris 2026-11-19 定）：市區建築 / 街道 50、海濱 / 大公園 / 海灘 80、郊野 / 山徑 / 離島 150；只有中心點的村落另外放寬（茶果嶺 120、荔枝窩 200）。原則：「到了」＝ 站在那個地方或它門口。
- 2026-11-19 已用 OSM 逐個核對，Chris 在核對頁看過，全部 `座標已核對 = 是`。
- `npm run build` 會先跑 `check-spots.mjs`：CSV ↔ spots.json ↔ 核對頁數據、區名、座標對不上就失敗（防止改了 CSV 忘了跑 `npm run spots`）。
- Overpass 取形狀的緩存在 `tools/.cache/`（不入庫）。

### 5.2 全港地圖（2026-11-24 起由「地方」拼成）
- `data/hk18-official.geojson`：民政事務總署 18 區界（DATA.GOV.HK，含海面）。現在只用來補回選區沒有的陸地、和提供區名。
- `tools/build-map.mjs`：選區 − OSM 海岸線（`tools/coast-lib.mjs`，緩存在 `tools/.cache/osm-coastline.json`）→ 機場第三跑道歸回離島（東涌北）→ 郊區再切 → 補回民政署區界有、選區沒有的陸地（只有**落馬洲河套區**約 1.09 km²，歸 p091 新田 · 南生圍）→ 去掉 < 0.15 km² 的小島 → mapshaper 簡化（相鄰地方共用邊）→ 合併成 152 個地方 → 再合併成 18 區（所以區的外框和地方的邊是**同一條線**）→ 投影成 1000 寬的 SVG 路徑。
  - `src/data/hkmap.json`（約 178 KB，打包進主程式）：18 區路徑、每區有哪些地方、地方名、`spotPlace`（每個景點在哪個地方）、投影參數 `proj`。
  - `src/data/places.json`（約 293 KB / 壓縮後 100 KB，**動態載入**，不拖慢打開；Service Worker 一樣會緩存）：每個地方的路徑和名字位置。
  - 為甚麼改用選區拼：2026-11-24 逐區量過，選區界和民政署區界是同一套線，除了河套區只差幾百平方米的碎邊。用地方拼區，以後畫地方、撥雲見霧都不會有縫。
  - 景點座標落在別區（獅子山、魔鬼山、大棠楓香林在區界上）或水面（大美督、城門河）：`spotPlace` 用景點所屬區最近的地方（蓋章點亮的是那一區）；首頁按點時則按人實際站的位置。
- **Chris 特別強調**：地圖必須露出維港；選中某區的加粗描邊必須用「裁好海面之後」的同一條路徑，只描在區內側，完全貼合。
- `data/hk18-simplified.geojson`：最初的低精度區界（來自 ECharts），已不用，只留作參考。

### 5.3 M3「地方」（區內細分）
- `data/dcca2019.geojson`：選舉管理委員會 2019 年區議會選區 452 個（DATA.GOV.HK，`https://www.eac.hk/datagovhk/dc2019/DCCA2019.json`），已由香港 1980 方格網（EPSG:2326）轉成 WGS84，含海面。全部核對落在自己的區（選區代號首字母 = 區代號）。2023 年改制後只剩 44 個太粗，所以用 2019。
- `data/places.csv`：152 個「地方」（`編號 p001–p152, 區, 地方, 選區`），每個由若干選區合併。編號規則同景點：**上線後永不改、不重用**（未上線前還可以改）。
- `data/place-splits.csv`：郊區大選區用經緯度長方形再切（大嶼山南 → 大澳 / 昂坪 / 長沙 · 貝澳 / 梅窩、東涌炮台舊谷歸東涌；赤柱及石澳 → 赤柱 / 石澳 · 龍脊 / 大潭；西九文化區從尖沙咀西切出；蝴蝶灣海灘歸屯門碼頭；沙打 → 打鼓嶺 / 沙頭角 · 鹿頸 / 荔枝窩 · 吉澳；塔門 · 東平洲、橋咀洲 · 鹽田梓兩個島組）。切線是直的。
- `tools/places-lib.mjs` 核對（每個選區恰好用一次、區對得上）+ 裁海面 → 再切；`build-map.mjs`（App）和 `build-places.mjs`（核對頁，`public/check/places-data.js` 約 1.4 MB，簡化得比較細）共用。
- Chris 2026-11-22 看過核對頁：地名沒問題。79 / 152 個地方沒有景點（所以要「選 B」：按點時順手點亮所在那一塊）。

### 5.4 景點專屬圖案（點陣圖已畫完，待描向量）
- 現在章面用 `src/lib/pictos.ts` 的 8 個通用圖案（按類型）+ 尖沙咀鐘樓專屬。
- 已用 Gemini 網頁版按 `design/gemini/prompt.md`（英文畫圖說明，87 個景點逐個寫了要畫甚麼）一張張畫完（2026-11-24），參考圖 `design/gemini/reference-clock.png`。成品 `design/gemini/out/sNNN.jpg`（早期 2048×2048，之後 1024×1024），逐張狀態和跟說明書不同的地方見 `design/gemini/out/README.md`。
- **描線（2026-12-10 試做，2026-12-28 重寫）**：`tools/trace-picto.mjs` 把圖描成粗細一樣的中線：800 × 800 黑白 → Zhang-Suen 細化 → 拆成「交叉點 + 線段」→ 剪毛刺、在交叉點把方向一致的兩段接回一條 → 找尖角，尖角之間用直線或貝茲曲線貼上去（差一點點就水平 / 垂直的拉正）→ 縮進 100 × 100 格子、底部貼齊。寫進 `src/lib/pictos-traced.ts`（自動生成，約 230 KB，只在內部預覽頁 `?stamps=preview` 動態載入，**還沒用在正式的章上**，等 Chris 看過）。不加編號 = 全部重描（4 條線程，約 7 秒）；`--sheet` 出總覽 `design/gemini/traced-sheet.png`。Gemini 頁面截圖存成原圖用 `design/gemini/take.mjs`。章面可以用 `FaceData.pictoPath` 指定圖案的線條。舊版的毛病：弧線一折一折、圈形的線整截不見（量「點到直線」時當成無限長的直線）。
- 章面的凸紋 / 濕墨 / 乾墨都用同一個幾何，所以不能直接貼點陣圖，要用線條路徑。

### 5.5 數據來源與授權
- OpenStreetMap（海岸線、景點形狀）：ODbL，App 和核對頁要標「© OpenStreetMap 貢獻者」（`hkmap.json` 的 `source` 欄已寫）。
- DATA.GOV.HK（民政署區界、選管會選區界）：政府開放數據條款；選管會聲明選區圖只適用於 2019 選舉，以其公布為準。

### 5.6 朋友（M5，2026-12-28 寫好，**未開通**）
- 開關：`src/lib/friendsConfig.ts` 的網址空着 = 整個功能不出現（`?mock=1` 除外）。開通步驟、規矩、檔案清單見 **`supabase/README.md`**。
- 沒有帳號：手機產生 256 位密鑰（localStorage `lhk.friends`，跟着備份檔走），伺服器只存 SHA-256。表放在不對外的 `lhk`，開了 RLS、沒有任何放行的規則；App 只能叫 8 個 `public.friends_…` 函數。
- 送出去的只有名字、亮了哪些區、哪些區全亮了（`friends.ts` 的 `shownOf`，只算真的章和地方）。沒按過「好」之前一個請求都不發。
- 直接用 `fetch` 叫 `/rest/v1/rpc/…`，沒有裝 supabase-js（只用到幾個請求，不值得多一個套件）。沒有用 `import()`，不用加進 `preload()`。
- iPhone 的瀏覽器和主畫面 App 分開存：在瀏覽器打開邀請連結時只顯示邀請碼和「加到主畫面」的做法，不在那裏開身份。

---

## 6. 手機本地數據模型（改動要非常小心：關係到用戶已經蓋的章）

### 6.1 IndexedDB
- 數據庫 `light-up-hk`，**版本 5**（`src/lib/db.ts`）：表 `stamps`（keyPath `id` 自增），索引 `spotId`、`uid`（unique）；表 `lit`（keyPath `place`，v3 加）；表 `photos`（keyPath `uid`，索引 `spotId`，v4 加，2026-12-13 在預覽瀏覽器用真的 v3 數據庫升過，章和地方完整保留）；表 `places`（keyPath = 相片 `uid`，索引 `spotId`，值 `{ uid, spotId, place }`，v5 加，2026-12-14）：紀念冊人手擺過的位置。**為甚麼分開存**：以前位置放在相片記錄裏，每擺一次要連相片 Blob 一起 `put`；iPhone 重寫從 IndexedDB 讀出來的 Blob 會間歇失敗（WebKit bug 235687「Blobs retrieved from IndexedDB and re-saved」，Apple 論壇也有人說 update 有時報 Error preparing Blob/File data），失敗後舊代碼重讀數據庫、整頁相片退回上次的位置——就是 Chris 說的「拖動後直接彈回去，每張都會、有時候」。**規則：不要 put 從數據庫讀出來的 Blob**（要寫回就先 `arrayBuffer()` 再 new Blob）。舊記錄裏的 `place` 照讀（`places` 沒有那張時用），不用遷移；刪相片 / 清測試章 / 刪補錄章時連 `places` 一起刪；備份照舊把位置放在每張相片的 `place`（`allPhotos` 合併兩個表）。v4 → v5 2026-12-14 在預覽瀏覽器用真的 v4 數據庫（1 章 3 相、相片記錄裏有位置）升過：位置照舊顯示、拖完寫進 `places`、相片記錄沒被重寫、重開位置一樣、模擬 places 寫入失敗畫面不動且之後自動補寫。v1 → v2 時給舊章補 `uid`；v2 → v3 只加 `lit` 表（2026-11-24 在預覽瀏覽器用真的 v2 數據庫測過，舊章完整保留）。
- `lit` 記錄：`{ place: 'p021', at: 第一次亮的毫秒, test?: true }`。一個地方一條；**不存位置**。真的去過蓋過測試的；同類留較早那次（`mergeLit`）。
- `photos` 記錄（紀念冊，M4）：`{ uid, spotId, stampUid?（連着哪一次來）, at（拍攝時間）, added, w, h, place?（在紀念冊那一頁人手擺過的位置：中心 x / y、闊 w、角度 rot、疊放次序 z，紙的邏輯尺寸；2026-12-13 加，可有可無，不用升數據庫版本，備份照樣帶着）, blob（JPEG，長邊 ≤ 1600）}`。只有蓋過章（含補錄）的景點才有；每個景點最多 6 張（2026-12-13 由 12 減；舊資料或兩部手機合併可能超過，擺法照樣排得下）；刪相片不動章。
- 「亮了的地方」= `lit` 表（測試的只在測試模式開着時算）∪ 蓋過章的景點所在的地方（由章推出來、不另存，所以 M3 之前的章也照樣點亮）。
- 記錄（`Stamp`，`src/lib/stamps.ts`）：

| 欄位 | 說明 |
|---|---|
| `id` | 本機自增編號，只在這部手機有意義（不入備份） |
| `uid` | 全球唯一身份碼，跨手機 / 備份 / 以後同步都不變；導入按它去重 |
| `no` | 第幾枚（章面 No.），蓋的時候在寫入交易裏數，以後不變；測試章不佔號；補錄章是 0（`takesNo()` 判斷佔不佔號） |
| `spotId` | 景點編號（s001…） |
| `spotName`、`district` | 蓋章當時的景點名 / 區名**快照**（景點以後改名，舊章照舊顯示） |
| `at` | 蓋章時間（毫秒） |
| `lat`、`lng`、`acc` | 蓋章時的位置和誤差（米）；測試章沒有 |
| `test` | 測試章 |
| `backfill` | **補錄章**（M4，2026-12-13）：從相簿照片的位置補回以前去過的地方，不是現場蓋的。章面虛線、寫「補錄」、`no` 是 0、`at` 是照片拍攝時間、`lat`/`lng` 是照片位置、沒有 `px`/`py`。一個景點最多一個；已有現場章的景點不補錄。算「去過」（進度、地方點亮） |
| `px`、`py`、`rot` | 章蓋在紙上的位置（0–1）和角度；印章冊照着重現 |

- 有第一個正式章時才申請 `navigator.storage.persist()`。
- **iPhone 注意**：Safari 和主畫面 App 的儲存是分開的；系統在後台會關掉數據庫連接（已處理斷線重開）；長期不打開可能被系統清（所以有備份）。

### 6.2 備份檔（`src/lib/backup.ts`）
- 檔名「點亮香港備份-YYYY-MM-DD.json」，格式 `{ format: 'light-up-hk/stamps', version: 4, ... stamps: [ Stamp 去掉 id ], lit: [ { place, at, test? } ] }`；測試章 / 測試點亮的只在測試模式開着時才匯出。**v1（沒有 lit）、v2 照樣能還原**；比 App 新的版本拒絕。v3（2026-12-13）只多了補錄章（`backfill: true`、`no: 0`）；v4（同日）加 `photos: [ { uid, spotId, stampUid?, at, added, w, h, data: base64 JPEG } ]`，相片導入時在章的交易之後另外寫（按 uid 跳過已有的），檔案上限放寬到 300 MB；相片要在按「匯出」之前先轉好 base64（iPhone 只准按了馬上分享），所以備份卡打開時就準備，按鈕先寫「準備相片中…」；舊版 App 讀到 v3 會說來自較新版本（不然會把 `no: 0` 當壞資料）。重新編號只算佔號的章（`takesNo`）。
- iPhone 用分享選單（`.json` 不給分享就退成 `text/plain`），其他平台直接下載。
- 導入：先講清楚「這份有幾個章、手機裏已有幾個、會加入幾個」，按了才加；**只加不刪不覆蓋**（按 uid 去重）；兩邊各自從 No.1 數起而撞號時，全部正式章按蓋章時間重新編號（導入前就說明）。壞檔 / 別的檔 / 新版本的檔都拒絕，不導入半份。
- 導入時章和地方在同一個交易裏寫（要麼全進，要麼全不進）；只有地方是新的也可以導入。

- 2026-12-28 起可以多一項 `friends`（朋友功能的密鑰和名字，用過才有）。**沒有升版本號**：舊版 App 不認得就略過，章照樣還原得到。

### 6.3 localStorage 鍵
`lhk.lastBackup`（上次備份時間，只記在這部手機）、`backup-hint-hidden-until`、`install-hint-hidden-until`、`test-mode`、`test-fake-location`、`lhk.stampGuided`（蓋成功過一次後不再顯示按壓指引）、`lhk.friends`（朋友功能：密鑰、名字、朋友的地圖）、`lhk.friendsSeen`（上次看到朋友亮了哪些區）、`lhk.mapSeen`（地圖上次顯示時亮了的地方；之後新亮的那一塊打開地圖時墨暈開一次，`src/lib/mapSeen.ts`）、`browser-stamp-ok`（舊版用過，已不用）。

---

## 7. 核心流程

1. **讀位置**（首頁按正中一點）：`startLocate` 開 `watchPosition`；第一個夠用的位置一到就交給 `HerePage`（約 1 秒），雷達浮現；同一次按壓裏繼續變準，只在後台更新能不能蓋、距離。超過 4.5 秒沒有位置，正中下面淡淡寫「訊號比較弱，再等幾秒」。失敗時也浮現抬頭和導航，正中寫原因。
2. **雷達**：`radarSpots` 選最近 10 個（已在範圍裏的最近那個落在正中，大一號實心紅章「你已到達」）；`layoutRadar` 按真實方向、對數壓縮距離放，放不下挪到最近空位，一定不疊。長條章只分兩種：可以蓋 = 白文實心紅；其他不管去沒去過 = 墨藍虛線框（2026-11-23 起；印泥紅只表示「現在可以蓋」）。按一下底部出小卡片（名字、距離、蓋過幾次 · 看印章冊、「帶我去 ›」= Google 地圖導航到範圍內最近一點，或「蓋章」）。
3. **蓋章**：按「你已到達」→（iPhone 瀏覽器：只彈「先加到主畫面」）→ 全屏蓋章頁 → 按住 0.7 秒 → 壓到底「咔嗒」→ `addStamp` 寫入 → 濕墨約 20 秒內不均勻變乾。自動更新不會在用戶用着時重新載入（見第 9 節）。
4. **看章 / 看地圖**：印章冊（每景點一頁，按第一次來的先後；疊章可「逐個看」）、區詳情（這區的地方：亮了的墨色；每行最近那枚小章，按一下跳印章冊）、地圖（M3 起：亮了的地方一塊塊塗墨藍 34%，一區全部亮了整區變印泥紅；點區時淡淡畫出分塊）。
5. **點亮地方**（M3）：首頁按點那一次讀位置結束時（`onDone`，用最準的位置），誤差 ≤ 100 米就 `placeAt` → `lightPlace`（假位置的是測試的）。不加字、不加按鈕，地圖上悄悄變色。
6. **更新**：`registerType: 'autoUpdate'` + `virtual:pwa-register`；新版在後台下載、接管，**絕不在用戶用着時重新載入**（打開後還沒碰過畫面才馬上換上，否則下次打開才換；見第 9 節）；回到前台檢查更新；`holdUpdates()` 期間延後。`/check/` 不進離線副本（`navigateFallbackDenylist`）。「我的」頁顯示版本（`__BUILD__` = 提交號前 7 位 · 香港時間打包時間），用來確認手機跑的是哪一版。

---

## 8. 設計系統（違反會被 Chris 退回）

- **風格**：「方案 A · 遊歷護照」：米色護照內頁、墨藍線條、印泥紅。設計稿 https://claude.ai/artifact/3JS8mZ6aUkQ259GyMQt8Es 。`design/screens/` 的舊截圖只作結構參考；和風金雲（第 6 屏）已放棄。
- **三墨規則**：紙 `#F3EDDF` / 卡片 `#FBF8F0`（約 60%）；墨藍 `#2D3E5C`、正文 `#1E2B3C`、次要 `#5C667A`、細線 `#C1C1BE`（約 30%）；印泥紅 `#B9473A`（約 10%，只用於蓋章按鈕、可蓋章、已集齊的區）。**不要加第四種顏色（包括金色）**；不要用半透明紅（淡出會變粉）。
- **字體**：Noto Sans TC（正文）、Noto Serif TC（標題、印章）。
- **文字**：介面一律**港式繁體**，地名用香港官方寫法（鰂魚涌、東涌、啟德、筲箕灣）；不要出現簡體字。
- **少文字、用頁面引導**（Chris 2026-11-20）：高級感；不加「就快到了」「繼續按住」之類的引導文字，不加進度條。一切只為蓋章服務。
- **章面**：八角入境章：「區名 · 已抵達」、年份 + No.、大字「月·日」、景點名、左邊一個簡筆圖案。線條銳利乾淨，不要手工毛邊。
- **圖案畫法**（照原型尖沙咀鐘樓）：畫一個具體、認得出的香港東西；一個居中豎直的主角，幾何形一層層搭；一兩個小細節；同一個底座（地平線 + 兩行水紋 / 直線）；筆畫少；縮到 66 像素還認得出。

---

## 9. 構建、部署、版本

- `.github/workflows/deploy.yml`：推送 `main` 或手動觸發 → Node 26 → `npm ci` → `npm run build`（`BASE_PATH=/<倉庫名>/`）→ 上傳 `dist` → GitHub Pages。
- `vite.config.ts`：`base` 由 `BASE_PATH` 決定（本機 `/`）；`npm run build` 打包兩次（正式版 + `--mode 3d` 放進 `dist/check/3d/`）；`__BUILD__` 版本標記；PWA manifest、圖示、Workbox（`/check/` 不攔截、字體運行時緩存）。
- **推送 = 上線**：手機 App 打開時在後台下載新版、新版接管，但**不會在用戶用着時刷新**（2026-12-14 前會：下載完幾秒就整頁重新載入，不管在哪一頁都跳回首頁的一點，Chris 說是最大的 bug）。打開後還沒碰過畫面就馬上換上（畫面一樣看不出來）；碰過就等下次打開，或在「我的」頁按「有新版本，按這裏換上」。所以叫 Chris 試新版：打開後先別碰、等十秒左右，再去「我的」頁看版本號；不對就把 App 從後台劃走再打開。
- 只改 `docs/`、`design/`、`*.md` 的推送**不部署**（`deploy.yml` 的 `paths-ignore`）：以前每晚的文檔提交也會打包出一個「新版本」，每部手機都要下載一次。
- 只有 `main` 一個分支，直接提交；沒有 PR 流程。提交訊息英文，結尾帶 `Co-Authored-By` 行（見提交歷史）。

---

## 10. 測試與驗證

- `npm run build` 裏的自動檢查：`check-spots.mjs`（數據一致）、`check-deps.mjs`（依賴方向）、`tsc --noEmit`（類型）、`npm test`。任何一項不過，CI 就不部署。
- **自動測試（2026-12-27，`tests/`，用 Node 自帶的測試工具 + Vite 轉譯，跑 `src/lib` 真正的代碼）**：
  - `tests/phone.mjs`：「假手機」，每條測試一部全新的（`fake-indexeddb` 模擬數據庫，只在開發時裝，不進 App）。
  - `tests/data.test.mjs`：No. 怎樣數、數據庫由 v1～v4 升上來、備份 → 新手機還原（連相片和擺過的位置）、重複還原、兩部手機合併撞號、舊版備份、壞檔 / 斷了一半 / 太新的檔、清測試章、刪補錄章。
  - `tests/range.test.mjs`：點 / 線 / 面的距離、外擴和誤差補償；87 個景點逐個核對（站在上面蓋得到、2 公里外蓋不到、外擴在三檔之內，特地放寬的三個另列）。
  - `tests/friends.test.mjs`（2026-12-28）：`supabase/setup.sql` 原封不動放進真的 Postgres（PGlite，`tests/friends-db.mjs`）跑：App 的身份碰不到表、不是朋友看不到、邀請碼過期 / 用滿、移除、離開；再用幾部假手機接上去走一遍（`reopen()` = 關掉 App 再打開）。故意弄壞 7 處 SQL，全部抓得到。
  - 改數據庫版本、備份格式時：**先在 `data.test.mjs` 加一條「由上一版升上來」和「上一版備份還原得到」**，再改代碼。
  - 寫好時用 13 處故意弄壞的代碼試過，全部抓得到。測不到的：iPhone 自己的毛病（後台斷線、相片 Blob 寫入失敗、分享選單）、介面、手勢。
- 改介面後的驗證方式：本機 `npm run dev` / `preview` + 瀏覽器（手機尺寸 375×812）+ 上面的網址參數；動畫 / 時序問題用 JS 每 10ms 取樣（例如記錄每個章的透明度、DOM 增刪）。
- **真機才能測的**：iPhone 的長按、儲存分離、震動、半像素、Safari 動畫細節——電腦 Chrome 測不出來（見第 11 節）。每次改這些都要 Chris 在 iPhone 主畫面 App 上確認，並先看「我的」頁版本號是新的。
- 實地測試（M2 第 6 步）2026-11-23 Chris 說測完（清單在 DECISIONS.md）。

---

## 11. 已知的坑（大多是 iPhone）

| 現象 | 原因 | 現在的處理 |
|---|---|---|
| 長按蓋章時彈「儲存圖片」、按壓被取消 | iOS 把 SVG 當圖片；中途 `pointercancel` | 透明 `.sp-hit` 層 + 只用 touch 事件 + `-webkit-touch-callout: none` |
| iPhone 瀏覽器（未加主畫面）蓋不了章 | 長按被系統搶走；而且瀏覽器和主畫面 App 分開存章 | 一律要求先加到主畫面 |
| 虛線章框缺一邊 | 章落在半個像素上；模糊濾鏡在圖層邊上裁一條 | 雷達中心、章的位置和尺寸全是整數；模糊做在大一圈的 `.ink` 層 |
| 章「虛一下、消失、再浮現」 | `delay + fill: 'backwards'` 在 iPhone 上等待期間不透明，CSS 淡入先顯示 | 等待寫進關鍵幀，並關掉那幾個章的 CSS 淡入 |
| 從後台回來讀寫章失敗 | iOS 關掉 IndexedDB 連接 | 斷線重開 |
| 首頁藏起來時量到 0，章滑來滑去 | 切分頁時元素寬高為 0 | 量到 0 就不理 |
| iPhone 瀏覽器不支援網頁震動 | — | 只在安卓震 |
| 打開 App、按了點、出了結果，幾秒後整頁刷新跳回一點（不管在哪一頁；2026-12-14 Chris） | 舊設定（vite-plugin-pwa `autoUpdate` 的預設）：新版 Service Worker 一接管就 `location.reload()`；每次推送（連每晚的文檔提交）都會觸發，所以幾乎每次打開都撞上 | `updates.ts`：只在打開後還沒碰過畫面時換上，否則等下次打開；舊頁面在新 Service Worker 底下照樣能用（先 `preload()` 用到時才載入的檔案）；文檔提交不部署。測試：預覽裏開着頁面、重新打包、`reg.update()`——碰過畫面的不刷新、結果還在；沒碰過的約 4 秒內悄悄換上；下次打開直接是新版 |
| Claude 預覽窗格隱藏時 `requestAnimationFrame` 不跑 | 背景頁 | 測試時改用 `setTimeout` 計時 |
| Claude 預覽窗格報「An unknown error occurred when fetching the script」、離線功能註冊不到 | 窗格本身的限制（連無關的檔案都註冊不到，2026-12-27） | 不是 App 的問題；要測離線用 `design/popup/live.mjs`（獨立的隱藏 Chrome 開正式網址） |
| 機場第三跑道被劃進屯門區 | 官方界畫於填海之前 | 地圖和地方腳本都歸回離島（`AIRPORT_IN_TUEN_MUN`） |
| 補錄 / 紀念冊揀相：按「完成」後相簿停住，每張要等幾秒（Chris 2026-12-13：1 張 3–5 秒、2 張約 10 秒） | iPhone 那邊，不是我們：WebKit（`WKFileUploadPanel.mm`）**逐張**向系統要全尺寸相片（`_processPickerResults` 一張完了才下一張），全部準備好才關上相簿、一次過交給網頁；網頁不能「只要位置」。內部設定 `PhotoPickerPrefersOriginalImageFormat` 預設關，所以一律拿「兼容格式」（HEIC 轉 JPEG）；相片在 iCloud（「最佳化 iPhone 儲存空間」）還要先下載原相。我們自己讀很快：電腦上 40 張（228 MB）讀位置 89 毫秒、對景點 20 毫秒 | `accept="image/*"`（列明格式一定轉 JPEG，image/* 只在那個設定開着時才交原檔，不會更慢）；說明文字講清楚「相簿會停住一陣、按一次就好、同一個地方揀一張就夠」；測試模式顯示每步耗時。網頁讀不到整個相簿，「一鍵導入」做不到（見路線圖 M4 第 1 步） |

---

## 12. 決策記錄（摘要；原話和經過見 DECISIONS.md）

| 日期 | 決定 | 理由 |
|---|---|---|
| 11-17 | PWA，不上架 App Store；全部免費方案；GitHub Pages | 先做給自己和朋友玩；不花錢 |
| 11-17 | 定位只在按按鈕時讀一次；不做排行榜、積分 | 省電、私隱；Foursquare 的教訓 |
| 11-18 | 風格「遊歷護照」+ 三墨規則；放棄和風金雲 | Chris 選定 |
| 11-18 | 蓋章 =「鋼印凸紋」，手指就是印章，按住 0.7 秒 | 招牌瞬間 |
| 11-18 | 地圖用官方區界、裁海面、描邊貼合內側 | Chris 強調 |
| 11-19 | 範圍按真實形狀 + 三檔外擴 + 補誤差最多 50m；誤差 >100m 不給蓋 | 「到了」＝站在那裏或門口 |
| 11-19 | 先用 8 個按類型的通用圖案，之後換每景點專屬 | 先上線再精修 |
| 11-20 | 首頁 = 空白紙 + 一點（雷達），長條章只有字；底部四格導航 | 少文字的高級感 |
| 11-20 | 讀位置「先出結果再變準」 | 室內等 4–10 秒太慢 |
| 11-20 | 印章冊「翻頁護照」，目錄是完整一頁 | Chris 選甲 |
| 11-20 | 不加回「就快到了」；不做「一頁滿了續頁」；景點下架真碰到再說 | 不為不現實的場景加功能 |
| 11-20 | iPhone 瀏覽器一律要先加主畫面才能蓋 | Chris 實測蓋不了 |
| 11-20 | M3：用戶只管蓋章；沒有景點的地方「按點時順手點亮」（選 B）；區的顏色按「亮了幾塊」；地方不設章 | 大部分地方沒有景點 |
| 11-22 | 雷達的章一出來就定住，精確位置只在後台用 | 雷達只是大概方向 |
| 11-22 | 每景點專屬圖案用 Gemini 生成 | 87 個人手畫不現實 |
| 11-23 | 雷達長條章只分「能蓋（實心紅）/ 不能蓋（虛線）」，去掉「蓋過 = 紅框」 | 紅色只表示一件事；蓋過幾次在小卡片看 |
| 11-24 | 區界改由「地方」（選區）拼成，補回落馬洲河套區 | 兩套界線實測幾乎一樣；地方和區要完全貼合 |
| 11-24 | 點亮用最後最準的位置、誤差 ≤ 100 米；只存地方 + 時間 | 免得亮錯隔壁；私隱 |
| 11-24 | 地圖畫法選 B：亮了的地方一塊塊畫出來（取代 11-20「區按亮了幾塊算深淺」） | 整區變深會誇大（長洲一個章，整個離島區變灰） |

### 路線圖（截至本文更新日）
- **M2 蓋章**：全部完成（2026-11-23 實地測試，朋友試過）。
- **M3**：第 1 步「地方」數據完成且 Chris 已看。**第 2 步（2026-11-24 上線）**：地方圖（`places.json`，區由地方拼成）+ 點亮記錄（IndexedDB v3 `lit` 表、備份 v2）+ 首頁按點時順手點亮 + 地圖按地方上色 + 區詳情列出地方。地圖畫法 Chris 選了 B：亮了的地方一塊塊塗墨藍，一區全亮才紅，點區時淡淡畫出分塊（放棄 A「整區按幾成變深」）。**第 3 步（2026-12-10）**：點區鏡頭推進；霧（撥雲見霧）決定不做——重複表達去沒去過、每次點都要多等、調性像遊戲，理由見 CLAUDE.md。**M3 完成。**
- **景點專屬圖案**：Gemini 已畫完 s001–s087（s023 是參考圖，2026-11-24）；同晚 Chris 指出 8 張認不出，已重畫 6 張；2026-12-28 重畫 s074、s078，並把 8 張太密的畫簡單（s012、s027、s034、s075、s082、s083、s084、s087）。全部描成向量，等 Chris 看（s043 也等他點頭）。
- **M4**：補錄（2026-12-13）、照片紀念冊（2026-12-14）已上線；分享面板 2026-12-16 上線，等 Chris 在 iPhone 試；景點插畫邊框 87 個景點全部畫好（2026-12-28）。**M5** 朋友：代碼、數據庫、測試都寫好（2026-12-28），等 Chris 看樣子、開 Supabase 帳號，見 5.6。
- **未決**：改名（App Store 已有 ExploreHK）；景點數量要不要加（觀塘、葵青、沙田景點少）。

---

## 13. 技術債、風險與建議（給接手者）

1. **介面和手勢沒有自動化測試**（存儲、備份、範圍 2026-12-27 起有，見第 10 節）。之後值得補：`radar.ts` 的排版（不重疊、整數像素）、`album.ts` 的疊放次序（每張相都按得到）、`exif.ts`。
2. **大組件**：`StampPage.tsx`（約 570 行，蓋章互動本身是一個整體，沒有拆）、`useMapZoom.ts`（約 380 行）。改之前先讀頭部註釋；時序相關的狀態（`basis` vs `fix`、`arrivedRef`、`holdUpdates`）是踩過坑才這樣寫的。
3. **IndexedDB 是用戶唯一的數據**。任何 schema 改動都要寫遷移、保持舊備份能導入；先在 `?mock=1` 以外的真數據上測升級。M3（v3）已經加了 `lit` 表。
4. **iPhone 行為只能真機驗證**，電腦 Chrome 通過不代表 iPhone 沒問題。
5. **`docs/DECISIONS.md` 很長**（決定的原話都在裏面），不用通讀，用關鍵字搜。本文第 12 節是摘要。
6. **地方數據**：區界由地方拼成（見 5.2）；`places-data.js` 1.4 MB 只給核對頁；App 用 `places.json`（動態載入）。郊區切線是直的長方形。地圖去掉了 < 0.15 km² 的小島，站在那些小島上要靠「150 米內算最近的地方」。
7. **景點專屬圖案**：Gemini 輸出是點陣 JPEG，要描成線條路徑才能進章面；Gemini 網頁版有每日額度、偶爾整個請求消失或只回 SVG 代碼（見 `design/gemini/out/README.md` 的做法備忘）。
8. **數據來源依賴**：Overpass / Nominatim 只在跑腳本時用（有緩存）；App 執行時不依賴任何外部服務（Google Fonts 除外，已做運行時緩存）。
9. **沒有錯誤上報 / 分析**（刻意不加，私隱優先）。用戶問題靠 Chris 截圖；測試模式下蓋章頁頂部有一行除錯記錄（版本號 + 每一步）。

---

## 14. 外部資源與帳號

- GitHub：`kris000601-cpu/light-up-hk`（Chris 的帳號），Pages 自動部署。
- 設計稿 / 討論畫布（claude.ai Artifacts）：A 風格 https://claude.ai/artifact/3JS8mZ6aUkQ259GyMQt8Es ；印章冊三版 https://claude.ai/artifact/MszASkLYur5qyC1w8ZKfrG ；舊「印台」首頁 https://claude.ai/artifact/SACKvFj29qkqdHtcDnazB2 （已取代）；最初設計稿 https://claude.ai/artifact/RLSbwBJfTpvLqD4hMLspm7 。
- Gemini 網頁版（Chris 的 Google 帳號，在 Claude 內置瀏覽器裏已登入）：全代碼審查對話 https://gemini.google.com/app/efe1908afa46070c ；景點圖案對話 https://gemini.google.com/app/7d1db0edfc8a91bc 。
- 開放數據：DATA.GOV.HK（民政署區界、選管會 2019 選區）、OpenStreetMap（Overpass、Nominatim）。

---

## 15. 與 Chris 合作

- Chris **沒有開發和設計經驗**。每一步要說明做甚麼、為甚麼；要他動手的（裝軟件、開帳號、手機測試）寫清楚步驟；要他檢查時直接附完整網址。
- 跟他溝通用**簡體中文**；App 介面一律港式繁體。
- 他記不住整體進度：每步收尾要說「現在在哪、下一步」，並更新 CLAUDE.md「現在在哪」。
- 他重視：高級感、少文字、iPhone 上的細節（像素、閃爍、手感）。設計類需求先對齊喜好、出多個方案；先質疑問題定義，不要只照字面做。
- 外部模型審查用他電腦上的 Antigravity 桌面 App（Gemini 4 Carbon，思考 High），直接打開項目文件夾讀；網頁版打包上傳是舊做法。

---

## 16. 這份文件怎樣維護

- 改架構、數據格式、存儲 schema 的人，在同一個提交裏更新本文對應章節；加了 / 刪了文件就跑 `node tools/gen-files-doc.mjs` 重新生成 `docs/FILES.md`。
- 決定的經過寫進 `docs/DECISIONS.md` 最下面。
- 每晚自動更新文檔的排程 2026-12-27 停了：它要人批准每一步，半夜沒人按，跑了 26 次一次都沒寫成。
