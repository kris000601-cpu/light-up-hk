// 章面上寫甚麼（區名、日子、No.、景點名、圖案）：從一枚章的記錄算出來。
// 畫法在 components/StampArt.tsx；這裏只管「寫甚麼字」，印章冊、蓋章頁、預覽頁都用同一套。
export interface FaceData {
  /** 區名簡稱，例如「油尖旺」「東區」 */
  district: string
  year: string
  month: string
  day: string
  /** 「23」、「測試」或「補錄」 */
  no: string
  name: string
  kind: string
  /** 景點編號：有專屬圖案的景點（例如尖沙咀鐘樓）靠它認 */
  spotId?: string
  /** 直接指定圖案的線條（100 × 100 格子）；沒有就按 kind / spotId 用 pictos.ts 的 */
  pictoPath?: string
  /** 補錄章：框是虛線（見 StampArt） */
  dashed?: boolean
}

/** 從一枚章的記錄算出章面要寫的字 */
const HK_DATE = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: 'numeric', day: 'numeric' })

/** no：第幾枚；null = 測試章。backfill：補錄章（寫「補錄」、虛線框） */
export function faceOf(p: { at: number; no: number | null; name: string; district: string; kind: string; spotId?: string; backfill?: boolean }): FaceData {
  const parts = HK_DATE.formatToParts(p.at)
  const get = (t: string) => parts.find((x) => x.type === t)?.value ?? ''
  return { district: p.district, year: get('year'), month: get('month'), day: get('day'), no: p.backfill ? '補錄' : p.no == null ? '測試' : String(p.no), name: p.name, kind: p.kind, spotId: p.spotId, ...(p.backfill ? { dashed: true } : {}) }
}

/** 章的八角框（210 × 170 的格子）；i = 往內縮幾格 */
export const oct = (i: number) =>
  `M${30 - i * 0.4} ${4 + i}H${180 + i * 0.4}L${206 - i} ${30 - i * 0.4}V${140 + i * 0.4}L${180 + i * 0.4} ${166 - i}H${30 - i * 0.4}L${4 + i} ${140 + i * 0.4}V${30 - i * 0.4}Z`

/**
 * 景點名太長時縮小字。章底那一行在八角框裏，留足邊距最多約 140 像素寬：
 * 估計寬度超過就按比例縮小字號，並用 textLength 把整行壓到剛好 140，保證不碰框。
 */
const NAME_MAX = 140
export function fitName(name: string) {
  const chars = [...name]
  const em = chars.reduce((a, ch) => a + (ch === ' ' ? 0.3 : ch.charCodeAt(0) < 0x250 ? 0.6 : 1), 0)
  const width = em * 16 + (chars.length - 1) * 4
  if (width <= NAME_MAX) return { size: 16, spacing: 4, length: undefined }
  const k = Math.max(0.7, NAME_MAX / width)
  return { size: Math.round(16 * k * 10) / 10, spacing: 1, length: NAME_MAX }
}
