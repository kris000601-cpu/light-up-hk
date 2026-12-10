import { useEffect, useState } from 'react'
import { DryStamp } from '../components/StampArt'
import { faceOf } from '../lib/face'
import { SPOT_BY_ID } from '../lib/catalog'

// 內部頁（網址 ?stamps=preview，App 裏沒有入口）：
// 1. 每個景點的專屬圖案（Gemini 畫的圖描成線條，tools/trace-picto.mjs），放在真的章面上看效果——還沒用在正式的章上
// 2. 8 個按類型的通用圖案（現在正式的章用的）
const SAMPLES: { kind: string; label: string; name: string; district: string; spotId?: string }[] = [
  { kind: '觀景', label: '專屬：尖沙咀鐘樓（原型的圖案）', name: '尖沙咀鐘樓 · 星光大道', district: '油尖旺', spotId: 's023' },
  { kind: '觀景', label: '觀景（山頂亭）', name: '太平山頂 · 獅子亭', district: '中西' },
  { kind: '文化', label: '文化（嶺南廟宇；博物館、古蹟也用它）', name: '黃大仙祠', district: '黃大仙' },
  { kind: '海濱', label: '海濱（燈塔）', name: '中環海濱 · 摩天輪', district: '中西' },
  { kind: '行山', label: '行山 / 步道（遠足徑標距柱）', name: '龍脊', district: '南區' },
  { kind: '地標', label: '地標（摩天樓）', name: '益昌大廈（怪獸大廈）', district: '東區' },
  { kind: '街區', label: '街區 / 美食（唐樓 + 霓虹招牌）', name: '鴨寮街', district: '深水埗' },
  { kind: '自然', label: '自然（白鷺）', name: '香港濕地公園', district: '元朗' },
  { kind: '海島', label: '海島（離島碼頭）', name: '長洲', district: '離島' },
]

const short = (d: string) => (d.length <= 2 ? d : d.replace(/區$/, ''))

export function StampPreview() {
  const at = Date.now()
  // 描出來的圖案比較大（約 160 KB），只在這一頁才載入
  const [traced, setTraced] = useState<Record<string, string> | null>(null)
  useEffect(() => {
    import('../lib/pictos-traced').then((m) => setTraced(m.TRACED))
  }, [])
  return (
    <main className="page stamp-preview">
      <h1 className="app-title">章面圖案</h1>
      <p className="placeholder">
        內部預覽。上面：每個景點的專屬圖案（Gemini 畫的圖，自動描成粗細一樣的線），放在真的章面上（乾透的樣子），還沒用在正式的章上。下面：現在正式的章用的 8 個通用圖案。
      </p>
      <h2 className="preview-head">專屬圖案（描線試做）</h2>
      {!traced ? (
        <p className="placeholder">載入中…</p>
      ) : (
        <ul>
          {Object.entries(traced).map(([id, d], i) => {
            const s = SPOT_BY_ID[id]
            if (!s) return null
            return (
              <li key={id}>
                <span className="preview-label">
                  {id} {s.name}
                </span>
                <div className="preview-box">
                  <DryStamp f={{ ...faceOf({ at, no: i + 1, name: s.name, district: short(s.district), kind: s.kind, spotId: id }), pictoPath: d }} seed={11 + (i % 9)} />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <h2 className="preview-head">通用圖案（現在正式用的）</h2>
      <ul>
        {SAMPLES.map((s, i) => (
          <li key={s.label}>
            <span className="preview-label">{s.label}</span>
            <div className="preview-box">
              <DryStamp f={faceOf({ at, no: 10 + i, name: s.name, district: s.district, kind: s.kind, spotId: s.spotId })} seed={11 + i} />
            </div>
          </li>
        ))}
      </ul>
    </main>
  )
}
