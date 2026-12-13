// 量一個元素的寬度（隨螢幕變）：印章冊的紙、紀念冊那一頁都用它來整張縮放。
import { useLayoutEffect, useRef, useState } from 'react'

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const n = ref.current
    if (!n) return
    setW(n.clientWidth)
    // 跟第一次一樣用 clientWidth（整數）：contentRect 是小數，半像素寬的螢幕會多畫一次
    const ro = new ResizeObserver(() => setW(n.clientWidth))
    ro.observe(n)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}
