// 3D 版的首頁：真的香港沙盤（Chris 2026-12-28 選「白天沙盤」，日夜跟時間走）。正式版的首頁仍是 HerePage。
//
// 紅點 + 波紋 = 按它讀位置（流程跟 HerePage 同一個 useLocateSession）→ 鏡頭飛過去 → 最近的景點在真的位置上立起一個個章
// → 按紅章蓋章 → 蓋完回來，那一帶由石膏白長出顏色、樹和燈（白模：白天漫開硃砂紅，夜晚一路亮起霓虹招牌）。
// 章、紅點是疊在畫面上的普通按鈕，每一格跟着沙盤走（place），不經 React 重畫。
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { PLACE_NAMES, SPOT_BY_ID, SPOT_PLACE, label, type Spot } from '../lib/catalog'
import { useCountedStamps, useDistricts, useFreshPlaces, useLitPlaces, useProgressReady } from '../lib/progress'
import type { Fix } from '../lib/locate'
import { RADAR_N, radarSpots, sealSize, shortName, type RadarSpot } from '../lib/radar'
import { navToSpot } from '../lib/where'
import { openBook } from '../lib/nav'
import type { Stamp } from '../lib/stamps'
import { currentNight, useLook } from '../lib/daylight'
import { setCityStyle, useCityStyle, type CityStyle } from '../lib/cityStyle'
import { TRIAL_LIT, TRIAL_LIT_MODEL, TRIAL_NEW, TRIAL_SPOT } from '../lib/edition'
import { StampPage } from '../components/StampPage'
import { BrowserWarnSheet, mustInstallToStamp } from '../components/BrowserWarn'
import type { City } from '../city/engine'
import { openCity } from '../city/load'
import { FAR, H, W, toXZ } from '../city/scale'
import { MOCK, useLocateSession, type Basis } from './here/session'
import { AT_FONT, TextSeal, centerAt } from './here/seals'
import { clock, dist, errorText } from './here/text'
import './city.css'

/** 一打開看到的：由九龍隔着維港看港島，山在樓後面（由南面看會給港島的山擋住，Chris 2026-12-30） */
const START = { x: 34, z: 112, wide: 104, az: Math.PI - 0.05, tilt: 0 }
/** 白模的白天一打開：全港 18 塊紙，一眼看清去過哪一區（Chris 2027-01-02）（FAR）。紅點在地圖下面的海上，不擋着 */
const FAR_DOT: [number, number] = [-4, 656]
/** 由 18 塊紙飛到你身邊要多久 */
const DIVE = 3700
/** 還沒蓋過章：紅點在維港中間（波紋躺在水面上） */
const HARBOUR = { lat: 22.2943, lng: 114.1525 }
const reduced = () => MOCK || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

/** 拉遠的時候最多出幾個名字，其餘是一點（十個全部寫出來會疊成一堆，Chris 2026-12-30） */
const NAMES = 4
/** 名字離它那一點多高 */
const LEG = 20

interface Pin {
  it: RadarSpot
  font: number
  w: number
  h: number
}

