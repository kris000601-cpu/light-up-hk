# 景點插畫邊框（分享卡片）

2026-12-15 Chris 定方向：用 Gemini（Nano Banana）給每個景點畫一張插畫邊框，四周畫那個景點的元素，中間放用戶的相片；不用太複雜，審美和配色要高級。
（之前用代碼做的熱力、字符、蠟筆三種畫法 Chris 嫌醜，已刪。）

## 第一輪做法（試樣；之後改用下面「第二輪起」的做法）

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

## 已畫（2026-12-15）

| 編號 | 景點 | 淡蠟筆 | 濃蠟筆 | 實景參考（Commons 檔名） |
|---|---|---|---|---|
| s001 | 太平山頂 | 獅子亭、纜車、山、高樓剪影 | 巨大綠色纜車斜着爬（豆豆眼車燈）、獅子亭、彩色高樓、維港 | Peak Tram(Green light) 10-09-2022(2)、Peak tram approaching The Peak (Peak Tram), 2006 (01) |
| s023 | 尖沙咀鐘樓 | 鐘樓、天星小輪、星星、海鷗 | 巨大鐘樓出界（笑臉鐘面）、半截天星小輪、亂塗的浪、花 | （第一輪沒用參考相） |
| s082 | 天壇大佛 | 大佛坐在右下山頂、長樓梯，上面一條纜車線兩個車廂 | 大佛正面坐在下面的山上、樓梯、蓮花，左上纜車、太陽（2026-12-15 重畫：第一版佛像在相片上面，坐到了人的頭頂） | Tian Tan Buddha by Beria、Ngong Ping 360 Cabins |
| s036 | 黃大仙祠 | 金色屋簷在上（兩個燈籠）、左下香爐、右下籤筒 | 大殿在下、一串紅燈籠、香爐和煙、籤筒 | HK WongTaiSinTemple |
| s024 | 廟街夜市 | 右邊唐樓外牆，橫鐵通掛着當舖「蝠鼠吊金錢」、公雞直招牌、飯碗圓招牌；兩串燈籠橫過頂上；左下攤檔和煲仔飯、紅圓凳（2026-12-15 重畫：第一版招牌是歐式鐵花架） | 深藍夜空、彩色燈籠、霓虹形狀、條紋攤檔 | Temple Street Night Market 01-04-2015(3)、Temple Street Night Market, Kowloon, Hong Kong |
| s018 | 赤柱 | 美利樓在上（隔海望）、下面海和小船 | 美利樓、紅白條紋帆船、彩色小船、太陽海鷗 | Murray House Stanley Hong Kong、Stanley Hong Kong Murray House boats |
| s083 | 大澳 | 一排棚屋和小艇在下、左上白海豚、右邊竹竿掛三條鹹魚 | 彩色棚屋、晒魚、粉紅海豚、小艇 | Tai O stilt houses 01、02 |
| s012 | 怪獸大廈 | 左右兩幢樓、底下一排窗和盆栽、上面天空和一隻鳥、晾衫竹 | 由天井抬頭望，四面牆往中間傾，中間的天空就是相片 | Monster Building courtyard upward view Quarry Bay Hong Kong 2024 dllu、Yick Cheong Building and Yick Fat Building. Aug. 2015.A |
| s085 | 長洲 | 包山、平安包、小艇、單車 | 笑臉平安包、包山、單車、漁船、彩旗 | Cheung Chau Bun Tower 2008 (2) |

Gemini 額度：一輪大約 20 張，快用完時會提示「你的用量限額所剩不多了」，用完寫「已達到上限 · 額度將於 HH:MM 重置」（幾小時後）。

## 下一輪先畫這四張（2026-12-15 晚停在這裏，Chris 要用電腦）

自己檢查時發現跟大佛同一類毛病（東西飄在天上 / 壓在相片頭頂），未畫完：

- **s085 長洲 淡蠟筆**：第一版四個平安包飄在天上。已改好構圖（包在蒸籠裏、彩旗由包山拉到右邊），但包子的紅圈像眼珠，最後一張（純白包子）在 Gemini 對話 https://gemini.google.com/app/ed594ea4e20ca2f2 ，畫完了就直接取圖、檢查。
- **s083 大澳 淡蠟筆**：海豚在天上、鹹魚掛在半空。參考圖：`raw/s083.jpg` + `guide-mid`。
- **s083-crayon 大澳 濃蠟筆**：海豚和水花在相片上面、水花底邊像被剪斷。參考圖：`raw/s083-crayon.jpg`。
- **s018 赤柱 淡蠟筆**：美利樓壓在相片上面、底邊切平。參考圖：`raw/s018.jpg` + `murray2` + `guide-high`。

今晚試出來的：思考等級「高」連續出錯，改用**預設等級**、參考圖**最多 2～3 張**、提示詞只寫「要甚麼」（少寫「不要甚麼」）就成功；帶店名的霓虹相片可能會被拒，改用自己畫的招牌輪廓（`tools/.cache/ref/pawn-sign.png`）。

三張的提示詞：

```
[s083] Generate an image: redraw Image 1 as a vertical 9:16 illustration in exactly the same crayon picture-book style and the same muted colours: Tai O fishing village in Hong Kong. Keep the row of wooden stilt houses standing in the pale blue water and the small red boat at the bottom. Move the grey dolphin down: it now leaps out of the sea at the very bottom left of the picture, in front of the houses, with its splash in the same water. Move the dried fish: they now hang in a row from a tall simple bamboo drying rack that stands firmly on the wooden deck of the rightmost stilt house and rises along the right edge of the picture. At the top there is only a soft pale blue scribbled cloud and two small white egrets flying. Image 2 is the layout guide on the same canvas: the grey rectangle marks an area that stays completely empty white paper for a photo. No writing.

[s083-crayon] Generate an image: redraw Image 1 as a vertical 9:16 children's drawing in exactly the same fat wax-crayon scribble style, same thick wobbly dark-navy outlines and same bright colours. It is Tai O fishing village. Keep the colourful stilt houses stacked up along the left side, the blue and green scribbled sea across the bottom, and the line of colourful dried fish hanging across the top. Change one thing: the pink dolphin belongs in the sea. It now leaps out of the water at the bottom of the picture, in the lower middle between the stilts and the red boat, big and smiling, with a blue splash in the same sea. The red boat with the yellow roof stays at the lower right, cropped a little by the right edge. Where the dolphin used to be, at the top right, draw a big yellow crayon sun cropped by the corner and one fat pink cloud; the fish line runs in front of them all the way to the right edge. The right-hand middle area stays completely empty white paper as in Image 1, a bit wider: from 34% to 100% of the width and from 22% to 70% of the height. No writing.

[s018] Generate an image: redraw Image 1 as a vertical 9:16 illustration in exactly the same crayon picture-book style, same wobbly lines and same muted colours: Murray House on the waterfront in Stanley, Hong Kong. Image 2 is a photo of the real place. One connected landscape at the bottom of the picture: the long white colonnaded building with its red-brown roof and chimneys stands on a shore of big ochre rocks, in the lower part of the picture just below 68% of the height, slightly to the right and cropped a little by the right edge; below it pale blue sea runs across the full width with three small wooden boats. Behind the building a sage-green hill rises, and its slope climbs up the right edge of the picture with a few round trees. At the top there is only sky: one soft pale blue scribbled cloud at the upper left and two white seagulls at the upper right. The building is down on the shore, not at the top. Image 3 is the layout guide on the same canvas: the grey rectangle marks an area that stays completely empty white paper for a photo. No writing.
```
