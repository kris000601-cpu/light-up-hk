// 日夜（3D 版的首頁）：跟香港真的日出日落走，也可以在「我的」定死白天 / 夜晚（Chris 2026-12-28）。
// 只在「打開 App 的那一刻」決定；用着的時候不會突然變。切到後台五分鐘以上再回來，也算重新打開。
import { useSyncExternalStore } from 'react'

export type Look = 'auto' | 'day' | 'night'
const KEY = 'lhk.look'
const RAD = Math.PI / 180
const HK = { lat: 22.32, lng: 114.17 }

/** 太陽在香港離地平線多高（度；落了是負數）。只用世界時間算，手機在哪個時區都一樣 */
export function sunHeight(ms: number): number {
  const d = ms / 864e5 + 2440587.5 - 2451545 // 由 2000 年起的日數
  const g = (357.529 + 0.98560028 * d) * RAD
  const l = (280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD
  const e = 23.439 * RAD
  const ra = Math.atan2(Math.cos(e) * Math.sin(l), Math.cos(l)), dec = Math.asin(Math.sin(e) * Math.sin(l))
  const hour = ((18.697374558 + 24.06570982441908 * d) % 24) * 15 * RAD + HK.lng * RAD - ra
  return Math.asin(Math.sin(HK.lat * RAD) * Math.sin(dec) + Math.cos(HK.lat * RAD) * Math.cos(dec) * Math.cos(hour)) / RAD
}

/** 天黑了：日落後約一刻鐘（太陽在地平線下 4 度），街燈亮的時候 */
export const isDark = (ms: number) => sunHeight(ms) < -4

const read = (): Look => {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'day' || v === 'night' ? v : 'auto'
  } catch {
    return 'auto'
  }
}
const decide = (look: Look) => (look === 'auto' ? isDark(Date.now()) : look === 'night')

/** 內部截圖：?look=night / day */
const forced = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('look')
const first: Look = forced === 'day' || forced === 'night' ? forced : read()
let state = { look: first, night: decide(first) }
const subs = new Set<() => void>()
const set = (s: typeof state) => {
  if (s.look === state.look && s.night === state.night) return
  state = s
  subs.forEach((f) => f())
}

export const currentNight = () => state.night

/** 「我的」頁揀：即刻換 */
export function setLook(look: Look) {
  try {
    if (look === 'auto') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, look)
  } catch {
    // 存不到：這次照樣換，下次打開回到跟時間
  }
  set({ look, night: decide(look) })
}

const AWAY = 5 * 60 * 1000
let left = 0
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') left = Date.now()
    else if (left && Date.now() - left > AWAY) set({ look: state.look, night: decide(state.look) })
  })

export const useLook = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
  )
