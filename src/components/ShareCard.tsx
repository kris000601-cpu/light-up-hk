// 地圖頁：「分享這張地圖」→ 先在手機上畫好卡片、給你看預覽 → 按「分享」才叫系統的分享選單（iPhone 只准按了馬上分享）。
// 卡片怎樣畫在 lib/shareCard.ts；這裏只管面板。
import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { loadPlaces } from '../lib/places'
import { makeShareCard, shareCard } from '../lib/shareCard'
import { summary, useDistricts, useLitPlaces } from '../lib/progress'

export function ShareCardSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const districts = useDistricts()
  const lit = useLitPlaces()
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [note, setNote] = useState<string | null>(null)

  // 打開時畫一次（進度在面板開着時不會變）
  useEffect(() => {
    if (!open) return
    let alive = true
    setFailed(false)
    setNote(null)
    loadPlaces()
      .then((places) => makeShareCard(districts, places, lit, summary(districts)))
      .then((f) => {
        if (!alive) return
        setFile(f)
        setUrl(URL.createObjectURL(f))
      })
      .catch(() => alive && setFailed(true))
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在打開時畫
  }, [open])
  // 關掉時放掉預覽圖
  useEffect(() => {
    if (open || !url) return
    URL.revokeObjectURL(url)
    setUrl(null)
    setFile(null)
  }, [open, url])

  return (
    <Sheet open={open} label="分享這張地圖" onClose={onClose}>
      <div className="share-card">
        {url ? <img src={url} alt="我的香港地圖分享卡片" /> : <p className="share-wait">{failed ? '畫不出來，再試一次。' : '畫緊……'}</p>}
        <div className="backup-btns">
          <button
            type="button"
            className="btn-primary"
            disabled={!file}
            onClick={() => {
              if (!file) return
              shareCard(file).then((r) => r === 'downloaded' && setNote('已經存到「下載」。'))
            }}
          >
            分享
          </button>
          <button type="button" className="btn-small" onClick={onClose}>
            關閉
          </button>
        </div>
        {note && <p className="backup-msg">{note}</p>}
      </div>
    </Sheet>
  )
}
