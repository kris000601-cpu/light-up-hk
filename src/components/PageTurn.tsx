// 印章冊的翻頁（2026-12-13 Chris：原來整張轉身的翻法太草率，要像真的翻書）。
// 章那一頁的右下角平時微微摺起；手指拉住它，紙就跟着手卷起、翻過去，下面是紀念冊那一頁；
// 放手時拉過了一半（或者用力一揮）就翻過去，不然輕輕落回原位。按一下紙角也會自己翻。
// 紙角向哪裏拉都跟着手（2026-12-13 Chris：向下拉也要摺，手指拉出紙、拉到螢幕底都照樣跟）；
// 只是紙連着書脊，拉到盡頭紙角就停在離手指最近的地方；剛起角時向下拉會重一點（lib/pageTurn.ts 的 followFinger）。
//
// 翻回來跟翻過去是同一套（2026-12-13 Chris：翻回來不是同樣的構造）：翻過去之後，紀念冊那一頁的「左下角」
// 一樣微微摺起，拉住它（或者按一下、向右掃）紙就向右卷開、翻過去，露出下面章那一頁——整套是向前翻的鏡像：
// 計算照用「右下角」的模型，畫之前左右反過來（lib/pageTurn.ts 的 mirrorFrame），手指的 x 也反過來。
// 兩頁一直都在（不會因為換了上下而重新載入相片），翻完只是換誰在上面；換了之後新的那頁角落再輕輕提起。
// 幾何和陰影的計算在 lib/pageTurn.ts；這裏只管手勢、動畫，每一格直接改元素的 style（不經 React，才夠順）。
//
// 2026-12-13 Gemini 審查後加固：示範動畫不會打斷真的翻頁（以前會卡死）；動畫一結束 raf 歸零；
// 手指被系統搶走（lostpointercapture）時當放手；停住再放手不按舊速度翻；只認一隻手指的橫掃；
// 下面那一頁 inert（點不到、鍵盤和讀屏也去不到）；還沒碰過紙角時紀念冊那頁先不畫相片（省得白解碼）。
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type TouchEvent } from 'react'
import { along, arcPoint, easeTurn, foldedShare, followFinger, mirrorFrame, polygon, turnFrame, type Pt } from '../lib/pageTurn'

/** 角落平時摺起多少（像素，由角量起） */
const REST = { x: 30, y: 24 }
/** 這次打開 App 有沒有示範過紙角可以拉（只示範一次） */
let hinted = false

const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

interface Props {
  /** 章那一頁 */
  front: ReactNode
  /** 紀念冊那一頁；awake = false 時只畫紙、不畫相片（還沒碰過紙角） */
  back: (awake: boolean) => ReactNode
  /** 章那一頁的背面（翻起來時看到；淡淡透出反過來的章）。紀念冊那一頁的背面是白紙（相片不會透過來） */
  backside: ReactNode
  /** true = 紀念冊那一頁在上面 */
  turned: boolean
  onTurned: (turned: boolean) => void
}

interface Drag {
  id: number
  ox: number
  oy: number
  left: number
  top: number
  sx: number
  sy: number
  moved: boolean
  hist: { t: number; x: number }[]
}

