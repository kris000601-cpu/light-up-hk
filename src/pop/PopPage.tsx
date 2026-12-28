// 印章冊裏的立體書（只有 3D 版）：這一頁就是打開好的書，直接在頁上玩（2026-12-28 Chris：「我需要在這個界面也可以直接玩」）。
//   · 手指按在書上 = 拖着轉、兩指放大、按電車再開一圈、連按兩下還原；按在書旁邊的紙上 = 照舊翻頁、捲動
//   · 按一下書 = 放大到整個畫面，返回就縮回原位。只有一本書，在兩處之間搬（畫布搬家），轉到的角度留着
//   · 書造好之前先見到一張同一角度的圖（still.webp + 郵戳），造好就原位換成真的；已經按着的手指接着跟手
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FaceData } from '../lib/face'
import { PAPER_H, PAPER_W } from '../lib/book'
import { useWidth } from '../lib/useWidth'
import { markCanvas } from './cover'
import type { PopBook, Rect } from './engine'
import { loadEngine } from './load'
import { PopShell } from './PopShell'
import { MARK_H, MARK_W } from './size'
import { PopSound } from './sound'
import { POP } from './spots'

type P = [number, number]
/** 把 w × h 的長方形貼到四個角（左上、右上、右下、左下）上的透視變形 */
function quad(w: number, h: number, [a, b, c, d]: P[]) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0]
  const dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1]
  const k = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / k
  const i = (dx1 * sy - sx * dy1) / k
  const m = [
    (b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w,
    (d[0] - a[0] + i * d[0]) / h, (d[1] - a[1] + i * d[1]) / h, 0, i / h,
    0, 0, 1, 0,
    a[0], a[1], 0, 1,
  ]
  return `matrix3d(${m.map((v) => +v.toFixed(7)).join(',')})`
}

/** 那張圖上的郵戳：先順滑地縮細（直接用原圖縮會起粒），染上書裏的燈光，跟真的一樣 */
function flatMark(big: HTMLCanvasElement) {
  const c = document.createElement('canvas')
  c.width = MARK_W / 3
  c.height = MARK_H / 3
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.drawImage(big, 0, 0, c.width, c.height)
  g.globalCompositeOperation = 'multiply'
  g.fillStyle = '#f3e9e6'
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(big, 0, 0, c.width, c.height)
  return c
}

