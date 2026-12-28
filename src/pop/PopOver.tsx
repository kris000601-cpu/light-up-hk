// 蓋了章的那一頁翻起來：疊在 App 上面的一整屏立體書。
// 蓋完章自動出現（auto：載入好才現身，載不到就當沒事發生），或者按印章冊那一頁打開。
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { holdUpdates } from '../lib/updates'
import { PopView } from './PopView'
import type { PageOnScreen } from './cover'
import type { PopSound } from './sound'

interface Props {
  spot: string
  page: PageOnScreen
  sound: PopSound
  auto?: boolean
  onClose: () => void
}

const stop = (e: { stopPropagation(): void }) => e.stopPropagation()

export function PopOver({ spot, page, sound, auto, onClose }: Props) {
  const [live, setLive] = useState(!auto) // 已經現身（接手指、佔「返回」）
  const [leaving, setLeaving] = useState(false)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => holdUpdates(), [])

  // 手機的「返回」：合上書，回到剛才那一頁
  useEffect(() => {
    if (!live) return
    if (!history.state?.popPage) history.pushState({ ...history.state, popPage: true }, '')
    const onPop = () => {
      setLeaving(true)
      setTimeout(() => close.current(), 240)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [live])
  // 連按兩下返回不要退過頭（history.back() 要等一下才生效）
  const going = useRef(false)
  const back = () => {
    if (going.current || !history.state?.popPage) return
    going.current = true
    history.back()
  }

  const onReady = useCallback(() => setLive(true), [])
  const onFail = useCallback(() => auto && close.current(), [auto])

  return createPortal(
    // React 的事件會穿過 portal 傳回印章冊（左右掃 = 翻頁），所以在這裏停住
    <div
      className={`pop-over${live ? ' is-live' : ''}${leaving ? ' is-leaving' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="立體書"
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onTouchCancel={stop}
      onClick={stop}
      onKeyDown={stop}
    >
      <PopView spot={spot} page={page} sound={sound} onReady={onReady} onFail={onFail} />
      <button type="button" className="sp-back pop-back" onClick={back} aria-label="返回">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
    </div>,
    document.body,
  )
}
