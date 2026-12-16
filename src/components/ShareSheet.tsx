// 分享面板（M4）：一排畫好的卡片，左右掃着揀邊框，停在哪一張就分享哪一張。
// 分享甚麼由外面給（make）：地圖頁 = 我的香港地圖；印章冊 = 那一頁的章；看大圖時 = 那一張相。
//
// iPhone 只准「按了馬上」叫出分享選單，所以掃停了就先把那一張畫成大圖，等用戶按。
// 卡片逐張畫（不一次過開幾張大畫布）：正在看的先畫，然後它的大圖，再到旁邊的。
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Sheet } from './Sheet'
import { MOCK } from '../lib/db'
import { shareCard } from '../lib/shareCard'
import type { ShareContent } from '../lib/shareFrames'
import { lastFrame, rememberFrame, type ShareOption } from '../lib/shareOptions'

interface Props {
  open: boolean
  label: string
  /** 打開時叫一次，畫出要分享的內容 */
  make: () => Promise<ShareContent>
  options: ShareOption[]
  /** 跟圖一起送的那句話（帶網址） */
  text: string
  /** 檔名（不連副檔名） */
  fileName: string
  onClose: () => void
}

/** 預覽畫多大（1 = 1080 × 1920） */
const PREVIEW = 0.6
type Slot = { url?: string; bad?: boolean }

export function ShareSheet(p: Props) {
  // 關着時甚麼都不留（預覽圖、大圖都放掉）；每次打開都是新的
  return p.open ? createPortal(<Panel {...p} />, document.body) : null
}

