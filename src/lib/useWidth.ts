// 量一個元素的寬度（隨螢幕變）：印章冊的紙、紀念冊那一頁都用它來整張縮放。
import { useLayoutEffect, useRef, useState } from 'react'

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const n = ref.current
    if (!n) return
    setW(n.clientWidth)
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(n)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}
