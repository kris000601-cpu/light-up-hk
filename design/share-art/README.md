# 景點插畫邊框（分享卡片）

> **2026-12-27 起不碰 Chris 的剪貼板**：下面凡是「剪貼板」「Ctrl+V」「複製圖片」的步驟都改用 `design/popup/README.md`「Gemini 不碰剪貼板」那個做法（舊做法弄走過他自己截的圖）。

2026-12-15 Chris 定方向：用 Gemini（Nano Banana）給每個景點畫一張插畫邊框，四周畫那個景點的元素，中間放用戶的相片；不用太複雜，審美和配色要高級。
（之前用代碼做的熱力、字符、蠟筆三種畫法 Chris 嫌醜，已刪。）

> **2026-12-27 起先看這幾句，跟下面舊記錄不同時以這裏為準**：
> 1. 現行流程是最後一節「2026-12-16 起的流程」；提示詞由 `scripts/prompt.mjs` 產生，不用手抄下面的骨架。
> 2. Gemini 模式選「**自動**」、思考等級用預設（不是 Neon 高），解像度**不要揀 2K**，用預設的 1K（756 × 1344）：1K 一張約佔短時額度 1%，2K 約 4%，放大到 1080 看不出分別（2026-12-27 比過）。
> 3. 新的一張開新對話；只改一處小毛病就留在同一個對話裏改。參考圖最多 3 張。
> 4. 用的是 Chris 自己聊天的額度：他說畫才畫，先講要用多少，最多用一半。
> 5. 在他的 Chrome 裏一張的做法（2026-12-16 最順的）：`prompt.mjs <編號>` → 開 `gemini.google.com/image`，等約 10 秒 → `find` 找檔案輸入框，傳給「更多上傳選項」下面**第一個** → 按輸入框、Ctrl+V → 用 JS 確認圖和字都在才送出 → 等圖（約 40～90 秒）→ JS 把大圖畫到 canvas、寫進剪貼板 → `step.ps1 <剛畫好的> <下一張>` → 看檢查圖。報「Navigation has not finished」就等 5 秒再試。幾步合成一次 `browser_batch`，省 Claude 額度。
> 6. **一張可以整個包成一次 `browser_batch`**（2026-12-27 用了二十多次）：開頁 → 等 9 秒 → `find` 檔案輸入框 → 上傳 → JS `focus()` 輸入框 → Ctrl+V → JS 按「寬高比」再按 9:16 → JS 核對字數、圖的張數、9:16 都對才按「發送」→ 等 20 秒 → JS 等到闊過 700 的圖 → 畫到 canvas 寫進剪貼板。檔案輸入框的 ref 通常不變（ref_394 或 ref_402，看窗口大小），錯了批次會自己停。按鈕用 JS 按，不要用坐標（窗口大小會變）。跟着跑 `step.ps1`，一張約 1 分半鐘。

## 第一輪做法（舊，只作記錄）

1. Chrome 打開 gemini.google.com（試樣那個對話：https://gemini.google.com/app/ff02ac5358fdc2bd ） →「+」→「製作圖片」；寬高比選 **9:16**；模型 **Neon**、思考等級 **高**。同一個對話裏一張張畫（後面的說「Same style … as the previous images」，風格比較統一）。
2. 畫好按圖上的「複製圖片」，再用 PowerShell 從剪貼板存檔（1530 × 2720）：
   `[System.Windows.Forms.Clipboard]::GetImage().Save(…)`，存成 `raw/sNNN.png`，之後轉成 JPEG（品質 94）放 `raw/sNNN.jpg`。
3. `node tools/make-share-art.mjs`：縮到 1080 × 1920、白底變透明、量出中間放相片的空位（`src/data/share-art.json`），輸出 `public/share-art/sNNN.webp`（每張約 0.5 MB，分享時才下載，不放進離線緩存）。
4. 卡片的畫法在 `src/lib/shareArt.ts`：紙（#FBF8F0）→ 相片 → 插畫疊在上面 → 景點名、日子、「點亮香港」。
5. 內部設計板看效果：`?mock=1&frames=preview`（最上面「景點插畫」，可揀自己的相）。

## 提示詞（第一張用完整版；之後的開頭改成「Same style, palette, texture and layout rules as the previous images (…)」）

