// 立體書：每個景點自己的字和小設定（模型、貼圖在 public/pop/<編號>/，做法見 design/popup/README.md）
export interface PopSpot {
  /** 貼圖、模型的版本：重新造過就 +1，手機才不會用舊的 */
  v: number
  name: string
  district: string
  /** 打開好的樣子（still.webp，由 tools/make-pop-still.mjs 拍）：版本（重拍就 +1）、圖的寬 / 高、書在圖裏佔哪裏、郵戳四個角 */
  still: { v: number; ratio: number; box: [number, number, number, number]; mark: [number, number][] }
  /** 電車路線牌、街上三塊招牌的字 */
  dest: string
  signs: { text: string; bg: string; ink: string }[]
}
export const POP: Record<string, PopSpot> = {
  s005: {
    v: 1,
    name: '堅尼地城海旁',
    district: '中西區',
    still: { v: 2, ratio: 0.7448, box: [0.0763, 0.0354, 0.8475, 0.885], mark: [[0.602, 0.7826], [0.7672, 0.8143], [0.7223, 0.8818], [0.5486, 0.8462]] },
    dest: '堅尼地城',
    signs: [
      { text: '餅店', bg: '#c8402f', ink: '#ffe9a8' },
      { text: '玩具', bg: '#f0b62c', ink: '#b2321f' },
      { text: '花店', bg: '#2f8a5b', ink: '#fff6dd' },
    ],
  },
}
