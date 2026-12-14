// 內部頁（網址 ?frames=preview，App 裏沒有入口；配 ?mock=1 用假數據）：
// 分享卡片的六款邊框，給 Chris 揀要留哪幾款。下面可以揀一張自己的相，看邊框配相片的樣子（相片只在這部手機裏畫，不上傳）。
import { useEffect, useState } from 'react'
import { loadPlaces } from '../lib/places'
import { summary, useDistricts, useLitPlaces } from '../lib/progress'
import { mapContent } from '../lib/shareCard'
import { FRAMES, renderFrame, type ShareContent } from '../lib/shareFrames'

export function FramePreview() {
  const districts = useDistricts()
  const lit = useLitPlaces()
  const [mapImgs, setMapImgs] = useState<string[]>([])
  const [photoImgs, setPhotoImgs] = useState<string[]>([])
  const [ms, setMs] = useState(0)

  const ready = districts.length > 0
  useEffect(() => {
    if (!ready) return
    let alive = true
    const t0 = performance.now()
    loadPlaces()
      .then((places) => mapContent(districts, places, lit, summary(districts)))
      .then((c) => Promise.all(FRAMES.map((f) => renderFrame(f, c, 0.5))))
      .then((blobs) => {
        if (!alive) return
        setMs(Math.round(performance.now() - t0))
        setMapImgs(blobs.map((b) => URL.createObjectURL(b)))
      })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 數據到了畫一次
  }, [ready])

  const pick = async (file: File) => {
    const bmp = await createImageBitmap(file)
    const c: ShareContent = {
      kind: 'photo',
      img: bmp,
      w: bmp.width,
      h: bmp.height,
      title: '尖沙咀鐘樓',
      eyebrow: '油尖旺 · 已抵達',
      place: '油尖旺',
      line: '遊歷護照 · 第 12 頁',
      date: file.lastModified || Date.now(),
    }
    const blobs = await Promise.all(FRAMES.map((f) => renderFrame(f, c, 0.5)))
    setPhotoImgs(blobs.map((b) => URL.createObjectURL(b)))
  }

  return (
    <main style={{ padding: '20px 16px 60px', background: '#E9E2D2', minHeight: '100vh' }}>
      <h1 style={{ font: "900 24px 'Noto Serif TC', serif", margin: '0 0 6px', color: '#1E2B3C' }}>分享邊框（內部預覽）</h1>
      <p style={{ fontSize: 13, color: '#5C667A', margin: '0 0 16px' }}>
        六款都是 9:16（限時動態全屏）。往下捲看每一款；最下面可以揀一張自己的相，看配相片的樣子。{ms > 0 && `（六款一起畫了 ${ms} 毫秒）`}
      </p>
      {FRAMES.map((f, i) => (
        <section key={f.id} style={{ margin: '0 0 28px' }}>
          <h2 style={{ font: "700 17px 'Noto Sans TC', sans-serif", color: '#2D3E5C', margin: '0 0 8px' }}>
            {i + 1}　{f.name}
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: photoImgs[i] ? '1fr 1fr' : '1fr', gap: 8 }}>
            {mapImgs[i] ? <img src={mapImgs[i]} alt={`${f.name}（地圖）`} style={{ width: '100%', display: 'block', boxShadow: '0 2px 12px rgba(30,43,60,.15)' }} /> : <p>正在畫…</p>}
            {photoImgs[i] && <img src={photoImgs[i]} alt={`${f.name}（相片）`} style={{ width: '100%', display: 'block', boxShadow: '0 2px 12px rgba(30,43,60,.15)' }} />}
          </div>
        </section>
      ))}
      <label style={{ display: 'block', textAlign: 'center', padding: 14, borderRadius: 12, background: '#2D3E5C', color: '#FBF8F0', fontWeight: 700 }}>
        揀一張相試試
        <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
      </label>
    </main>
  )
}