```
Generate an image. Vertical 9:16 portrait illustration used as a photo frame. Pure white background (#FFFFFF).
The large central area (about 78% of the width and 52% of the height, centred slightly above the middle) must stay
completely EMPTY pure white, because a photo will be placed there later. Draw only around the edges: a top band,
a bottom band, a little on the sides; one or two elements may slightly overlap the edge of the empty area.
Subject: <景點>. Only 5 simple elements: <元素>.
Style: naive art, like a children's picture book drawn with oil pastels and crayons: wobbly hand-drawn outlines,
visible crayon grain and waxy texture, playful but refined and calm, generous white space, not cluttered,
flat shapes, no shading, no realism.
Palette (sophisticated and muted, use only these): deep ink navy #2D3E5C, vermilion red #B9473A, warm ochre #D4A24C,
sage green #8FA88A, soft sky blue #A9C3D2. Nothing neon, no black.
No text, no letters, no numbers, no logos, no border line around the canvas, no frame line around the empty area.
```

調色：三墨（墨藍、印泥紅）+ 赭黃、灰綠、淡天藍三個低飽和色；紙色 #FBF8F0。分享卡片可以用彩色（App 介面仍守三墨規則）。

## 第一輪試樣（2026-12-15）

| 編號 | 景點 | 元素 |
|---|---|---|
| s001 | 太平山頂 · 獅子亭 | 獅子亭、山頂纜車、山和樹、雲、山下的高樓剪影 |
| s023 | 尖沙咀鐘樓 · 星光大道 | 鐘樓、天星小輪、維港海浪、星星、海鷗 |
| s085 | 長洲 | 包山、平安包、小漁船、單車、海浪 |

## Naive 要的是甚麼（2026-12-15 Chris 定）

Chris 說的 naive 是**現在平面設計流行的「稚拙風」**：像 5～6 歲小孩用蠟筆 / 油粉彩畫的，線條歪扭、塗色出界、看得見來回塗的筆觸、豆豆眼、顏色鮮豔飽和（檸檬黃、番茄紅、草綠、鈷藍、粉紅、橙）；參考是意大利童書封面（恐龍）、黃底紅線的獨立音樂海報、蠟筆花朵海報。**不是**藝術史上的素人畫家：曾按金山農民畫（對稱圖案花邊）和 Alfred Wallis（鳥瞰海港油彩）各畫了一版，Chris：「丑死了」，已刪。最早那套「低飽和高級色」的提示詞也太拘謹，以後用鮮豔色。

## 定稿：兩種畫法都留（2026-12-15 Chris 定）

黃底紅線那版不要了（已刪）。每個景點畫兩張：

| 檔名 | 畫法 | 樣板（發給 Gemini 的畫風參考） |
|---|---|---|
| `sNNN.jpg` | 淡蠟筆：低飽和五色（墨藍、朱紅、赭黃、灰綠、淡天藍），東西少、留白多、雅致 | `s023.jpg` + `s085.jpg` |
| `sNNN-crayon.jpg` | 濃蠟筆：鮮豔、塗得滿、看得見筆觸、東西大到出界 | `s023-crayon.jpg` |

先畫最有名、去的人最多的：太平山頂 s001、尖沙咀 s023、天壇大佛 s082、黃大仙祠 s036、廟街 s024、赤柱 s018、大澳 s083、怪獸大廈 s012、長洲 s085。設計板按這個次序排，每個景點一行：左淡蠟筆、右濃蠟筆。

## 做法（2026-12-15 第二輪起）

每張開一個**新對話**（在同一個對話裏叫它「再畫一次 / 改一下」常被拒絕或出錯），一次發 3～5 張圖 + 一整段提示詞：

