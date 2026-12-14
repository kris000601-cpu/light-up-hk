// 紀念冊那一頁的相片像 IG 限時動態那樣擺（2026-12-13 Chris）：
// · 長按一張相（約 0.3 秒）→ 相片提起來，跟着手指拖；放手就放在那裏
// · 兩隻手指按着相片 → 縮放，同時可以轉（接近水平會自動擺正）；不用先長按
// · 提起之後下面出現一個圓圈（垃圾桶），拖到上面放手 = 刪除（紙底會有「復原」）
// · 輕按一下照舊看大圖；沒有長按的橫掃照舊翻頁、上下捲照舊捲
// 用 touch 事件：iPhone 上 pointer 事件會中途 cancel（蓋章頁吃過虧）。提起之後要擋住頁面捲動，
// 所以 touchmove 用非 passive 的原生監聽（React 的觸摸事件是 passive，preventDefault 無效）。
// 拖的時候畫的是一張浮在最上面的「替身」（position: fixed），可以拖出紙外、拖到垃圾桶；原來那張先藏起來，
// 放手再把位置換算回紙上（邏輯尺寸），由 AlbumPage 存起來。
// 紙有邊，伸出紙外的部分看不到：
// · 兩指放大最多放到整張相（連轉出來的角）剛好放得進紙（2026-12-13 Chris：做不到的就不要讓它看起來做得到）
// · 但位置照手指放的地方，可以一半伸出紙外、被紙邊裁掉，放手不彈回（2026-12-13 Chris：IG 也不彈回）；
//   提起時紙以外的地方蒙上一層紙色，伸出紙外那部分跟着變淡——看到的就是放手後的樣子。
//   左、右、上拖到只剩一截在紙上就停住（像碰到牆，放手不用彈回）；向下不擋（要拖得到垃圾桶），
//   向下拖出紙外又沒放到垃圾桶上，放手時才收回來留一截在紙上（lib/album.ts 的 placeBounds、tidyPlace）
// · 兩指轉到接近水平即時「吸」正（放手時不會再跳）
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { MIN_W, maxWidth, placeBounds, snapRot, tidyPlace, type Placed } from '../lib/album'
import { PAPER_W } from '../lib/book'

/** 按住多久算長按 */
const HOLD_MS = 320
/** 長按之前手指移動超過這麼多像素 = 不是長按（是捲動或者翻頁） */
const SLOP = 10
/** 手指離垃圾桶中心多近算「放上去」 */
const TRASH_R = 64

/** 替身在畫面上的樣子：中心、闊（像素）、角度（度） */
interface Pose {
  cx: number
  cy: number
  w: number
  rot: number
}

type Pt = { x: number; y: number }
type Grip = { n: 1; x: number; y: number } | { n: 2; mx: number; my: number; d: number; a: number }

interface Gesture {
  uid: string
  /** 提起了沒有（長按夠了、或者兩指） */
  on: boolean
  timer: number
  /** 第一隻手指按下的位置 */
  sx: number
  sy: number
  /** 最近一次的手指位置 */
  last: Pt[]
  /** 提起時的樣子（放手時用來判斷有沒有動過） */
  start: Pose
  /** 手指數目一變就重新起算：base = 當時的樣子，grip = 當時的手指 */
  base: Pose
  grip: Grip | null
  cur: Pose
  /** 高 ÷ 闊 */
  hw: number
  /** 紙的縮放（每個邏輯單位幾像素） */
  k: number
  /** 紙的左上角（畫面座標） */
  ox: number
  oy: number
  armed: boolean
}

export interface AlbumEditResult {
  uid: string
  /** 紙的邏輯尺寸 */
  x: number
  y: number
  w: number
  rot: number
}

/** 紙在畫面上的範圍（紙的內框：相片按這裏畫、也按這裏裁） */
function paperBox(el: HTMLElement) {
  const r = el.getBoundingClientRect()
  return { left: r.left + el.clientLeft, top: r.top + el.clientTop, width: el.clientWidth, height: el.clientHeight }
}

const touchPts = (e: TouchEvent): Pt[] =>
  Array.from(e.touches)
    .slice(0, 2)
    .map((t) => ({ x: t.clientX, y: t.clientY }))

function regrip(g: Gesture, t: Pt[]) {
  g.base = { ...g.cur }
  if (t.length >= 2)
    g.grip = {
      n: 2,
      mx: (t[0].x + t[1].x) / 2,
      my: (t[0].y + t[1].y) / 2,
      d: Math.max(1, Math.hypot(t[1].x - t[0].x, t[1].y - t[0].y)),
      a: Math.atan2(t[1].y - t[0].y, t[1].x - t[0].x),
    }
  else g.grip = t.length ? { n: 1, x: t[0].x, y: t[0].y } : null
}

