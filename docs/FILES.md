# 文件清單（自動生成）

> 由 `node tools/gen-files-doc.mjs` 生成，不要手改。說明取自 `tools/gen-files-doc.mjs` 的 NOTES 或文件開頭註釋。
> 共 292 個受版本控制的文件。不入庫的：`node_modules/`、`dist/`、`tools/.cache/`（OSM 緩存）、`tmp-review/`（審查用打包，見 .git/info/exclude）。


## .claude/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `.claude/launch.json` | 307 B | 18 | Claude 桌面 App 預覽窗格用的 dev / preview 伺服器設定 |

## .github/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `.github/workflows/deploy.yml` | 904 B | 44 | 每次把代碼推送到 main 分支，GitHub 就會自動打包並發佈到 GitHub Pages |

## （根目錄）

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `.gitignore` | 72 B |  | 不入庫：node_modules、dist、tools/.cache 等 |

## Claude outputs/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `Claude outputs/*` | 12 KB | 2 個文件 | M0 時期的設計文件副本（早期產物，已不用） |

## （根目錄）

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `CLAUDE.md` | 49 KB | 76 | 給 AI 助手的項目規則 + 路線圖看板（每個決定的原話和日期） |

## data/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `data/dcca2019.geojson` | 2.6 MB | 1 | 選管會 2019 年區議會選區 452 個，已轉 WGS84，含海面（M3 地方的底子） |
| `data/hk18-official.geojson` | 778 KB | 19204 | 民政事務總署 18 區界（DATA.GOV.HK，含海面） |
| `data/hk18-simplified.geojson` | 82 KB | 1 | 最初的低精度區界（ECharts），已不用，只作參考 |
| `data/place-splits.csv` | 1 KB | 14 | M3 郊區大選區再切：選區裏某個經緯度長方形歸另一個地方 |
| `data/places.csv` | 6 KB | 154 | M3「地方」152 個：編號 p001…、區、地名、包括哪些選區 |
| `data/spots.csv` | 12 KB | 89 | 景點清單（真相來源）：編號永不改、不重用；範圍 / 範圍米決定站在哪裏算到了 |
| `data/spots.json` | 193 KB | 16327 | 由 npm run spots 從 spots.csv 生成，App 直接 import（含 OSM 範圍形狀） |

## design/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `design/book-renders/*` | 995 KB | 9 個文件 | 印章冊三版設計截圖（定了甲「翻頁護照」） |
| `design/gemini/out-board-2026-11-23.png` | 481 KB |  |  |
| `design/gemini/out-board-2026-11-23b.png` | 630 KB |  |  |
| `design/gemini/out-board-2026-11-24.png` | 656 KB |  |  |
| `design/gemini/out-board-2026-11-24b.png` | 784 KB |  |  |
| `design/gemini/out-board-2026-11-24c.png` | 732 KB |  |  |
| `design/gemini/out-board-2026-11-24d.png` | 316 KB |  |  |
| `design/gemini/out/*` | 20.2 MB | 87 個文件 | Gemini 畫的景點專屬圖案（2048×2048 JPEG）+ 逐張狀態表 README.md |
| `design/gemini/prompt.md` | 17 KB | 147 | 給 Gemini 畫 87 個景點圖案的英文說明（逐個寫了畫甚麼） |
| `design/gemini/reference-clock.png` | 79 KB |  | 圖案參考圖：尖沙咀鐘樓（原型） |
| `design/gemini/reference-clock.svg` | 601 B | 1 | 圖案參考圖的 SVG 原稿 |
| `design/gemini/traced-sheet.png` | 295 KB |  |  |
| `design/home-renders/*` | 831 KB | 8 個文件 | 首頁設計截圖 |
| `design/html/*` | 156 KB | 6 個文件 | 最初設計稿的靜態 HTML（可直接打開） |
| `design/m1-home.png` | 278 KB |  | M1 首頁截圖 |
| `design/pictos-board.svg` | 10 KB | 12 | 8 個通用章面圖案對比板（node tools/picto-board.mjs 生成） |
| `design/prototype/*` | 304 KB | 20 個文件 | 蓋章原型（A-Emboss）源碼備份：數字以此為準 |
| `design/screens/*` | 1.2 MB | 6 個文件 | 最初 6 屏設計截圖（只作結構參考，和風金雲已放棄） |
| `design/select-options.html` | 176 KB | 131 | 地圖選中樣式的對比板（定了「聚焦 A」） |
| `design/source/*` | 156 KB | 7 個文件 | 最初設計稿原始文件（Claude Design 格式） |
| `design/stamp-renders/*` | 5.2 MB | 7 個文件 | 蓋章方案對比渲染圖（定了「鋼印凸紋」八角章） |

