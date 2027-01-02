# 文件清單（自動生成）

> 由 `node tools/gen-files-doc.mjs` 生成，不要手改。說明取自 `tools/gen-files-doc.mjs` 的 NOTES 或文件開頭註釋。
> 共 775 個受版本控制的文件。不入庫的：`node_modules/`、`dist/`、`tools/.cache/`（OSM 緩存）、`tmp-review/`（審查用打包，見 .git/info/exclude）。


## .claude/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `.claude/launch.json` | 661 B | 42 | Claude 桌面 App 預覽窗格用的 dev / preview 伺服器設定 |

## .github/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `.github/workflows/deploy.yml` | 1 KB | 50 | 每次把代碼推送到 main 分支，GitHub 就會自動打包並發佈到 GitHub Pages |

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
| `CLAUDE.md` | 13 KB | 71 | 給 AI 助手的項目規則 + 現在的進度（短） |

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
| `design/gemini/out/*` | 18.8 MB | 87 個文件 | Gemini 畫的景點專屬圖案（2048×2048 JPEG）+ 逐張狀態表 README.md |
| `design/gemini/prompt.md` | 17 KB | 147 | 給 Gemini 畫 87 個景點圖案的英文說明（逐個寫了畫甚麼） |
| `design/gemini/reference-clock.png` | 79 KB |  | 圖案參考圖：尖沙咀鐘樓（原型） |
| `design/gemini/reference-clock.svg` | 601 B | 1 | 圖案參考圖的 SVG 原稿 |
| `design/gemini/take.mjs` | 1 KB | 15 | 把 Gemini 那頁截圖裏左上角的圖案存成 design/gemini/out/sNNN.jpg（1024 × 1024） 用法：node design/gemini/take.mjs s012=<截圖檔> s082=<截圖檔> …，然後 node tools/trace-picto.mjs s012 s082 --sheet |
| `design/gemini/traced-sheet.png` | 290 KB |  |  |
| `design/home-renders/*` | 831 KB | 8 個文件 | 首頁設計截圖 |
| `design/html/*` | 156 KB | 6 個文件 | 最初設計稿的靜態 HTML（可直接打開） |
| `design/logo/logo.png` | 1.9 MB |  | App 圖示原稿：蒂芙尼綠的紙掀起一角，露出珊瑚橙（npm run icons 由它生成各尺寸 PNG） |
| `design/m1-home.png` | 278 KB |  | M1 首頁截圖 |
| `design/pictos-board.svg` | 10 KB | 12 | 8 個通用章面圖案對比板（node tools/picto-board.mjs 生成） |
| `design/popup/cut.mjs` | 9 KB | 114 | 剪紙：由白底的圖裏把每件東西剪出來 → 輪廓（多邊形）+ 拼成一張貼圖 用法：node design/popup/cut.mjs s005 → tools/.cache/3d/out/{atlas.png, cut.json, _check.jpg} |
| `design/popup/live.mjs` | 4 KB | 33 | 上線後自查：用獨立的隱藏 Chrome 開正式網址（不碰 Chris 的 Chrome）→ 離線功能、每秒幾格、斷網重開、有沒有報錯；約 25 秒 用法：node design/popup/live.mjs "C:/Program Files/Google/Chrome/Application/chrome.exe" <放臨時文件的資料夾> |
| `design/popup/pack.mjs` | 1 KB | 18 | 拼貼圖用的 MaxRects：items [{id,w,h}] → {id: [x,y]} |
| `design/popup/publish.mjs` | 935 B | 14 | 把做好的貼圖、模型壓好放進 public/pop/<景點>/ 用法：node design/popup/publish.mjs s005 |
| `design/popup/raw.mjs` | 877 B | 14 | Gemini 原圖存進倉庫 / 由倉庫還原到工作區（tools/.cache 不進 git） 用法：node design/popup/raw.mjs save s005 ｜ node design/popup/raw.mjs load s005 |
| `design/popup/README.md` | 7 KB | 64 | 立體書（3D 景點） |
| `design/popup/s005/build.py` | 25 KB | 329 | 堅尼地城海旁立體書：用 Blender 搭模型 → pop.glb（只有形狀，貼圖另外載入）+ path.json（電車走的路） blender --background --factory-startup --python design/popup/s005/build.py 場景坐標：x 左→右 0–8，y 書脊 0 → 前緣 10，z 向上；網頁裏是 (x-4, z, y) |
| `design/popup/s005/faces.mjs` | 9 KB | 105 | 電車、唐樓、地面、天空的貼圖。由 Gemini 的圖裏量出每一面的外框 → 裁好 → 拼成 tram / bld 兩張；順便出「亮燈」圖 用法：node design/popup/s005/faces.mjs → tools/.cache/3d/out/{tram,bld,page,sky,lit-*}.png、faces.json |
| `design/popup/s005/guides.mjs` | 6 KB | 98 | 堅尼地城海旁立體書：每張圖的版樣（位置、大小準確），發給 Gemini 照着位置重畫成濃蠟筆 用法：node design/popup/s005/guides.mjs → tools/.cache/3d/g-*.png |
| `design/popup/s005/preview.jpg` | 165 KB |  |  |
| `design/popup/s005/prompts.mjs` | 8 KB | 32 | 堅尼地城海旁立體書：每張圖發給 Gemini 的字、比例、要上傳的圖 用法：node design/popup/s005/prompts.mjs <名> → 印出比例、要上傳的圖、提示詞（用 JS 直接打進 Gemini 輸入框，不碰 Chris 的剪貼板） |
| `design/popup/s005/raw/*` | 5.8 MB | 16 個文件 | 堅尼地城海旁立體書的 Gemini 原圖（WebP） |
| `design/popup/s005/scene.mjs` | 2 KB | 30 | 堅尼地城海旁：剪哪些東西（來源圖上的位置，像素） |
| `design/popup/sheet.js` | 1 KB | 22 | 自查用（在瀏覽器控制台或 javascript_tool 裏貼上）：把立體書不同時刻 / 角度排成一張大圖蓋在頁面上 popSheet([{t:1.5},{t:3}], 列數)；popSheet([{t:30,az:0,el:0,k:3,px:0,py:0}], 2)；popSheet(null) 收起 |
| `design/popup/stitch.mjs` | 2 KB | 21 | 把 Chrome 分塊截的屏拼回一張（不碰剪貼板：Chris 用着電腦時，Chrome 寫不到剪貼板，還會蓋掉他複製的東西） 用法：node design/popup/stitch.mjs <名> <原闊> <原高> 第一塊.jpg 第二塊.jpg …（由上到下，圖在左邊、右邊是桃紅色） |
| `design/prototype/*` | 304 KB | 20 個文件 | 蓋章原型（A-Emboss）源碼備份：數字以此為準 |
| `design/screens/*` | 1.2 MB | 6 個文件 | 最初 6 屏設計截圖（只作結構參考，和風金雲已放棄） |
| `design/select-options.html` | 176 KB | 131 | 地圖選中樣式的對比板（定了「聚焦 A」） |
| `design/share-art/plan.mjs` | 54 KB | 230 | 其餘景點的畫圖計劃（2026-12-16）：每個景點兩張，先定好構圖，畫的時候用 scripts/prompt.mjs 拼成提示詞。 格式：編號: [英文名（給 Gemini 看）, 實景參考相（null = 找不到合適的，只靠文字）, 淡蠟筆[版面, 構圖], 濃蠟筆[版面, 構圖]] 版面（灰框 = 相片位置，圖在 tools/.cache/ref/g-*.png）：scene 下面一個景；f |
| `design/share-art/raw/s001-crayon.jpg` | 1.1 MB |  |  |
| `design/share-art/raw/s001.jpg` | 486 KB |  |  |
| `design/share-art/raw/s002-crayon.jpg` | 1.5 MB |  |  |
| `design/share-art/raw/s002.jpg` | 617 KB |  |  |
| `design/share-art/raw/s003-crayon.jpg` | 254 KB |  |  |
| `design/share-art/raw/s003.jpg` | 134 KB |  |  |
| `design/share-art/raw/s004-crayon.jpg` | 881 KB |  |  |
| `design/share-art/raw/s004.jpg` | 249 KB |  |  |
| `design/share-art/raw/s005-crayon.jpg` | 249 KB |  |  |
| `design/share-art/raw/s005.jpg` | 75 KB |  |  |
| `design/share-art/raw/s006-crayon.jpg` | 1.0 MB |  |  |
| `design/share-art/raw/s006.jpg` | 257 KB |  |  |
| `design/share-art/raw/s007-crayon.jpg` | 260 KB |  |  |
| `design/share-art/raw/s007.jpg` | 97 KB |  |  |
| `design/share-art/raw/s008-crayon.jpg` | 269 KB |  |  |
| `design/share-art/raw/s008.jpg` | 80 KB |  |  |
| `design/share-art/raw/s009-crayon.jpg` | 890 KB |  |  |
| `design/share-art/raw/s009.jpg` | 237 KB |  |  |
| `design/share-art/raw/s010-crayon.jpg` | 260 KB |  |  |
| `design/share-art/raw/s010.jpg` | 78 KB |  |  |
| `design/share-art/raw/s011-crayon.jpg` | 272 KB |  |  |
| `design/share-art/raw/s011.jpg` | 122 KB |  |  |
| `design/share-art/raw/s012-crayon.jpg` | 1.3 MB |  |  |
| `design/share-art/raw/s012.jpg` | 902 KB |  |  |
| `design/share-art/raw/s013-crayon.jpg` | 216 KB |  |  |
| `design/share-art/raw/s013.jpg` | 62 KB |  |  |
| `design/share-art/raw/s014-crayon.jpg` | 230 KB |  |  |
| `design/share-art/raw/s014.jpg` | 102 KB |  |  |
| `design/share-art/raw/s015-crayon.jpg` | 197 KB |  |  |
| `design/share-art/raw/s015.jpg` | 68 KB |  |  |
| `design/share-art/raw/s016-crayon.jpg` | 818 KB |  |  |
| `design/share-art/raw/s016.jpg` | 275 KB |  |  |
| `design/share-art/raw/s017-crayon.jpg` | 795 KB |  |  |
| `design/share-art/raw/s017.jpg` | 236 KB |  |  |
| `design/share-art/raw/s018-crayon.jpg` | 957 KB |  |  |
| `design/share-art/raw/s018.jpg` | 376 KB |  |  |
| `design/share-art/raw/s019-crayon.jpg` | 887 KB |  |  |
| `design/share-art/raw/s019.jpg` | 425 KB |  |  |
| `design/share-art/raw/s020-crayon.jpg` | 939 KB |  |  |
| `design/share-art/raw/s020.jpg` | 95 KB |  |  |
| `design/share-art/raw/s021-crayon.jpg` | 902 KB |  |  |
| `design/share-art/raw/s021.jpg` | 177 KB |  |  |
| `design/share-art/raw/s022-crayon.jpg` | 1.2 MB |  |  |
| `design/share-art/raw/s022.jpg` | 412 KB |  |  |
| `design/share-art/raw/s023-crayon.jpg` | 941 KB |  |  |
| `design/share-art/raw/s023.jpg` | 435 KB |  |  |
| `design/share-art/raw/s024-crayon.jpg` | 1.2 MB |  |  |
| `design/share-art/raw/s024.jpg` | 613 KB |  |  |
| `design/share-art/raw/s025-crayon.jpg` | 261 KB |  |  |
| `design/share-art/raw/s025.jpg` | 105 KB |  |  |
| `design/share-art/raw/s026-crayon.jpg` | 224 KB |  |  |
| `design/share-art/raw/s026.jpg` | 67 KB |  |  |
| `design/share-art/raw/s027-crayon.jpg` | 209 KB |  |  |
| `design/share-art/raw/s027.jpg` | 80 KB |  |  |
| `design/share-art/raw/s028-crayon.jpg` | 208 KB |  |  |
| `design/share-art/raw/s028.jpg` | 68 KB |  |  |
| `design/share-art/raw/s029-crayon.jpg` | 218 KB |  |  |
| `design/share-art/raw/s029.jpg` | 73 KB |  |  |
| `design/share-art/raw/s030-crayon.jpg` | 229 KB |  |  |
| `design/share-art/raw/s030.jpg` | 66 KB |  |  |
| `design/share-art/raw/s031-crayon.jpg` | 219 KB |  |  |
| `design/share-art/raw/s031.jpg` | 72 KB |  |  |
| `design/share-art/raw/s032-crayon.jpg` | 235 KB |  |  |
| `design/share-art/raw/s032.jpg` | 96 KB |  |  |
| `design/share-art/raw/s033-crayon.jpg` | 238 KB |  |  |
| `design/share-art/raw/s033.jpg` | 120 KB |  |  |
| `design/share-art/raw/s034-crayon.jpg` | 215 KB |  |  |
| `design/share-art/raw/s034.jpg` | 111 KB |  |  |
| `design/share-art/raw/s035-crayon.jpg` | 813 KB |  |  |
| `design/share-art/raw/s035.jpg` | 196 KB |  |  |
| `design/share-art/raw/s036-crayon.jpg` | 1.1 MB |  |  |
| `design/share-art/raw/s036.jpg` | 839 KB |  |  |
| `design/share-art/raw/s037-crayon.jpg` | 1.2 MB |  |  |
| `design/share-art/raw/s037.jpg` | 317 KB |  |  |
| `design/share-art/raw/s038-crayon.jpg` | 1.3 MB |  |  |
| `design/share-art/raw/s038.jpg` | 708 KB |  |  |
| `design/share-art/raw/s039-crayon.jpg` | 249 KB |  |  |
| `design/share-art/raw/s039.jpg` | 90 KB |  |  |
| `design/share-art/raw/s040-crayon.jpg` | 220 KB |  |  |
| `design/share-art/raw/s040.jpg` | 68 KB |  |  |
| `design/share-art/raw/s041-crayon.jpg` | 217 KB |  |  |
| `design/share-art/raw/s041.jpg` | 57 KB |  |  |
| `design/share-art/raw/s042-crayon.jpg` | 219 KB |  |  |
| `design/share-art/raw/s042.jpg` | 96 KB |  |  |
| `design/share-art/raw/s043-crayon.jpg` | 219 KB |  |  |
| `design/share-art/raw/s043.jpg` | 63 KB |  |  |
| `design/share-art/raw/s044-crayon.jpg` | 210 KB |  |  |
| `design/share-art/raw/s044.jpg` | 56 KB |  |  |
| `design/share-art/raw/s045-crayon.jpg` | 918 KB |  |  |
| `design/share-art/raw/s045.jpg` | 211 KB |  |  |
| `design/share-art/raw/s046-crayon.jpg` | 237 KB |  |  |
| `design/share-art/raw/s046.jpg` | 125 KB |  |  |
| `design/share-art/raw/s047-crayon.jpg` | 214 KB |  |  |
| `design/share-art/raw/s047.jpg` | 62 KB |  |  |
| `design/share-art/raw/s048-crayon.jpg` | 218 KB |  |  |
| `design/share-art/raw/s048.jpg` | 81 KB |  |  |
| `design/share-art/raw/s049-crayon.jpg` | 217 KB |  |  |
| `design/share-art/raw/s049.jpg` | 93 KB |  |  |
| `design/share-art/raw/s050-crayon.jpg` | 210 KB |  |  |
| `design/share-art/raw/s050.jpg` | 83 KB |  |  |
| `design/share-art/raw/s051-crayon.jpg` | 226 KB |  |  |
| `design/share-art/raw/s051.jpg` | 67 KB |  |  |
| `design/share-art/raw/s052-crayon.jpg` | 234 KB |  |  |
| `design/share-art/raw/s052.jpg` | 123 KB |  |  |
| `design/share-art/raw/s053-crayon.jpg` | 241 KB |  |  |
| `design/share-art/raw/s053.jpg` | 89 KB |  |  |
| `design/share-art/raw/s054-crayon.jpg` | 218 KB |  |  |
| `design/share-art/raw/s054.jpg` | 68 KB |  |  |
| `design/share-art/raw/s055-crayon.jpg` | 211 KB |  |  |
| `design/share-art/raw/s055.jpg` | 86 KB |  |  |
| `design/share-art/raw/s056-crayon.jpg` | 217 KB |  |  |
| `design/share-art/raw/s056.jpg` | 58 KB |  |  |
| `design/share-art/raw/s057-crayon.jpg` | 251 KB |  |  |
| `design/share-art/raw/s057.jpg` | 113 KB |  |  |
| `design/share-art/raw/s058-crayon.jpg` | 239 KB |  |  |
| `design/share-art/raw/s058.jpg` | 89 KB |  |  |
| `design/share-art/raw/s059-crayon.jpg` | 203 KB |  |  |
| `design/share-art/raw/s059.jpg` | 79 KB |  |  |
| `design/share-art/raw/s060-crayon.jpg` | 218 KB |  |  |
| `design/share-art/raw/s060.jpg` | 108 KB |  |  |
| `design/share-art/raw/s061-crayon.jpg` | 234 KB |  |  |
| `design/share-art/raw/s061.jpg` | 130 KB |  |  |
| `design/share-art/raw/s062-crayon.jpg` | 208 KB |  |  |
| `design/share-art/raw/s062.jpg` | 62 KB |  |  |
| `design/share-art/raw/s063-crayon.jpg` | 223 KB |  |  |
| `design/share-art/raw/s063.jpg` | 84 KB |  |  |
| `design/share-art/raw/s064-crayon.jpg` | 221 KB |  |  |
| `design/share-art/raw/s064.jpg` | 105 KB |  |  |
| `design/share-art/raw/s065-crayon.jpg` | 235 KB |  |  |
| `design/share-art/raw/s065.jpg` | 116 KB |  |  |
| `design/share-art/raw/s066-crayon.jpg` | 228 KB |  |  |
| `design/share-art/raw/s066.jpg` | 70 KB |  |  |
| `design/share-art/raw/s067-crayon.jpg` | 288 KB |  |  |
| `design/share-art/raw/s067.jpg` | 160 KB |  |  |
| `design/share-art/raw/s068-crayon.jpg` | 255 KB |  |  |
| `design/share-art/raw/s068.jpg` | 72 KB |  |  |
| `design/share-art/raw/s069-crayon.jpg` | 233 KB |  |  |
| `design/share-art/raw/s069.jpg` | 74 KB |  |  |
| `design/share-art/raw/s070-crayon.jpg` | 238 KB |  |  |
| `design/share-art/raw/s070.jpg` | 63 KB |  |  |
| `design/share-art/raw/s071-crayon.jpg` | 232 KB |  |  |
| `design/share-art/raw/s071.jpg` | 67 KB |  |  |
| `design/share-art/raw/s072-crayon.jpg` | 943 KB |  |  |
| `design/share-art/raw/s072.jpg` | 519 KB |  |  |
| `design/share-art/raw/s073-crayon.jpg` | 230 KB |  |  |
| `design/share-art/raw/s073.jpg` | 114 KB |  |  |
| `design/share-art/raw/s074-crayon.jpg` | 218 KB |  |  |
| `design/share-art/raw/s074.jpg` | 80 KB |  |  |
| `design/share-art/raw/s075-crayon.jpg` | 234 KB |  |  |
| `design/share-art/raw/s075.jpg` | 85 KB |  |  |
| `design/share-art/raw/s076-crayon.jpg` | 209 KB |  |  |
| `design/share-art/raw/s076.jpg` | 57 KB |  |  |
| `design/share-art/raw/s077-crayon.jpg` | 213 KB |  |  |
| `design/share-art/raw/s077.jpg` | 65 KB |  |  |
| `design/share-art/raw/s078-crayon.jpg` | 244 KB |  |  |
| `design/share-art/raw/s078.jpg` | 122 KB |  |  |
| `design/share-art/raw/s079-crayon.jpg` | 260 KB |  |  |
| `design/share-art/raw/s079.jpg` | 77 KB |  |  |
| `design/share-art/raw/s080-crayon.jpg` | 211 KB |  |  |
| `design/share-art/raw/s080.jpg` | 72 KB |  |  |
| `design/share-art/raw/s081-crayon.jpg` | 214 KB |  |  |
| `design/share-art/raw/s081.jpg` | 80 KB |  |  |
| `design/share-art/raw/s082-crayon.jpg` | 1.0 MB |  |  |
| `design/share-art/raw/s082.jpg` | 312 KB |  |  |
| `design/share-art/raw/s083-crayon.jpg` | 990 KB |  |  |
| `design/share-art/raw/s083.jpg` | 495 KB |  |  |
| `design/share-art/raw/s084-crayon.jpg` | 229 KB |  |  |
| `design/share-art/raw/s084.jpg` | 79 KB |  |  |
| `design/share-art/raw/s085-crayon.jpg` | 946 KB |  |  |
| `design/share-art/raw/s085.jpg` | 463 KB |  |  |
| `design/share-art/raw/s086-crayon.jpg` | 897 KB |  |  |
| `design/share-art/raw/s086.jpg` | 190 KB |  |  |
| `design/share-art/raw/s087-crayon.jpg` | 214 KB |  |  |
| `design/share-art/raw/s087.jpg` | 72 KB |  |  |
| `design/share-art/README.md` | 20 KB | 165 | 景點插畫邊框（分享卡片） |
| `design/share-art/scripts/check.mjs` | 3 KB | 28 | 交給 Chris 之前自己先檢查：把插畫套上一張「站着一個人」的假相片，看實際分享出去的樣子 （單看插畫看不出的問題在這裏才看得到，例如大佛坐在人的頭頂上） 用法：先跑 node tools/make-share-art.mjs，再 node design/share-art/scripts/check.mjs 輸出.jpg s082-crayon s024 … |
| `design/share-art/scripts/comp.mjs` | 679 B | 15 | node comp.mjs <id[-crayon]> "<新構圖>"：改 plan.mjs 裏一張的構圖 |
| `design/share-art/scripts/guide.mjs` | 820 B | 10 | 版面示意圖：白底 765×1360 + 灰色長方形（相片放哪裏），發給 Gemini 看 用法：node design/share-art/scripts/guide.mjs tools/.cache/ref/guide-mid.png 0.17 0.30 0.83 0.76 |
| `design/share-art/scripts/pairs.mjs` | 1 KB | 17 | 每個景點拼一張對比圖（左淡蠟筆、右濃蠟筆），方便直接在對話裏發給 Chris 看 用法：node design/share-art/scripts/pairs.mjs 輸出文件夾 s001=太平山頂 s023=尖沙咀鐘樓 … |
| `design/share-art/scripts/patch.mjs` | 915 B | 10 | node patch.mjs <id> x y w h dx dy：用旁邊（位移 dx,dy）那塊蓋掉一小塊，邊緣羽化 |
| `design/share-art/scripts/prompt.mjs` | 3 KB | 40 | 拼一張圖的提示詞和要上傳的圖（畫風樣板、實景、版面示意圖），內容在 design/share-art/plan.mjs 用法：node design/share-art/scripts/prompt.mjs                → 列出還沒畫的       node design/share-art/scripts/prompt.mjs s004-crayon   → 印出提示詞和三張圖 |
| `design/share-art/scripts/refs.mjs` | 3 KB | 51 | 找實景相片：Wikimedia Commons 搜尋，每個景點下載幾張縮圖，拼成一張總覽，揀一張發給 Gemini 參考（只為了畫得像，不照抄） 用法：node design/share-art/scripts/refs.mjs 總覽.jpg "s016=Dragon's Back Hong Kong trail" "s019=Repulse Bay beach Hong Kong" … |
| `design/share-art/scripts/refsheet.mjs` | 1011 B | 14 | 把已下載的實景參考相拼成總覽（每個景點最多四張，一行兩個景點） 用法：node design/share-art/scripts/refsheet.mjs 總覽.jpg s008 s013 … |
| `design/share-art/scripts/save.mjs` | 2 KB | 25 | 瀏覽器 zoom 存下來的截圖（左上角是原圖，右邊和下面是桃紅色）→ 裁好放進 tools/.cache/gen/ → 去白底、套假相片 用法：node design/share-art/scripts/save.mjs 檢查圖.jpg s013=1798388292770-3m0ofn s013-crayon=… （= 後面是截圖檔名的尾段） |
| `design/share-art/scripts/setwin.mjs` | 1 KB | 18 | 手定相片位置（用 1080 × 1920 分享圖的座標，就是相片本身的左上角和闊高）→ 寫進 make-share-art.mjs 的 WIN 用法：node design/share-art/scripts/setwin.mjs s026=72,400,608,960 s025-crayon=180,450,700,740 …（之後跑 make-share-art.mjs 和 check.mjs |
| `design/share-art/scripts/sheet.mjs` | 1 KB | 23 | 把幾個景點套上假相片的樣子拼成一張總覽（上排淡、下排濃），自己檢查、也直接發給 Chris 用法：node design/share-art/scripts/sheet.mjs 總覽.jpg s004 s006 … |
| `design/share-art/scripts/take.mjs` | 914 B | 10 | 一張新圖由 PNG 到自己檢查，一步做完：轉 JPG → 去白底 → 套假相片 用法：node design/share-art/scripts/take.mjs 檢查圖.jpg s002 [s002-crayon …]（原圖在 tools/.cache/gen/sNNN.png） |
| `design/share-art/scripts/tojpg.mjs` | 306 B | 7 | Gemini 原圖 PNG → 入庫用的 JPG 用法：node design/share-art/scripts/tojpg.mjs tools/.cache/gen/s086.png design/share-art/raw/s086.jpg |
| `design/share-art/scripts/unink.mjs` | 2 KB | 24 | 抹掉畫裏亂寫的字（只抹跟底色不同的筆畫，底色和蠟筆紋理留着）；座標用 756 × 1344 的原圖 用法：node design/share-art/scripts/unink.mjs s052 x,y,w,h [x,y,w,h …]（之後跑 take.mjs） |
| `design/share-art/scripts/win.mjs` | 1 KB | 14 | node win.mjs <id> x1 y1 x2 y2 "說明"：在檢查圖上量到的相片四邊 → 寫進 WIN，重做、重畫檢查圖 |
| `design/source/*` | 156 KB | 7 個文件 | 最初設計稿原始文件（Claude Design 格式） |
| `design/stamp-renders/*` | 5.2 MB | 7 個文件 | 蓋章方案對比渲染圖（定了「鋼印凸紋」八角章） |

