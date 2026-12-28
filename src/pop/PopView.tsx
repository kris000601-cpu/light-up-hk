import { useEffect, useRef, useState } from 'react'
import type { PopBook } from './engine'
import { pageCover, type PageOnScreen } from './cover'
import { loadEngine } from './load'
import type { PopSound } from './sound'
import './pop.css'

const BASE = import.meta.env.BASE_URL

/**
 * 一本立體書：合着 → 按一下翻開 → 停在 3D 模型，可以用手指轉。
 * 載入中是紙上一圈圈波紋；手機開不到 3D（或者沒網絡）就顯示那張蠟筆畫，按一下再試。
 */
interface Props {
  spot: string
  date?: string
  /** 由畫面上那張紙翻起來（不用再按一下）；不要中途換 */
  page?: PageOnScreen
  sound?: PopSound
  onReady?: () => void
  onFail?: () => void
}
export function PopView({ spot, date, page, sound, onReady, onFail }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [turn, setTurn] = useState(0)
  // 3D 畫面被系統收走（在後台太久）而要重造：直接回到打開好的樣子；重造也不行才顯示蠟筆畫
  const resume = useRef(false)

  useEffect(() => {
    let dead = false
    let book: PopBook | null = null
    const again = resume.current
    resume.current = false
    setState('loading')
    const fail = () => {
      if (dead) return
      book?.dispose()
      book = null
      setState('failed')
      onFail?.()
    }
    Promise.all([loadEngine(), page && pageCover(page)])
      .then(([m, cover]) =>
        m.createPop(host.current!, {
          page: page && cover && { cover, rect: page.rect },
          sound,
          spot,
          base: BASE,
          date,
          reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
          opened: again,
          onLost: (opened) => {
            if (again || dead) return fail()
            resume.current = opened
            setTurn((n) => n + 1)
          },
          alive: () => !dead,
        }),
      )
      .then((b) => {
        if (dead) return b.dispose()
        book = b
        if (import.meta.env.DEV || new URLSearchParams(window.location.search).has('popdebug')) (window as unknown as { __pop: PopBook }).__pop = b
        setState('ready')
        onReady?.()
        if (page && !again) window.setTimeout(() => !dead && b.open(), 320) // 淡入完才翻
      })
      .catch(fail)
    return () => {
      dead = true
      book?.dispose()
    }
  }, [spot, date, turn, page, sound, onReady, onFail])

  return (
    <div className={`pop pop-${state}`} ref={host}>
      {state === 'loading' && (
        <div className="pop-wait" role="status" aria-label="載入中">
          <i />
          <i />
          <i />
          <b />
        </div>
      )}
      {state === 'failed' && (
        <button className="pop-still" aria-label="再試一次" onClick={() => setTurn((n) => n + 1)}>
          {/* 連畫也載入不到（沒網絡）：剩下正中一點，跟首頁一樣，按了再試 */}
          <b />
          <img src={`${BASE}share-art/${spot}-crayon.webp`} alt="" draggable={false} onError={(e) => (e.currentTarget.hidden = true)} />
        </button>
      )}
    </div>
  )
}
