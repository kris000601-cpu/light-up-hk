// 紀念冊那一頁的相片像 IG 限時動態那樣擺（2026-12-13 Chris）：
// · 長按一張相（約 0.3 秒）→ 相片提起來，跟着手指拖；放手就放在那裏
// · 兩隻手指 → 縮放，同時可以轉（接近水平會自動「吸」正）；不用先長按。只要有一隻按在相片上就算：
//   兩隻同時落下、先後落下、另一隻在紙外都可以（相片大過紙時，兩指張開去縮，常常是這樣）
// · 提起之後下面出現一個圓圈（垃圾桶），拖到上面放手 = 刪除（紙底會有「復原」）
// · 長按放手、沒有動 = 換層：能上來就上來，上來了畫面也不變就放到最下面（見 finish、PhotoBack 的 onMove）
// · 輕按一下照舊看大圖；沒有長按的橫掃照舊翻頁、上下捲照舊捲
//
// 不設限制（2026-12-14 Chris：「愛拉到哪兒拉到哪兒，拉出去了就顯示一半，像 IG；整個動線絲滑就行」）：
// 想拖到哪裏、放多大都可以，伸出紙外的部分被紙邊裁掉、不顯示，放手不彈、不縮。
// 只有一個例外：整張拖出了紙外（一點都看不到、再也按不到），放手時挪回來剛好露出一小截（lib/album.ts 的 tidyPlace）。
// 放手時看到在哪裏就停在哪裏：短拖、長按、靠邊、被系統打斷都一樣，不會放回原位（2026-12-14 Chris：「拖動後直接彈回去」）。
// 中間試過「放大最多到剛好放得進紙」「左右上碰到紙邊就停」「拖出紙外就縮到貼着紙邊」，Chris 都嫌限制多，取消了。
//
// 絲滑的做法：
// · 拖的是一張浮在最上面的「替身」（position: fixed，只改 transform，交給顯卡），原來那張先藏起來
// · 提起時紙以外蒙上一層紙色，伸出紙外的部分跟着變淡——看到的就是放下後的樣子
// · 放手時替身先「放下」（提起時的 1.05 倍、大陰影 0.18 秒回到紙上的樣子），再換回紙上那張；紙色那層再慢慢退去
// · 刪除時替身縮進垃圾桶、淡出
// 用 touch 事件：iPhone 上 pointer 事件會中途 cancel（蓋章頁吃過虧）。提起之後要擋住頁面捲動，
// 所以用非 passive 的原生監聽（React 的觸摸事件是 passive，preventDefault 無效），而且聽整個 window（見下面）。
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { MAX_W, MIN_W, snapRot, tidyPlace, type Placed } from '../lib/album'
import { PAPER_W } from '../lib/book'

/** 按住多久算長按 */
const HOLD_MS = 300
/** 長按之前手指移動超過這麼多像素 = 不是長按（是捲動或者翻頁） */
const SLOP = 10
/**
 * 提起之後手指最多晃這麼多像素，放手才算「長按不動」（= 換層）；多過這個就是拖。
 * 不管哪一種，放手時相片在哪裏就停在哪裏（2026-12-14 以前用 SLOP：拖不到 10 像素會被當成長按、放回原位，
 * Chris：「拖動後直接彈回去」）
 */
const STILL = 5
/** 手指離垃圾桶中心多近算「放上去」 */
const TRASH_R = 64
/** 放下 / 掉進垃圾桶的動畫多長（跟 photos.css 的 .settle、.drop 一樣） */
const LAND_MS = 180
/** 紙色那層退去多長（跟 photos.css 的 .album-veil.out 一樣） */
const FADE_MS = 200

/** 替身在畫面上的樣子：中心、闊（像素）、角度（度） */
interface Pose {
  cx: number
  cy: number
  w: number
  rot: number
}

type Pt = { x: number; y: number }
type Grip = { n: 1; x: number; y: number } | { n: 2; mx: number; my: number; d: number; a: number }
type Box = { left: number; top: number; width: number; height: number }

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
  /** 紙在畫面上的範圍：box = 提起時，now = 最近一次（提起後頁面照理不會捲；萬一捲了，紙色那層跟着紙走） */
  box: Box
  now: Box
  armed: boolean
  /** 提起之後手指走得最遠的距離（像素），和有沒有用過兩隻手指：用來分「換層」（長按不動）和「擺位置」 */
  far: number
  two: boolean
}

