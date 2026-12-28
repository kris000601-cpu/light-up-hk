// 蓋章頁疊着的立體書（只有 3D 版用，見 lib/edition.ts）：一打開蓋章頁就在後台造好等着（看不見、不接手指）；
// 蓋好（page）、放手（go）那一刻，那張紙掀開。印章冊裏的見 PopPage.tsx
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { FaceData } from '../lib/face'
import type { PopBook } from './engine'
import { PopShell } from './PopShell'
import { PopView } from './PopView'
import { markCanvas, pageCover, type PageOnScreen } from './cover'
import type { PopSound } from './sound'

interface Props {
  spot: string
  sound: PopSound
  /** 這次蓋的章：郵戳上的日子、編號 */
  mark: FaceData
  page: PageOnScreen | null
  go: boolean
  /** 造書時每一步之前等一等（手指正在按壓就不要搶時間） */
  rest: () => Promise<unknown>
  /** 電車停下之後在最下面淡淡出現 */
  children?: ReactNode
  /** 3D 已經完全蓋住下面那一頁 */
  onCovered?: () => void
  onClose: () => void
}

/** 放手之後這麼久還未造好就不掀了：過了一陣才突然跳出來會嚇人 */
const TOO_LATE = 7000

export function PopOver(p: Props) {
  const now = useRef(p)
  now.current = p
  const [live, setLive] = useState(false) // 已經現身
  const [settled, setSettled] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const book = useRef<PopBook | null>(null)
  const dressed = useRef<PopBook | null>(null)
  const late = useRef(false)

  const start = useCallback(() => {
    const b = book.current
    if (!now.current.go || !b || dressed.current !== b || late.current) return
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
    const { page, mark } = now.current
    if (!b || !page) return
    const [cover, stamp] = await Promise.all([pageCover(page), markCanvas(mark)])
    if (book.current !== b) return
    b.setPage({ cover, rect: page.rect, mark: stamp })
    dressed.current = b
    start()
  }, [start])

  const onReady = useCallback(
    (b: PopBook) => {
      book.current = b
      dress()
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

  const onSettle = useCallback(() => setSettled(true), [])
  const leave = () => {
    setLeaving(true)
    setTimeout(() => now.current.onClose(), 240)
  }

  return (
    <PopShell ref={root} className={leaving ? 'is-sheet is-leaving' : 'is-sheet'} live={live} onLeave={leave}>
      <PopView spot={p.spot} sound={p.sound} standby rest={p.rest} onReady={onReady} onSettle={onSettle} />
      {p.children && <div className={settled ? 'pop-foot on' : 'pop-foot'}>{p.children}</div>}
    </PopShell>
  )
}