1. **畫風樣板**（上表）。
2. **實景相片** 1～2 張：Wikimedia Commons（可自由使用的相片庫）搜景點英文名，用 `https://commons.wikimedia.org/wiki/Special:FilePath/檔名?width=800` 下載到 `tools/.cache/ref/`（不入庫；搜尋 API 連續查太快會被限流，每次隔幾秒）。只用來讓 Gemini 畫得像，不照抄相片。
3. **版面示意圖**：白底 1530×2720 + 一個灰色（#d9d9d9）長方形，標出相片放哪裏（提示詞叫它那一塊保持純白、不要畫灰框）。不給這張的話，Gemini 經常把東西畫到正中間，放不下相片。款式（橫 / 直的比例）：`guide-tall`（0.14–0.86 / 0.11–0.64，主角坐在下面三分之一）、`guide-mid`（0.17–0.83 / 0.30–0.76）、`guide-high`（0.17–0.83 / 0.20–0.66，下面留多點畫景點）、`guide-left`（0.08–0.72 / 0.26–0.72）、`guide-right`（0.28–0.92 / 0.26–0.72）。
4. 9:16、Neon 高（每開一個新對話都要重新揀）；按「複製圖片」→ PowerShell 先清空剪貼板、等到有新圖才存（不清空的話，複製沒成功時會存成上一張，試過兩次）。
   **複製失敗**（右上角寫「Can't copy to clipboard」，或者剪貼板一直是空的）：圖其實已經在頁面裏，用 JS 把頁面上那張 1530×2720 的 `img` 畫到 canvas、寫進剪貼板，再跑 `clip-save.ps1`。
   **一次只畫一張**：同時開兩個對話畫，後面那個會回「image generation isn't available」。Gemini 出錯時（「I'm having a hard time…」「encountering an error」）先去「用量限額」看看是不是額度用完，不是就過幾分鐘再試。
   **構圖對了但比例不對**（例如放相片的空位太矮）：開新對話，把那張圖當 Image 1、新的版面示意圖當 Image 2，叫它「redraw Image 1，只改比例」，比重頭畫穩。
5. `node tools/make-share-art.mjs` → 設計板 `?mock=1&frames=preview` 揀一張相看放得好不好。

小工具都在 `design/share-art/scripts/`：`guide.mjs`（版面示意圖）、`clip-clear.ps1` / `clip-save.ps1`（清空 / 存剪貼板的圖，原圖存到 `tools/.cache/gen/`，不入庫）、`tojpg.mjs`（PNG → `raw/` 的 JPG）、`check.mjs`（套上人像假相片自己檢查）、`pairs.mjs`（每個景點拼一張左淡右濃的對比圖，直接在對話裏發給 Chris）。

在 Chris 的 Chrome 裏操作 Gemini（他 2026-12-15 授權）的次序：開 `gemini.google.com/image` → 用 `find` 找隱藏的 file-input（三個之中的**第二個**，收圖片那個）→ `file_upload` → 比例揀 9:16 → 模型選單「思考等級」揀「高」，確認寫着「Neon 高」（有時會自己變成 Hydrogen；額度用完時同一個位置會變成「升級」按鈕，不要按）→ 貼提示詞、送出 → 等圖（約 40～90 秒）→ 先跑 `clip-clear.ps1` → 按「複製圖片」→ `clip-save.ps1`。存完用 `md5sum` 看有沒有重複。

濃蠟筆的提示詞骨架（關鍵是一開頭就講清楚「不要彩色鉛筆」和「東西大、被畫面邊切掉」；只說 copy the style 的話 Gemini 會畫成精緻的彩鉛插畫）：

```
Generate an image: a vertical 9:16 children's crayon drawing used as a photo frame. STYLE is the most important thing: copy Image 1's style exactly. It was drawn by a 6-year-old with fat wax crayons and oil pastels pressed hard: every shape is filled SOLID with dense, heavy, overlapping scribble strokes in two to four bright colours (you can see the strokes but almost no paper shows through inside the shapes), thick wobbly dark-navy outlines that overshoot, crude lopsided shapes, no small details, no thin lines, no hatching, no shading, polka dots and zigzag stripes on things. Bright saturated colours: lemon yellow, tomato red, grass green, cobalt blue, hot pink, orange. NOT coloured pencil, NOT a neat illustration.
SUBJECT: <景點>. Image 2 is a photo, only so it is recognisable: <最認得出的特徵>.
LAYOUT: Image 3 is a layout guide on the same 9:16 canvas; the grey rectangle is where a photo will go, so that whole area must stay pure white with nothing drawn inside it; do not draw the grey box or any frame line.
COMPOSITION, everything big and bold and cropped by the canvas edges: <上 / 下 / 左 / 右各放甚麼>. Pure white background, no text, no letters, no numbers, no people.
```

淡蠟筆的提示詞骨架：

```
Generate an image: a vertical 9:16 illustration used as a photo frame. STYLE: copy Images 1 and 2 exactly (they are from the same series; do not copy their subjects or layouts): a naive children's-picture-book drawing in crayon and coloured pencil, wobbly hand-drawn outlines, visible crayon grain, light airy fill, flat shapes, no shading, no realism; calm, refined and sparse, with lots of white space. Use ONLY this muted, sophisticated palette: deep ink navy #2D3E5C, vermilion red #B9473A, warm ochre #D4A24C, sage green #8FA88A, soft sky blue #A9C3D2. Nothing neon, no black.
SUBJECT / LAYOUT 同上。
COMPOSITION (only a few elements, around the edges): <…>.
```

