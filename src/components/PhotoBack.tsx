// 印章冊一頁的「背面」：紀念冊那一頁（M4）。
// 2026-12-13 Chris 改：相片直接鋪在紙上（跟章那一頁一樣大），像真的相簿——一張放中間、兩張左右岔開……
// （擺法在 lib/album.ts），沒有框、沒有格子；沒有相時紙中間只有「＋ 加相片」，跟紙融為一體。
// 按一張相看大圖（可以刪）。怎樣翻到這一頁在 PageTurn.tsx；相片怎樣存在 lib/photos.ts。
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { PAPER_H, PAPER_W, fullDate } from '../lib/book'
import { albumLayout, type Place } from '../lib/album'
import { MAX_PER_SPOT, addPhotos, deletePhoto, keepForUndo, restorePhoto, savePlaces, type Photo } from '../lib/photos'
import type { Stamp } from '../lib/stamps'
import { useTestMode } from '../lib/testMode'
import { useWidth } from '../lib/useWidth'
import { useAlbumEdit, type AlbumEditResult } from './AlbumEdit'
import { ShareSheet } from './ShareSheet'
import { SPOT_BY_ID } from '../lib/catalog'
import { appLink, photoContent } from '../lib/shareCard'
import { SHARE_ON, shareOptions } from '../lib/shareOptions'

const NO_URLS = new Map<string, string>()

/**
 * 相片的網址（Blob → object URL）。在 effect 裏開（畫面重畫、被丟棄的那次不會漏放）；
 * 加了 / 刪了相片時只開新的、放掉拿走了的，其他照用（不然每加一張，全部相片都要重新解碼、閃一下）。
 */