/** 手指動了：拖 = 跟着平移；兩指 = 以兩指中點為準縮放 + 轉（相片一直「黏」在手指下面） */
function follow(g: Gesture, t: Pt[]) {
  const r = g.grip
  if (!r) return
  const b = g.base
  if (r.n === 2) {
    const mx = (t[0].x + t[1].x) / 2
    const my = (t[0].y + t[1].y) / 2
    const d = Math.hypot(t[1].x - t[0].x, t[1].y - t[0].y)
    const da = Math.atan2(t[1].y - t[0].y, t[1].x - t[0].x) - r.a
    const rot = snapRot(b.rot + (da * 180) / Math.PI)
    const w = Math.min(maxWidth(rot, 1 / g.hw) * g.k, Math.max(MIN_W * g.k, (b.w * d) / r.d))
    const s = w / b.w
    const vx = b.cx - r.mx
    const vy = b.cy - r.my
    // 縮放和轉都以兩指中點為準（轉的角度用吸正之後的，相片才不會在手指下面滑開）
    const ra = ((rot - b.rot) * Math.PI) / 180
    const cos = Math.cos(ra)
    const sin = Math.sin(ra)
    g.cur = { cx: mx + s * (vx * cos - vy * sin), cy: my + s * (vx * sin + vy * cos), w, rot }
  } else {
    g.cur = { ...b, cx: b.cx + t[0].x - r.x, cy: b.cy + t[0].y - r.y }
  }
  // 左、右、上碰到紙邊（只剩一截在紙上）就停，像碰到牆；向下不擋，要拖得到垃圾桶
  const lim = placeBounds(g.cur.w / g.k, g.cur.rot, 1 / g.hw)
  g.cur.cx = g.ox + g.k * Math.min(lim.maxX, Math.max(lim.minX, (g.cur.cx - g.ox) / g.k))
  g.cur.cy = g.oy + g.k * Math.max(lim.minY, (g.cur.cy - g.oy) / g.k)
}

const moved = (g: Gesture) =>
  Math.hypot(g.cur.cx - g.start.cx, g.cur.cy - g.start.cy) > 2 || Math.abs(g.cur.w - g.start.w) > 1 || Math.abs(g.cur.rot - g.start.rot) > 0.5