## docs/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `docs/ENGINEERING.md` | 50 KB | 404 | 工程交接文檔（主文件） |
| `docs/FILES.md` | 26 KB | 225 | 本文件（自動生成） |
| `docs/friend-guide.md` | 2 KB | 29 | 給試用朋友的使用說明草稿（港式繁體） |
| `docs/HANDOFF.md` | 14 KB | 209 | 開工前（2026-11-17）的需求文檔，部分已被取代 |
| `docs/PROGRESS.md` | 5 KB | 58 | 每日進展日誌 |

## （根目錄）

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `index.html` | 1 KB | 26 | App 入口 HTML（字體、viewport、主題色） |
| `package-lock.json` | 334 KB | 9659 | 鎖定依賴版本 |
| `package.json` | 941 B | 34 | 依賴與 npm 命令（overrides 把 rollup 換成 wasm 版，Windows 智能應用控制需要，不要刪） |

## public/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `public/apple-touch-icon-180x180.png` | 2 KB |  | PWA / 網頁圖示（npm run icons 由 public/favicon.svg 生成） |
| `public/check/data.js` | 94 KB | 3 | 由 npm run spots 生成：景點核對頁數據 |
| `public/check/index.html` | 8 KB | 143 | 景點核對頁（內部，Leaflet + OSM） |
| `public/check/notes.js` | 1 KB | 13 | 景點核對頁的說明 / 問題 |
| `public/check/photo-test.html` | 7 KB | 120 |  |
| `public/check/places-data.js` | 1.4 MB | 3 | 由 npm run places 生成：地方核對頁數據（約 1.4 MB） |
| `public/check/places-notes.js` | 3 KB | 21 | 地方核對頁上要 Chris 看的問題 |
| `public/check/places.html` | 8 KB | 142 | 地方核對頁（內部，Leaflet + OSM） |
| `public/favicon.ico` | 854 B |  | PWA / 網頁圖示（npm run icons 由 public/favicon.svg 生成） |
| `public/favicon.svg` | 495 B | 7 | App 圖示原稿（npm run icons 由它生成各尺寸 PNG） |
| `public/maskable-icon-512x512.png` | 7 KB |  | PWA / 網頁圖示（npm run icons 由 public/favicon.svg 生成） |
| `public/pwa-192x192.png` | 2 KB |  | PWA / 網頁圖示（npm run icons 由 public/favicon.svg 生成） |
| `public/pwa-512x512.png` | 6 KB |  | PWA / 網頁圖示（npm run icons 由 public/favicon.svg 生成） |
| `public/pwa-64x64.png` | 709 B |  | PWA / 網頁圖示（npm run icons 由 public/favicon.svg 生成） |

## （根目錄）

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `pwa-assets.config.ts` | 484 B | 12 | 執行 npm run icons，由 public/favicon.svg 生成手機需要的各種尺寸圖示 |

