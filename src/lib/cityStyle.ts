// 3D 版首頁的樣子：白模（2026-12-29 起默認）/ 實景（之前那一份，留着給 Chris 比較，隨時按「我的」換回去）。
// 兩份用同一份章、同一個鏡頭位置；換的時候只換畫面，讀到的位置和結果都不丟。
import { useSyncExternalStore } from 'react'

export type CityStyle = 'model' | 'real'
const KEY = 'lhk.city'

/** 內部截圖：?home=real / model（不存） */
const forced = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('home')
const read = (): CityStyle => {
  if (forced === 'real' || forced === 'model') return forced
  try {
    return localStorage.getItem(KEY) === 'real' ? 'real' : 'model'
  } catch {
    return 'model'
  }
}
let style = read()
const subs = new Set<() => void>()

/** 「我的」頁揀：即刻換 */
export function setCityStyle(s: CityStyle) {
  try {
    if (s === 'model') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, s)
  } catch {
    // 存不到：這次照樣換，下次打開是白模
  }
  if (s === style) return
  style = s
  subs.forEach((f) => f())
}

export const useCityStyle = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => style,
  )

/** 沙盤未載入時的底色 = 沙盤最遠處的顏色（vite.config.ts 的 SKY 也有一份） */
export const skyOf = (s: CityStyle, night: boolean) => (s === 'model' ? (night ? '#010102' : '#E3DBD0') : night ? '#042A4F' : '#C7DDE4')