export function CityHome({ active, onReveal, onFail }: { active: boolean; onReveal: () => void; onFail: () => void }) {
  const { night } = useLook()
  const style = useCityStyle(), model = style === 'model'
  const [sel, setSel] = useState<string | null>(null)
  const [stampAt, setStampAt] = useState<{ it: RadarSpot; fix: Fix } | null>(null)
  const stampOpen = useRef(false)
  useEffect(() => {
    stampOpen.current = stampAt !== null
  }, [stampAt])
  const [warnFor, setWarnFor] = useState<RadarSpot | null>(null)
  const [just, setJust] = useState<Stamp | null>(null)
  const onReset = useCallback((why: 'run' | 'expire') => {
    setSel(null)
    setJust(null)
    setWarnFor(null)
    if (why === 'run') setStampAt(null)
  }, [])
  const { state, slow, refining, basis, arrivedRef, run, stillFresh } = useLocateSession({ active, onReveal, onReset, stampOpen })
  const k = state.k
  const fix = state.k === 'done' ? state.fix : null

  const districts = useDistricts()
  const counted = useCountedStamps()
  const ready = useProgressReady()
  const litSet = useLitPlaces()
  const times = useMemo(() => {
    const m: Record<string, number> = {}
    for (const x of counted) m[x.spotId] = (m[x.spotId] ?? 0) + 1
    return m
  }, [counted])
  const districtLabel = (spot: Spot) => {
    const d = districts.find((x) => x.fullName === spot.district)
    return d ? label(d) : spot.district
  }

  // ---------- 附近的景點（跟 HerePage 同一套規則：排好就定住，變準只更新能不能蓋） ----------
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => (fix ? radarSpots(fix, RADAR_N, arrivedRef.current) : null), [fix])
  const live = useMemo(() => new Map([data?.center, ...(data?.around ?? [])].filter((x): x is RadarSpot => !!x).map((x) => [x.spot.id, x])), [data])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => (basis ? radarSpots(basis.fix, RADAR_N, arrivedRef.current) : null), [basis])
  // 網頁字體載入之後重量一次（章的闊度用真的字體量）
  const [fontsVer, setFontsVer] = useState(0)
  useEffect(() => {
    document.fonts?.ready.then(() => setFontsVer(1))
  }, [])
  const pins = useMemo<Pin[]>(
    () => (geo?.around ?? []).map((it, i) => ({ it, font: i < 3 ? 14 : i < 6 ? 13 : 12 })).map((p) => ({ ...p, ...sealSize(shortName(p.it.spot.name), p.font) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [geo, fontsVer],
  )
  const center = geo?.center ? (live.get(geo.center.spot.id) ?? geo.center) : null
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const at = useMemo(() => (geo?.center ? centerAt(geo.center.spot) : null), [geo, fontsVer])
  const selectedPin = pins.find((p) => p.it.spot.id === sel)
  const selected = selectedPin ? (live.get(selectedPin.it.spot.id) ?? selectedPin.it) : null

  // ---------- 沙盤 ----------
  const host = useRef<HTMLDivElement>(null)
  const city = useRef<City | null>(null)
  const [up, setUp] = useState(false)
  const [turn, setTurn] = useState(0) // 3D 被手機收走、要重造
  const last = counted.at(-1)
  const spotOf = (id: string) => SPOT_BY_ID[id] ?? null

  const spotXZ = useMemo(() => (basis ? toXZ(basis.fix.lat, basis.fix.lng) : null), [basis])

  // 哪些地方有顏色。held：人已經到了、還沒蓋章的那一塊，等蓋完章才長出來
  const [held, setHeld] = useState<string | null>(TRIAL_SPOT ? SPOT_PLACE[TRIAL_SPOT] : null)
  const shown = useMemo(() => {
    const s = new Set([...(model ? TRIAL_LIT_MODEL : TRIAL_LIT), ...litSet])
    if (held) s.delete(held)
    return s
  }, [litSet, held, model])
  const recent = useFreshPlaces()
  const fresh = useMemo(() => new Map([...TRIAL_NEW.map((p): [string, number] => [p, 1]), ...recent]), [recent])
  const shownRef = useRef(shown)
  shownRef.current = shown
  const lastAt = useRef<Spot | null>(null)
  lastAt.current = last ? spotOf(last.spotId) : null

  // 章讀好了才知道哪些地方亮；萬一一直讀不到，也不要空等
  const [waited, setWaited] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 2500)
    return () => clearTimeout(t)
  }, [])
  // 開始造了就造到底（中途切到別的分頁也不重來）
  const begun = useRef(false)
  if (active && (ready || waited)) begun.current = true
  const wanted = begun.current
  const born = useRef<CityStyle | null>(null) // 現在這個沙盤是哪個樣子
  useEffect(() => {
    const old = city.current
    if (!wanted || (old && born.current === style)) return
    // 在「我的」換了樣子：舊的收起，新的停在同一個位置，兩邊好比較
    const from = old && born.current, far = style === 'model' && !currentNight(), keep = old && { ...old.pose }, pose = keep && (far || keep.wide < 700) ? keep : far ? FAR : START
    old?.dispose()
    city.current = null
    setUp(false)
    let dead = false
    openCity(style, host.current!, { night: currentNight(), lit: shownRef.current, pose, still: reduced() || turn > 0 || !!old, alive: () => !dead, names: PLACE_NAMES })
      .then((c) => {
        if (dead) return c.dispose()
        // 上次蓋章的地方不在維港一帶：由沒有山擋着的那一邊看它
        const s = old || far ? null : lastAt.current, at = s && toXZ(s.lat, s.lng)
        if (at && !harbour(at)) {
          const az = c.openSide([at], 90, START.az)
          c.flyTo({ ...ahead(at, 90, az), az }, 0)
        }
        city.current = c
        born.current = style
        if (import.meta.env.DEV) (window as unknown as { __city: City }).__city = c
        c.onLost = () => {
          if (turn > 1) return onFail()
          city.current?.dispose()
          city.current = null
          setUp(false)
          setTurn((n) => n + 1)
        }
        setUp(true)
      })
      .catch((e: unknown) => {
        if (dead) return
        console.error(e)
        // 換過去打不開（例如剛好沒網絡）：換回剛才那個樣子
        if (from) setCityStyle(from)
        else onFail()
      })
    return () => {
      dead = true
    }
  }, [wanted, turn, style, onFail])
  useEffect(
    () => () => {
      city.current?.dispose()
      city.current = null
    },
    [],
  )

  // 蓋章頁打開、切到別的分頁：沙盤停下，不搶手機的力氣
  const covered = stampAt !== null
  useEffect(() => {
    const c = city.current
    if (!c || !up) return
    if (active && !covered) return c.start()
    const t = setTimeout(() => c.sleep(), covered ? 500 : 0)
    return () => clearTimeout(t)
  }, [active, covered, up])
  const wasNight = useRef(night), kRef = useRef(k)
  kRef.current = k
  useEffect(() => {
    const c = city.current, far = c?.far
    c?.setNight(night, reduced())
    // 18 塊紙只有白天有：入夜就回到維港
    if (far && night) c?.flyTo(START, 0)
    // 天亮了再打開、手上沒有結果：由 18 塊紙開始
    if (c && wasNight.current && !night && model && kRef.current === 'idle') c.flyTo(FAR, 0)
    wasNight.current = night
  }, [night, up, model])
  useEffect(() => {
    if (!covered) city.current?.setFresh(fresh)
  }, [fresh, up, covered])
  // 蓋章頁開着時先不變：回來才在他眼前長出來
  const painted = useRef<Set<string>>(new Set())
  const landAt = useRef(0) // 正在飛下去：幾時到
  const [landed, setLanded] = useState(0)
  useEffect(() => {
    if (covered) return
    const left = landAt.current - performance.now()
    if (left > 0) {
      const t = setTimeout(() => setLanded((n) => n + 1), left)
      return () => clearTimeout(t)
    }
    const c = city.current, fresh = [...shown].filter((p) => !painted.current.has(p))
    // 只是走到這裏就亮了的地方：由腳下漫開
    if (c && up && spotXZ && fresh.length === 1 && painted.current.size) c.bloom(fresh[0], spotXZ[0], spotXZ[1])
    c?.setLit(shown)
    if (up) painted.current = shown
  }, [shown, up, covered, spotXZ, landed])

  // 讀到位置：飛過去，轉到沒有山擋着的那一邊。看得見最近的三四個景點那麼遠
  const goThere = useCallback((me: [number, number], around: RadarSpot[]) => {
    const c = city.current
    if (!c) return
    const ms = reduced() ? 0 : c.far ? DIVE : 1700
    // 人在外地：沙盤不動，紅點貼着邊
    if (Math.abs(me[0]) > W / 2 || Math.abs(me[1]) > H / 2) return c.far ? undefined : c.flyTo(START, ms)
    if (c.far) landAt.current = performance.now() + ms
    const near = around.map((x) => toXZ(x.spot.lat, x.spot.lng)), az = c.openSide([me, ...near.slice(0, NAMES)], frame(me, near, START.az).wide, START.az)
    c.flyTo({ ...frame(me, near, az), az }, ms)
  }, [])
  const flown = useRef<Basis | null>(null)
  useEffect(() => {
    if (!spotXZ || !up || !geo || flown.current === basis) return
    // 變準之後正中換了（你已經到了）：不再飛一次
    const was = flown.current, again = was && Math.hypot(...diff(toXZ(was.fix.lat, was.fix.lng), spotXZ)) < 6
    flown.current = basis
    if (!again) goThere(spotXZ, geo.around)
  }, [spotXZ, up, geo, basis, goThere])
  useEffect(() => {
    if (k === 'idle') flown.current = null
  }, [k])

  // 到了一個可以蓋章的景點：那一塊先留着，等蓋章
  const centerPlace = center ? SPOT_PLACE[center.spot.id] : null
  const before = useRef(litSet)
  if (k === 'idle' || k === 'locating') before.current = litSet
  useEffect(() => {
    if (centerPlace && !before.current.has(centerPlace) && !painted.current.has(centerPlace)) setHeld(centerPlace)
  }, [centerPlace])
  // 走開了、位置過期了：那一塊照樣亮（人到過就算）；試用版的那一塊要等蓋章
  useEffect(() => {
    if (k === 'idle' && !TRIAL_SPOT) setHeld(null)
  }, [k])

  // ---------- 蓋章 ----------
  const stamp = (it: RadarSpot) => {
    if (!fix || !stillFresh(fix)) return
    if (mustInstallToStamp() && !fix.fake) return setWarnFor(it)
    setSel(null)
    setStampAt({ it, fix })
  }
  const saved = useRef<Stamp | null>(null)
  const onSaved = useCallback((s: Stamp) => {
    saved.current = s
    setJust(s)
  }, [])
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const [growing, setGrowing] = useState(false) // 顏色正在長出來：章和卡片讓開，看清楚
  const closeStamp = useCallback(() => {
    setStampAt(null)
    const s = saved.current, c = city.current
    saved.current = null
    if (!s) return
    const spot = SPOT_BY_ID[s.spotId], place = SPOT_PLACE[s.spotId]
    if (!c || !spot || !place) return setHeld(null)
    const later = (f: () => void, ms: number) => timers.current.push(window.setTimeout(f, reduced() ? 0 : ms))
    setHeld(place)
    setGrowing(true)
    const p = toXZ(spot.lat, spot.lng)
    // 先看着那一帶還是白的，再由蓋章的地方往外長出顏色
    c.hold(place)
    // 轉到看得最清楚的那一面
    const at = c.frameOf(place, p[0], p[1]), tilt = -0.14, az = c.bestSide(place, p[0], p[1], at.wide, tilt)
    c.flyTo({ ...at, az, tilt }, reduced() ? 0 : 1500)
    later(() => {
      city.current?.bloom(place, p[0], p[1])
      painted.current = new Set(painted.current).add(place)
      setHeld(null)
    }, 1250)
    later(() => setGrowing(false), 4000)
  }, [])

  // ---------- 每一格：紅點、章跟着沙盤走 ----------
  const dot = useRef<HTMLDivElement>(null)
  const rip = useRef<HTMLSpanElement>(null)
  const legs = useRef(new Map<string, HTMLElement>())
  /** 每個景點：named = 名字正在顯示；x、y = 那一點在畫面哪裏（null = 看不見） */
  const nodes = useRef(new Map<string, { el: HTMLElement; named: boolean; x: number | null; y: number }>())
  const [away, setAway] = useState(false) // 你在的地方拖出了畫面
  const awayRef = useRef(false)
  const slide = useRef(-0.25)
  const pinsOnRef = useRef(false)
  const home = lastAt.current ?? HARBOUR
  const around = toXZ(home.lat, home.lng)
  const from = useRef<{ x: number; y: number } | null>(null) // 圓點由畫面哪裏滑過去
  const drawn = useRef({ x: 0, y: 0, at: '', far: false })
  const scene = useRef({ spotXZ, around, pins, at, k, growing, sel, live })
  scene.current = { spotXZ, around, pins, at, k, growing, sel, live }
  const place = useCallback(() => {
    const c = city.current, h = host.current
    if (!h || !h.clientWidth || !dot.current) return
    const { spotXZ, around, pins, at, k, growing, sel, live } = scene.current, W = h.clientWidth, H = h.clientHeight
    const top = 14, bottom = H - 124
    if (!c) {
      // 沙盤還未到：紅點在正中，一樣按得到
      dot.current.style.transform = `translate3d(${W / 2}px,${Math.round(H * 0.47)}px,0)`
      return
    }
    // 看着 18 塊紙：章和卡片收起，只留圓點
    const far = c.far, hush = far || c.diving
    h.toggleAttribute('data-far', hush)
    const anchor = spotXZ ?? (far ? FAR_DOT : around), was = drawn.current
    if (was.at && was.at !== anchor.join() && (far || was.far) && !reduced()) (from.current = { x: was.x, y: was.y }), (slide.current = 0)
    const g = c.project(anchor[0], c.groundAt(anchor[0], anchor[1]), anchor[1])
    let x = g.x, y = g.y
    if (!g.ok) (x = W - x), (y = H + 200)
    // 拖到看不見的地方：只留圓點貼着邊，按它飛回去；「你已到達」跟着它的地方走，不留在畫面上（不然像在說眼前這一帶）
    const card = at && k === 'done' ? { w: at.w + 20, h: at.h + 18 } : null
    let cx = Math.min(W - 26, Math.max(26, x)), cy = Math.min(bottom - 26, Math.max(top + 26, y))
    const off = Math.hypot(cx - x, cy - y) > (awayRef.current ? 1 : 8)
    if (off !== awayRef.current) setAway((awayRef.current = off))
    // 沙盤剛出來：紅點由正中慢慢滑到它真的位置
    const s = slide.current
    if (s < 1) {
      // 手指正按着它就等一等，不要由指尖下面溜走
      if (!dot.current.matches(':active')) slide.current = Math.min(1, s + 0.022)
      const e = 1 - (1 - Math.max(0, s)) ** 3
      const o = from.current ?? { x: W / 2, y: H * 0.47 }
      cx = o.x + (cx - o.x) * e
      cy = o.y + (cy - o.y) * e
    }
    drawn.current = { x: cx, y: cy, at: anchor.join(), far }
    dot.current.style.transform = `translate3d(${cx}px,${cy}px,0)`
    if (rip.current) rip.current.style.transform = `scaleY(${c.squash.toFixed(3)})`
    const taken: number[][] = [[cx, cy, 26, 26]]
    if (card && !off) {
      // 近邊的時候卡片往裏讓，近頂就放在點的下面：整張看得見
      const dx = Math.min(W - card.w / 2 - 8, Math.max(card.w / 2 + 8, cx)) - cx, low = cy - 34 - card.h < top
      dot.current.style.setProperty('--cx', `${Math.round(dx)}px`)
      dot.current.toggleAttribute('data-low', low)
      taken.push([cx + dx, cy + (low ? 1 : -1) * (34 + card.h / 2), card.w, card.h + 8])
    }
    // 名字只貼着自己的位置：近的先，放不下的縮成一點，放大了再出來。可以蓋的和按了的一定有名字
    let room = c.pose.wide > 40 ? NAMES : c.pose.wide > 24 ? NAMES + 2 : pins.length
    // 夜晚：紅點、卡片、一定要有名字的，招牌讓開它們；其餘的名字讓開地名大招牌
    let first: number[][] | null = null
    const must = (p: Pin) => (p.it.spot.id === sel ? 0 : (live.get(p.it.spot.id) ?? p.it).can ? 1 : 2)
    for (const p of [...pins].sort((a, b) => must(a) - must(b))) {
      const n = nodes.current.get(p.it.spot.id), leg = legs.current.get(p.it.spot.id)
      if (!n || !leg) continue
      const [ax, az] = toXZ(p.it.spot.lat, p.it.spot.lng), q = c.project(ax, c.groundAt(ax, az), az), rank = must(p)
      const seen = q.ok && q.x > 4 && q.x < W - 4 && q.y > top && q.y < bottom + 20
      if (rank === 2 && !first) (first = [...taken]), taken.push(...c.boxes)
      const px = Math.min(W - p.w / 2 - 6, Math.max(p.w / 2 + 6, q.x)), gap = n.named ? 4 : 11
      const hit = (y: number) => taken.findIndex((t) => Math.abs(px - t[0]) < (p.w + t[2]) / 2 + gap && Math.abs(y - t[1]) < (p.h + t[3]) / 2 + gap)
      const free = (y: number) => y - p.h / 2 > top && hit(y) < 0
      let up = LEG
      let named = seen && (rank < 2 || room > 0) && Math.abs(px - q.x) < p.w / 2 && free(q.y - LEG - p.h / 2)
      // 給你的圓點擋着：升高一點點；按了的那個、可以蓋的一定要看得見
      for (let h = LEG + 14; seen && !named && (rank < 2 ? h < 240 : room > 0 && h < LEG + 30 && hit(q.y - LEG - p.h / 2) === 0); h += 14) if (free(q.y - h - p.h / 2)) (up = h), (named = true)
      if (named) {
        if (rank === 2) room--
        taken.push([px, q.y - up - p.h / 2, p.w, p.h])
        n.el.style.setProperty('--dx', `${Math.round(px - q.x)}px`)
        for (const el of [n.el, leg]) el.style.setProperty('--h', el === leg ? `${up}` : `${up}px`)
      }
      n.named = named
      n.x = seen ? q.x : null
      n.y = q.y
      n.el.toggleAttribute('data-hid', !named)
      leg.toggleAttribute('data-named', named)
      n.el.style.transform = leg.style.transform = `translate3d(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px,0)`
    }
    // 給名字或者卡片蓋着一半的點不畫
    for (const [id, leg] of legs.current) {
      const n = nodes.current.get(id)
      if (n) leg.toggleAttribute('data-hid', n.x === null || (!n.named && taken.some((t) => Math.abs(n.x! - t[0]) < t[2] / 2 + 3 && Math.abs(n.y - t[1]) < t[3] / 2 + 3)))
    }
    // 最下面的導航和那一行字後面不掛招牌；顏色正在長出來的時候卡片收起了，只讓開紅點
    const low = k === 'done' && !growing ? H - bottom : 78, foot = [W / 2, H - low / 2, W, low]
    c.avoid = k === 'done' && !growing ? [...(first ?? taken), foot] : off ? [foot] : [[cx, cy, 64, 44], foot]
  }, [])
  useEffect(() => {
    const c = city.current
    if (!c || !up) return
    c.onFrame = place
    // 只有一點的景點：按它（或者旁邊一點）名字就出來
    c.onTap = (x, y) => {
      let hit: string | null = null, best = 26
      for (const [id, n] of nodes.current) {
        const d = n.x === null || n.named || legs.current.get(id)?.hasAttribute('data-hid') ? 1e9 : Math.hypot(n.x - x, n.y - y)
        if (d < best) (best = d), (hit = id)
      }
      setSel(pinsOnRef.current ? hit : null)
    }
    if (reduced() || turn) slide.current = 1
    place()
  }, [up, place, turn])
  useEffect(() => place(), [pins, at, k, sel, live, place])

  // 章一個個立起來：等鏡頭差不多到了，近的先
  const [pinsOn, setPinsOn] = useState(false)
  pinsOnRef.current = pinsOn
  const [oneByOne, setOneByOne] = useState(true)
  const got = basis !== null
  useEffect(() => {
    if (!got || !up) {
      setPinsOn(false)
      setOneByOne(true)
      return
    }
    const wait = reduced() ? 0 : Math.max(1150, landAt.current - performance.now() - 50), a = setTimeout(() => setPinsOn(true), wait), b = setTimeout(() => setOneByOne(false), wait + 1450)
    return () => (clearTimeout(a), clearTimeout(b))
  }, [got, up])

  const note =
    k === 'error' ? (
      <p role="alert">
        {errorText(state.k === 'error' ? state.err : 'unavailable')} <b>按{model ? '圓' : '紅'}點再試一次</b>
      </p>
    ) : k === 'idle' && state.k === 'idle' && state.expired ? (
      <p>剛才的位置已經過了 5 分鐘，按{model ? '圓' : '紅'}點再讀一次</p>
    ) : k === 'locating' && slow ? (
      <p role="status">訊號比較弱，再等幾秒……在室內或高樓之間會慢一點</p>
    ) : fix ? (
      <p>
        {fix.fake ? '假位置（試用）' : `${clock(fix.at)} 的位置`} · 誤差約 {fix.acc} 米
        {refining ? ' · 還在對準…' : data && !data.accurate && ' · 太大，暫時不能蓋章'} ·{' '}
        <button type="button" className="link" onClick={run}>
          重新定位
        </button>
      </p>
    ) : null

  return (
    <div className={`city st-${k}${model ? ' model' : ''}${night ? ' night' : ''}${up ? ' up' : ''}${growing ? ' growing' : ''}${oneByOne ? ' one' : ''}`}>
      <div className="city-view" ref={host}>
        {/* 細腳全部在章的下面一層，不會劃過別的章 */}
        {pins.map((p, i) => (
          <i
            key={'leg' + p.it.spot.id}
            className={`cleg${pinsOn ? ' on' : ''}`}
            style={{ '--i': i } as CSSProperties}
            aria-hidden="true"
            ref={(el) => {
              if (el) legs.current.set(p.it.spot.id, el)
            }}
          >
            <i />
          </i>
        ))}
        {pins.map((p, i) => {
          const it = live.get(p.it.spot.id) ?? p.it
          return (
            <div
              key={p.it.spot.id}
              className={`cpin${pinsOn ? ' on' : ''}${sel === p.it.spot.id ? ' sel' : ''}`}
              style={{ '--i': i, zIndex: sel === p.it.spot.id ? 25 : 20 - i } as CSSProperties}
              ref={(el) => {
                const old = nodes.current.get(p.it.spot.id)
                if (el && old?.el !== el) nodes.current.set(p.it.spot.id, { el, named: false, x: null, y: 0 })
              }}
            >
              <button
                type="button"
                className={`rs rs-${it.can ? 'can' : 'todo'}`}
                style={{ width: p.w, height: p.h, marginLeft: -Math.round(p.w / 2) }}
                onClick={() => setSel(sel === p.it.spot.id ? null : p.it.spot.id)}
                aria-label={`${p.it.spot.name}，${it.can ? '在範圍裏，可以蓋章' : `距離 ${dist(it.d)}`}`}
              >
                <TextSeal name={shortName(p.it.spot.name)} font={p.font} tone={it.can ? 'can' : 'todo'} w={p.w} h={p.h} />
              </button>
            </div>
          )
        })}

        <div className={`cdot${away ? ' edge' : ''}`} ref={dot}>
          <span className="crip" ref={rip} aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          {center && at && fix && k === 'done' ? (
            <button
              type="button"
              className={`cat${pinsOn ? ' on' : ''}`}
              style={{ left: -Math.round(at.w / 2) - 10, width: Math.round(at.w) + 20, height: Math.round(at.h) + 18 }}
              onClick={() => stamp(center)}
              aria-label={`你已到達${center.spot.name}，按一下蓋章`}
            >
              <span className="at-top">你已到達</span>
              <TextSeal name={shortName(center.spot.name)} font={AT_FONT} tone="can" w={at.seal.w} h={at.seal.h} />
              <span className="at-hint">
                {just?.spotId === center.spot.id && counted.some((x) => x.uid === just.uid) ? (just.test ? '測試章已蓋好 · 可以再蓋' : `No. ${just.no} 已蓋好 · 可以再蓋`) : times[center.spot.id] ? `第 ${times[center.spot.id] + 1} 次來 · 按一下蓋章` : '第一次來 · 按一下蓋章'}
              </span>
              <i className="cstem" aria-hidden="true" />
            </button>
          ) : null}
          <button type="button" className="cme" onClick={k === 'locating' ? undefined : () => (k === 'done' && spotXZ && geo && (away || city.current?.far) ? goThere(spotXZ, geo.around) : run())} aria-label={k !== 'done' ? '讀取位置，看看附近可以蓋甚麼章' : away ? '回到你在的地方' : '你在這裏 · 按一下重新讀取位置'}>
            <span />
          </button>
        </div>
      </div>

      {selected && fix ? (
        <div className="rs-card city-foot" role="dialog" aria-label={selected.spot.name} key={selected.spot.id}>
          <div className="rs-card-text">
            <b>{selected.spot.name}</b>
            <span>
              {selected.spot.area === districtLabel(selected.spot) ? districtLabel(selected.spot) : `${selected.spot.area} · ${districtLabel(selected.spot)}`}
              {' · '}
              {selected.can ? '在範圍裏' : `距離 ${dist(selected.d)}`}
            </span>
            <span>
              {times[selected.spot.id] ? (
                <button type="button" className="link" onClick={() => openBook(selected.spot.id)}>
                  蓋過 {times[selected.spot.id]} 次 · 看印章冊
                </button>
              ) : (
                '還沒有來過'
              )}
            </span>
          </div>
          {selected.can ? (
            <button type="button" className="btn-seal" onClick={() => stamp(selected)}>
              蓋章
            </button>
          ) : (
            <a className="go-btn" href={navToSpot(selected.spot, fix)} target="_blank" rel="noopener">
              帶我去 ›
            </a>
          )}
        </div>
      ) : (
        note && <div className="city-foot city-note">{note}</div>
      )}

      {stampAt && <StampPage spot={stampAt.it.spot} fix={fix ?? stampAt.fix} distance={stampAt.it.d} onClose={closeStamp} onSaved={onSaved} />}
      <BrowserWarnSheet open={warnFor !== null} onClose={() => setWarnFor(null)} />
    </div>
  )
}