## docs/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `docs/DECISIONS.md` | 74 KB | 116 | 每個決定的經過、日期和 Chris 的原話（2026-12-27 由 CLAUDE.md 搬出，按關鍵字搜） |
| `docs/ENGINEERING.md` | 81 KB | 504 | 工程交接文檔（主文件） |
| `docs/FILES.md` | 69 KB | 683 | 本文件（自動生成） |
| `docs/friend-guide.md` | 2 KB | 29 | 給試用朋友的使用說明草稿（港式繁體） |
| `docs/HANDOFF.md` | 14 KB | 209 | 開工前（2026-11-17）的需求文檔，部分已被取代 |
| `docs/PROGRESS.md` | 5 KB | 58 | 開頭一週的進展日誌（2026-11-23 之後停寫） |

## （根目錄）

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `index.html` | 1 KB | 28 | App 入口 HTML（字體、viewport、主題色） |
| `package-lock.json` | 348 KB | 9743 | 鎖定依賴版本 |
| `package.json` | 1 KB | 45 | 依賴與 npm 命令（overrides 把 rollup 換成 wasm 版，Windows 智能應用控制需要，不要刪） |

## public/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `public/apple-touch-icon-180x180.png` | 42 KB |  | PWA / 網頁圖示（npm run icons 由 design/logo/logo.png 生成） |
| `public/check/data.js` | 94 KB | 3 | 由 npm run spots 生成：景點核對頁數據 |
| `public/check/index.html` | 8 KB | 143 | 景點核對頁（內部，Leaflet + OSM） |
| `public/check/notes.js` | 1 KB | 13 | 景點核對頁的說明 / 問題 |
| `public/check/photo-test.html` | 7 KB | 120 |  |
| `public/check/places-data.js` | 1.4 MB | 3 | 由 npm run places 生成：地方核對頁數據（約 1.4 MB） |
| `public/check/places-notes.js` | 3 KB | 21 | 地方核對頁上要 Chris 看的問題 |
| `public/check/places.html` | 8 KB | 142 | 地方核對頁（內部，Leaflet + OSM） |
| `public/check/share-test.html` | 6 KB | 99 |  |
| `public/check/try.html` | 2 KB | 44 | 試用入口：先換上最新版，再開試用網址。check/try.html?at=s005 → ../?at=s005 |
| `public/city/*` | 2.8 MB | 5 個文件 | 3D 版首頁沙盤的數據：地形、樓、樹（npm run city 生成；改了要把 src/city/data.ts 的 CITY_V 加一，model.bin 是 MODEL_V） |
| `public/favicon.ico` | 4 KB |  | PWA / 網頁圖示（npm run icons 由 design/logo/logo.png 生成） |
| `public/favicon.svg` | 1 KB | 13 | 瀏覽器分頁的圖示：logo 的手寫簡化版 |
| `public/icon-3d/apple-touch-icon-180x180.png` | 41 KB |  |  |
| `public/icon-3d/pwa-192x192.png` | 47 KB |  |  |
| `public/icon-3d/pwa-512x512.png` | 293 KB |  |  |
| `public/maskable-icon-512x512.png` | 117 KB |  | PWA / 網頁圖示（npm run icons 由 design/logo/logo.png 生成） |
| `public/pop/s005/*` | 3.0 MB | 10 個文件 | 堅尼地城海旁立體書上線用的模型和貼圖（由 design/popup/publish.mjs 生成） |
| `public/pwa-192x192.png` | 47 KB |  | PWA / 網頁圖示（npm run icons 由 design/logo/logo.png 生成） |
| `public/pwa-512x512.png` | 117 KB |  | PWA / 網頁圖示（npm run icons 由 design/logo/logo.png 生成） |
| `public/pwa-64x64.png` | 6 KB |  | PWA / 網頁圖示（npm run icons 由 design/logo/logo.png 生成） |
| `public/share-art/s001-crayon.webp` | 656 KB |  |  |
| `public/share-art/s001.webp` | 226 KB |  |  |
| `public/share-art/s002-crayon.webp` | 842 KB |  |  |
| `public/share-art/s002.webp` | 370 KB |  |  |
| `public/share-art/s003-crayon.webp` | 559 KB |  |  |
| `public/share-art/s003.webp` | 300 KB |  |  |
| `public/share-art/s004-crayon.webp` | 732 KB |  |  |
| `public/share-art/s004.webp` | 211 KB |  |  |
| `public/share-art/s005-crayon.webp` | 549 KB |  |  |
| `public/share-art/s005.webp` | 166 KB |  |  |
| `public/share-art/s006-crayon.webp` | 792 KB |  |  |
| `public/share-art/s006.webp` | 198 KB |  |  |
| `public/share-art/s007-crayon.webp` | 591 KB |  |  |
| `public/share-art/s007.webp` | 194 KB |  |  |
| `public/share-art/s008-crayon.webp` | 634 KB |  |  |
| `public/share-art/s008.webp` | 176 KB |  |  |
| `public/share-art/s009-crayon.webp` | 700 KB |  |  |
| `public/share-art/s009.webp` | 207 KB |  |  |
| `public/share-art/s010-crayon.webp` | 584 KB |  |  |
| `public/share-art/s010.webp` | 149 KB |  |  |
| `public/share-art/s011-crayon.webp` | 663 KB |  |  |
| `public/share-art/s011.webp` | 280 KB |  |  |
| `public/share-art/s012-crayon.webp` | 757 KB |  |  |
| `public/share-art/s012.webp` | 498 KB |  |  |
| `public/share-art/s013-crayon.webp` | 481 KB |  |  |
| `public/share-art/s013.webp` | 129 KB |  |  |
| `public/share-art/s014-crayon.webp` | 567 KB |  |  |
| `public/share-art/s014.webp` | 241 KB |  |  |
| `public/share-art/s015-crayon.webp` | 474 KB |  |  |
| `public/share-art/s015.webp` | 155 KB |  |  |
| `public/share-art/s016-crayon.webp` | 704 KB |  |  |
| `public/share-art/s016.webp` | 236 KB |  |  |
| `public/share-art/s017-crayon.webp` | 704 KB |  |  |
| `public/share-art/s017.webp` | 207 KB |  |  |
| `public/share-art/s018-crayon.webp` | 531 KB |  |  |
| `public/share-art/s018.webp` | 189 KB |  |  |
| `public/share-art/s019-crayon.webp` | 764 KB |  |  |
| `public/share-art/s019.webp` | 361 KB |  |  |
| `public/share-art/s020-crayon.webp` | 739 KB |  |  |
| `public/share-art/s020.webp` | 194 KB |  |  |
| `public/share-art/s021-crayon.webp` | 686 KB |  |  |
| `public/share-art/s021.webp` | 142 KB |  |  |
| `public/share-art/s022-crayon.webp` | 725 KB |  |  |
| `public/share-art/s022.webp` | 212 KB |  |  |
| `public/share-art/s023-crayon.webp` | 512 KB |  |  |
| `public/share-art/s023.webp` | 199 KB |  |  |
| `public/share-art/s024-crayon.webp` | 642 KB |  |  |
| `public/share-art/s024.webp` | 330 KB |  |  |
| `public/share-art/s025-crayon.webp` | 625 KB |  |  |
| `public/share-art/s025.webp` | 266 KB |  |  |
| `public/share-art/s026-crayon.webp` | 511 KB |  |  |
| `public/share-art/s026.webp` | 58 KB |  |  |
| `public/share-art/s027-crayon.webp` | 477 KB |  |  |
| `public/share-art/s027.webp` | 185 KB |  |  |
| `public/share-art/s028-crayon.webp` | 471 KB |  |  |
| `public/share-art/s028.webp` | 148 KB |  |  |
| `public/share-art/s029-crayon.webp` | 489 KB |  |  |
| `public/share-art/s029.webp` | 170 KB |  |  |
| `public/share-art/s030-crayon.webp` | 490 KB |  |  |
| `public/share-art/s030.webp` | 143 KB |  |  |
| `public/share-art/s031-crayon.webp` | 469 KB |  |  |
| `public/share-art/s031.webp` | 141 KB |  |  |
| `public/share-art/s032-crayon.webp` | 559 KB |  |  |
| `public/share-art/s032.webp` | 230 KB |  |  |
| `public/share-art/s033-crayon.webp` | 532 KB |  |  |
| `public/share-art/s033.webp` | 102 KB |  |  |
| `public/share-art/s034-crayon.webp` | 487 KB |  |  |
| `public/share-art/s034.webp` | 223 KB |  |  |
| `public/share-art/s035-crayon.webp` | 638 KB |  |  |
| `public/share-art/s035.webp` | 163 KB |  |  |
| `public/share-art/s036-crayon.webp` | 664 KB |  |  |
| `public/share-art/s036.webp` | 332 KB |  |  |
| `public/share-art/s037-crayon.webp` | 739 KB |  |  |
| `public/share-art/s037.webp` | 278 KB |  |  |
| `public/share-art/s038-crayon.webp` | 774 KB |  |  |
| `public/share-art/s038.webp` | 319 KB |  |  |
| `public/share-art/s039-crayon.webp` | 587 KB |  |  |
| `public/share-art/s039.webp` | 200 KB |  |  |
| `public/share-art/s040-crayon.webp` | 484 KB |  |  |
| `public/share-art/s040.webp` | 143 KB |  |  |
| `public/share-art/s041-crayon.webp` | 465 KB |  |  |
| `public/share-art/s041.webp` | 115 KB |  |  |
| `public/share-art/s042-crayon.webp` | 492 KB |  |  |
| `public/share-art/s042.webp` | 217 KB |  |  |
| `public/share-art/s043-crayon.webp` | 455 KB |  |  |
| `public/share-art/s043.webp` | 132 KB |  |  |
| `public/share-art/s044-crayon.webp` | 475 KB |  |  |
| `public/share-art/s044.webp` | 127 KB |  |  |
| `public/share-art/s045-crayon.webp` | 738 KB |  |  |
| `public/share-art/s045.webp` | 153 KB |  |  |
| `public/share-art/s046-crayon.webp` | 550 KB |  |  |
| `public/share-art/s046.webp` | 309 KB |  |  |
| `public/share-art/s047-crayon.webp` | 491 KB |  |  |
| `public/share-art/s047.webp` | 147 KB |  |  |
| `public/share-art/s048-crayon.webp` | 506 KB |  |  |
| `public/share-art/s048.webp` | 174 KB |  |  |
| `public/share-art/s049-crayon.webp` | 519 KB |  |  |
| `public/share-art/s049.webp` | 231 KB |  |  |
| `public/share-art/s050-crayon.webp` | 480 KB |  |  |
| `public/share-art/s050.webp` | 194 KB |  |  |
| `public/share-art/s051-crayon.webp` | 495 KB |  |  |
| `public/share-art/s051.webp` | 132 KB |  |  |
| `public/share-art/s052-crayon.webp` | 533 KB |  |  |
| `public/share-art/s052.webp` | 304 KB |  |  |
| `public/share-art/s053-crayon.webp` | 550 KB |  |  |
| `public/share-art/s053.webp` | 197 KB |  |  |
| `public/share-art/s054-crayon.webp` | 476 KB |  |  |
| `public/share-art/s054.webp` | 141 KB |  |  |
| `public/share-art/s055-crayon.webp` | 508 KB |  |  |
| `public/share-art/s055.webp` | 201 KB |  |  |
| `public/share-art/s056-crayon.webp` | 468 KB |  |  |
| `public/share-art/s056.webp` | 138 KB |  |  |
| `public/share-art/s057-crayon.webp` | 619 KB |  |  |
| `public/share-art/s057.webp` | 272 KB |  |  |
| `public/share-art/s058-crayon.webp` | 541 KB |  |  |
| `public/share-art/s058.webp` | 190 KB |  |  |
| `public/share-art/s059-crayon.webp` | 445 KB |  |  |
| `public/share-art/s059.webp` | 171 KB |  |  |
| `public/share-art/s060-crayon.webp` | 460 KB |  |  |
| `public/share-art/s060.webp` | 269 KB |  |  |
| `public/share-art/s061-crayon.webp` | 553 KB |  |  |
| `public/share-art/s061.webp` | 341 KB |  |  |
| `public/share-art/s062-crayon.webp` | 460 KB |  |  |
| `public/share-art/s062.webp` | 128 KB |  |  |
| `public/share-art/s063-crayon.webp` | 504 KB |  |  |
| `public/share-art/s063.webp` | 161 KB |  |  |
| `public/share-art/s064-crayon.webp` | 517 KB |  |  |
| `public/share-art/s064.webp` | 272 KB |  |  |
| `public/share-art/s065-crayon.webp` | 555 KB |  |  |
| `public/share-art/s065.webp` | 101 KB |  |  |
| `public/share-art/s066-crayon.webp` | 529 KB |  |  |
| `public/share-art/s066.webp` | 147 KB |  |  |
| `public/share-art/s067-crayon.webp` | 680 KB |  |  |
| `public/share-art/s067.webp` | 374 KB |  |  |
| `public/share-art/s068-crayon.webp` | 579 KB |  |  |
| `public/share-art/s068.webp` | 139 KB |  |  |
| `public/share-art/s069-crayon.webp` | 544 KB |  |  |
| `public/share-art/s069.webp` | 60 KB |  |  |
| `public/share-art/s070-crayon.webp` | 553 KB |  |  |
| `public/share-art/s070.webp` | 135 KB |  |  |
| `public/share-art/s071-crayon.webp` | 550 KB |  |  |
| `public/share-art/s071.webp` | 139 KB |  |  |
| `public/share-art/s072-crayon.webp` | 754 KB |  |  |
| `public/share-art/s072.webp` | 462 KB |  |  |
| `public/share-art/s073-crayon.webp` | 507 KB |  |  |
| `public/share-art/s073.webp` | 249 KB |  |  |
| `public/share-art/s074-crayon.webp` | 490 KB |  |  |
| `public/share-art/s074.webp` | 170 KB |  |  |
| `public/share-art/s075-crayon.webp` | 576 KB |  |  |
| `public/share-art/s075.webp` | 205 KB |  |  |
| `public/share-art/s076-crayon.webp` | 453 KB |  |  |
| `public/share-art/s076.webp` | 122 KB |  |  |
| `public/share-art/s077-crayon.webp` | 499 KB |  |  |
| `public/share-art/s077.webp` | 145 KB |  |  |
| `public/share-art/s078-crayon.webp` | 597 KB |  |  |
| `public/share-art/s078.webp` | 165 KB |  |  |
| `public/share-art/s079-crayon.webp` | 591 KB |  |  |
| `public/share-art/s079.webp` | 153 KB |  |  |
| `public/share-art/s080-crayon.webp` | 477 KB |  |  |
| `public/share-art/s080.webp` | 158 KB |  |  |
| `public/share-art/s081-crayon.webp` | 479 KB |  |  |
| `public/share-art/s081.webp` | 190 KB |  |  |
| `public/share-art/s082-crayon.webp` | 693 KB |  |  |
| `public/share-art/s082.webp` | 142 KB |  |  |
| `public/share-art/s083-crayon.webp` | 582 KB |  |  |
| `public/share-art/s083.webp` | 216 KB |  |  |
| `public/share-art/s084-crayon.webp` | 544 KB |  |  |
| `public/share-art/s084.webp` | 159 KB |  |  |
| `public/share-art/s085-crayon.webp` | 571 KB |  |  |
| `public/share-art/s085.webp` | 270 KB |  |  |
| `public/share-art/s086-crayon.webp` | 768 KB |  |  |
| `public/share-art/s086.webp` | 165 KB |  |  |
| `public/share-art/s087-crayon.webp` | 501 KB |  |  |
| `public/share-art/s087.webp` | 149 KB |  |  |