## src/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `src/App.tsx` | 3 KB | 63 | 根組件：四個分頁的切換（首頁一直掛着，其餘切過去才掛載）、測試網址參數、跨頁跳轉 |
| `src/components/AlbumEdit.tsx` | 14 KB | 397 | 紀念冊那一頁的相片像 IG 限時動態那樣擺（2026-12-13 Chris）： · 長按一張相（約 0.3 秒）→ 相片提起來，跟着手指拖；放手就放在那裏 · 兩隻手指按着相片 → 縮放，同時可以轉（接近水平會自動「吸」正）；不用先長按 · 提起之後下面出現一個圓圈（垃圾桶），拖到上面放手 = 刪除（紙底會有「復原」） · 輕按一下照舊看大圖；沒有長按的橫掃照舊翻頁、上下捲照舊捲 |
| `src/components/Backfill.tsx` | 14 KB | 282 | 「我的」頁：補錄以前去過的地方（M4）。揀相 → 讀位置 → 列出找到的景點讓用戶揀 → 按了才寫進手機。 規則和寫入在 lib/backfill.ts，讀相片在 lib/exif.ts；這裏只管畫面。 |
| `src/components/Backup.tsx` | 13 KB | 290 | 備份的介面：「我的」頁的備份卡（匯出 / 從備份還原），和首頁「有幾個章還沒備份」的提示。 |
| `src/components/BookPaper.tsx` | 8 KB | 205 | 印章冊用到的紙和章：一頁紙（章按蓋的位置重現）、單獨一枚小章、沒去過的空章位、一頁的完整內容。 |
| `src/components/BrowserWarn.tsx` | 1 KB | 32 | iPhone 瀏覽器 / App 內置瀏覽器裏不能蓋章，要先加到主畫面。 原因：iPhone Safari 裏長按紙面會被系統搶走（Chris 2026-11-20 試過蓋不成）； 而且瀏覽器和主畫面 App 分開存印章，在瀏覽器裏蓋了也帶不過去。 安卓 Chrome 的瀏覽器和主畫面 App 共用儲存，照常可以蓋。 |
| `src/components/DistrictSheet.tsx` | 4 KB | 93 | 區詳情：這個區的景點。蓋過章的左邊是最近那一枚（照蓋的角度），按一下跳到印章冊那一頁；沒去過的是虛線章位，右邊「帶我去」導航 |
| `src/components/Dots.tsx` | 441 B | 13 | 一排小格：每格一個景點，蓋過的塗上該區的進度色 |
| `src/components/HKMap.tsx` | 9 KB | 202 | 全港 18 區 SVG 地圖：三墨上色（墨藍深淺 = 進度，集齊才印泥紅）、選中描邊、配合 useMapZoom |
| `src/components/InstallHint.tsx` | 3 KB | 70 | 教用戶把 App 加到主畫面的那幾句話（按手機類型不同） |
| `src/components/PageTurn.tsx` | 16 KB | 362 | 印章冊的翻頁（2026-12-13 Chris：原來整張轉身的翻法太草率，要像真的翻書）。 章那一頁的右下角平時微微摺起；手指拉住它，紙就跟着手卷起、翻過去，下面是紀念冊那一頁； 放手時拉過了一半（或者用力一揮）就翻過去，不然輕輕落回原位。按一下紙角也會自己翻。 紙角向哪裏拉都跟着手（2026-12-13 Chris：向下拉也要摺，手指拉出紙、拉到螢幕底都照樣跟）； |
| `src/components/PhotoBack.tsx` | 10 KB | 241 | 印章冊一頁的「背面」：紀念冊那一頁（M4）。 2026-12-13 Chris 改：相片直接鋪在紙上（跟章那一頁一樣大），像真的相簿——一張放中間、兩張左右岔開…… （擺法在 lib/album.ts），沒有框、沒有格子；沒有相時紙中間只有「＋ 加相片」，跟紙融為一體。 按一張相看大圖（可以刪）。怎樣翻到這一頁在 PageTurn.tsx；相片怎樣存在 lib/photos.ts。 |
| `src/components/RegionSheet.tsx` | 2 KB | 55 | 「港島 / 九龍 / 新界」分組：列出該組各區和進度 |
| `src/components/ShareCard.tsx` | 3 KB | 77 | 地圖頁：「分享這張地圖」→ 先在手機上畫好卡片、給你看預覽 → 按「分享」才叫系統的分享選單（iPhone 只准按了馬上分享）。 卡片怎樣畫在 lib/shareCard.ts；這裏只管面板。 |
| `src/components/Sheet.tsx` | 1 KB | 38 | 從底部彈出的面板：點背景或按 Esc 關閉 |
| `src/components/StampArt.tsx` | 9 KB | 215 | 八角入境章的章面，以及蓋章動畫用到的各層（移植自 design/prototype/gen-emboss.mjs，以原型為準）。 |
| `src/components/StampPage.tsx` | 24 KB | 605 | 蓋章頁：手指就是印章。按住紙上任何位置 0.7 秒，章紋從手指處以「鋼印凸紋」浮現，越壓越深； 後半程紅墨隨壓力滲進凸紋；最後約 0.1 秒減速「著陸」；壓到底即「咔嗒」（聲音 + 安卓震動）， 只補最後一點紅，章本身一像素都不動。手指抬起後紙才回彈。未滿 0.7 秒放手就平滑退回。 濕墨約 1.6 秒內不變，之後按紙纖維噪聲不均勻變乾，約 20 秒乾透。 |
| `src/components/TabBar.tsx` | 2 KB | 67 | 底部四格導航「蓋章 · 地圖 · 印章冊 · 我的」；首頁剛打開時先藏起來 |
| `src/data/hkmap.json` | 178 KB | 1 | 由 npm run map 生成：18 區 SVG 路徑（由地方拼成、已裁海面、投影）、每區的地方、每個景點在哪個地方、投影參數；App 直接 import |
| `src/data/places.json` | 293 KB | 1 | 由 npm run map 生成：152 個地方的 SVG 路徑（同一投影）；App 用到時才動態載入（src/lib/places.ts） |
| `src/index.css` | 634 B | 17 | 全部樣式（三墨顏色變量、各頁面、雷達、蓋章頁、印章冊） |
| `src/lib/album.ts` | 7 KB | 174 | 紀念冊那一頁怎樣擺相片（2026-12-13 Chris：相片直接鋪在紙上，像真的相簿，不要小格子、不要框）。 一張放正中；兩張左右岔開（左邊朝左上斜、右邊朝右上斜）；再多就按固定的位置擺開，每張有少少歪、少少錯開， 但不會亂：位置是按張數定好的，歪多少由相片編號算出來（每次打開都一樣，不會跳）。 座標用紙的邏輯尺寸（PAPER_W × PAPER_H，跟章一樣），畫的時候整張縮放。 |
| `src/lib/backfill.ts` | 8 KB | 164 | 補錄以前去過的地方（M4，2026-11-24 朋友提議、Chris 定方向；2026-12-13 做）： 用戶在相簿裏揀以前在外面拍的相 → 讀相片的拍攝時間和位置（exif.ts）→ 位置落在景點範圍裏，就算去過。   · 補錄章：虛線、寫「補錄」、不佔 No.，日子是相片拍攝的那天；一個景點最多一個，已經現場蓋過章的不用補錄 |
| `src/lib/backup.ts` | 16 KB | 347 | 備份：把手機裏的章導出成一個檔案；換手機、清了瀏覽器資料、或者把 iPhone Safari 裏蓋的章搬到主畫面 App 時，再導入。 |
| `src/lib/book.ts` | 4 KB | 105 | 印章冊：每個景點一頁，章按蓋的時候在紙上的位置（px / py / rot）重現。 |
| `src/lib/catalog.ts` | 2 KB | 68 | 靜態資料：景點、區、地方的名字和形狀（打包時就定好，App 運行時不會變）。 這裏不讀手機裏的章、不管測試模式——那些在 progress.ts。 想改「有哪些景點 / 區 / 地方」就改 data/ 和 tools/，這個檔案只是把生成好的數據交給 App。 |
| `src/lib/db.ts` | 4 KB | 96 | 手機裏的數據庫（IndexedDB）：印章（stamps）、點亮的地方（lit）、紀念冊的相片（photos）。不上網。 |
| `src/lib/exif.ts` | 5 KB | 125 | 讀照片裏的拍攝時間和位置（EXIF），補錄以前去過的地方用（M4）。全部在手機裏讀，不上傳、不存相片。 |
| `src/lib/face.ts` | 2 KB | 30 | 章面上寫甚麼（區名、日子、No.、景點名、圖案）：從一枚章的記錄算出來。 畫法在 components/StampArt.tsx；這裏只管「寫甚麼字」，印章冊、蓋章頁、預覽頁都用同一套。 |
| `src/lib/format.ts` | 340 B | 7 | 「11.19」這種月·日寫法（香港時間） |
| `src/lib/install.ts` | 3 KB | 84 | 「加到主畫面」：判斷現在是不是從主畫面打開、是甚麼手機，安卓 Chrome 還可以直接彈出安裝框。 |
| `src/lib/lit.ts` | 4 KB | 121 | 點亮的地方（M3，2026-11-20 Chris 定「選 B」）： 按首頁正中那一點讀位置時，人在哪一個「地方」就順手點亮那一塊——不加按鈕、不加字，地圖上悄悄變色。 蓋章仍是唯一的儀式；蓋了章，景點所在的地方也算亮（那部分由章推出來，見 districts.ts，不另外存）。 |
| `src/lib/locate.ts` | 5 KB | 117 | 讀位置：只在用戶按首頁正中那一點時開始，一次最多 10 秒，不在背景追蹤。 |
| `src/lib/mapSeen.ts` | 1 KB | 30 | 地圖上「新亮的地方」：上次打開地圖之後才亮的地方，這次打開地圖時那一塊墨暈開一次（只一次）。 跟事件掛鈎（真的點亮了新地方），不是每次點區都播（2026-12-10 決定不做霧時說好的）。 只記在這部手機（localStorage）；從沒記過（第一次打開地圖、舊版升上來）就甚麼都不播，免得整張地圖一起暈開。 |
| `src/lib/mockData.ts` | 3 KB | 77 | 設計稿截圖用的一套假印章（網址加 ?mock=1）。不會寫進手機。 |
| `src/lib/nav.ts` | 1 KB | 41 | 跨分頁跳轉：例如在區詳情按一個蓋過章的景點，跳到印章冊的那一頁；首頁的備份提示跳到「我的」頁的備份 |
| `src/lib/pageTurn.ts` | 7 KB | 166 | 翻頁的幾何（印章冊：章那一頁翻過去，下面是紀念冊那一頁；2026-12-13 Chris 要「真實翻書」，取代原來的整張轉身）。 |
| `src/lib/photos.ts` | 11 KB | 318 | 紀念冊的相片（M4，2026-11-24 朋友提議；2026-12-13 做，用 Claude 推薦的乙「背面」：印章冊那一頁翻到背面放相）。 |
| `src/lib/pictos-traced.ts` | 159 KB | 91 | 自動生成（node tools/trace-picto.mjs …），不要手改：由 design/gemini/out/sNNN.jpg 描出來的景點專屬圖案。 路徑在 100 × 100 的格子裏，跟 pictos.ts 的通用圖案一樣用粗細一樣的線畫。 |
| `src/lib/pictos.ts` | 5 KB | 70 | 章面左邊的簡筆圖案（100 × 100 的格子，只用線條，章面上縮小到約 66 像素）。 |
| `src/lib/places.ts` | 4 KB | 108 | 「地方」的形狀（M3）：判斷手機讀到的位置在哪個地方。 |
| `src/lib/progress.ts` | 4 KB | 96 | 收集進度：按手機裏的章和點亮的地方，算出每區亮了多少、集了幾個章。 規則（甚麼算亮、幾成算深色、測試章算不算）全部在這個檔案，改規則只改這裏。 |
| `src/lib/radar.ts` | 8 KB | 179 | 首頁「雷達」的計算：讀到位置之後，最近的 10 個景點放在紙上哪裏。 |
| `src/lib/range.ts` | 5 KB | 106 | 「站在這裏算不算到了」：算一個位置離景點的可蓋章範圍有多遠 |
| `src/lib/shareCard.ts` | 7 KB | 177 | 分享卡片（M4）：把「我的香港地圖」畫成一張 1080 × 1350 的圖（Instagram 直版比例），可以分享或存起來。 風格跟 App 一樣：米色護照紙、墨藍、去過的地方塗墨藍、整區亮了才紅（三墨規則，不加別的顏色）。 全部在手機上畫，不上傳。iPhone 只准「按了按鈕馬上」叫分享選單，所以先畫好、給用戶看預覽，再按「分享」。 |
| `src/lib/stamps.ts` | 7 KB | 175 | 印章存在手機裏（IndexedDB），不上網。 |
| `src/lib/testData.ts` | 2 KB | 41 | 測試數據（測試模式蓋的章、用假位置點亮的地方）：一鍵清走。 章、地方、相片在同一個交易裏刪，要麼全刪，要麼都不刪。開關測試模式本身在 testMode.ts。 |
| `src/lib/testMode.ts` | 2 KB | 64 | 隱藏的測試模式：在「我的」頁連按版本號 5 下開關。只給開發和試用時用，一般用戶不會碰到。 測試模式裏可以「假裝在某景點」：在首頁按正中那一點時不讀 GPS，直接用假位置；用假位置蓋的章一律是測試章。 |
| `src/lib/updates.ts` | 1 KB | 40 | 離線副本（Service Worker）的更新：發現新版本就換上，然後重新載入頁面，免得手機一直跑舊版。 正在蓋章時（蓋章頁開着）不重新載入，等蓋章頁關掉才載入，免得按到一半畫面突然刷新。 |
| `src/lib/useMapZoom.ts` | 16 KB | 421 | 地圖看到的範圍（地圖座標），即 SVG 的 viewBox |
| `src/lib/useWidth.ts` | 646 B | 18 | 量一個元素的寬度（隨螢幕變）：印章冊的紙、紀念冊那一頁都用它來整張縮放。 |
| `src/lib/where.ts` | 632 B | 11 | 「到了沒有」「帶我去」共用的小工具（首頁雷達、區詳情用）。 |
| `src/main.tsx` | 497 B | 17 | 入口：掛載 React、啟動 Service Worker 更新、擋住 iPhone Safari 的整頁捏合縮放 |
| `src/pages/BookPage.tsx` | 9 KB | 218 | 印章冊（2026-11-20 Chris 選定「甲 · 翻頁護照」）： 打開就是一整頁，左右掃翻頁；每個景點一頁，按第一次來的先後排（跟蓋章頁頂部的「第 N 頁」一致）。 章按蓋的時候在紙上的位置和角度重現。右上「目錄」打開完整的一頁，看全部頁的小圖。 還差哪些景點，交給地圖和區詳情；印章冊只放「集到了甚麼」。 |
| `src/pages/here/seals.tsx` | 3 KB | 58 | 首頁雷達上的長條章（只有字），和正中那個大章的大小。 |
| `src/pages/here/session.ts` | 9 KB | 216 | 首頁的「讀位置」流程：按一下 → 讀位置（先出結果，再悄悄變準）→ 結果 5 分鐘有效。 只管位置和狀態，不管畫面（畫面在 HerePage.tsx，雷達排版在 lib/radar.ts）。 規則：只在按的那一下讀，切到後台立刻停；位置過期要重按；假位置（測試 / ?at=）蓋的一律是測試章。 |
| `src/pages/here/text.ts` | 2 KB | 30 | 首頁上的文字：讀不到位置的原因、時間、距離。改字只改這裏。 |
| `src/pages/here/useEmerge.ts` | 3 KB | 57 | 首頁雷達的浮現動畫（像雷達找到東西）：一圈波紋從正中慢慢掃出去，掃到哪個章，那個章就在原地從紙底下慢慢透出來 （由淡到濃、由模糊到清楚，位置一點都不動），不飛、不彈、不往上移。近的先出現。 只管動畫；章放在哪裏由 lib/radar.ts 決定。 |
| `src/pages/HerePage.tsx` | 13 KB | 263 | 首頁「蓋章」（2026-11-20 Chris 定稿，取代舊的「我在哪」卡片） |
| `src/pages/MapPage.tsx` | 7 KB | 172 | 「地圖」分頁：18 區地圖、港島 / 九龍 / 新界分組、區詳情；加到主畫面和備份提示也在這頁 |
| `src/pages/MePage.tsx` | 7 KB | 193 | 連按版本號 5 下（2 秒內）開關測試模式 |
| `src/pages/StampPreview.tsx` | 4 KB | 71 | 內部頁（網址 ?stamps=preview，App 裏沒有入口）： 1. 每個景點的專屬圖案（Gemini 畫的圖描成線條，tools/trace-picto.mjs），放在真的章面上看效果——還沒用在正式的章上 2. 8 個按類型的通用圖案（現在正式的章用的） |
| `src/styles/backfill.css` | 1 KB | 64 | 「我的」頁：補錄以前去過的地方（M4）。外框、按鈕沿用備份卡（backup.css）的樣子 |
| `src/styles/backup.css` | 901 B | 54 | 備份卡 |
| `src/styles/base.css` | 3 KB | 144 | 顏色（三墨規則）、字體、紙紋、護照抬頭——全 App 共用 |
| `src/styles/book.css` | 6 KB | 343 | 印章冊、區詳情裏的小章 |
| `src/styles/common.css` | 2 KB | 140 | 底部分頁、加到主畫面提示、按鈕——幾個頁面共用 |
| `src/styles/home.css` | 8 KB | 397 | 首頁「蓋章」：雷達、長條章、小卡片 |
| `src/styles/links.css` | 588 B | 26 | 「帶我去 ›」連結、加大點擊範圍——幾個頁面共用 |
| `src/styles/map.css` | 6 KB | 282 | 地圖頁：全港地圖、選中、亮了的地方、撥雲見霧、港島 / 九龍 / 新界分組 |
| `src/styles/me.css` | 4 KB | 257 | 「我的」頁、測試工具、iPhone 瀏覽器提示 |
| `src/styles/mock.css` | 246 B | 10 | 設計稿截圖（?mock=1）：關掉所有動畫 |
| `src/styles/photos.css` | 7 KB | 340 | 印章冊：章那一頁翻過去，下面是紀念冊那一頁（M4，乙「背面」；2026-12-13 改成真實翻頁 + 相片鋪在紙上） |
| `src/styles/share.css` | 438 B | 26 | 地圖頁：分享這張地圖（M4 分享卡片） |
| `src/styles/sheet.css` | 4 KB | 259 | 底部彈出面板、區詳情 |
| `src/styles/stamp.css` | 6 KB | 362 | 蓋章頁、章面圖案預覽 |
| `src/vite-env.d.ts` | 134 B | 3 | 打包時寫進去的版本標記，例如「b51c252 · 11.19 21:30」（見 vite.config.ts） |

