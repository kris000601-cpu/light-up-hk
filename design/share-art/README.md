# 景點插畫邊框（分享卡片）

2026-12-15 Chris 定方向：用 Gemini（Nano Banana）給每個景點畫一張插畫邊框，四周畫那個景點的元素，中間放用戶的相片；不用太複雜，審美和配色要高級。
（之前用代碼做的熱力、字符、蠟筆三種畫法 Chris 嫌醜，已刪。）

## 做法

1. Chrome 打開 gemini.google.com →「+」→「製作圖片」；寬高比選 **9:16**；模型 **Neon**、思考等級 **高**。同一個對話裏一張張畫（後面的說「Same style … as the previous images」，風格比較統一）。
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

以後每個景點：先定「香港人一看就想到的那幾樣東西」，給 Chris 點頭再畫（跟章面圖案的教訓一樣）。
