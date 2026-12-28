// 疊在 App 上面的一整屏立體書（只有 3D 版用，見 lib/edition.ts）。兩種用法：
//   · 蓋章頁：一打開就在後台造好等着（看不見、不接手指）；蓋好（page）、放手（go）那一刻，那張紙掀開
//   · 印章冊：still = 那一頁的書在畫面上的位置，由那裏長成整個畫面，電車再開一圈
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { FaceData } from '../lib/face'
import { holdUpdates } from '../lib/updates'
import type { PopBook } from './engine'
import { PopView } from './PopView'
import { markCanvas, pageCover, type PageOnScreen } from './cover'
import type { PopSound } from './sound'

interface Props {
  spot: string
  sound: PopSound
  /** 這次蓋的章：郵戳上的日子、編號 */
  mark?: FaceData
  page?: PageOnScreen | null
  go?: boolean
  /** 造書時每一步之前等一等（手指正在按壓就不要搶時間） */
  rest?: () => Promise<unknown>
  still?: { x: number; y: number; w: number; h: number }
  /** 電車停下之後在最下面淡淡出現 */
  children?: ReactNode
  /** 3D 已經完全蓋住下面那一頁 */
  onCovered?: () => void
  onClose: () => void
}

/** 放手之後這麼久還未造好就不掀了：過了一陣才突然跳出來會嚇人 */
const TOO_LATE = 7000
const stop = (e: { stopPropagation(): void }) => e.stopPropagation()

export function PopOver(p: Props) {
  const now = useRef(p)
  now.current = p
  const [live, setLive] = useState(!!p.still) // 已經現身（接手指、佔「返回」）
  const [settled, setSettled] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const book = useRef<PopBook | null>(null)
  const dressed = useRef<PopBook | null>(null)
  const late = useRef(false)

  useEffect(() => (live ? holdUpdates() : undefined), [live])

  const start = useCallback(() => {
    const b = book.current
    if (now.current.still || !now.current.go || !b || dressed.current !== b || late.current) return
    setLive(true)
    // 下面那一頁等完全蓋住才收起；趁紙還停着做，掀起時就不會頓一頓
    let done = false
    const covered = () => {
      if (done) return
      done = true
      now.current.onCovered?.()
      requestAnimationFrame(() => requestAnimationFrame(() => b.peel()))
    }
    root.current?.querySelector('.pop-canvas')?.addEventListener('transitionend', covered, { once: true })
    setTimeout(covered, 900)
    b.open()
  }, [])

  // 換上剛蓋好的那張紙和郵戳
  const dress = useCallback(async () => {
    const b = book.current
    const { page, mark, still } = now.current
    if (!b || (!page && !still)) return
    const [cover, stamp] = await Promise.all([page ? pageCover(page) : undefined, mark && markCanvas(mark)])
    if (book.current !== b) return
    b.setPage({ cover, rect: page?.rect, mark: stamp })
    dressed.current = b
    start()
  }, [start])

  const onReady = useCallback(
    async (b: PopBook) => {
      book.current = b
      await dress()
      const { still } = now.current
      const cv = root.current?.querySelector<HTMLElement>('.pop-canvas')
      if (!still || !cv || book.current !== b) return
      // 由印章冊那張圖的位置長成整個畫面
      const at = b.bounds()
      const k = still.w / at.w
      cv.style.transformOrigin = '0 0'
      cv.style.transition = 'opacity 0.12s linear'
      cv.style.transform = `translate(${still.x - at.x * k}px, ${still.y + still.h - (at.y + at.h) * k}px) scale(${k})`
      cv.getBoundingClientRect()
      cv.style.transition = 'opacity 0.12s linear, transform 0.62s cubic-bezier(0.3, 0.75, 0.2, 1)'
      cv.style.transform = 'none'
      setTimeout(() => book.current === b && b.ring(), 300)
    },
    [dress],
  )

  useEffect(() => {
    if (p.page) dress()
  }, [p.page, dress])
  useEffect(() => {
    if (!p.go) return
    start()
    const t = setTimeout(() => (late.current = true), TOO_LATE)
    return () => clearTimeout(t)
  }, [p.go, start])

  // 手機的「返回」：合上書
  useEffect(() => {
    if (!live) return
    if (!history.state?.popPage) history.pushState({ ...history.state, popPage: true }, '')
    const onPop = () => {
      setLeaving(true)
      setTimeout(() => now.current.onClose(), 240)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [live])
  // 連按兩下返回不要退過頭（history.back() 要等一下才生效）
  const going = useRef(false)
  const back = () => {
    if (going.current || !history.state?.popPage) return
    going.current = true
    history.back()
  }
  const onSettle = useCallback(() => setSettled(true), [])

  return createPortal(
    // React 的事件會穿過 portal 傳回印章冊（左右掃 = 翻頁），所以在這裏停住
    <div
      ref={root}
      className={`pop-over${p.still ? '' : ' is-sheet'}${live ? ' is-live' : ''}${leaving ? ' is-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="立體書"
      aria-hidden={!live}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onTouchCancel={stop}
      onClick={stop}
      onKeyDown={stop}
    >
      <PopView spot={p.spot} sound={p.sound} standby={!p.still} opened={!!p.still} rest={p.rest} onReady={onReady} onSettle={onSettle} />
      <button type="button" className="sp-back pop-back" onClick={back} aria-label="返回">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
      {p.children && <div className={settled ? 'pop-foot on' : 'pop-foot'}>{p.children}</div>}
    </div>,
    document.body,
  )
}