## src/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `src/App.tsx` | 5 KB | 113 | 根組件：四個分頁的切換（首頁一直掛着，其餘切過去才掛載）、測試網址參數、跨頁跳轉 |
| `src/city/data.ts` | 7 KB | 162 | 讀 public/city/（由 tools/build-city.mjs、build-model.mjs 生成） |
| `src/city/engine-model.ts` | 30 KB | 611 | 首頁的「白模」：白天整個香港是暖白卡紙砌的建築模型，只有去過的地方是硃砂紅（Chris 2026-12-28 選的樣子）； 夜晚是港片的夜：天全黑，沒去過的地方只有零星的暖黃小燈，去過的地方亮起霓虹的顏色，掛上地名大招牌（2026-12-29 選的 C；樓身的小店招牌 12-30 他嫌醜，全部拿走）。日夜各一套材質（paper.ts、neon.ts），天色最暗那一刻對換。 |
| `src/city/engine.ts` | 53 KB | 1184 | 首頁的沙盤（實景）：真的地形、真的樓，白天和夜晚兩套光。白模（engine-model.ts）借用這裏的鏡頭、手勢、影子和每一格的次序， 只換東西和光，所以 protected 的都是它要用的。只管畫面和手勢，不碰章和用戶數據（數據由 CityView 傳入）。 |
| `src/city/fleet.ts` | 12 KB | 193 | 海上的船，日夜同一隊（白天是白色小紙船，夜晚有燈。Chris 2026-12-30：「水面上也時不時多駛過幾個船，不然空空蕩蕩」）。照真的航線走（routes.ts）： 天星小輪兩頭一樣，到埗不掉頭；其他船到了停一停、慢慢轉身再出發。靠右行，前面有船就慢下來讓一讓。 |
| `src/city/kit.ts` | 7 KB | 119 | 砌地標和船的小工具：全部是一塊塊平面，顏色寫在頂點上。 顏色的第四個數：0–1 = 夜晚自己發多少光；2 = 有窗的玻璃牆（夜晚窗會亮）；3 = 霓虹一層層變色（中環中心） |
| `src/city/landmarks.ts` | 25 KB | 338 | 認得出的地標、大橋和船。位置和高度用地政總署的官方數據（中銀、IFC、ICC、橋塔都量過）， 底座放大 1.3 至 1.5 倍，細小的（摩天輪、鐘樓、大佛）放得更大，跟真的城市模型一樣。 這裏砌了的，tools/build-city.mjs 的 SKIP 要剔走原本那座，不然兩座疊在一起。 |
| `src/city/load.ts` | 2 KB | 36 | 沙盤的引擎（three.js + 沙盤）和數據用到時才下載。 有 import()，所以要守 updates.ts 的規則：新版本接管之前先載入好，舊頁面才照樣能用 |
| `src/city/modelData.ts` | 7 KB | 145 | 讀 public/city/model.bin（由 tools/build-model.mjs 生成），砌成白模要用的形狀：一層層卡紙的山、一根根方柱的樓 |
| `src/city/neon.ts` | 21 KB | 248 | 白模的夜晚：港片的夜（Chris 2026-12-29 選的 C；樓身的小店招牌 12-30 拿走了，只留地名大招牌）。 天和海全黑；沒去過的地方是黑石，樓是月光下的深藍石頭、一格格整齊的窗，零星幾盞暖黃小燈（2026-12-30 選的「燈適中」和樓身「微亮」：有人住，不是廢城；樓不可以全黑，會像蝙蝠）；去過的地方，樓由腳下染上不同的顏色，海面拉出長長的倒影。海會動、船走真的航線（fleet.ts |
| `src/city/paper.ts` | 16 KB | 225 | 白模的著色器：全部東西都是同一種暖白卡紙，只有去過的地方是硃砂紅（Chris 2026-12-28 確認的配色）。 白去黃留暖、影子偏冷；剛蓋的地方整塊紅，日子久了地面褪到很淡、樓一直紅。這裏只管白天，夜晚見 neon.ts。 |
| `src/city/routes.ts` | 3 KB | 47 | 船走的航線（地圖格，跟 hkmap 同一套座標）：照真的航線畫，全程在水上，離岸多遠由 tools 量過。 |
| `src/city/scale.ts` | 945 B | 19 | 沙盤的尺寸。一個單位 = 地圖一格（62.7 米），x 向東、z 向南、y 向上，原點在地圖正中。 高度是誇張過的（跟真的建築模型一樣，不誇張就像一張平紙）：改 ZT、ZB 要連 tools/build-city.mjs 一齊改、重跑（天光遮擋按它算） |
| `src/city/shaders.ts` | 28 KB | 488 | 沙盤的著色器。所有東西（地、樓、樹、地標、海）共用同一套光：太陽 / 月亮、天光、天光遮擋、影子、海面上的霧。 |
| `src/city/signs.ts` | 15 KB | 290 | 白模夜晚的地名大招牌：去過的地方很多，一次最多掛八塊，像地圖上的地名：互相不蓋住、不蓋住紅點和章，拉遠了少掛幾塊。 一直向着你，由高處看就向後仰，轉沙盤也看得清字。樓身上不寫別的字（小店招牌 Chris 2026-12-30 嫌醜，刪了）。 |
| `src/components/AlbumEdit.tsx` | 20 KB | 472 | 紀念冊那一頁的相片像 IG 限時動態那樣擺（2026-12-13 Chris）： · 長按一張相（約 0.3 秒）→ 相片提起來，跟着手指拖；放手就放在那裏 · 兩隻手指 → 縮放，同時可以轉（接近水平會自動「吸」正）；不用先長按。只要有一隻按在相片上就算：   兩隻同時落下、先後落下、另一隻在紙外都可以（相片大過紙時，兩指張開去縮，常常是這樣） |
| `src/components/Backfill.tsx` | 14 KB | 282 | 「我的」頁：補錄以前去過的地方（M4）。揀相 → 讀位置 → 列出找到的景點讓用戶揀 → 按了才寫進手機。 規則和寫入在 lib/backfill.ts，讀相片在 lib/exif.ts；這裏只管畫面。 |
| `src/components/Backup.tsx` | 13 KB | 296 | 備份的介面：「我的」頁的備份卡（匯出 / 從備份還原），和首頁「有幾個章還沒備份」的提示。 |
| `src/components/BookPaper.tsx` | 10 KB | 243 | 印章冊用到的紙和章：一頁紙（章按蓋的位置重現）、單獨一枚小章、沒去過的空章位、一頁的完整內容。 |
| `src/components/BrowserWarn.tsx` | 1 KB | 32 | iPhone 瀏覽器 / App 內置瀏覽器裏不能蓋章，要先加到主畫面。 原因：iPhone Safari 裏長按紙面會被系統搶走（Chris 2026-11-20 試過蓋不成）； 而且瀏覽器和主畫面 App 分開存印章，在瀏覽器裏蓋了也帶不過去。 安卓 Chrome 的瀏覽器和主畫面 App 共用儲存，照常可以蓋。 |
| `src/components/DistrictSheet.tsx` | 4 KB | 93 | 區詳情：這個區的景點。蓋過章的左邊是最近那一枚（照蓋的角度），按一下跳到印章冊那一頁；沒去過的是虛線章位，右邊「帶我去」導航 |
| `src/components/Dots.tsx` | 441 B | 13 | 一排小格：每格一個景點，蓋過的塗上該區的進度色 |
| `src/components/FriendsSheet.tsx` | 14 KB | 416 | 朋友（M5）：地圖頁下面「朋友」打開的面板。   · 還沒開始：一張「朋友看到的你」，填了名字就開始   · 開始了：每人一張小地圖（自己排第一，其他照加入的先後，不排名），最後一格虛線是「邀請朋友」   · 收到邀請（按了朋友的連結、或者貼了邀請碼）：先看到是誰，再按「加朋友」 iPhone 的瀏覽器和主畫面 App 分開存東西：在瀏覽器裏只給邀請碼，叫人從主畫面打開再貼。 |
| `src/components/HKMap.tsx` | 9 KB | 202 | 全港 18 區 SVG 地圖：三墨上色（墨藍深淺 = 進度，集齊才印泥紅）、選中描邊、配合 useMapZoom |
| `src/components/InstallHint.tsx` | 3 KB | 70 | 教用戶把 App 加到主畫面的那幾句話（按手機類型不同） |
| `src/components/PageTurn.tsx` | 16 KB | 362 | 印章冊的翻頁（2026-12-13 Chris：原來整張轉身的翻法太草率，要像真的翻書）。 章那一頁的右下角平時微微摺起；手指拉住它，紙就跟着手卷起、翻過去，下面是紀念冊那一頁； 放手時拉過了一半（或者用力一揮）就翻過去，不然輕輕落回原位。按一下紙角也會自己翻。 紙角向哪裏拉都跟着手（2026-12-13 Chris：向下拉也要摺，手指拉出紙、拉到螢幕底都照樣跟）； |
| `src/components/PhotoBack.tsx` | 15 KB | 334 | 印章冊一頁的「背面」：紀念冊那一頁（M4）。 2026-12-13 Chris 改：相片直接鋪在紙上（跟章那一頁一樣大），像真的相簿——一張放中間、兩張左右岔開…… （擺法在 lib/album.ts），沒有框、沒有格子；沒有相時紙中間只有「＋ 加相片」，跟紙融為一體。 按一張相看大圖（可以刪）。怎樣翻到這一頁在 PageTurn.tsx；相片怎樣存在 lib/photos.ts。 |
| `src/components/RegionSheet.tsx` | 2 KB | 55 | 「港島 / 九龍 / 新界」分組：列出該組各區和進度 |
| `src/components/ShareSheet.tsx` | 9 KB | 245 | 分享面板（M4）：一排畫好的卡片，左右掃着揀邊框，停在哪一張就分享哪一張。 分享甚麼由外面給（make）：地圖頁 = 我的香港地圖；印章冊 = 那一頁的章；看大圖時 = 那一張相。 |
| `src/components/Sheet.tsx` | 1 KB | 38 | 從底部彈出的面板：點背景或按 Esc 關閉 |
| `src/components/StampArt.tsx` | 8 KB | 198 | 八角入境章的章面，以及蓋章動畫用到的各層（移植自 design/prototype/gen-emboss.mjs，以原型為準）。 |
| `src/components/StampPage.tsx` | 27 KB | 664 | 蓋章頁：手指就是印章。按住紙上任何位置 0.7 秒，章紋從手指處以「鋼印凸紋」浮現，越壓越深； 後半程紅墨隨壓力滲進凸紋；最後約 0.1 秒減速「著陸」；壓到底即「咔嗒」（聲音 + 安卓震動）， 只補最後一點紅，章本身一像素都不動。手指抬起後紙才回彈。未滿 0.7 秒放手就平滑退回。 濕墨約 1.6 秒內不變，之後按紙纖維噪聲不均勻變乾，約 20 秒乾透。 |
| `src/components/TabBar.tsx` | 2 KB | 67 | 底部四格導航「蓋章 · 地圖 · 印章冊 · 我的」；首頁剛打開時先藏起來 |
| `src/data/hkmap.json` | 178 KB | 1 | 由 npm run map 生成：18 區 SVG 路徑（由地方拼成、已裁海面、投影）、每區的地方、每個景點在哪個地方、投影參數；App 直接 import |
| `src/data/places.json` | 293 KB | 1 | 由 npm run map 生成：152 個地方的 SVG 路徑（同一投影）；App 用到時才動態載入（src/lib/places.ts） |
| `src/data/share-art.json` | 20 KB | 1570 |  |
| `src/index.css` | 666 B | 18 | 全部樣式（三墨顏色變量、各頁面、雷達、蓋章頁、印章冊） |
| `src/lib/album.ts` | 15 KB | 345 | 紀念冊那一頁怎樣擺相片（2026-12-13 Chris：相片直接鋪在紙上，像真的相簿，不要小格子、不要框）。 一張放正中；兩張左右岔開（左邊朝左上斜、右邊朝右上斜）；再多就按固定的位置擺開，每張有少少歪、少少錯開， 但不會亂：位置是按張數定好的，歪多少由相片編號算出來（每次打開都一樣，不會跳）。 座標用紙的邏輯尺寸（PAPER_W × PAPER_H，跟章一樣），畫的時候整張縮放。 |
| `src/lib/backfill.ts` | 8 KB | 165 | 補錄以前去過的地方（M4，2026-11-24 朋友提議、Chris 定方向；2026-12-13 做）： 用戶在相簿裏揀以前在外面拍的相 → 讀相片的拍攝時間和位置（exif.ts）→ 位置落在景點範圍裏，就算去過。   · 補錄章：虛線、寫「補錄」、不佔 No.，日子是相片拍攝的那天；一個景點最多一個，已經現場蓋過章的不用補錄 |
| `src/lib/backup.ts` | 16 KB | 356 | 備份：把手機裏的章導出成一個檔案；換手機、清了瀏覽器資料、或者把 iPhone Safari 裏蓋的章搬到主畫面 App 時，再導入。 |
| `src/lib/book.ts` | 4 KB | 105 | 印章冊：每個景點一頁，章按蓋的時候在紙上的位置（px / py / rot）重現。 |
| `src/lib/catalog.ts` | 2 KB | 68 | 靜態資料：景點、區、地方的名字和形狀（打包時就定好，App 運行時不會變）。 這裏不讀手機裏的章、不管測試模式——那些在 progress.ts。 想改「有哪些景點 / 區 / 地方」就改 data/ 和 tools/，這個檔案只是把生成好的數據交給 App。 |
| `src/lib/cityStyle.ts` | 1 KB | 45 | 3D 版首頁的樣子：白模（2026-12-29 起默認）/ 實景（之前那一份，留着給 Chris 比較，隨時按「我的」換回去）。 兩份用同一份章、同一個鏡頭位置；換的時候只換畫面，讀到的位置和結果都不丟。 |
| `src/lib/daylight.ts` | 3 KB | 74 | 日夜（3D 版的首頁）：跟香港真的日出日落走，也可以在「我的」定死白天 / 夜晚（Chris 2026-12-28）。 只在「打開 App 的那一刻」決定；用着的時候不會突然變。切到後台五分鐘以上再回來，也算重新打開。 |
| `src/lib/db.ts` | 5 KB | 103 | 手機裏的數據庫（IndexedDB）：印章（stamps）、點亮的地方（lit）、紀念冊的相片（photos）和相片的位置（places）。不上網。 |
| `src/lib/edition.ts` | 2 KB | 19 | 同一套代碼打包兩個 App（2026-12-28 Chris 要兩個圖標並排比較）：   · 原來的（正式）：沒有立體書   · 3D 版（vite --mode 3d → check/3d/）：蓋章 = 打開立體書。試用版：一開就當在堅尼地城海旁，蓋的都是測試章，     資料庫另外一個，不碰正式版的章 |
| `src/lib/exif.ts` | 5 KB | 125 | 讀照片裏的拍攝時間和位置（EXIF），補錄以前去過的地方用（M4）。全部在手機裏讀，不上傳、不存相片。 |
| `src/lib/face.ts` | 2 KB | 48 | 章面上寫甚麼（區名、日子、No.、景點名、圖案）：從一枚章的記錄算出來。 畫法在 components/StampArt.tsx；這裏只管「寫甚麼字」，印章冊、蓋章頁、預覽頁都用同一套。 |
| `src/lib/format.ts` | 340 B | 7 | 「11.19」這種月·日寫法（香港時間） |
| `src/lib/friends.ts` | 13 KB | 344 | 朋友（M5）：互相看「點亮了哪些區」。伺服器那邊的規矩在 supabase/setup.sql。 |
| `src/lib/friendsConfig.ts` | 636 B | 7 | 朋友功能（M5）用的 Supabase 項目。url 空着 = 整個功能不出現（截圖模式 ?mock=1 除外，用假朋友）。 開通的步驟見 supabase/README.md。這條 key 是 publishable key，本來就是公開的（任何人打開網頁都看得到）： 能做甚麼由 supabase/setup.sql 管，不靠藏着它。**絕不可以放 secret / service_role k |
| `src/lib/install.ts` | 3 KB | 84 | 「加到主畫面」：判斷現在是不是從主畫面打開、是甚麼手機，安卓 Chrome 還可以直接彈出安裝框。 |
| `src/lib/lit.ts` | 4 KB | 121 | 點亮的地方（M3，2026-11-20 Chris 定「選 B」）： 按首頁正中那一點讀位置時，人在哪一個「地方」就順手點亮那一塊——不加按鈕、不加字，地圖上悄悄變色。 蓋章仍是唯一的儀式；蓋了章，景點所在的地方也算亮（那部分由章推出來，見 districts.ts，不另外存）。 |
| `src/lib/locate.ts` | 5 KB | 117 | 讀位置：只在用戶按首頁正中那一點時開始，一次最多 10 秒，不在背景追蹤。 |
| `src/lib/mapSeen.ts` | 1 KB | 31 | 地圖上「新亮的地方」：上次打開地圖之後才亮的地方，這次打開地圖時那一塊墨暈開一次（只一次）。 跟事件掛鈎（真的點亮了新地方），不是每次點區都播（2026-12-10 決定不做霧時說好的）。 只記在這部手機（localStorage）；從沒記過（第一次打開地圖、舊版升上來）就甚麼都不播，免得整張地圖一起暈開。 |
| `src/lib/mockData.ts` | 3 KB | 84 | 設計稿截圖用的一套假印章（網址加 ?mock=1）。不會寫進手機。 |
| `src/lib/nav.ts` | 1 KB | 41 | 跨分頁跳轉：例如在區詳情按一個蓋過章的景點，跳到印章冊的那一頁；首頁的備份提示跳到「我的」頁的備份 |
| `src/lib/pageTurn.ts` | 7 KB | 166 | 翻頁的幾何（印章冊：章那一頁翻過去，下面是紀念冊那一頁；2026-12-13 Chris 要「真實翻書」，取代原來的整張轉身）。 |
| `src/lib/photos.ts` | 14 KB | 396 | 紀念冊的相片（M4，2026-11-24 朋友提議；2026-12-13 做，用 Claude 推薦的乙「背面」：印章冊那一頁翻到背面放相）。 |
| `src/lib/pictos-traced.ts` | 177 KB | 91 | 自動生成（node tools/trace-picto.mjs …），不要手改：由 design/gemini/out/sNNN.jpg 描出來的景點專屬圖案。 路徑在 100 × 100 的格子裏，跟 pictos.ts 的通用圖案一樣用粗細一樣的線畫。 |
| `src/lib/pictos.ts` | 5 KB | 70 | 章面左邊的簡筆圖案（100 × 100 的格子，只用線條，章面上縮小到約 66 像素）。 |
| `src/lib/places.ts` | 4 KB | 108 | 「地方」的形狀（M3）：判斷手機讀到的位置在哪個地方。 |
| `src/lib/progress.ts` | 6 KB | 121 | 收集進度：按手機裏的章和點亮的地方，算出每區亮了多少、集了幾個章。 規則（甚麼算亮、幾成算深色、測試章算不算）全部在這個檔案，改規則只改這裏。 |
| `src/lib/radar.ts` | 8 KB | 179 | 首頁「雷達」的計算：讀到位置之後，最近的 10 個景點放在紙上哪裏。 |
| `src/lib/range.ts` | 5 KB | 106 | 「站在這裏算不算到了」：算一個位置離景點的可蓋章範圍有多遠 |
| `src/lib/shareArt.ts` | 5 KB | 139 | 景點插畫邊框（2026-12-15 Chris：用 Gemini 畫一套插畫，邊框體現各景點的元素，中間放相片；審美和配色要高級）。 插畫由 Gemini 畫（白底、9:16、中間留白），tools/make-share-art.mjs 轉成透明底的 public/share-art/sNNN.webp， 並量好中間空位（src/data/share-art.json）。這裏：紙 → 相片 → 插 |
| `src/lib/shareCard.ts` | 5 KB | 114 | 分享的內容和動作（M4）：把「我的香港地圖」或一張相變成邊框可以用的圖（章在 shareStamp.ts），再叫系統的分享選單。 邊框怎樣畫在 shareFrames.ts / shareArt.ts，揀邊框的面板在 components/ShareSheet.tsx。全部在手機上畫，不上傳。 |
| `src/lib/shareFrames.ts` | 23 KB | 681 | 分享卡片的邊框（2026-12-14 Chris 要：像明信片、信封、即影即有… 讓用戶自己揀）。 全部 1080 × 1920（IG 限時動態 / WhatsApp 狀態剛好鋪滿），在手機上用 canvas 畫，不上傳。 只用三墨（紙色、墨藍、印泥紅）+ 正文墨色；不用別人的商標（不寫 Polaroid、不畫港鐵標誌）。 內容（地圖 / 相片）先畫成一張圖（ShareContent.img），邊 |
| `src/lib/shareOptions.ts` | 2 KB | 47 | 分享面板裏可以揀的邊框：有插畫的景點先放兩張插畫（淡蠟筆、濃蠟筆），然後是六款通用邊框。地圖只有通用的。 |
| `src/lib/shareStamp.ts` | 4 KB | 111 | 把一枚章畫成圖（透明底），分享卡片用。章面的內容和尺寸跟 components/StampArt.tsx 的 FaceBody 一樣； 分開畫一次是因為 SVG 變成圖片之後用不到網頁字體，所以字要用 canvas 寫。改章面時兩邊要一起改。 |
| `src/lib/stamps.ts` | 7 KB | 175 | 印章存在手機裏（IndexedDB），不上網。 |
| `src/lib/testData.ts` | 2 KB | 44 | 測試數據（測試模式蓋的章、用假位置點亮的地方）：一鍵清走。 章、地方、相片在同一個交易裏刪，要麼全刪，要麼都不刪。開關測試模式本身在 testMode.ts。 |
| `src/lib/testMode.ts` | 2 KB | 72 | 隱藏的測試模式：在「我的」頁連按版本號 5 下開關。只給開發和試用時用，一般用戶不會碰到。 測試模式裏可以「假裝在某景點」：在首頁按正中那一點時不讀 GPS，直接用假位置；用假位置蓋的章一律是測試章。 |
| `src/lib/updates.ts` | 6 KB | 140 | 離線副本（Service Worker）的更新。 |
| `src/lib/useMapZoom.ts` | 16 KB | 421 | 地圖看到的範圍（地圖座標），即 SVG 的 viewBox |
| `src/lib/useWidth.ts` | 646 B | 18 | 量一個元素的寬度（隨螢幕變）：印章冊的紙、紀念冊那一頁都用它來整張縮放。 |
| `src/lib/where.ts` | 632 B | 11 | 「到了沒有」「帶我去」共用的小工具（首頁雷達、區詳情用）。 |
| `src/main.tsx` | 497 B | 17 | 入口：掛載 React、啟動 Service Worker 更新、擋住 iPhone Safari 的整頁捏合縮放 |
| `src/pages/BookPage.tsx` | 9 KB | 218 | 印章冊（2026-11-20 Chris 選定「甲 · 翻頁護照」）： 打開就是一整頁，左右掃翻頁；每個景點一頁，按第一次來的先後排（跟蓋章頁頂部的「第 N 頁」一致）。 章按蓋的時候在紙上的位置和角度重現。右上「目錄」打開完整的一頁，看全部頁的小圖。 還差哪些景點，交給地圖和區詳情；印章冊只放「集到了甚麼」。 |
| `src/pages/city.css` | 10 KB | 467 | 3D 版的首頁（沙盤）和 3D 版的底部導航。全部寫在 html[data-edition='3d'] 或 .city 下面，正式版不受影響 |
| `src/pages/CityHome.tsx` | 28 KB | 581 | 3D 版的首頁：真的香港沙盤（Chris 2026-12-28 選「白天沙盤」，日夜跟時間走）。正式版的首頁仍是 HerePage。 |
| `src/pages/FramePreview.tsx` | 7 KB | 162 | 內部頁（網址 ?frames=preview，App 裏沒有入口；配 ?mock=1 用假數據）： 上面：景點插畫邊框的試樣（Gemini 畫，lib/shareArt.ts）；下面：分享卡片的六款邊框。 可以揀一張自己的相，看邊框配相片的樣子（相片只在這部手機裏畫，不上傳）。 |
| `src/pages/here/seals.tsx` | 3 KB | 58 | 首頁雷達上的長條章（只有字），和正中那個大章的大小。 |
| `src/pages/here/session.ts` | 9 KB | 217 | 首頁的「讀位置」流程：按一下 → 讀位置（先出結果，再悄悄變準）→ 結果 5 分鐘有效。 只管位置和狀態，不管畫面（畫面在 HerePage.tsx，雷達排版在 lib/radar.ts）。 規則：只在按的那一下讀，切到後台立刻停；位置過期要重按；假位置（測試 / ?at=）蓋的一律是測試章。 |
| `src/pages/here/text.ts` | 2 KB | 30 | 首頁上的文字：讀不到位置的原因、時間、距離。改字只改這裏。 |
| `src/pages/here/useEmerge.ts` | 3 KB | 57 | 首頁雷達的浮現動畫（像雷達找到東西）：一圈波紋從正中慢慢掃出去，掃到哪個章，那個章就在原地從紙底下慢慢透出來 （由淡到濃、由模糊到清楚，位置一點都不動），不飛、不彈、不往上移。近的先出現。 只管動畫；章放在哪裏由 lib/radar.ts 決定。 |
| `src/pages/HerePage.tsx` | 13 KB | 264 | 首頁「蓋章」（2026-11-20 Chris 定稿，取代舊的「我在哪」卡片） |
| `src/pages/MapPage.tsx` | 8 KB | 195 | 「地圖」分頁：18 區地圖、港島 / 九龍 / 新界分組、區詳情；加到主畫面和備份提示也在這頁 |
| `src/pages/MePage.tsx` | 9 KB | 237 |  |
| `src/pages/StampPreview.tsx` | 4 KB | 71 | 內部頁（網址 ?stamps=preview，App 裏沒有入口）： 1. 每個景點的專屬圖案（Gemini 畫的圖描成線條，tools/trace-picto.mjs），放在真的章面上看效果——還沒用在正式的章上 2. 8 個按類型的通用圖案（現在正式的章用的） |
| `src/pop/cover.ts` | 3 KB | 81 | 立體書的封面 = 剛才畫面上那一頁紙：同一種紙、章在同一個位置和角度，所以看起來是那一頁自己翻起來 |
| `src/pop/engine.ts` | 54 KB | 1336 | 立體書引擎（three.js）：合着的書 → 翻開、紙片立起 → 電車由遠處開來、兜一圈停下、窗一格格亮 → 用手指轉着看 只有要看立體書時才載入（dynamic import），平時不佔地方。模型、貼圖怎樣造見 design/popup/README.md |
| `src/pop/load.ts` | 530 B | 16 | 立體書引擎（three.js，約 0.6 MB）只在要看立體書時才下載。 這是一個 import()，所以要守 updates.ts 的規則：新版本接管之前先載入好，舊頁面才照樣能用 |
| `src/pop/paint.ts` | 7 KB | 227 | 立體書裏要寫字的地方（封面、紙條、招牌、路線牌）和幾種小紋理：用 canvas 即場畫，字體跟 App 一樣 |
| `src/pop/pop.css` | 5 KB | 272 | 立體書：整個畫面就是一張桌面（紙色），書放在上面 |
| `src/pop/PopOver.tsx` | 3 KB | 101 | 蓋章頁疊着的立體書（只有 3D 版用，見 lib/edition.ts）：一打開蓋章頁就在後台造好等着（看不見、不接手指）； 蓋好（page）、放手（go）那一刻，那張紙掀開。印章冊裏的見 PopPage.tsx |
| `src/pop/PopPage.tsx` | 10 KB | 278 | 印章冊裏的立體書（只有 3D 版）：這一頁就是打開好的書，直接在頁上玩（2026-12-28 Chris：「我需要在這個界面也可以直接玩」）。   · 手指按在書上 = 拖着轉、兩指放大、按電車再開一圈、連按兩下還原；按在書旁邊的紙上 = 照舊翻頁、捲動   · 按一下書 = 放大到整個畫面，返回就縮回原位。只有一本書，在兩處之間搬（畫布搬家），轉到的角度留着 |
| `src/pop/PopShell.tsx` | 2 KB | 65 | 整屏立體書的外殼：左上返回鍵、手機的「返回」手勢、不讓下面的印章冊跟着翻頁。蓋章頁（PopOver）和印章冊（PopPage）共用 |
| `src/pop/PopView.tsx` | 3 KB | 97 | 一本立體書：合着 → 按一下翻開 → 停在 3D 模型，可以用手指轉。 載入中是紙上一圈圈波紋；手機開不到 3D（或者沒網絡）就顯示那張蠟筆畫，按一下再試。 |
| `src/pop/sheet.ts` | 5 KB | 144 | 會彎的那張紙：正面 = 剛蓋好章的那一頁，背面 = 整片天空。由下邊捲起、翻過去，定住之後換成書的硬背板 |
| `src/pop/size.ts` | 156 B | 4 | 郵戳紙片的圖有多大（engine 先造好空的，cover 之後畫上去，兩邊要一樣大） |
| `src/pop/sound.ts` | 4 KB | 123 | 立體書的聲音：全部即場合成，沒有音檔。iPhone 要由用戶按一下才准出聲，所以 unlock() 在按書那一刻叫 |
| `src/pop/spots.ts` | 1 KB | 27 | 立體書：每個景點自己的字和小設定（模型、貼圖在 public/pop/<編號>/，做法見 design/popup/README.md） |
| `src/styles/backfill.css` | 1 KB | 64 | 「我的」頁：補錄以前去過的地方（M4）。外框、按鈕沿用備份卡（backup.css）的樣子 |
| `src/styles/backup.css` | 901 B | 54 | 備份卡 |
| `src/styles/base.css` | 3 KB | 144 | 顏色（三墨規則）、字體、紙紋、護照抬頭——全 App 共用 |
| `src/styles/book.css` | 6 KB | 356 | 印章冊、區詳情裏的小章 |
| `src/styles/common.css` | 2 KB | 140 | 底部分頁、加到主畫面提示、按鈕——幾個頁面共用 |
| `src/styles/friends.css` | 4 KB | 207 | 朋友（M5）的面板 |
| `src/styles/home.css` | 8 KB | 397 | 首頁「蓋章」：雷達、長條章、小卡片 |
| `src/styles/links.css` | 588 B | 26 | 「帶我去 ›」連結、加大點擊範圍——幾個頁面共用 |
| `src/styles/map.css` | 6 KB | 282 | 地圖頁：全港地圖、選中、亮了的地方、撥雲見霧、港島 / 九龍 / 新界分組 |
| `src/styles/me.css` | 4 KB | 261 | 「我的」頁、測試工具、iPhone 瀏覽器提示 |
| `src/styles/mock.css` | 246 B | 10 | 設計稿截圖（?mock=1）：關掉所有動畫 |
| `src/styles/photos.css` | 8 KB | 379 | 印章冊：章那一頁翻過去，下面是紀念冊那一頁（M4，乙「背面」；2026-12-13 改成真實翻頁 + 相片鋪在紙上） |
| `src/styles/share.css` | 2 KB | 84 | 分享（M4）：地圖頁的按鈕、分享面板 |
| `src/styles/sheet.css` | 4 KB | 259 | 底部彈出面板、區詳情 |
| `src/styles/stamp.css` | 6 KB | 362 | 蓋章頁、章面圖案預覽 |
| `src/vite-env.d.ts` | 226 B | 5 | 打包時寫進去的版本標記，例如「b51c252 · 11.19 21:30」（見 vite.config.ts） |