構圖每張都要不同（Chris：尖沙咀和長洲太像）；同一景點的兩張也換位置（例：濃蠟筆大佛坐在上面、淡蠟筆大佛坐在右下山頂）。不畫人（畫人容易被拒絕）。

## 交貨前自己檢查（2026-12-15 Chris：「你自己都知道要改了，為什麼還做出來」）

有一條不過就重畫，過了才給 Chris 看，不要把「已知不足」列給他等他點頭。每張都先套上假相片看：
`node tools/make-share-art.mjs` → `node design/share-art/scripts/check.mjs 輸出.jpg s082-crayon s024 …`

1. **套上人像相片不滑稽**：相片頭頂上方不放佛像、房子、動物這類「坐着 / 站着」的東西（大佛第一版就坐在人的頭頂）。頭頂只放天空裏本來有的：雲、太陽、星、鳥、纜車、掛着的燈籠和彩旗、屋簷。
2. **沒有東西飄着**：每件東西都站在地上 / 水上，或者由畫面邊、屋、繩子連着。平安包、海豚、招牌不可以無緣無故浮在白紙上；底邊不可以像被剪刀剪斷。
3. **認得出是香港這個地方**：不會看成歐洲、日本或隨便一個地方（廟街第一版的招牌是歐式鐵花架）。招牌用當舖「蝠鼠吊金錢」、直身霓虹招牌。
4. **相片夠大**：空位（`src/data/share-art.json` 的 win）高度至少約 900、直身人像放得下；提示詞寫明空位由百分之幾到百分之幾。
5. **疏密跟同一套的其他張差不多**：濃蠟筆四邊要塗滿、東西出界；淡蠟筆可以疏，但不可以只有幾粒小東西散在白紙上。
6. 沒有字、沒有假字；線條沒有斷開、沒有多出來的手腳；同一景點兩張的構圖不同。

找過現成的 skill（2026-12-15）：插件目錄和 GitHub 上的多是網頁介面審美（taste-skill）或者要付費接口的生成工具，沒有一個是管蠟筆 / 稚拙畫風的，所以沒有裝。只借用了 illo-skill（tmchow，MIT）的一個做法：每張圖交出去之前過一張「不過就重畫」的清單，就是上面這張。

## 已畫（2026-12-15，2026-12-16 重畫 7 張）

