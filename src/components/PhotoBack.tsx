// 印章冊一頁的「背面」：紀念冊的相片（M4，Claude 推薦的乙「背面」：章那面保持乾淨，相片翻到背面看）。
// 相片怎樣存在 lib/photos.ts；這裏只管畫面：相片格子、加相片、按一張看大圖（可以刪）。
import { useEffect, useMemo, useRef, useState } from 'react'
import { PAPER_H, PAPER_W, fullDate } from '../lib/book'
import { MAX_PER_SPOT, addPhotos, deletePhoto, usePhotos, type Photo } from '../lib/photos'
import type { Stamp } from '../lib/stamps'

/** 相片的網址（Blob → object URL），換相片或離開時放掉 */
function useUrls(list: Photo[] | null): Map<string, string> {
  const urls = useMemo(() => new Map((list ?? []).map((p) => [p.uid, URL.createObjectURL(p.blob)])), [list])
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls])
  return urls
}

/** 用 image/*：列明格式在 iPhone 上一定轉成 JPEG，image/* 才有機會交原檔（理由見 Backfill.tsx 的 ACCEPT） */
const ACCEPT = 'image/*'

export function PhotoBack({ spotId, stamps }: { spotId: string; stamps: Stamp[] }) {
  const photos = usePhotos(spotId)
  const urls = useUrls(photos)
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState<Photo | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const full = (photos?.length ?? 0) >= MAX_PER_SPOT

  const onPick = async (list: FileList | null) => {
    const files = list ? [...list] : []
    if (file.current) file.current.value = ''
    if (!files.length) return
    setBusy(`加緊相片 0 / ${files.length}`)
    try {
      await addPhotos(spotId, stamps, files, (n) => setBusy(`加緊相片 ${n} / ${files.length}`))
      setBusy(null)
    } catch {
      setBusy('加不到，再試一次。')
    }
  }

  return (
    <div className="photo-back" style={{ aspectRatio: `${PAPER_W} / ${PAPER_H}` }}>
      {photos === null ? (
        <p className="photo-note">讀取中…</p>
      ) : (
        <div className="photo-grid">
          {photos.map((p) => (
            <button key={p.uid} type="button" className="photo-tile" onClick={() => setOpen(p)} aria-label={`看大圖：${fullDate(p.at)}`}>
              <img src={urls.get(p.uid)} alt="" />
            </button>
          ))}
          {!full && (
            <button type="button" className="photo-tile add" onClick={() => file.current?.click()} disabled={!!busy && busy.startsWith('加緊')}>
              <span aria-hidden="true">＋</span>
              <small>加相片</small>
            </button>
          )}
        </div>
      )}
      {photos !== null && photos.length === 0 && !busy && <p className="photo-note">這一頁的背面：放幾張在這裏拍的相，只存在這部手機。</p>}
      {busy && <p className="photo-note">{busy}</p>}
      <input ref={file} type="file" accept={ACCEPT} multiple hidden onChange={(e) => onPick(e.target.files)} />
      {open && <PhotoViewer photo={open} url={urls.get(open.uid)} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** 看大圖：日子、刪除（要再按一次確認） */
function PhotoViewer({ photo, url, onClose }: { photo: Photo; url?: string; onClose: () => void }) {
  const [sure, setSure] = useState(false)
  // 手機的「返回」關掉大圖，不離開這一頁（跟蓋章頁一樣：打開時加一格歷史記錄，返回時才關）
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!history.state?.photoView) history.pushState({ photoView: true }, '')
    const onPop = () => closeRef.current()
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const close = () => (history.state?.photoView ? history.back() : onClose())
  return (
    <div className="photo-view" role="dialog" aria-modal="true" aria-label="相片">
      <button type="button" className="photo-view-close" onClick={close} aria-label="關閉">
        ×
      </button>
      {url && <img src={url} alt="" />}
      <div className="photo-view-bar">
        <span>{fullDate(photo.at)}</span>
        <button
          type="button"
          className={sure ? 'link danger' : 'link'}
          onClick={async () => {
            if (!sure) return setSure(true)
            await deletePhoto(photo)
            close()
          }}
        >
          {sure ? '確定刪除這張相？（章不會刪）' : '刪除'}
        </button>
      </div>
    </div>
  )
}