## supabase/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `supabase/keep-alive.yml` | 801 B | 21 | 朋友功能開通時，把這個檔案搬到 .github/workflows/，並填上下面兩個值（publishable key 本來就是公開的）。 免費的 Supabase 項目太久沒有人用（約七日）會自動暫停，所以每星期叫它兩次。 注意：GitHub 對公開倉庫的定時任務，60 日沒有新提交會自動停掉，到時 GitHub 會發電郵，按一下就恢復。 |
| `supabase/README.md` | 3 KB | 38 | 朋友功能（M5）：開通步驟 |
| `supabase/setup.sql` | 10 KB |  |  |

## tests/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `tests/data.test.mjs` | 12 KB | 222 | 自動測試：存章、數據庫升級、備份還原 |
| `tests/daylight.test.mjs` | 2 KB | 32 | 日夜（3D 版首頁）：香港真的日出日落，跟天文台公佈的時間對（src/lib/daylight.ts） |
| `tests/fresh.test.mjs` | 2 KB | 34 | 白模首頁（3D 版）：剛去過的地方最鮮明，之後慢慢褪淡（src/lib/progress.ts 的 freshness / freshOf） |
| `tests/friends-db.mjs` | 2 KB | 33 | 朋友功能（M5）的「假 Supabase」：真的 Postgres（PGlite，WebAssembly 版，只在電腦上跑）+ supabase/setup.sql 原封不動。 自動測試（tests/friends.test.mjs）和本機試用的伺服器（tools/friends-server.mjs）都用它。 |
| `tests/friends.test.mjs` | 17 KB | 318 | 朋友（M5）：伺服器那邊的規矩（supabase/setup.sql，用真的 Postgres 跑）和手機那邊的行為（src/lib/friends.ts） |
| `tests/phone.mjs` | 4 KB | 97 | 測試用的「假手機」：模擬數據庫 + 載入 src/lib 真正的代碼 |
| `tests/pieces.test.mjs` | 1 KB | 24 | 首頁的 18 塊紙（3D 版）：public/city/pieces.bin 跟地圖數據對得上，沒有漏掉任何一區、任何一個地方 |
| `tests/range.test.mjs` | 4 KB | 69 | 自動測試：「到了沒有」的範圍，87 個景點逐個核對 |
| `tests/routes.test.mjs` | 2 KB | 34 | 夜晚的船（3D 版首頁）：航線全程在水上（src/city/routes.ts 對 public/city/model.bin 的海岸線） |