| 編號 | 景點 | 淡蠟筆 | 濃蠟筆 | 實景參考（Commons 檔名） |
|---|---|---|---|---|
| s001 | 太平山頂 | 獅子亭、纜車、山、高樓剪影 | 巨大綠色纜車斜着爬（豆豆眼車燈）、獅子亭、彩色高樓、維港 | Peak Tram(Green light) 10-09-2022(2)、Peak tram approaching The Peak (Peak Tram), 2006 (01) |
| s023 | 尖沙咀鐘樓 | 鐘樓、天星小輪、星星、海鷗 | 巨大鐘樓出界（笑臉鐘面）、半截天星小輪、亂塗的浪、花 | （第一輪沒用參考相） |
| s082 | 天壇大佛 | 大佛坐在右下山頂、長樓梯，上面一條纜車線兩個車廂 | 大佛正面坐在下面的山上、樓梯、蓮花，左上纜車、太陽（2026-12-15 重畫：第一版佛像在相片上面，坐到了人的頭頂） | Tian Tan Buddha by Beria、Ngong Ping 360 Cabins |
| s036 | 黃大仙祠 | 整座廟門就是相框：金色屋頂、左右兩條紅柱到地、兩個燈籠，石欄石階上放香爐和籤筒小桌（2026-12-16 重畫：第一版屋頂沒有柱、香爐籤筒飄在白紙上） | 橙黃晚霞塗滿四邊，大紅燈籠一串在上（中間一個的穗子垂到相片前面），大殿、香爐和煙、籤筒在下（2026-12-16 重畫：第一版的穗子、煙、籤筒被切成直線） | HK WongTaiSinTemple |
| s024 | 廟街夜市 | 右邊唐樓外牆，橫鐵通掛着當舖「蝠鼠吊金錢」、公雞直招牌、飯碗圓招牌；兩串燈籠橫過頂上；左下攤檔和煲仔飯、紅圓凳（2026-12-15 重畫：第一版招牌是歐式鐵花架） | 深藍夜空、彩色燈籠、霓虹形狀、條紋攤檔 | Temple Street Night Market 01-04-2015(3)、Temple Street Night Market, Kowloon, Hong Kong |
| s018 | 赤柱 | 美利樓在右下的岸邊大石上，左邊綠山、前面海和三隻小船，上面只有雲和海鷗（2026-12-16 重畫：第一版美利樓壓在相片上面） | 美利樓、紅白條紋帆船、彩色小船、太陽海鷗 | Murray House Stanley Hong Kong、Stanley Hong Kong Murray House boats |
| s083 | 大澳 | 一排棚屋和小艇在下，粉紅海豚在屋前的海裏跳出來，右邊屋後竹架晒着三排鹹魚，上面雲和兩隻白鷺（2026-12-16 重畫：第一版海豚在天上） | 彩色棚屋疊在左邊、晒魚一串在上、太陽和粉紅雲，粉紅海豚在小艇旁的海裏跳出來（2026-12-16 重畫：第一版海豚在相片上面） | Tai O stilt houses 01、02 |
| s012 | 怪獸大廈 | 左右兩幢樓、底下一排窗和盆栽、上面天空和一隻鳥、晾衫竹 | 由天井抬頭望，四面牆往中間傾，中間的天空就是相片 | Monster Building courtyard upward view Quarry Bay Hong Kong 2024 dllu、Yick Cheong Building and Yick Fat Building. Aug. 2015.A |
| s002 | 大館 | 左邊一棵芒果樹伸上去，下面營房大樓和檢閱廣場的太陽傘 | 整個紅磚拱門就是相框（相片頂部是半圓），綠鐵閘打開，下面咖啡杯、太陽傘、芒果樹 | Former Central Police Station compound |
| s022 | 故宮 | 博物館在海邊、紅帆船，上面雲和三隻鷹 | 兩扇大紅門釘門打開，中間是博物館，下面青花瓶和小龍 | Hong Kong Palace Museum |
| s037 | 南蓮園池 | 右邊大松樹伸到頂上，下面金色圓滿閣、紅橋、蓮花 | 左邊松樹、右邊荷花做框，下面圓滿閣、紅橋、錦鯉 | Nan Lian Garden |
| s038 | 彩虹邨 | 右邊一幢淡彩虹色的樓，下面籃球場 | 左右兩幢彩虹樓，上面彩虹，下面彩色球場 | Choi Hung Estate |
| s016 | 龍脊 | 右下一條山脊和山徑，左上滑翔傘 | 一條睡着的綠龍，背脊就是山徑（左右翻轉過） | Dragon's Back |
| s085 | 長洲 | 左邊整座包山、彩旗由包山拉到右邊，下面碼頭上有單車和一籠平安包、海上小艇（2026-12-16 重畫：第一版平安包飄在天上） | 藍天塗滿上面和兩邊，木碼頭上有笑臉平安包、單車、包山，右邊漁船，上面彩旗、太陽、海鷗（2026-12-16 重畫：第一版單車浮在半空） | Cheung Chau Bun Tower 2008 (2) |

Gemini 額度：一輪大約 20 張，快用完時會提示「你的用量限額所剩不多了」，用完寫「已達到上限 · 額度將於 HH:MM 重置」（幾小時後）。

## 重畫時最有用的做法（2026-12-16）

一輪重畫了七張（長洲、大澳、黃大仙各兩張，赤柱淡蠟筆），全部過了上面的自己檢查。試出來的：

- **預設思考等級**、參考圖**最多 2～3 張**、提示詞只寫「要甚麼」，少寫「不要甚麼」。「高」等級連續出錯。一次只畫一張，上一張出了圖才發下一張。報錯就開新對話、把提示詞縮短再發（赤柱第二次就成）。
- **Gemini 聽不懂「把某件東西移下來」**（大澳的海豚移到了屋頂上）。有效的做法：自己先把那件東西剪下來貼到對的位置（粗略的拼貼就夠），當成 Image 1 叫它「照這個位置重畫乾淨」。
- **相片太矮**：把剛畫好的那張當 Image 1，再附一張灰色長方形的版面圖，寫「同樣的東西，空位高一點，海在最下面四分之一」。
- **東西飄着、屋頂沒有柱**：叫它畫成一個完整的景（整座廟門、整個碼頭、整段海岸），不要一件件擺。
- 空位自動找得不好（煙、穗子把相片擠歪）：在 `tools/make-share-art.mjs` 的 `WIN` 直接寫位置。插畫疊在相片上面，所以一點點穗子伸到相片前面反而好看；白色的東西（海鷗、包子）不可以，白色會變透明。
- 2026-12-16 修了去白底：以前淡色會偏色（淡藍的雲發紫、淡粉的海豚發灰），18 張都用新算法重做過。