const diff = (a: number[], b: number[]): [number, number] => [a[0] - b[0], a[1] - b[1]]
/** 看着一點，但讓它落在畫面正中偏上（下面有卡片和導航） */
const ahead = (p: [number, number], wide: number, az: number) => ({ x: p[0] + Math.sin(az) * wide * 0.13, z: p[1] + Math.cos(az) * wide * 0.13, wide })
const harbour = (p: [number, number]) => Math.hypot(p[0] - START.x, p[1] - START.z) < 62
/** 你和最近的幾個景點一齊入鏡：你不一定在正中，但一定離邊夠遠（卡片放得下） */
function frame(me: [number, number], near: [number, number][], az: number) {
  const c = Math.cos(az), s = Math.sin(az)
  // 換成畫面的左右（u）、遠近（v）
  const uv = near.map((p) => diff(p, me)).map(([x, z]) => [x * c - z * s, x * s + z * c]).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])).slice(0, NAMES)
  const u = [0, ...uv.map((q) => q[0])], v = [0, ...uv.map((q) => q[1])]
  const u0 = Math.min(...u), u1 = Math.max(...u), v0 = Math.min(...v), v1 = Math.max(...v)
  const wide = Math.min(110, Math.max(34, (u1 - u0) * 1.6, (v1 - v0) * 0.85))
  const cu = Math.min(wide * 0.23, Math.max(-wide * 0.23, (u0 + u1) / 2)), cv = Math.min(wide * 0.3, Math.max(-wide * 0.2, (v0 + v1) / 4 + wide * 0.08))
  return { x: me[0] + cu * c + cv * s, z: me[1] - cu * s + cv * c, wide, tilt: 0 }
}
