// 整屏立體書的外殼：左上返回鍵、手機的「返回」手勢、不讓下面的印章冊跟着翻頁。蓋章頁（PopOver）和印章冊（PopPage）共用
import { useEffect, useRef, type ReactNode, type Ref } from 'react'
import { createPortal } from 'react-dom'
import { holdUpdates } from '../lib/updates'

interface Props {
  ref?: Ref<HTMLDivElement>
  className: string
  /** 已經現身（接手指、佔「返回」） */
  live: boolean
  /** 用戶要返回：按了返回鍵，或者手機的返回手勢 */
  onLeave: () => void
  children: ReactNode
}

const stop = (e: { stopPropagation(): void }) => e.stopPropagation()

export function PopShell({ ref, className, live, onLeave, children }: Props) {
  const leave = useRef(onLeave)
  leave.current = onLeave
  useEffect(() => (live ? holdUpdates() : undefined), [live])

  // 手機的「返回」：合上書
  useEffect(() => {
    if (!live) return
    if (!history.state?.popPage) history.pushState({ ...history.state, popPage: true }, '')
    const onPop = () => leave.current()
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

  return createPortal(
    // React 的事件會穿過 portal 傳回印章冊（左右掃 = 翻頁），所以在這裏停住
    <div
      ref={ref}
      className={`pop-over ${className}${live ? ' is-live' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="立體書"
      aria-hidden={!live}
      onTouchStart={stop}
      onTouchMove={stop}
      onTouchEnd={stop}
      onTouchCancel={stop}
      onClick={stop}
      onKeyDown={stop}
    >
      {children}
      <button type="button" className="sp-back pop-back" onClick={back} aria-label="返回">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 5l-7 7 7 7" />
        </svg>
      </button>
    </div>,
    document.body,
  )
}
