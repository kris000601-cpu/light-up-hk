// 內部頁（網址 ?frames=preview，App 裏沒有入口；配 ?mock=1 用假數據）：
// 上面：景點插畫邊框的試樣（Gemini 畫，lib/shareArt.ts）；下面：分享卡片的六款邊框。
// 可以揀一張自己的相，看邊框配相片的樣子（相片只在這部手機裏畫，不上傳）。
import { useEffect, useRef, useState } from 'react'
import { SPOT_BY_ID } from '../lib/catalog'
import { loadPlaces } from '../lib/places'
import { summary, useDistricts, useLitPlaces } from '../lib/progress'
import { ART_SPOTS, dropArt, renderArtFrame } from '../lib/shareArt'
import { mapContent } from '../lib/shareCard'
import { FRAMES, renderFrame, type ShareContent } from '../lib/shareFrames'

interface Photo {
  img: ImageBitmap
  date: number
}

// 兩種畫法並排（2026-12-15 Chris 定：淡蠟筆 sNNN 和濃蠟筆 sNNN-crayon 都留）；景點按名氣排，最有名的先畫
const STYLES: [string, string][] = [
  ['', '淡蠟筆'],
  ['-crayon', '濃蠟筆'],
]
const FAMOUS = ['s001', 's023', 's082', 's036', 's024', 's018', 's083', 's012', 's085']
const artSpots = [...new Set(ART_SPOTS.map((id) => id.slice(0, 4)))].sort((a, b) => {
  const ia = FAMOUS.indexOf(a)
  const ib = FAMOUS.indexOf(b)
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b)
})
const imgStyle = { width: '100%', display: 'block', boxShadow: '0 2px 12px rgba(30,43,60,.15)' }

/**
 * 一張插畫。全部畫完有 170 多張，一次過載入手機會撐不住 → 滑到附近（上下一屏半）才畫，滑遠了就放掉。
 * 沒揀相時中間是空位；揀了就放那張相。
 */
function ArtCard({ id, alt, photo }: { id: string; alt: string; photo: Photo | null }) {
  const box = useRef<HTMLDivElement>(null)
  const [near, setNear] = useState(false)
  const [src, setSrc] = useState('')

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { rootMargin: '150% 0px' })
    io.observe(box.current!)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!near) return
    let alive = true
    let url = ''
    renderArtFrame(id, { kind: 'photo', img: photo?.img ?? null, w: photo?.img.width ?? 1, h: photo?.img.height ?? 1, title: SPOT_BY_ID[id.slice(0, 4)]?.name ?? id, date: photo?.date ?? Date.now() }, 0.5)
      .then((blob) => {
        if (!alive) return
        url = URL.createObjectURL(blob)
        setSrc(url)
      })
      .catch(() => undefined)
    return () => {
      alive = false
      dropArt(id)
      setSrc('')
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, near, photo])

  return (
    <div ref={box} style={{ aspectRatio: '9 / 16', background: '#FBF8F0' }}>
      {src && <img src={src} alt={alt} style={imgStyle} />}
    </div>
  )
}

export function FramePreview() {
  const districts = useDistricts()
  const lit = useLitPlaces()
  const [photo, setPhoto] = useState<Photo | null>(null)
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

  useEffect(() => {
    if (!photo) return
    let alive = true
    const c: ShareContent = { kind: 'photo', img: photo.img, w: photo.img.width, h: photo.img.height, title: '尖沙咀鐘樓', date: photo.date }
    Promise.all(FRAMES.map((f) => renderFrame(f, c, 0.5))).then((blobs) => alive && setPhotoImgs(blobs.map((b) => URL.createObjectURL(b))))
    return () => {
      alive = false
    }
  }, [photo])

  const pick = async (file: File) => setPhoto({ img: await createImageBitmap(file), date: file.lastModified || Date.now() })

  const picker = (
    <label style={{ display: 'block', textAlign: 'center', padding: 14, borderRadius: 12, background: '#2D3E5C', color: '#FBF8F0', fontWeight: 700, margin: '0 0 20px' }}>
      揀一張相試試
      <input type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])} />
    </label>
  )

  return (
    <main style={{ padding: '20px 16px 60px', background: '#E9E2D2', minHeight: '100vh' }}>
      <h1 style={{ font: "900 24px 'Noto Serif TC', serif", margin: '0 0 6px', color: '#1E2B3C' }}>分享邊框（內部預覽）</h1>
      <p style={{ fontSize: 13, color: '#5C667A', margin: '0 0 12px' }}>全部 9:16（限時動態全屏）。揀一張自己的相，就會放進每一款裏看效果（相片不上傳）。</p>
      {picker}

      <h2 style={{ font: "700 19px 'Noto Serif TC', serif", color: '#1E2B3C', margin: '0 0 4px' }}>景點插畫</h2>
      <p style={{ fontSize: 13, color: '#5C667A', margin: '0 0 10px' }}>每個景點兩種畫法：左邊淡蠟筆、右邊濃蠟筆。四周畫那個景點的東西，中間放相片。</p>
      {artSpots.map((spot) => (
        <section key={spot} style={{ margin: '0 0 22px' }}>
          <h3 style={{ font: "700 17px 'Noto Sans TC', sans-serif", color: '#2D3E5C', margin: '0 0 8px' }}>{SPOT_BY_ID[spot]?.name ?? spot}</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {STYLES.map(([suffix, label]) => {
              const id = spot + suffix
              return (
                <figure key={id} style={{ margin: 0 }}>
                  {!ART_SPOTS.includes(id) ? (
                    <p style={{ fontSize: 13, color: '#5C667A', aspectRatio: '9 / 16', display: 'grid', placeItems: 'center', border: '1px dashed #C1C1BE', margin: 0 }}>還沒畫</p>
                  ) : (
                    <ArtCard id={id} alt={`${spot} ${label}`} photo={photo} />
                  )}
                  <figcaption style={{ fontSize: 12, color: '#5C667A', marginTop: 4 }}>{label}</figcaption>
                </figure>
              )
            })}
          </div>
        </section>
      ))}
      <div style={{ height: 10 }} />

      <h2 style={{ font: "700 19px 'Noto Serif TC', serif", color: '#1E2B3C', margin: '0 0 10px' }}>六款邊框{ms > 0 && <small style={{ fontSize: 12, color: '#5C667A', fontWeight: 400 }}>（一起畫了 {ms} 毫秒）</small>}</h2>
      {FRAMES.map((f, i) => (
        <section key={f.id} style={{ margin: '0 0 28px' }}>
          <h3 style={{ font: "700 17px 'Noto Sans TC', sans-serif", color: '#2D3E5C', margin: '0 0 8px' }}>
            {i + 1}　{f.name}
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: photoImgs[i] ? '1fr 1fr' : '1fr', gap: 8 }}>
            {mapImgs[i] ? <img src={mapImgs[i]} alt={`${f.name}（地圖）`} style={imgStyle} /> : <p>正在畫…</p>}
            {photoImgs[i] && <img src={photoImgs[i]} alt={`${f.name}（相片）`} style={imgStyle} />}
          </div>
        </section>
      ))}
    </main>
  )
}