## tools/

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `tools/build-city.mjs` | 23 KB | 246 | 首頁沙盤（3D 香港）的數據：真的地形、真的樓 → public/city/ |
| `tools/build-dem.mjs` | 5 KB | 61 | 沙盤的地形：地政總署 5 米數碼地形（ASC 文字，302 MB）→ 地圖座標的高度圖（每格 3 點，約 21 米）→ tools/.cache/city/dem.f32 |
| `tools/build-map.mjs` | 10 KB | 193 | 生成 App 的地圖數據：152 個「地方」→ 拼成 18 區（區的外框就是地方拼起來的外框，完全貼合）→ 簡化 → 投影成 SVG 路徑 |
| `tools/build-model.mjs` | 12 KB | 136 | 首頁「白模」的數據：真地形疊成一層層白卡紙、樓併成一根根素方柱 → public/city/model.bin |
| `tools/build-pieces.mjs` | 6 KB | 66 | 白模首頁拉到最遠的樣子：18 塊紙（每區一塊，中間留一條縫），上面每個地方一片薄紙（去過才升起來，硃砂紅）。 node tools/build-pieces.mjs → public/city/pieces.bin。改了要把 src/city/data.ts 的 PIECES_V 加一 |
| `tools/build-places.mjs` | 5 KB | 96 | 生成「地方」（M3）：2019 年區議會選區 − 海面，按 data/places.csv 合併成香港人熟悉的地名 |
| `tools/build-spots.mjs` | 8 KB | 162 | 生成景點數據：data/spots.csv → data/spots.json（App 用）+ public/check/data.js（核對頁用） |
| `tools/check-album.mjs` | 11 KB | 140 | 印章冊裏的立體書逐條測（隱藏 Chrome，真的觸摸）：頁裏轉 / 放大 / 還原 / 電車、放大到整個畫面再返回、旁邊的紙照舊翻頁、看不見就停 用法（先 npm run dev:3d；a、b 兩半可以同時跑，各約 40 秒；同時跑多過兩個會太擠而超時）：   node tools/check-album.mjs <chrome.exe> <放臨時文件的資料夾> <a\|b> [網址 = http: |
| `tools/check-deps.mjs` | 3 KB | 76 | 檢查代碼的分層有沒有被打亂（npm run check、npm run build 都會先跑它）。 目的：每個功能可以獨立修改，不會「牽一髮動全身」。規則：   1. src/lib（數據、規則、計算）不可以 import 畫面（src/components、src/pages）   2. src/components（共用的畫面零件）不可以 import 頁面（src/pages） |
| `tools/check-friends.mjs` | 2 KB | 45 | 朋友功能（M5）開通後、或者改了 supabase/setup.sql 之後，對着真的 Supabase 走一遍。   node tools/check-friends.mjs <Project URL> <publishable key> 開兩個臨時的人 → 互加 → 看得到對方 → 移除 → 兩個都刪掉（不留東西）；順便確認直接讀表讀不到。 |
| `tools/check-spots.mjs` | 5 KB | 79 | 上線前的數據檢查（不用上網）：spots.csv 和 App 用的 spots.json、核對頁的 data.js 必須對得上。 改了 CSV 卻忘了跑 npm run spots、區名打錯字、座標打錯……都會在這裏擋下來，部署直接失敗。 用法：npm run check（npm run build 也會先跑它） |
| `tools/check-trial.mjs` | 16 KB | 257 | 重演「手機裏存着上一版，再打開正式版 / 3D 版」：獨立的隱藏 Chrome 扮 iPhone Safari，真的觸摸。約 40 秒 用法：node tools/check-trial.mjs <chrome.exe> <舊版 dist> <新版 dist> <放臨時文件的資料夾> |
| `tools/coast-lib.mjs` | 3 KB | 60 | 香港的陸地輪廓（OpenStreetMap 海岸線連成的多邊形），用來把區界 / 選區界的海面裁掉。 build-map.mjs（18 區）和 build-places.mjs（地方）共用，保證兩張圖的海岸線一模一樣。 海岸線緩存在 tools/.cache/osm-coastline.json（不入庫，沒有會自動下載）。 |
| `tools/decode_echarts_map.py` | 1 KB | 26 | 解碼 ECharts 的舊區界（生成 hk18-simplified.geojson），已不用 |
| `tools/find-spots.mjs` | 5 KB | 97 | 景點核對（第一步：找候選） 對 spots.csv 的每個景點，在現有座標附近約 5 公里內，用 OpenStreetMap 的地名搜索（Nominatim）找同名地點， 列出候選（名字、類型、位置、離現有座標多遠），寫到 tools/.cache/spot-candidates.json。 只用來幫 Claude 人手挑選正確的地點，不直接改數據。 |
| `tools/friends-server.mjs` | 2 KB | 41 | 朋友功能（M5）的本機試用：假 Supabase（真的 Postgres，見 tests/friends-db.mjs）+ 開發伺服器，資料只在記憶體裏，關掉就沒有。   npm run friends        → http://localhost:5174/ ，朋友功能是開着的；http://b.localhost:5174/ 是另一部手機（分開存） |
| `tools/gen-files-doc.mjs` | 9 KB | 131 | 生成 docs/FILES.md：倉庫裏每個受版本控制的文件——大小、行數、用途。 用途優先取下面 NOTES 裏手寫的說明，沒有就取文件開頭的註釋（代碼）、第一個標題（Markdown）、表頭（CSV）。 圖片多的設計資料夾合併成一行。加了或刪了文件就跑：node tools/gen-files-doc.mjs |
| `tools/get-buildings.mjs` | 2 KB | 11 | 下載沙盤用的樓：地政總署「Building」（輪廓、底高、頂高，DATA.GOV.HK / 空間數據共享平台，免費、註明來源）。 按 OBJECTID 分批讀，斷了可以接着跑；約 100 MB → tools/.cache/city/bld/（不入庫）。之後跑 tools/build-dem.mjs、npm run city |
| `tools/make-icons.mjs` | 2 KB | 39 | 由 design/logo/logo.png（1092 × 1092，方角，手機自己裁圓角）生成各尺寸圖示：npm run icons 瀏覽器分頁用的 public/favicon.svg 是另外手寫的簡化版（同一個形狀），不由這裏生成 |
| `tools/make-pop-still.mjs` | 6 KB | 70 | 由真的立體書「拍」一張打開好的樣子（透明底），給印章冊那一頁用；順手做 3D 試用版的 App 圖標。約 20 秒 先開 npm run dev:3d，再：node tools/make-pop-still.mjs <chrome.exe> <放臨時文件的資料夾> [景點編號] 印出來的 still 數字抄進 src/pop/spots.ts（書在圖裏佔哪裏、郵戳四個角落在哪裏） |
| `tools/make-share-art.mjs` | 13 KB | 244 | 景點插畫邊框（2026-12-15 Chris：用 Gemini 畫一套插畫，邊框體現各景點的元素，中間放相片）。 用法：node tools/make-share-art.mjs（全部重做）；node tools/make-share-art.mjs s002 s002-crayon（只做這幾張，其他照舊） 讀 design/share-art/raw/sNNN.jpg（Gemini 畫的原圖， |
| `tools/make-test-photo.mjs` | 4 KB | 86 | 做一張帶拍攝時間和 GPS 的測試相（JPEG），試「補錄以前去過的地方」用（不用真的出門拍相）。 用法：node tools/make-test-photo.mjs 輸出.jpg 緯度 經度 "2026:12:11 12:42:58" [誤差米]       緯度寫 none 就做一張沒有位置的相。 |
| `tools/picto-board.mjs` | 2 KB | 21 | 把章面圖案畫成一張對比板：design/pictos-board.svg（大圖，墨藍）+ 章面大小（紅）。用法：node tools/picto-board.mjs |
| `tools/places-lib.mjs` | 6 KB | 98 | 「地方」（M3）的幾何：2019 年區議會選區 − 海面，按 data/places.csv 歸到各個地方，郊區大選區按 data/place-splits.csv 再切。 build-map.mjs（App 的地圖）和 build-places.mjs（核對頁）共用，保證兩邊的地方一模一樣。 |
| `tools/spots-lib.mjs` | 3 KB | 90 | 景點數據的共用小工具：讀 spots.csv、算距離 |
| `tools/trace-picto.mjs` | 26 KB | 586 | 把 Gemini 畫的景點圖案（design/gemini/out/sNNN.jpg，白底墨藍線）描成章面用的線條路徑。 |

## （根目錄）

| 文件 | 大小 | 行數 | 用途 |
|---|---|---|---|
| `tsconfig.json` | 537 B | 29 | TypeScript 設定 |
| `vite.config.ts` | 8 KB | 143 | Vite + PWA 設定：BASE_PATH、版本標記 __BUILD__、manifest、Workbox（/check/ 不緩存、字體運行時緩存） |
