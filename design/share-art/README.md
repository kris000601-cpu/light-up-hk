# 景點插畫邊框（分享卡片）

2026-12-15 Chris 定方向：用 Gemini（Nano Banana）給每個景點畫一張插畫邊框，四周畫那個景點的元素，中間放用戶的相片；不用太複雜，審美和配色要高級。
（之前用代碼做的熱力、字符、蠟筆三種畫法 Chris 嫌醜，已刪。）

## 做法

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

## 已畫（試樣，2026-12-15，等 Chris 看）

| 編號 | 景點 | 元素 |
|---|---|---|
| s001 | 太平山頂 · 獅子亭 | 獅子亭、山頂纜車、山和樹、雲、山下的高樓剪影 |
| s023 | 尖沙咀鐘樓 · 星光大道 | 鐘樓、天星小輪、維港海浪、星星、海鷗 |
| s085 | 長洲 | 包山、平安包、小漁船、單車、海浪 |

## Naive 要的是甚麼（2026-12-15 Chris 定）

Chris 說的 naive 是**現在平面設計流行的「稚拙風」**：像 5～6 歲小孩用蠟筆 / 油粉彩畫的，線條歪扭、塗色出界、看得見來回塗的筆觸、豆豆眼、顏色鮮豔飽和（檸檬黃、番茄紅、草綠、鈷藍、粉紅、橙）；參考是意大利童書封面（恐龍）、黃底紅線的獨立音樂海報、蠟筆花朵海報。**不是**藝術史上的素人畫家：曾按金山農民畫（對稱圖案花邊）和 Alfred Wallis（鳥瞰海港油彩）各畫了一版，Chris：「丑死了」，已刪。最早那套「低飽和高級色」的提示詞也太拘謹，以後用鮮豔色。

## 尖沙咀新的兩版（設計板左右掃比較，連同原來那版）

| 檔名 | 畫法 | 構圖 |
|---|---|---|
| `s023-crayon` | 濃蠟筆：塗得滿、每樣東西幾種顏色、波點和鋸齒紋 | 巨大的鐘樓由左下角沖上去、被畫面邊切掉，鐘面有豆豆眼笑臉；天星小輪由右邊駛入、半截出界；底下一大片亂塗的海浪；右上粉紅雲、太陽、海鷗；鐘樓腳下兩朵大花 |
| `s023-poster` | 黃底紅線：整片檸檬黃，紅色簽字筆單線塗鴉、不填色，幾筆鈷藍點綴 | 中間白框放相片；鐘樓（笑臉）、天星小輪、海鷗、太陽、月亮、星星、心、浪花像貼紙一樣散在四周、大小角度不一 |

濃蠟筆的提示詞要點：`contemporary naive design, like a best-selling modern Italian picture-book cover: it looks drawn by a talented 6-year-old with chunky wax crayons and oil pastels: wobbly outlines in dark navy that overshoot, heavy saturated crayon fill made of fast scribble strokes with little white paper gaps, colour going outside the lines, polka dots and zigzag stripes on things, goofy dot eyes, flat, no perspective, no shading, messy and joyful. Bright colours, several per object`。（叫它「在上一張基礎上加小人」會被拒絕，要整段重寫一次。）
黃底的提示詞要點：`The whole background is flat bright lemon yellow, EXCEPT a central rectangle … pure white … almost everything is drawn with ONE tomato-red felt-tip marker line, like a child's quick happy doodle … Doodles scattered all around the white rectangle at different sizes and tilted angles, like stickers`。
整片顏色做底的圖，工具直接用白框本身做相片位置（伸進白框邊的線照樣疊在相片上）；米色紙會先校正成白。

以後每個景點：先定「香港人一看就想到的那幾樣東西」，給 Chris 點頭再畫（跟章面圖案的教訓一樣）。