export function useAlbumEdit(
  paper: RefObject<HTMLDivElement | null>,
  opts: {
    enabled: boolean
    placed: Placed[]
    urls: Map<string, string>
    onMove: (r: AlbumEditResult) => void
    onDelete: (uid: string) => void
  },
): { editing: string | null; layer: ReactNode } {
  const [editing, setEditing] = useState<string | null>(null)
  const [armed, setArmed] = useState(false)
  const g = useRef<Gesture | null>(null)
  /** 放手後替身正在滑回紙裏：這段時間不接新的手勢 */
  const settling = useRef(0)
  const ghost = useRef<HTMLDivElement | null>(null)
  const veil = useRef<HTMLDivElement | null>(null)
  const trash = useRef<HTMLDivElement>(null)
  // 原生監聽裏讀最新的 props
  const o = useRef(opts)
  o.current = opts

  const draw = () => {
    const x = g.current
    const el = ghost.current
    if (!x || !el) return
    const p = x.cur
    const pe = paper.current
    if (pe && veil.current) {
      const b = paperBox(pe)
      veil.current.style.left = `${b.left}px`
      veil.current.style.top = `${b.top}px`
      veil.current.style.width = `${b.width}px`
      veil.current.style.height = `${b.height}px`
    }
    el.style.left = `${p.cx}px`
    el.style.top = `${p.cy}px`
    el.style.width = `${p.w}px`
    el.style.height = `${p.w * x.hw}px`
    el.style.transform = `translate(-50%, -50%) rotate(${p.rot.toFixed(2)}deg)`
  }
  const setGhost = (el: HTMLDivElement | null) => {
    ghost.current = el
    draw()
  }
  const setVeil = (el: HTMLDivElement | null) => {
    veil.current = el
    draw()
  }

  useEffect(() => {
    const el = paper.current
    if (!el || !opts.enabled) return

    /** 提起：替身放在相片現在的位置 */
    const lift = () => {
      const x = g.current
      if (!x || x.on) return
      const pl = o.current.placed.find((p) => p.uid === x.uid)
      if (!pl) {
        g.current = null
        return
      }
      const r = paperBox(el)
      x.k = r.width / PAPER_W
      x.ox = r.left
      x.oy = r.top
      x.hw = pl.h / pl.w
      x.cur = { cx: r.left + pl.x * x.k, cy: r.top + pl.y * x.k, w: pl.w * x.k, rot: pl.rot }
      x.start = { ...x.cur }
      x.on = true
      regrip(x, x.last)
      setEditing(x.uid)
    }

    const finish = (cancelled: boolean) => {
      const x = g.current
      g.current = null
      if (!x) return
      const done = () => {
        settling.current = 0
        setArmed(false)
        setEditing(null)
      }
      if (x.armed && !cancelled) {
        o.current.onDelete(x.uid)
        return done()
      }
      if (!moved(x)) return done()
      const r = paperBox(el)
      const k = r.width / PAPER_W
      const p = tidyPlace({ x: (x.cur.cx - r.left) / k, y: (x.cur.cy - r.top) / k, w: x.cur.w / k, rot: x.cur.rot, z: 0 }, 1 / x.hw)
      const put = () => {
        o.current.onMove({ uid: x.uid, x: p.x, y: p.y, w: p.w, rot: p.rot })
        done()
      }
      // 角度只是化成 −180～180（樣子一樣），比的時候不算
      const to = { cx: r.left + p.x * k, cy: r.top + p.y * k, w: p.w * k, rot: x.cur.rot }
      const off = Math.hypot(to.cx - x.cur.cx, to.cy - x.cur.cy) + Math.abs(to.w - x.cur.w)
      if (off < 1 || !ghost.current) return put()
      // 差不多整張拖出了紙外：替身先滑回來留一截在紙上，再換回紙上那張
      g.current = { ...x, cur: to }
      ghost.current.classList.add('settle')
      draw()
      g.current = null
      settling.current = window.setTimeout(put, 200)
    }

    const start = (e: TouchEvent) => {
      if (settling.current) return
      const t = touchPts(e)
      const x = g.current
      if (x) {
        x.last = t
        if (!x.on && t.length >= 2) {
          clearTimeout(x.timer)
          lift() // 兩指：不用等長按，馬上可以縮放
        } else if (x.on) regrip(x, t)
        if (g.current?.on) e.preventDefault()
        return
      }
      if (e.touches.length !== 1) return
      const uid = (e.target as Element | null)?.closest<HTMLElement>('.album-photo')?.dataset.uid
      if (!uid) return
      const zero = { cx: 0, cy: 0, w: 1, rot: 0 }
      g.current = { uid, on: false, timer: window.setTimeout(lift, HOLD_MS), sx: t[0].x, sy: t[0].y, last: t, start: zero, base: zero, grip: null, cur: zero, hw: 1, k: 1, ox: 0, oy: 0, armed: false }
    }

    const move = (e: TouchEvent) => {
      const x = g.current
      if (!x) return
      const t = touchPts(e)
      x.last = t
      if (!x.on) {
        if (t.length >= 2) {
          clearTimeout(x.timer)
          lift()
          e.preventDefault()
        } else if (Math.hypot(t[0].x - x.sx, t[0].y - x.sy) > SLOP) {
          // 還沒提起就動了：是捲動或者翻頁，不關我們事
          clearTimeout(x.timer)
          g.current = null
        }
        return
      }
      e.preventDefault()
      if (!x.grip || x.grip.n !== Math.min(2, t.length)) regrip(x, t)
      follow(x, t)
      draw()
      const tr = trash.current?.getBoundingClientRect()
      const arm = !!tr && t.length === 1 && Math.hypot(t[0].x - (tr.left + tr.width / 2), t[0].y - (tr.top + tr.height / 2)) < TRASH_R
      if (arm !== x.armed) {
        x.armed = arm
        setArmed(arm)
      }
    }

    const end = (e: TouchEvent) => {
      const x = g.current
      if (!x) return
      if (!x.on) {
        // 沒有提起：輕按（讓 click 照常打開大圖）
        if (!e.touches.length) {
          clearTimeout(x.timer)
          g.current = null
        }
        return
      }
      // 提起了：這一下不是輕按、也不是翻頁
      e.preventDefault()
      e.stopPropagation()
      const t = touchPts(e)
      x.last = t
      if (t.length) {
        regrip(x, t) // 兩指放開一隻：用剩下那隻繼續拖
        return
      }
      finish(e.type === 'touchcancel')
    }

    // Android：長按會彈出選單
    const menu = (e: Event) => e.preventDefault()
    el.addEventListener('touchstart', start, { passive: false })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end, { passive: false })
    el.addEventListener('touchcancel', end, { passive: false })
    el.addEventListener('contextmenu', menu)
    return () => {
      el.removeEventListener('touchstart', start)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
      el.removeEventListener('contextmenu', menu)
      if (g.current) clearTimeout(g.current.timer)
      g.current = null
      clearTimeout(settling.current)
      settling.current = 0
      setEditing(null)
      setArmed(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.enabled])

  const url = editing ? opts.urls.get(editing) : undefined
  const layer = editing
    ? createPortal(
        <div className={armed ? 'album-edit armed' : 'album-edit'} aria-hidden="true">
          <div ref={setVeil} className="album-veil" />
          <div ref={trash} className={armed ? 'album-trash on' : 'album-trash'}>
            <svg viewBox="0 0 24 24" width="22" height="22">
              <path d="M4.5 7h15M9.5 7V4.8h5V7M6.5 7l1 12.2h9L17.5 7M10.3 10.5v5.6M13.7 10.5v5.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div ref={setGhost} className="album-ghost">
            <div className={armed ? 'album-ghost-in gone' : 'album-ghost-in'}>{url && <img src={url} alt="" draggable={false} />}</div>
          </div>
        </div>,
        document.body,
      )
    : null
  return { editing, layer }
}