export function PageTurn({ front, back, backside, turned, onTurned }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const pageA = useRef<HTMLDivElement>(null)
  const pageB = useRef<HTMLDivElement>(null)
  const shadeA = useRef<HTMLDivElement>(null)
  const shadeB = useRef<HTMLDivElement>(null)
  const flapEl = useRef<HTMLDivElement>(null)
  const flapIn = useRef<HTMLDivElement>(null)
  const flapShade = useRef<HTMLDivElement>(null)
  const band = useRef<HTMLDivElement>(null)
  const size = useRef({ w: 0, h: 0 })
  /** 上面那頁的角在哪（「右下角」模型的座標；翻回去時畫之前才左右反過來） */
  const cur = useRef<Pt | null>(null)
  /** 正在跑的動畫（0 = 沒有） */
  const raf = useRef(0)
  const drag = useRef<Drag | null>(null)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const hintTimer = useRef(0)
  const mounted = useRef(false)
  // 翻緊：兩頁都不給按
  const [moving, setMoving] = useState(false)
  // 計時器、ResizeObserver 裏讀最新的狀態（閉包裏的是舊的）
  const turnedRef = useRef(turned)
  turnedRef.current = turned
  const movingRef = useRef(moving)
  movingRef.current = moving
  // 碰過紙角（或者已經翻過去）才畫紀念冊的相片：只是左右掃着看章時，不用在背後解碼一堆大相片
  const [woke, setWoke] = useState(turned)

  const rest = (): Pt => ({ x: size.current.w - REST.x, y: size.current.h - REST.y })
  const end = (): Pt => ({ x: -size.current.w, y: size.current.h })
  /** 畫面上的 x → 模型裏的 x（翻回去時左右反過來） */
  const mx = (x: number) => (turnedRef.current ? size.current.w - x : x)

  /** 上面那頁的角在 p 時，把正面、紙背、陰影畫出來 */
  const apply = (p: Pt) => {
    cur.current = p
    const { w, h } = size.current
    const top = turnedRef.current ? pageB.current : pageA.current
    const topShade = turnedRef.current ? shadeB.current : shadeA.current
    const fl = flapEl.current
    const fi = flapIn.current
    if (!top || !fl || !fi || !w) return
    let f = turnFrame(p, w, h)
    if (!f || f.flap.length < 3) {
      top.style.clipPath = 'none'
      fl.style.visibility = 'hidden'
      fl.style.width = fl.style.height = '0'
      if (band.current) band.current.style.background = 'none'
      if (topShade) topShade.style.background = 'none'
      return
    }
    if (turnedRef.current) f = mirrorFrame(f, w)
    const L = f.lift
    top.style.clipPath = polygon(f.front)
    // 翻起那一塊的盒子只包住翻起的部分（不是整張紙）：鏡像之後整張紙的盒子會伸到紙的右邊、下面很遠，
    // clip-path 只管畫不畫，不管頁面有多大——以前整頁因此可以向右、向下捲出一大片空白（2026-12-13 Chris 截圖）
    const xs = f.flap.map((q) => q.x)
    const ys = f.flap.map((q) => q.y)
    const bx = Math.floor(Math.min(...xs))
    const by = Math.floor(Math.min(...ys))
    fl.style.visibility = 'visible'
    fl.style.left = `${bx}px`
    fl.style.top = `${by}px`
    fl.style.width = `${Math.ceil(Math.max(...xs)) - bx}px`
    fl.style.height = `${Math.ceil(Math.max(...ys)) - by}px`
    fl.style.transformOrigin = `${-bx}px ${-by}px`
    fl.style.clipPath = polygon(f.flap.map((q) => ({ x: q.x - bx, y: q.y - by })))
    fl.style.transform = `matrix(${f.matrix.map((v) => v.toFixed(5)).join(',')})`
    fi.style.left = `${-bx}px`
    fi.style.top = `${-by}px`
    fi.style.width = `${w}px`
    fi.style.height = `${h}px`
    // 紙背：摺痕最暗，旁邊一道柔光（紙卷起的頂），越遠越暗
    if (flapShade.current)
      flapShade.current.style.background = along(f.n, f.m, w, h, [
        [0, `rgba(30,43,60,${(0.06 + 0.2 * L).toFixed(3)})`],
        [0.025 * w, `rgba(255,255,255,${(0.12 + 0.38 * L).toFixed(3)})`],
        [0.16 * w, 'rgba(255,255,255,0)'],
        [0.7 * w, `rgba(30,43,60,${(0.1 * L).toFixed(3)})`],
      ])
    // 正面靠摺線的地方微微拱起：淡淡一道暗
    if (topShade)
      topShade.style.background = along({ x: -f.n.x, y: -f.n.y }, f.m, w, h, [
        [0, `rgba(30,43,60,${(0.04 + 0.16 * L).toFixed(3)})`],
        [0.1 * w, 'rgba(30,43,60,0)'],
      ])
    // 下面那一頁：翻起的紙投下的影子
    if (band.current)
      band.current.style.background = along(f.n, f.m, w, h, [
        [0, `rgba(20,26,36,${(0.08 + 0.3 * L).toFixed(3)})`],
        [0.1 * w, `rgba(20,26,36,${(0.05 * L).toFixed(3)})`],
        [0.24 * w, 'rgba(20,26,36,0)'],
      ])
  }

  /** 動起來時提示瀏覽器（只在動的時候，平時不佔顯示記憶體） */
  const live = (on: boolean) => stage.current?.classList.toggle('live', on)

  const stopAnim = () => {
    cancelAnimationFrame(raf.current)
    raf.current = 0
  }

  const animate = (from: Pt, to: Pt, ms: number, arc: boolean, done?: () => void) => {
    stopAnim()
    if (reduced()) {
      apply(to)
      done?.()
      return
    }
    live(true)
    const t0 = performance.now()
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / ms)
      const e = easeTurn(t)
      apply(arc ? arcPoint(from, to, e, size.current.h) : { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e })
      if (t < 1) {
        raf.current = requestAnimationFrame(step)
        return
      }
      raf.current = 0
      live(false)
      done?.()
    }
    raf.current = requestAnimationFrame(step)
  }

  const cancelHint = () => clearTimeout(hintTimer.current)

  /** 把上面那頁翻過去（兩個方向都是這一個） */
  const turn = () => {
    if (movingRef.current) return
    cancelHint()
    setWoke(true)
    const from = cur.current ?? rest()
    const e = end()
    const left = Math.hypot(from.x - e.x, from.y - e.y) / Math.hypot(rest().x - e.x, rest().y - e.y)
    setMoving(true)
    animate(from, e, 360 + 440 * left, true, () => {
      onTurned(!turnedRef.current)
      setMoving(false)
    })
  }

  // 量大小；換了大小就按現在的狀態重畫（沒在動的時候）
  useLayoutEffect(() => {
    const n = stage.current
    if (!n) return
    const measure = () => {
      size.current = { w: n.clientWidth, h: n.clientHeight }
      if (!raf.current && !drag.current) apply(rest())
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(n)
    return () => ro.disconnect()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // 翻完換了上下：下面那頁攤平；新的上面那頁先是平的（跟翻完那一刻一樣），再把角輕輕提起
  useLayoutEffect(() => {
    if (!mounted.current) {
      mounted.current = true
      return
    }
    const under = turned ? pageA.current : pageB.current
    const underShade = turned ? shadeA.current : shadeB.current
    if (under) under.style.clipPath = 'none'
    if (underShade) underShade.style.background = 'none'
    const flat = { x: size.current.w, y: size.current.h }
    apply(flat)
    animate(flat, rest(), 340, false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turned])

  // 第一次見到這一頁：紙角自己提起一下再落下，示範可以拉（每次打開 App 只示範一次）。
  // 用戶在這之前已經碰了紙角、或者在翻，就不示範（以前會把正在翻的動畫打斷，翻頁從此卡住）
  useEffect(() => {
    if (turned || hinted || reduced()) return
    hinted = true
    hintTimer.current = window.setTimeout(() => {
      if (drag.current || raf.current || turnedRef.current || movingRef.current) return
      const r = rest()
      const lift = { x: r.x - 26, y: r.y - 20 }
      animate(r, lift, 420, false, () => animate(lift, r, 520, false))
    }, 700)
    return cancelHint
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(
    () => () => {
      cancelAnimationFrame(raf.current)
      cancelHint()
    },
    [],
  )

  // ---- 拉紙角（兩頁都一樣；翻回去時 x 左右反過來） ----
  const down = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (movingRef.current) return
    cancelHint()
    stopAnim()
    setWoke(true)
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* 拿不到也照樣拉：pointermove 只要手指還在紙角上就收得到 */
    }
    live(true)
    const r = stage.current!.getBoundingClientRect()
    const p = cur.current ?? rest()
    const x = mx(e.clientX - r.left)
    drag.current = { id: e.pointerId, left: r.left, top: r.top, ox: p.x - x, oy: p.y - (e.clientY - r.top), sx: e.clientX, sy: e.clientY, moved: false, hist: [{ t: performance.now(), x }] }
  }
  const move = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 5) d.moved = true
    if (!d.moved) return
    const { w, h } = size.current
    const x = mx(e.clientX - d.left)
    apply(followFinger({ x: x + d.ox, y: e.clientY - d.top + d.oy }, w, h))
    d.hist.push({ t: performance.now(), x })
    if (d.hist.length > 6) d.hist.shift()
  }
  const up = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.moved) return turn() // 按一下：自己翻
    const a = d.hist[0]
    const b = d.hist[d.hist.length - 1]
    // 像素 / 毫秒，負數 = 向書脊那邊揮；停住了一陣才放手就不算揮（不然拉起偷看兩秒再放手，會按兩秒前的速度翻過去）
    settle(b.t > a.t && performance.now() - b.t < 80 ? (b.x - a.x) / (b.t - a.t) : 0)
  }
  /** 放手：紙角過了紙的一半、或者翻起了一半以上、或者向書脊那邊一揮 → 翻過去；不然落回原位 */
  const settle = (v: number) => {
    const p = cur.current ?? rest()
    const { w, h } = size.current
    if (p.x < w * 0.55 || foldedShare(p, w, h) > 0.5 || v < -0.45) turn()
    else animate(p, rest(), 320, false)
  }
  /** 手指被系統搶走（拉出螢幕底、通知橫幅、系統手勢）：當放手處理 */
  const cancel = () => {
    if (!drag.current) return
    const moved = drag.current.moved
    drag.current = null
    if (moved) settle(0)
    else animate(cur.current ?? rest(), rest(), 320, false)
  }
  // 拉紙角時不要讓印章冊當成「掃去下一頁」
  const stop = (e: TouchEvent) => e.stopPropagation()

  // ---- 紀念冊那一頁在上面時：向右掃 = 翻回章那一頁（向左掃照舊交給印章冊去下一個景點）；翻緊的時候兩邊都不交出去 ----
  const swipeStart = (e: TouchEvent) => {
    if (movingRef.current) return e.stopPropagation()
    swipe.current = turnedRef.current && e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null
  }
  const swipeEnd = (e: TouchEvent) => {
    if (movingRef.current) return e.stopPropagation()
    const s = swipe.current
    swipe.current = null
    if (!s || !turnedRef.current || e.touches.length) return
    const dx = e.changedTouches[0].clientX - s.x
    const dy = e.changedTouches[0].clientY - s.y
    if (dx > 50 && dx > Math.abs(dy) * 1.5) {
      e.stopPropagation()
      turn()
    }
  }

  const aTop = !turned
  return (
    <div ref={stage} className={turned ? 'turn mirror' : 'turn'} onTouchStart={swipeStart} onTouchEnd={swipeEnd} onTouchCancel={() => (swipe.current = null)}>
      {/* 兩頁一直都在，只換誰在上面。下面那頁（和翻緊時兩頁）inert = 點不到、鍵盤和讀屏也去不到 */}
      <div ref={pageA} className={aTop ? 'turn-page turn-a is-top' : 'turn-page turn-a'} inert={!aTop || moving}>
        {front}
        <div ref={shadeA} className="turn-shade" />
      </div>
      <div ref={pageB} className={aTop ? 'turn-page turn-b' : 'turn-page turn-b is-top'} inert={aTop || moving}>
        {back(woke || turned)}
        <div ref={shadeB} className="turn-shade" />
      </div>
      <div ref={band} className="turn-band" aria-hidden="true" />
      <div className="turn-flap-wrap" aria-hidden="true">
        <div ref={flapEl} className="turn-flap">
          <div ref={flapIn} className="turn-flap-in">
            {aTop ? backside : null}
            <div ref={flapShade} className="turn-shade" />
          </div>
        </div>
      </div>
      {!moving && (
        <button
          type="button"
          className="turn-corner"
          aria-label={turned ? '翻回章那一頁' : '翻到下一頁看相片'}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={cancel}
          onLostPointerCapture={cancel}
          onTouchStart={stop}
          onTouchEnd={stop}
          onClick={(e) => e.detail === 0 && turn()}
        />
      )}
    </div>
  )
}