## 2026-12-16 起的流程（畫其餘景點）

- **構圖全部先定好**，寫在 `plan.mjs`（每個景點：英文名、實景相、淡 / 濃各一段構圖）。`node design/share-art/scripts/prompt.mjs` 列出還沒畫的；加編號（`s045-crayon`）就把提示詞放進剪貼板（在 Gemini 按 Ctrl+V），並印出要上傳的三張圖。
- 找實景相：`scripts/refs.mjs 總覽.jpg "s045=Tsing Ma Bridge" …`（Wikimedia Commons 查得太快會限流，腳本會自己等）。**先看實景再定構圖**：憑記憶寫錯過（午炮其實是藍金色、青山禪院的山門是黃牆）。
- 取圖：按「複製圖片」常失敗 → 直接用頁面 JS 把 `model-response img` 裏闊過 1000 那張畫到 canvas、寫進剪貼板，再跑 `clip-save.ps1 …/tools/.cache/gen/sNNN.png`；然後 `scripts/take.mjs 檢查圖.jpg sNNN`（轉 JPG → 去白底 → 套假相片）。
- **最好看的構圖是「那個地方本身做相框」**（紅磚拱門、故宮大門、兩幢彩虹樓）。淡蠟筆每張換位置：左邊一棵樹、右邊一幢樓、右下一條山脊……不要老是「下面一個景 + 上面兩朵雲」。
- `make-share-art.mjs` 可以只做幾張（後面加編號）；自動找的空位不好就在 `WIN` 手寫，拱形寫進 `ARCH`。
- 2026-12-16 晚起畫的景點不再逐個寫進上面的表，構圖看 `plan.mjs`。
- 一張畫完接下一張：`scripts/step.ps1 剛畫好的 下一張`（存圖 → 檢查圖在 `tools/.cache/c-*.jpg` → 下一張提示詞進剪貼板；沒有存到就停）。改構圖 `comp.mjs`，相片位置 `win.mjs`（在檢查圖上量四邊），總覽 `sheet.mjs`。
- **小毛病在同一個對話裏叫它改一處**（「Edit this picture and change only one thing…」）：其餘一點不變（青馬大橋補上遠處那座橋塔就是這樣）。冒出來的假字、小橫線自己用 `patch.mjs` 拿旁邊的顏色蓋掉，不用花額度。
- **不要照抄樣圖的太陽和雲**：第一輪有四張濃蠟筆的太陽和粉紅雲一模一樣（提示詞已加「do not copy」；已畫的兩張左右翻轉、兩張淡的把雲搬了位）。
- Gemini 額度：模式選「自動」，一個時段約 23 張（選 Neon 只有約 10 張，畫出來看不出分別；用量頁 https://gemini.google.com/usage ），約 5 小時恢復；另有每週總額，一張約佔 0.6%。用完會說「as soon as your limit resets」。不要按「升級」。

版面圖在 `tools/.cache/ref/`（不入庫），沒有了就用 sharp 畫一張 1530 × 2720 白底加 #d9d9d9 長方形。

## 2026-12-27 這一輪（13 個景點、26 張，短時額度 1% → 32%，每週 3% → 7%）

香港仔避風塘、西貢海濱、萬宜東壩、濕地公園、獅子山、鐵路博物館、許願樹、藍屋、PMQ、堅尼地城、姻緣石、午炮、春秧街。學到的：

- **火車、電車不要畫成「灰色圓臉」**：第一版火車頭很像 Thomas 小火車（有版權），在同一個對話叫它「只改車頭、不要臉」就成。
- **石頭、山的臉只要豆豆眼和一個小笑**：寫 smiling face 會畫出有鼻子的人臉，很怪。
- **雀鳥會照抄**：西貢、濕地、東壩三張的海鷗畫得一模一樣；擦掉或左右翻轉。
- **電線、煙要有頭有尾**：半空斷掉的電線擦掉；飄在右上角的煙搬回火車煙囪（貼上時用 multiply，不會有白框）。
- **鐘面要核對時間**：午炮的鐘畫成 1 點，去掉短針變正午。
- **主角放右邊（`left` 版面）的濃蠟筆，相片會太窄**：濃蠟筆一律用 `full`。
- Gemini 說出錯或「愛莫能助」：同一句再試通常沒用，換一張參考相、把句子寫短就成。