export function PopPage({ spot, face, asleep }: { spot: string; face: FaceData; asleep?: boolean }) {
  const [box, width] = useWidth<HTMLDivElement>()
  const { still, name } = POP[spot]
  const h = Math.min((width * PAPER_H) / PAPER_W - 8, width / still.ratio)
  const w = h * still.ratio
  const size = useRef({ w, h })
  size.current = { w, h }

  const [host] = useState(() => {
    const d = document.createElement('div')
    d.className = 'pop-live'
    return d
  })
  const [sound] = useState(() => new PopSound())
  const slot = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const img = useRef<HTMLButtonElement>(null)
  const book = useRef<PopBook | null>(null)
  const [live, setLive] = useState(false) // 真的書已經在頁上
  const [turn, setTurn] = useState(0)
  const [full, setFull] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const isFull = useRef(false)
  const from = useRef({ x: 0, y: 0 })
  const want = useRef(false) // 書未造好就按了：造好就放大
  const failed = useRef(false)
  const [up, setUp] = useState(false)

  /** 書在這一頁的畫布裏佔哪裏：跟 still.webp 疊得一樣 */
  const inPage = (): Rect => {
    const n = box.current!
    const { w, h } = size.current
    const [x, y, bw, bh] = still.box
    return { x: (n.clientWidth - w) / 2 + x * w, y: (n.clientHeight - h) / 2 + y * h, w: bw * w, h: bh * h }
  }

  // ---------- 放大、縮回 ----------
  const rise = () => {
    if (isFull.current) return
    sound.unlock()
    const b = book.current
    if (!b) {
      want.current = true
      setUp(true)
      if (failed.current) setTurn((n) => n + 1)
      return
    }
    from.current = host.getBoundingClientRect()
    isFull.current = true
    setFull(true)
  }
  useLayoutEffect(() => {
    const b = book.current
    if (!full || !b) return
    stage.current!.append(host)
    b.rise(from.current)
    const t = setTimeout(() => book.current === b && b.ring(), 300)
    return () => clearTimeout(t)
  }, [full, host])

  const leave = () => {
    const home = () => {
      isFull.current = false
      slot.current?.append(host)
      book.current?.resize()
      book.current?.draw(true)
      setLeaving(false)
      setFull(false)
    }
    setLeaving(true)
    if (book.current) {
      const r = box.current!.getBoundingClientRect()
      book.current.sink({ x: r.x, y: r.y, w: r.width, h: r.height }, inPage(), home)
    }
    else home()
  }

  // ---------- 造書 ----------
  const riseNow = useRef(rise)
  riseNow.current = rise
  const inPageNow = useRef(inPage)
  inPageNow.current = inPage
  const faceNow = useRef(face)
  faceNow.current = face
  const early = useRef(new Map<number, { x: number; y: number; ox: number; oy: number }>())
  const seen = width > 0
  useLayoutEffect(() => {
    if (!isFull.current) slot.current!.append(host)
  }, [host])
  useEffect(() => {
    if (!seen) return
    let dead = false
    let b: PopBook | null = null
    let lap = 0
    failed.current = false
    const begin = async () => {
      const m = await loadEngine()
      if (dead) return
      const made = await m.createPop(host, {
        spot,
        base: import.meta.env.BASE_URL,
        sound,
        opened: true,
        clear: true,
        reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        box: () => (isFull.current ? null : inPageNow.current()),
        rest: () => new Promise((ok) => setTimeout(ok, 16)),
        onTap: () => riseNow.current(),
        onLost: () => !dead && setTurn((n) => n + 1),
        alive: () => !dead,
      })
      b = made
      const mark = await markCanvas(faceNow.current)
      if (dead) return made.dispose()
      made.setPage({ mark })
      if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('popdebug')) (window as unknown as { __pop: PopBook }).__pop = made
      book.current = made
      made.adopt([...early.current].map(([id, p]) => ({ id, x: p.x, y: p.y, moved: Math.hypot(p.x - p.ox, p.y - p.oy) > 7 })))
      early.current.clear()
      setLive(true)
      setUp(false)
      if (want.current) riseNow.current()
      // 翻到這一頁，電車自己靜靜開一圈：這一頁是活的，不用寫字教人玩
      else lap = window.setTimeout(() => made.ring(true), 500)
      want.current = false
    }
    // 很快翻過去的頁不用造
    const t = setTimeout(() => begin().catch(() => {
      if (dead) return
      failed.current = true
      want.current = false
      setUp(false)
    }), 160)
    return () => {
      dead = true
      clearTimeout(t)
      clearTimeout(lap)
      book.current = null
      setLive(false)
      b?.dispose()
    }
  }, [seen, spot, turn, host, sound])

  // 看清哪一枚，郵戳就換哪一枚
  const markBox = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let dead = false
    markCanvas(face).then((c) => {
      if (dead) return
      markBox.current?.replaceChildren(flatMark(c))
      if (live) book.current?.setPage({ mark: c })
    })
    return () => {
      dead = true
    }
  }, [face, live])
  const matrix = useMemo(() => quad(MARK_W / 4, MARK_H / 4, still.mark.map(([x, y]) => [x * w, y * h] as P)), [still, w, h])

  // 看不見就停：捲走了、翻到相片那面
  const [shown, setShown] = useState(true)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setShown(e.isIntersecting))
    io.observe(box.current!)
    return () => io.disconnect()
  }, [box])
  useEffect(() => {
    book.current?.sleep(!full && (!shown || !!asleep))
  }, [full, shown, asleep, live])

  // 書未造好就按着那張圖：先記住手指，造好就接着跟手（不當成翻頁）；只是按一下 = 放大
  useEffect(() => {
    const n = img.current!
    const pts = early.current
    const down = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
      e.stopPropagation()
      for (const t of e.changedTouches) pts.set(t.identifier, { x: t.clientX, y: t.clientY, ox: t.clientX, oy: t.clientY })
    }
    const move = (e: TouchEvent) => {
      for (const t of e.changedTouches) {
        const p = pts.get(t.identifier)
        if (p) {
          p.x = t.clientX
          p.y = t.clientY
        }
      }
    }
    const end = (e: TouchEvent) => {
      for (const t of e.changedTouches) {
        const p = pts.get(t.identifier)
        pts.delete(t.identifier)
        if (p && !pts.size && e.type === 'touchend' && Math.hypot(p.x - p.ox, p.y - p.oy) <= 7) riseNow.current()
      }
    }
    const own = (e: TouchEvent) => e.stopPropagation()
    n.addEventListener('touchstart', down, { passive: false })
    n.addEventListener('touchend', own)
    window.addEventListener('touchmove', move, { passive: true, capture: true })
    window.addEventListener('touchend', end, { capture: true })
    window.addEventListener('touchcancel', end, { capture: true })
    return () => {
      n.removeEventListener('touchstart', down)
      n.removeEventListener('touchend', own)
      window.removeEventListener('touchmove', move, { capture: true })
      window.removeEventListener('touchend', end, { capture: true })
      window.removeEventListener('touchcancel', end, { capture: true })
    }
  }, [])

  useLayoutEffect(() => {
    host.classList.toggle('on', live)
  }, [host, live])

  return (
    <div ref={box} className="pop-sheet-box">
      <button ref={img} type="button" className={`pop-sheet${up ? ' is-up' : ''}${live ? ' is-live' : ''}`} style={{ width: w, height: h }} aria-label={`打開${name}立體書`} onClick={rise}>
        <img src={`${import.meta.env.BASE_URL}pop/${spot}/still.webp?v=${still.v}`} alt="" draggable={false} />
        <span ref={markBox} className="pop-sheet-mark" style={{ width: MARK_W / 4, height: MARK_H / 4, transform: matrix }} />
      </button>
      <div ref={slot} className="pop-slot" />
      {full && (
        <PopShell className={leaving ? 'is-page is-shrinking' : 'is-page'} live onLeave={leave}>
          <div ref={stage} className="pop-stage" />
        </PopShell>
      )}
    </div>
  )
}
