// 首頁雷達的浮現動畫（像雷達找到東西）：一圈波紋從正中慢慢掃出去，掃到哪個章，那個章就在原地從紙底下慢慢透出來
// （由淡到濃、由模糊到清楚，位置一點都不動），不飛、不彈、不往上移。近的先出現。
// 只管動畫；章放在哪裏由 lib/radar.ts 決定。
import { useLayoutEffect, type RefObject } from 'react'
import { MOCK } from './session'

const reduceMotion = () => MOCK || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false)

/**
 * 動畫做在每個章的 .ink 那層（比章大一圈，見 TextSeal）和正中的兩行字，不做在按鈕上、也不做在有框的那層：
 * iPhone 做模糊時會在圖層的邊上裁掉一條，邊上剛好是框的話，虛線左邊就缺一截、動畫完了才突然跳出來（Chris 2026-11-20）。
 * round：每讀一次位置 +1，只在新讀到位置時播（排版因為紙面大小改變而重算時不播）。R：雷達半徑。
 */
export function useEmerge(radarRef: RefObject<HTMLDivElement | null>, R: number | null, round: number) {
  useLayoutEffect(() => {
    const root = radarRef.current
    if (!root || R === null || round === 0 || reduceMotion()) return
    const SWEEP = 2000
    root.querySelector('.sweep')?.animate(
      [
        { transform: 'scale(0.02)', opacity: 0.5 },
        { transform: 'scale(1)', opacity: 0 },
      ],
      { duration: SWEEP, easing: 'linear' },
    )
    // 等待（delay）直接寫進動畫的前一段（一直透明），不靠 delay + fill: 'backwards'：
    // iPhone 上那樣做等待期間不一定是透明的，CSS 的淡入（.rs .ink）會先把章顯示出來，
    // 等到動畫開始又從透明重來 → 章「虛一下、消失、再浮現」（Chris 2026-11-22）
    const EASE = 'cubic-bezier(.3,.5,.3,1)'
    const emerge = (el: Element, delay: number) => {
      ;(el as HTMLElement).style.animation = 'none' // 關掉 CSS 的淡入，只用這一個
      const total = delay + 1400
      const d = delay / total
      return el.animate(
        [
          { opacity: 0, filter: 'blur(5px)', offset: 0 },
          { opacity: 0, filter: 'blur(5px)', offset: d, easing: EASE },
          { opacity: 0.4, filter: 'blur(2.5px)', offset: d + (1 - d) * 0.35, easing: EASE },
          { opacity: 1, filter: 'blur(0px)', offset: 1 },
        ],
        { duration: total },
      )
    }
    root.querySelectorAll<HTMLElement>('.rs').forEach((el) => {
      // 波紋走到這個章的半徑時開始透出來（波紋是勻速的，所以時間跟半徑成正比）
      const r = Number(el.dataset.r)
      const ink = el.querySelector('.ink')
      if (ink) emerge(ink, Math.max(0, (r / (R + 20)) * SWEEP - 150))
    })
    root.querySelectorAll('.at-top, .at .ink, .at-hint').forEach((el) => emerge(el, 0))
    root.querySelectorAll<HTMLElement>('.north').forEach((el) =>
      el.animate([{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }], { duration: 1600 }),
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 只在新讀到位置時播
  }, [round])
}