function useUrls(list: Photo[] | null): Map<string, string> {
  const [urls, setUrls] = useState(NO_URLS)
  const live = useRef(new Map<string, string>())
  useEffect(() => {
    const prev = live.current
    const next = new Map<string, string>()
    for (const p of list ?? []) next.set(p.uid, prev.get(p.uid) ?? URL.createObjectURL(p.blob))
    for (const [uid, u] of prev) if (!next.has(uid)) URL.revokeObjectURL(u)
    live.current = next
    setUrls(next.size ? next : NO_URLS)
  }, [list])
  useEffect(
    () => () => {
      live.current.forEach((u) => URL.revokeObjectURL(u))
      live.current = new Map()
    },
    [],
  )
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

/**
 * 紀念冊那一頁：相片鋪在紙上；沒有相時中間一個「＋ 加相片」。
 * 已經有相時不再寫「加相片」（2026-12-13 Chris）：按紙上任何空白的地方就揀相；按相片看大圖。
 * 加緊相片、滿了這些只在紙底淡淡寫一行，過一陣就消失。
 * 相片可以長按拖動、兩指縮放 / 轉、拖到下面的圓圈刪除（像 IG 限時動態，見 AlbumEdit.tsx）；刪了之後紙底有「復原」。
 */
export function AlbumPage({ photos, onAdd, busy, asleep }: { photos: Photo[] | null; onAdd: () => void; busy: string | null; asleep?: boolean }) {
  // asleep：還在章那一頁、沒碰過紙角——只畫紙，不開相片（左右掃着看章時不用在背後解碼大相片）
  const urls = useUrls(asleep ? null : photos)
  const [ref, w] = useWidth<HTMLDivElement>()
  const [open, setOpen] = useState<Photo | null>(null)
  const [note, setNote] = useState<string | null>(null)
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), 2400)
    return () => clearTimeout(t)
  }, [note])
  const adding = !!busy && busy.startsWith('正在')
  const tapPaper = () => {
    if (adding) return
    if ((photos?.length ?? 0) >= MAX_PER_SPOT) return setNote(`這一頁最多放 ${MAX_PER_SPOT} 張相`)
    onAdd()
  }
  const status = busy ?? note
  const placed = useMemo(() => albumLayout(photos ?? []), [photos])
  const byUid = useMemo(() => new Map((photos ?? []).map((p) => [p.uid, p])), [photos])

  // 剛拖去刪除的相片：幾秒內可以按「復原」放回去
  const [undo, setUndo] = useState<Photo | null>(null)
  useEffect(() => {
    if (!undo) return
    const t = setTimeout(() => setUndo(null), 5000)
    return () => clearTimeout(t)
  }, [undo])
  // 測試模式：紙下面一行寫出最近一下怎樣判斷、存好了沒有（iPhone 上再遇到怪事，截圖這一行就知道是哪一步）
  const test = useTestMode()
  const [debug, setDebug] = useState('')
  /** 擺好一張：這一頁全部相片的位置都記下來（以後不再自動重排），擺的那張放到最上面。位置一定照放手的地方 */
  const onMove = (r: AlbumEditResult) => {
    const ph = byUid.get(r.uid)
    if (!ph || !photos) return
    const base = new Map<string, Place>()
    for (const o of placed) base.set(o.uid, byUid.get(o.uid)?.place ?? { x: o.x, y: o.y, w: o.w, rot: o.rot, z: o.z })
    const was = base.get(r.uid)!
    const zs = [...base.values()].map((p) => p.z)
    const top = Math.max(0, ...zs) + 1
    const bottom = Math.min(0, ...zs) - 1
    const pose = { x: r.x, y: r.y, w: r.w, rot: r.rot } // AlbumEdit 已經按放手的地方整理好（tidyPlace）
    const same = Math.abs(pose.x - was.x) < 0.01 && Math.abs(pose.y - was.y) < 0.01 && Math.abs(pose.w - was.w) < 0.01 && Math.abs(pose.rot - was.rot) < 0.01
    const now = placed.map((o) => o.uid).join()
    const shown = (zz: number) =>
      albumLayout(photos.map((p) => ({ ...p, place: p.uid === r.uid ? { ...pose, z: zz } : base.get(p.uid) })))
        .map((o) => o.uid)
        .join()
    // 拖過 / 捏過 → 最上面（本來就在最上面就不用改次序）。長按不動 = 換層（2026-12-14 Chris：「換位或者換回來」）：
    // 先試放到最上面；畫面上的疊法沒變（本來就在上面、或者上來會蓋死別的相、被 reachableOrder 放回去）就試放到最下面；都不變就照舊
    let z = placed.at(-1)?.uid === r.uid && was.z === Math.max(...zs) ? was.z : top
    let what = '放上面'
    if (r.still) {
      if (shown(top) !== now) z = top
      else if (shown(bottom) !== now) {
        z = bottom
        what = '換到下面'
      } else {
        z = was.z
        what = '次序不變'
      }
    }
    if (same && z === was.z) {
      if (test) setDebug(`${r.info} · 沒有變`)
      return
    }
    const m = new Map<string, Place>()
    for (const o of placed) if (!byUid.get(o.uid)?.place) m.set(o.uid, base.get(o.uid)!)
    m.set(r.uid, { ...pose, z })
    const line = `${r.info} · ${what}`
    if (test) setDebug(`${line} · 存緊`)
    savePlaces(ph.spotId, m).then((ok) => {
      if (test) setDebug(`${line} · ${ok ? '已存' : '未存到，會再試（畫面不變）'}`)
    })
  }
  // 拖去刪除、數據庫還在刪的那張：先藏着（不然替身一收起，它會在原位閃一下才消失）
  const [dropping, setDropping] = useState<string | null>(null)
  const onDelete = async (uid: string) => {
    const ph = byUid.get(uid)
    if (!ph) return
    setDropping(uid)
    // 「復原」用的那份先讀進記憶體（刪了之後就讀不到；原樣寫回去在 iPhone 上也可能失敗）
    const keep = await keepForUndo(ph).catch(() => null)
    deletePhoto(ph).then(
      () => {
        setDropping(null)
        if (keep) setUndo(keep)
      },
      () => {
        setDropping(null)
        setNote('刪不到，再試一次。')
      },
    )
  }
  const { editing, layer } = useAlbumEdit(ref, { enabled: !asleep && placed.length > 0, placed, urls, onMove, onDelete })
  return (
    <div ref={ref} className="paper ruled album" style={{ aspectRatio: `${PAPER_W} / ${PAPER_H}` }}>
      {!asleep && placed.length > 0 && <button type="button" className="album-tap" aria-label="加相片" onClick={tapPaper} />}
      {w > 0 && !asleep && placed.length > 0 && (
        <div className="paper-inner" style={{ width: PAPER_W, height: PAPER_H, transform: `scale(${w / PAPER_W})` }}>
          {placed.map((o) => {
            const p = byUid.get(o.uid)!
            return (
              <button
                key={o.uid}
                type="button"
                className="album-photo"
                data-uid={o.uid}
                style={{
                  left: o.x - o.w / 2,
                  top: o.y - o.h / 2,
                  width: o.w,
                  height: o.h,
                  transform: `rotate(${o.rot.toFixed(2)}deg)`,
                  visibility: o.uid === editing || o.uid === dropping ? 'hidden' : undefined,
                }}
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
        <button type="button" className="album-add" onClick={onAdd} disabled={adding}>
          <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
            <path d="M20 6V34M6 20H34" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
          <span>{busy ?? '加相片'}</span>
        </button>
      )}
      {!asleep && (placed.length > 0 || undo) && (
        <p className={status || undo ? 'album-status on' : 'album-status'} aria-live="polite">
          {undo && !status ? (
            <span>
              已刪除一張相 ·{' '}
              <button
                type="button"
                className="album-undo"
                onClick={() => {
                  restorePhoto(undo).catch(() => setNote('放不回去，再試一次。'))
                  setUndo(null)
                }}
              >
                復原
              </button>
            </span>
          ) : (
            status && <span>{status}</span>
          )}
        </p>
      )}
      {test && !asleep && placed.length > 0 && (
        <div className="album-debug" aria-hidden="true">
          {__BUILD__} · {debug || '長按相片拖動'}
        </div>
      )}
      {layer}
      {open && photos && createPortal(<PhotoViewer photos={photos} start={open} urls={urls} onClose={() => setOpen(null)} />, document.body)}
    </div>
  )
}

/**
 * 看大圖：左右掃看同一頁的其他相（跟手機相簿一樣，跟手、有慣性，用瀏覽器自己的捲動）；
 * 下面是日子、分享、刪除（要再按一次確認）。
 */
function PhotoViewer({ photos, start, urls, onClose }: { photos: Photo[]; start: Photo; urls: Map<string, string>; onClose: () => void }) {
  const [i, setI] = useState(() => Math.max(0, photos.findIndex((p) => p.uid === start.uid)))
  const photo = photos[Math.min(i, photos.length - 1)] ?? start
  const [sure, setSure] = useState(false)
  const [sharing, setSharing] = useState(false)
  const strip = useRef<HTMLDivElement>(null)
  // 一打開就在按的那一張（不要看到它由第一張滑過去）
  useLayoutEffect(() => {
    const el = strip.current!
    el.scrollTo({ left: i * el.clientWidth, behavior: 'instant' })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在打開時
  }, [])
  const onScroll = () => {
    const el = strip.current!
    const n = Math.round(el.scrollLeft / el.clientWidth)
    if (n === i) return
    setI(n)
    setSure(false)
  }
  // 手機的「返回」關掉大圖，不離開這一頁（跟蓋章頁一樣：打開時加一格歷史記錄，返回時才關）
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!history.state?.photoView) history.pushState({ photoView: true }, '')
    // 分享面板開着時按返回：只關面板（它自己會關），大圖留着
    const onPop = () => !history.state?.photoView && closeRef.current()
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
  const name = SPOT_BY_ID[photo.spotId]?.name ?? '香港'
  // 在大圖上左右掃，不要漏到後面的印章冊（React 的事件會穿過 portal：以前後面會自己翻頁、跳去下一個景點）
  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    <div className="photo-view" role="dialog" aria-modal="true" aria-label="相片" onTouchStart={stop} onTouchEnd={stop} onTouchCancel={stop}>
      <button type="button" className="photo-view-close" onClick={close} aria-label="關閉">
        ×
      </button>
      <div className="photo-view-strip" ref={strip} onScroll={onScroll}>
        {photos.map((p) => (
          <img key={p.uid} src={urls.get(p.uid)} alt="" draggable={false} decoding="async" />
        ))}
      </div>
      <div className="photo-view-bar">
        <span>{fullDate(photo.at)}</span>
        <span className="photo-view-acts">
          {!sure && SHARE_ON && (
            <button type="button" className="link" onClick={() => setSharing(true)}>
              分享
            </button>
          )}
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
        </span>
      </div>
      <ShareSheet
        open={sharing}
        label="分享這張相"
        make={() => photoContent(photo, name)}
        options={shareOptions(photo.spotId)}
        text={`${name} · 點亮香港 ${appLink()}`}
        fileName={`點亮香港-${name}`}
        onClose={() => setSharing(false)}
      />
    </div>
  )
}
