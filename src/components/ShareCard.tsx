// 地圖頁：「分享這張地圖」→ 先在手機上畫好卡片、給你看預覽 → 按「分享」才叫系統的分享選單（iPhone 只准按了馬上分享）。
// 卡片怎樣畫在 lib/shareCard.ts；這裏只管面板。
import { useEffect, useState } from 'react'
import { Sheet } from './Sheet'
import { loadPlaces } from '../lib/places'
import { appLink, makeShareCard, shareCard } from '../lib/shareCard'
import { summary, useDistricts, useLitPlaces } from '../lib/progress'

export function ShareCardSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const districts = useDistricts()
  const lit = useLitPlaces()
  const [file, setFile] = useState<File | null>(null)
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  // 分享選單彈出來之前不准再按（連按兩下 iPhone 會報錯，以前會跌去多下載一次）
  const [sharing, setSharing] = useState(false)
  // 畫不出來時按「再試一次」重畫
  const [attempt, setAttempt] = useState(0)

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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在打開時（或按了再試一次）畫
  }, [open, attempt])
  // 關掉時放掉預覽圖
  useEffect(() => {
    if (open || !url) return
    setUrl(null)
    setFile(null)
  }, [open, url])
  // 預覽圖換了、或者面板開着時整頁被切走：放掉舊的
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url)
  }, [url])

  return (
    <Sheet open={open} label="分享這張地圖" onClose={onClose}>
      <div className="share-card">
        {url ? (
          <img src={url} alt="我的香港地圖分享卡片" />
        ) : failed ? (
          <p className="share-wait">
            畫不出來。
            <button type="button" className="btn-text" onClick={() => setAttempt((n) => n + 1)}>
              再試一次
            </button>
          </p>
        ) : (
          <p className="share-wait">正在畫…</p>
        )}
        <div className="backup-btns">
          <button
            type="button"
            className="btn-primary"
            disabled={!file || sharing}
            onClick={() => {
              if (!file || sharing) return
              setSharing(true)
              shareCard(file, `我的香港地圖 · 點亮香港 ${appLink()}`)
                .then(({ result, copied }) => {
                  if (result === 'downloaded') setNote('已經存到「下載」。')
                  // IG 限時動態不會自動帶網址：告訴用戶網址已經複製好，加「連結」貼紙貼上就行
                  else if (result === 'shared' && copied) setNote('網址已複製，發限時動態時加「連結」貼紙就可以貼上。')
                })
                .finally(() => setSharing(false))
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