export interface AlbumEditResult {
  uid: string
  /** 紙的邏輯尺寸 */
  x: number
  y: number
  w: number
  rot: number
  /** 長按放手、沒有動過 = 換層：由 PhotoBack 決定上來還是下去（位置照放手的地方） */
  still?: boolean
  /** 測試模式的除錯行：這一下怎樣判斷（動了幾像素、有沒有被系統打斷、有沒有被拉回、紙有沒有移過） */
  info: string
}

/** 紙在畫面上的範圍（紙的內框：相片按這裏畫、也按這裏裁） */
function paperBox(el: HTMLElement): Box {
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
    // 太細按不到、大到幾倍紙闊沒意思：只有這兩個保險，其他隨便放
    const w = Math.min(MAX_W * g.k, Math.max(MIN_W * g.k, (b.w * d) / r.d))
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
}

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
  /** 放下之後紙色那層慢慢退去（替身已經換回紙上那張）：退去時用的紙的範圍 */
  const [fading, setFading] = useState<Box | null>(null)
  const g = useRef<Gesture | null>(null)
  /** 放手後替身正在放下 / 掉進垃圾桶：這段時間不接新的手勢 */
  const settling = useRef(0)
  const fadeTimer = useRef(0)
  const ghost = useRef<HTMLDivElement | null>(null)
  const veil = useRef<HTMLDivElement | null>(null)
  const trash = useRef<HTMLDivElement>(null)
  // 原生監聽裏讀最新的 props
  const o = useRef(opts)
  o.current = opts

  const drawPose = (p: Pose, hw: number) => {
    const el = ghost.current
    if (!el) return
    const w = p.w
    const h = p.w * hw
    el.style.width = `${w}px`
    el.style.height = `${h}px`
    el.style.transform = `translate3d(${(p.cx - w / 2).toFixed(2)}px, ${(p.cy - h / 2).toFixed(2)}px, 0) rotate(${p.rot.toFixed(2)}deg)`
  }
  const placeVeil = (b: Box) => {
    const v = veil.current
    if (!v) return
    v.style.left = `${b.left}px`
    v.style.top = `${b.top}px`
    v.style.width = `${b.width}px`
    v.style.height = `${b.height}px`
  }
  const draw = () => {
    const x = g.current
    if (!x) return
    drawPose(x.cur, x.hw)
    placeVeil(x.now)
  }
  const setGhost = (el: HTMLDivElement | null) => {
    ghost.current = el
    draw()
  }
  const setVeil = (el: HTMLDivElement | null) => {
    veil.current = el
    if (g.current) draw()
    else if (el && fading) placeVeil(fading)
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
      clearTimeout(fadeTimer.current)
      setFading(null)
      const r = paperBox(el)
      x.box = r
      x.now = r
      x.k = r.width / PAPER_W
      x.hw = pl.h / pl.w
      x.cur = { cx: r.left + pl.x * x.k, cy: r.top + pl.y * x.k, w: pl.w * x.k, rot: pl.rot }
      x.start = { ...x.cur }
      x.on = true
      regrip(x, x.last)
      setEditing(x.uid)
    }

    /** 收起替身：紙上那張露出來，紙色那層慢慢退去 */
    const done = (box: Box) => {
      settling.current = 0
      setArmed(false)
      setEditing(null)
      setFading(box)
      clearTimeout(fadeTimer.current)
      fadeTimer.current = window.setTimeout(() => setFading(null), FADE_MS)
    }

    const finish = (cancelled: boolean) => {
      const x = g.current
      g.current = null
      if (!x) return
      const gh = ghost.current
      if (x.armed && !cancelled) {
        // 掉進垃圾桶：縮細、淡出，再真的刪
        gh?.classList.add('drop')
        settling.current = window.setTimeout(() => {
          o.current.onDelete(x.uid)
          done(x.now)
        }, LAND_MS)
        return
      }
      // 放手時看到相片在哪裏，就停在哪裏（2026-12-14 Chris：「拖動後直接彈回去」——以前短拖會放回原位、靠邊會被拉回一截）。
      // 紙的位置在放手這一刻重新量：萬一頁面在拖的途中捲動過，照樣按畫面上看到的、相片對着紙的位置放
      const r = paperBox(el)
      const k = r.width / PAPER_W || x.k
      const shift = Math.round(Math.hypot(r.left - x.box.left, r.top - x.box.top))
      const p = tidyPlace({ x: (x.cur.cx - r.left) / k, y: (x.cur.cy - r.top) / k, w: x.cur.w / k, rot: x.cur.rot, z: 0 }, 1 / x.hw, r.height / k)
      // 放下：替身回到紙上的樣子（1.05 倍 → 1、陰影變淺）。只有整張拖出了紙外、紙上只剩一點點時，才同時挪回來露出一小截。
      // 角度只是化成 ±180，樣子一樣，不用動
      const to = { cx: r.left + p.x * k, cy: r.top + p.y * k, w: p.w * k, rot: x.cur.rot }
      const pulled = Math.round(Math.hypot(to.cx - x.cur.cx, to.cy - x.cur.cy))
      // 疊放次序（2026-12-14 Chris：「不管在上在下，還是換位或者換回來，都可以隨意挪動」）：
      // · 拖過、捏過 → 放到最上面
      // · 長按放手、沒有動（只用一隻手指，手指晃不到 STILL）= 換層：
      //   能上來就上來；上來了畫面也不會變（已經在上面、或者上來會蓋死別的相）就放到最下面，露出下面那張
      //   （兩張都大到蓋滿整張紙時，下面那張一點都露不出來，只有這樣才拿得到它；長按一下換過來，再長按一下換回去）。PhotoBack 決定
      const still = !x.two && x.far <= STILL
      const info = [
        `${still ? '長按不動' : x.two ? '兩指' : '拖'} ${Math.round(x.far)}px`,
        cancelled && '被系統打斷',
        pulled > 0 && `拉回 ${pulled}px`,
        shift > 0 && `紙移了 ${shift}px`,
      ]
        .filter(Boolean)
        .join(' · ')
      gh?.classList.add('settle')
      drawPose(to, x.hw)
      settling.current = window.setTimeout(() => {
        o.current.onMove({ uid: x.uid, x: p.x, y: p.y, w: p.w, rot: p.rot, still, info })
        done(r)
      }, LAND_MS)
    }

    /** 這隻手指按着這一頁的哪張相（按在紙外、空白處、別的頁面 = 沒有） */
    const photoOf = (target: EventTarget | null): string | undefined => {
      const ph = (target as Element | null)?.closest?.<HTMLElement>('.album-photo')
      return ph && el.contains(ph) ? ph.dataset.uid : undefined
    }

    /**
     * 兩隻手指要捏哪一張相（每一張相都一樣，不論疊在上面還是下面）：
     * · 兩隻都按在同一張 → 那一張
     * · 只有一隻按在相上（另一隻在空白處、紙外）→ 那一張
     * · 兩隻按在兩張不同的相上（例如想捏下面那張，一隻按到了疊在上面那張的邊）→ 兩指中點下面那張：
     *   人捏的時候會把兩隻手指放在想捏的東西兩邊；中點不在這兩張上，就揀上面那張
     * （2026-12-14 Chris：「只有最上面的圖片正常，底下的呢」——以前誰先排在 touches 第一個就捏誰，常常捏到上面那張）
     */
    const pickPhoto = (touches: TouchList): string | undefined => {
      const two = Array.from(touches).slice(0, 2)
      const [a, b] = two.map((tc) => photoOf(tc.target))
      if (!a || !b || a === b) return a ?? b
      const mid = photoOf(document.elementFromPoint((two[0].clientX + two[1].clientX) / 2, (two[0].clientY + two[1].clientY) / 2))
      if (mid === a || mid === b) return mid
      const order = Array.from(el.querySelectorAll<HTMLElement>('.album-photo'), (n) => n.dataset.uid)
      return order.indexOf(a) > order.indexOf(b) ? a : b
    }

    const start = (e: TouchEvent) => {
      if (settling.current) return
      const t = touchPts(e)
      const x = g.current
      if (x) {
        x.last = t
        if (t.length >= 2) x.two = true
        if (!x.on && t.length >= 2) {
          // 第二隻手指在長按之前落下：兩隻手指一起決定捏哪一張（先落下那隻只早了幾毫秒，不算數）
          clearTimeout(x.timer)
          x.uid = pickPhoto(e.touches) ?? x.uid
          lift() // 兩指：不用等長按，馬上可以縮放
        } else if (x.on) regrip(x, t) // 已經提起（長按了）：加手指也是繼續擺同一張
        if (g.current?.on) e.preventDefault()
        return
      }
      // 哪一隻手指按在相片上都可以：兩隻同時落下、先按紙外再按相片、一隻在紙外，都算
      // （2026-12-14 Chris：放大到出界之後，兩指張開去縮，常常同時落下或者有一隻在紙外，以前只認「先一隻按在相上」，縮不回來）
      const uid = pickPhoto(e.touches)
      if (!uid) return
      const zero = { cx: 0, cy: 0, w: 1, rot: 0 }
      const two = t.length >= 2
      g.current = {
        uid,
        on: false,
        timer: two ? 0 : window.setTimeout(lift, HOLD_MS),
        sx: t[0].x,
        sy: t[0].y,
        last: t,
        start: zero,
        base: zero,
        grip: null,
        cur: zero,
        hw: 1,
        k: 1,
        box: { left: 0, top: 0, width: 0, height: 0 },
        now: { left: 0, top: 0, width: 0, height: 0 },
        armed: false,
        far: 0,
        two,
      }
      if (two) {
        lift() // 兩指一起落下：馬上縮放
        if (g.current?.on) e.preventDefault()
      }
    }

    const move = (e: TouchEvent) => {
      const x = g.current
      if (!x) return
      const t = touchPts(e)
      x.last = t
      if (!x.on) {
        if (t.length >= 2) {
          clearTimeout(x.timer)
          x.uid = pickPhoto(e.touches) ?? x.uid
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
      if (t.length >= 2) x.two = true
      // 先量垃圾桶和紙（讀），再改替身（寫）：不要每一格都逼瀏覽器重新排版
      const tr = trash.current?.getBoundingClientRect()
      x.now = paperBox(el)
      if (!x.grip || x.grip.n !== Math.min(2, t.length)) regrip(x, t)
      follow(x, t)
      x.far = Math.max(x.far, Math.hypot(x.cur.cx - x.start.cx, x.cur.cy - x.start.cy))
      draw()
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

    // 聽整個畫面，不只聽紙：觸摸事件只送到手指「落下時」按着的元素，
    // 一隻手指在紙外的話，它的移動、放開都不會經過紙——相片大過紙時兩指張開去縮，常常就是這樣（2026-12-14）。
    // capture：比印章冊、翻頁自己的掃動處理更早，提起之後可以截住
    const opt = { capture: true, passive: false } as const
    // Android：長按會彈出選單
    const menu = (e: Event) => e.preventDefault()
    window.addEventListener('touchstart', start, opt)
    window.addEventListener('touchmove', move, opt)
    window.addEventListener('touchend', end, opt)
    window.addEventListener('touchcancel', end, opt)
    el.addEventListener('contextmenu', menu)
    return () => {
      window.removeEventListener('touchstart', start, opt)
      window.removeEventListener('touchmove', move, opt)
      window.removeEventListener('touchend', end, opt)
      window.removeEventListener('touchcancel', end, opt)
      el.removeEventListener('contextmenu', menu)
      if (g.current) clearTimeout(g.current.timer)
      g.current = null
      clearTimeout(settling.current)
      settling.current = 0
      clearTimeout(fadeTimer.current)
      setEditing(null)
      setArmed(false)
      setFading(null)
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
    : fading
      ? createPortal(
          <div className="album-edit" aria-hidden="true">
            <div ref={setVeil} className="album-veil out" />
          </div>,
          document.body,
        )
      : null
  return { editing, layer }
}
