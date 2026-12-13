// 印章冊一頁的「背面」：紀念冊那一頁（M4）。
// 2026-12-13 Chris 改：相片直接鋪在紙上（跟章那一頁一樣大），像真的相簿——一張放中間、兩張左右岔開……
// （擺法在 lib/album.ts），沒有框、沒有格子；沒有相時紙中間只有「＋ 加相片」，跟紙融為一體。
// 按一張相看大圖（可以刪）。怎樣翻到這一頁在 PageTurn.tsx；相片怎樣存在 lib/photos.ts。
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PAPER_H, PAPER_W, fullDate } from '../lib/book'
import { albumLayout } from '../lib/album'
import { addPhotos, deletePhoto, type Photo } from '../lib/photos'
import type { Stamp } from '../lib/stamps'
import { useWidth } from '../lib/useWidth'

const NO_URLS = new Map<string, string>()

/** 相片的網址（Blob → object URL），換相片或離開時放掉。在 effect 裏開（畫面重畫、被丟棄的那次不會漏放） */
function useUrls(list: Photo[] | null): Map<string, string> {
  const [urls, setUrls] = useState(NO_URLS)
  useEffect(() => {
    if (!list?.length) return setUrls(NO_URLS)
    const m = new Map(list.map((p) => [p.uid, URL.createObjectURL(p.blob)]))
    setUrls(m)
    return () => m.forEach((u) => URL.revokeObjectURL(u))
  }, [list])
  return urls
}

/** 用 image/*：列明格式在 iPhone 上一定轉成 JPEG，image/* 才有機會交原檔（理由見 Backfill.tsx 的 ACCEPT） */
const ACCEPT = 'image/*'

/** 揀相加進這個景點的紀念冊：open() 打開相簿；input 要放在頁面裏；busy 是進度字 */
export function usePhotoPicker(spotId: string, stamps: Stamp[]) {
  const [busy, setBusy] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const onPick = async (list: FileList | null) => {
    const files = list ? [...list] : []
    if (file.current) file.current.value = ''
    if (!files.length) return
    setBusy(`正在加入相片 0 / ${files.length}`)
    try {
      await addPhotos(spotId, stamps, files, (n) => setBusy(`正在加入相片 ${n} / ${files.length}`))
      setBusy(null)
    } catch {
      setBusy('加不到，再試一次。')
    }
  }
  const adding = !!busy && busy.startsWith('正在')
  return {
    open: () => {
      if (!adding) file.current?.click()
    },
    input: <input ref={file} type="file" accept={ACCEPT} multiple hidden onChange={(e) => onPick(e.target.files)} />,
    busy,
    adding,
  }
}

/** 紀念冊那一頁：相片鋪在紙上；沒有相時中間一個「＋ 加相片」 */
export function AlbumPage({ photos, onAdd, busy, asleep }: { photos: Photo[] | null; onAdd: () => void; busy: string | null; asleep?: boolean }) {
  // asleep：還在章那一頁、沒碰過紙角——只畫紙，不開相片（左右掃着看章時不用在背後解碼大相片）
  const urls = useUrls(asleep ? null : photos)
  const [ref, w] = useWidth<HTMLDivElement>()
  const [open, setOpen] = useState<Photo | null>(null)
  const placed = useMemo(() => albumLayout(photos ?? []), [photos])
  const byUid = useMemo(() => new Map((photos ?? []).map((p) => [p.uid, p])), [photos])
  return (
    <div ref={ref} className="paper ruled album" style={{ aspectRatio: `${PAPER_W} / ${PAPER_H}` }}>
      {w > 0 && !asleep && placed.length > 0 && (
        <div className="paper-inner" style={{ width: PAPER_W, height: PAPER_H, transform: `scale(${w / PAPER_W})` }}>
          {placed.map((o) => {
            const p = byUid.get(o.uid)!
            return (
              <button
                key={o.uid}
                type="button"
                className="album-photo"
                style={{ left: o.x - o.w / 2, top: o.y - o.h / 2, width: o.w, height: o.h, transform: `rotate(${o.rot.toFixed(2)}deg)` }}
                onClick={() => setOpen(p)}
                aria-label={`看大圖：${fullDate(p.at)}`}
              >
                {urls.has(o.uid) && <img src={urls.get(o.uid)} alt="" draggable={false} decoding="async" />}
              </button>
            )
          })}
        </div>
      )}
      {!asleep && photos && photos.length === 0 && (
        <button type="button" className="album-add" onClick={onAdd} disabled={!!busy && busy.startsWith('正在')}>
          <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
            <path d="M20 6V34M6 20H34" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span>{busy ?? '加相片'}</span>
        </button>
      )}
      {open && createPortal(<PhotoViewer photo={open} url={urls.get(open.uid)} onClose={() => setOpen(null)} />, document.body)}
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
  // 連按兩下「×」只退一步（不然會退出印章冊）
  const leaving = useRef(false)
  const close = () => {
    if (leaving.current) return
    leaving.current = true
    if (history.state?.photoView) history.back()
    else onClose()
  }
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
