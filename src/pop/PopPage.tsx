// 印章冊裏的立體書（只有 3D 版）：一張打開好的書的圖 + 書角的郵戳（這次的日子和編號）。按一下就由原位長成整個畫面
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FaceData } from '../lib/face'
import { PAPER_H, PAPER_W } from '../lib/book'
import { useWidth } from '../lib/useWidth'
import { markCanvas } from './cover'
import { preloadBook } from './load'
import { PopOver } from './PopOver'
import { MARK_H, MARK_W } from './size'
import { PopSound } from './sound'
import { POP } from './spots'

type P = [number, number]
/** 把 w × h 的長方形貼到四個角（左上、右上、右下、左下）上的透視變形 */
function quad(w: number, h: number, [a, b, c, d]: P[]) {
  const dx1 = b[0] - c[0], dx2 = d[0] - c[0], sx = a[0] - b[0] + c[0] - d[0]
  const dy1 = b[1] - c[1], dy2 = d[1] - c[1], sy = a[1] - b[1] + c[1] - d[1]
  const k = dx1 * dy2 - dx2 * dy1
  const g = (sx * dy2 - dx2 * sy) / k
  const i = (dx1 * sy - sx * dy1) / k
  const m = [
    (b[0] - a[0] + g * b[0]) / w, (b[1] - a[1] + g * b[1]) / w, 0, g / w,
    (d[0] - a[0] + i * d[0]) / h, (d[1] - a[1] + i * d[1]) / h, 0, i / h,
    0, 0, 1, 0,
    a[0], a[1], 0, 1,
  ]
  return `matrix3d(${m.map((v) => +v.toFixed(7)).join(',')})`
}

const LIFT = 1.04 // 按下去先浮起一點，等書造好

export function PopPage({ spot, face }: { spot: string; face: FaceData }) {
  const [box, width] = useWidth<HTMLDivElement>()
  const { still, v, name } = POP[spot]
  const img = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [sound] = useState(() => new PopSound())
  useEffect(() => () => sound.close(), [sound])
  useEffect(() => preloadBook(spot), [spot])

  const h = Math.min((width * PAPER_H) / PAPER_W - 8, width / still.ratio)
  const w = h * still.ratio
  const matrix = useMemo(() => quad(MARK_W / 4, MARK_H / 4, still.mark.map(([x, y]) => [x * w, y * h] as P)), [still, w, h])

  const canvas = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let dead = false
    markCanvas(face).then((c) => !dead && canvas.current?.replaceChildren(c))
    return () => {
      dead = true
    }
  }, [face])

  const rise = () => {
    if (open) return
    sound.unlock()
    const r = img.current!.getBoundingClientRect()
    const [bx, by, bw, bh] = still.box
    // 書在畫面上的位置（連浮起的那一點）
    const at = (x: number, y: number) => ({ x: r.x + r.width * (0.5 + (x - 0.5) * LIFT), y: r.y + r.height * (0.5 + (y - 0.5) * LIFT) })
    setOpen({ ...at(bx, by), w: bw * r.width * LIFT, h: bh * r.height * LIFT })
  }

  return (
    <div ref={box} className="pop-sheet-box">
      <button ref={img} type="button" className={open ? 'pop-sheet is-up' : 'pop-sheet'} style={{ width: w, height: h }} aria-label={`打開${name}立體書`} onClick={rise}>
        <img src={`${import.meta.env.BASE_URL}pop/${spot}/still.webp?v=${v}`} alt="" draggable={false} />
        <span ref={canvas} className="pop-sheet-mark" style={{ width: MARK_W / 4, height: MARK_H / 4, transform: matrix }} />
      </button>
      {open && <PopOver spot={spot} sound={sound} mark={face} still={open} onClose={() => setOpen(null)} />}
    </div>
  )
}