function Panel({ label, make, options, text, fileName, onClose }: Props) {
  const [slots, setSlots] = useState<Slot[]>(() => options.map(() => ({})))
  const [sel, setSel] = useState(() => Math.max(0, options.findIndex((o) => o.key === lastFrame())))
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [note, setNote] = useState<string | null>(null)
  // 分享選單彈出來之前不准再按（連按兩下 iPhone 會報錯）
  const [busy, setBusy] = useState(false)
  const strip = useRef<HTMLDivElement>(null)

  // ---- 畫 ----
  const w = useRef({ sel, still: true, bad: new Set<number>(), files: new Map<number, File>(), wake: () => {}, want: -1 })
  const send = useRef((_: File, __: number) => {})
  useEffect(() => {
    const s = w.current
    const done = new Set<number>()
    const urls: string[] = []
    let alive = true
    s.bad.clear()
    s.files.clear()
    const put = (i: number, v: Slot) => setSlots((old) => old.map((x, j) => (j === i ? v : x)))
    const todo = (i: number) => i >= 0 && i < options.length && !done.has(i) && !s.bad.has(i)
    const run = async () => {
      const c = await make()
      const type = c.kind === 'map' ? 'image/png' : 'image/jpeg'
      while (alive) {
        const i = s.sel
        let full = false
        let job = -1
        if (todo(i)) job = i
        else if (s.still && !s.bad.has(i) && !s.files.has(i)) {
          job = i
          full = true
        } else for (let d = 1; d < options.length && job < 0; d++) job = todo(i + d) ? i + d : todo(i - d) ? i - d : -1
        if (job < 0) {
          await new Promise<void>((r) => (s.wake = r))
          continue
        }
        try {
          const blob = await options[job].render(c, full ? 1 : PREVIEW, type)
          if (!alive) return
          if (full) {
            const f = new File([blob], `${fileName}.${type === 'image/png' ? 'png' : 'jpg'}`, { type })
            s.files.set(job, f)
            // 還沒畫好就按了「分享」：一畫好馬上送
            if (s.want === job) {
              s.want = -1
              send.current(f, job)
            }
          } else {
            const url = URL.createObjectURL(blob)
            urls.push(url)
            done.add(job)
            put(job, { url })
          }
        } catch {
          // 多數是離線、插畫下載不到：那一張寫「再試一次」，其他照畫
          s.bad.add(job)
          if (!alive) return
          put(job, { bad: true })
          if (s.want === job) {
            s.want = -1
            setBusy(false)
          }
        }
      }
    }
    run().catch(() => alive && setFailed(true))
    return () => {
      alive = false
      s.wake()
      urls.forEach((u) => URL.revokeObjectURL(u))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 打開時（或按了再試一次）畫一次，內容在面板開着時不會變
  }, [attempt])

  const retry = (i: number) => {
    w.current.bad.delete(i)
    setSlots((old) => old.map((x, j) => (j === i ? {} : x)))
    w.current.wake()
  }

  // ---- 掃 ----
  const centre = (i: number, smooth: boolean) => {
    const box = strip.current
    const el = box?.children[i] as HTMLElement | undefined
    if (!box || !el) return
    box.scrollTo({ left: el.offsetLeft + el.offsetWidth / 2 - box.clientWidth / 2, behavior: smooth ? 'smooth' : 'instant' })
  }
  useLayoutEffect(() => centre(w.current.sel, false), [failed])
  const still = useRef(0)
  const onScroll = () => {
    const box = strip.current!
    const mid = box.scrollLeft + box.clientWidth / 2
    let best = 0
    let gap = Infinity
    Array.from(box.children).forEach((c, i) => {
      const el = c as HTMLElement
      const g = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid)
      if (g < gap) {
        gap = g
        best = i
      }
    })
    const s = w.current
    s.still = false
    clearTimeout(still.current)
    still.current = window.setTimeout(() => {
      s.still = true
      s.wake()
    }, 140)
    if (best === s.sel) return
    s.sel = best
    setSel(best)
    setNote(null)
    // 按了「分享」還在等、又掃去別的：當沒按過
    if (s.want >= 0) {
      s.want = -1
      setBusy(false)
    }
  }
  useEffect(() => () => clearTimeout(still.current), [])

  // ---- 分享 ----
  send.current = (f, i) => {
    setBusy(true)
    if (!MOCK) rememberFrame(options[i].key)
    shareCard(f, text)
      .then(({ result, copied }) => {
        if (result === 'downloaded') setNote('已經存到「下載」。')
        // IG 限時動態不會自動帶網址：告訴用戶網址已經複製好，加「連結」貼紙貼上就行
        else if (result === 'shared' && copied) setNote('網址已複製，發限時動態時加「連結」貼紙就可以貼上。')
      })
      .finally(() => setBusy(false))
  }
  const onShare = () => {
    if (busy) return
    const s = w.current
    const f = s.files.get(s.sel)
    if (f) return send.current(f, s.sel)
    s.want = s.sel
    setBusy(true)
    s.wake()
  }

  // ---- 關 ----（手機的「返回」關掉面板，不離開這一頁；跟看大圖、目錄一樣）
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!history.state?.shareSheet) history.pushState({ ...history.state, shareSheet: true }, '')
    const onPop = () => !history.state?.shareSheet && closeRef.current()
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  const leaving = useRef(false)
  const close = () => {
    if (leaving.current) return
    leaving.current = true
    if (history.state?.shareSheet) history.back()
    else onClose()
  }

  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    // 手勢不要漏到後面的印章冊（React 的事件會穿過 portal：在這裏左右掃，後面會翻頁）
    <div className="share-layer" onTouchStart={stop} onTouchEnd={stop} onTouchCancel={stop} onClick={stop}>
      <Sheet open label={label} onClose={close}>
        {failed ? (
          <p className="share-wait">
            畫不出來。
            <button
              type="button"
              className="btn-text"
              onClick={() => {
                setFailed(false)
                setAttempt((n) => n + 1)
              }}
            >
              再試一次
            </button>
          </p>
        ) : (
          <div className="share-strip" ref={strip} onScroll={onScroll}>
            {options.map((o, i) => (
              <div key={o.key} className={i === sel ? 'share-slide on' : 'share-slide'} onClick={() => i !== sel && centre(i, true)} aria-label={o.name} aria-current={i === sel}>
                {slots[i].url ? (
                  <img src={slots[i].url} alt={o.name} draggable={false} />
                ) : slots[i].bad ? (
                  <button type="button" className="link" onClick={() => retry(i)}>
                    下載不到，再試一次
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
        <div className="backup-btns share-btns">
          <button type="button" className="btn-primary" disabled={failed || slots[sel].bad || busy} onClick={onShare}>
            分享
          </button>
          <button type="button" className="btn-small" onClick={close}>
            關閉
          </button>
        </div>
        {note && <p className="backup-msg">{note}</p>}
      </Sheet>
    </div>
  )
}