## tools/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `tools/build-map.mjs` | 10 KB | 193 | 生成 App 的地圖數據：152 個「地方」→ 拼成 18 區（區的外框就是地方拼起來的外框，完全貼合）→ 簡化 → 投影成 SVG 路徑 |
| `tools/build-places.mjs` | 5 KB | 96 | 生成「地方」（M3）：2019 年區議會選區 − 海面，按 data/places.csv 合併成香港人熟悉的地名 |
| `tools/build-spots.mjs` | 8 KB | 162 | 生成景點數據：data/spots.csv → data/spots.json（App 用）+ public/check/data.js（核對頁用） |
| `tools/check-deps.mjs` | 3 KB | 76 | 檢查代碼的分層有沒有被打亂（npm run check、npm run build 都會先跑它）。 目的：每個功能可以獨立修改，不會「牽一髮動全身」。規則：   1. src/lib（數據、規則、計算）不可以 import 畫面（src/components、src/pages）   2. src/components（共用的畫面零件）不可以 import 頁面（src/pages） |
| `tools/check-spots.mjs` | 5 KB | 79 | 上線前的數據檢查（不用上網）：spots.csv 和 App 用的 spots.json、核對頁的 data.js 必須對得上。 改了 CSV 卻忘了跑 npm run spots、區名打錯字、座標打錯……都會在這裏擋下來，部署直接失敗。 用法：npm run check（npm run build 也會先跑它） |
| `tools/coast-lib.mjs` | 3 KB | 60 | 香港的陸地輪廓（OpenStreetMap 海岸線連成的多邊形），用來把區界 / 選區界的海面裁掉。 build-map.mjs（18 區）和 build-places.mjs（地方）共用，保證兩張圖的海岸線一模一樣。 海岸線緩存在 tools/.cache/osm-coastline.json（不入庫，沒有會自動下載）。 |
| `tools/decode_echarts_map.py` | 1 KB | 26 | 解碼 ECharts 的舊區界（生成 hk18-simplified.geojson），已不用 |
| `tools/find-spots.mjs` | 5 KB | 97 | 景點核對（第一步：找候選） 對 spots.csv 的每個景點，在現有座標附近約 5 公里內，用 OpenStreetMap 的地名搜索（Nominatim）找同名地點， 列出候選（名字、類型、位置、離現有座標多遠），寫到 tools/.cache/spot-candidates.json。 只用來幫 Claude 人手挑選正確的地點，不直接改數據。 |
| `tools/gen-files-doc.mjs` | 8 KB | 123 | 生成 docs/FILES.md：倉庫裏每個受版本控制的文件——大小、行數、用途。 用途優先取下面 NOTES 裏手寫的說明，沒有就取文件開頭的註釋（代碼）、第一個標題（Markdown）、表頭（CSV）。 圖片多的設計資料夾合併成一行。每日工程文檔排程任務會跑它；手動：node tools/gen-files-doc.mjs |
| `tools/make-test-photo.mjs` | 4 KB | 86 | 做一張帶拍攝時間和 GPS 的測試相（JPEG），試「補錄以前去過的地方」用（不用真的出門拍相）。 用法：node tools/make-test-photo.mjs 輸出.jpg 緯度 經度 "2026:12:11 12:42:58" [誤差米]       緯度寫 none 就做一張沒有位置的相。 |
| `tools/picto-board.mjs` | 2 KB | 21 | 把章面圖案畫成一張對比板：design/pictos-board.svg（大圖，墨藍）+ 章面大小（紅）。用法：node tools/picto-board.mjs |
| `tools/places-lib.mjs` | 6 KB | 98 | 「地方」（M3）的幾何：2019 年區議會選區 − 海面，按 data/places.csv 歸到各個地方，郊區大選區按 data/place-splits.csv 再切。 build-map.mjs（App 的地圖）和 build-places.mjs（核對頁）共用，保證兩邊的地方一模一樣。 |
| `tools/spots-lib.mjs` | 3 KB | 90 | 景點數據的共用小工具：讀 spots.csv、算距離 |
| `tools/trace-picto.mjs` | 12 KB | 254 | 把 Gemini 畫的景點圖案（design/gemini/out/sNNN.jpg，白底墨藍線）描成章面用的線條路徑。 |

## （根目錄）

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `tsconfig.json` | 537 B | 29 | TypeScript 設定 |
| `vite.config.ts` | 3 KB | 74 | Vite + PWA 設定：BASE_PATH、版本標記 __BUILD__、manifest、Workbox（/check/ 不緩存、字體運行時緩存） |
