// 首頁雷達上的長條章（只有字），和正中那個大章的大小。
import type { Spot } from '../../lib/catalog'
import { SEAL_TRACK, sealSize, shortName, type Placed, type RadarSpot } from '../../lib/radar'
import { dist } from './text'

export type Tone = 'todo' | 'can'

/** 正中那個東西佔多大（推開別的章用）：可以蓋的大章連上下兩行字；或者只是你的位置點 */
export const AT_FONT = 21
const AT_LINE = 16
const AT_GAP = 6
export const CENTER_ME = { w: 40, h: 40 }
export const centerAt = (spot: Spot) => {
  const s = sealSize(shortName(spot.name), AT_FONT)
  // 比章闊出來的部分左右平分成整數像素，章的框才會落在整數像素上
  const w = s.w + 2 * Math.ceil(Math.max(0, 150 - s.w) / 2)
  return { w, h: s.h + 2 * (AT_LINE + AT_GAP), seal: s }
}

/**
 * 長條章：只有字（2026-11-20 Chris 定，取代圖案章）。
 * 只分兩種（2026-11-23 Chris 定）：可以蓋 = 白文（實心印泥紅、紙色字）；其他不管去沒去過 = 墨藍虛線框。
 * 以前「蓋過」是朱文紅框，但紅色同時表示「能蓋」和「蓋過」容易看錯；印泥紅只留給「現在可以蓋」。
 * 蓋過幾次在按開的小卡片裏看。
 */
export function TextSeal({ name, font, tone, w, h }: { name: string; font: number; tone: Tone; w: number; h: number }) {
  // 三層：
  // · .tbox：章的位置和大小，一律整數像素（框畫在半個像素上，手機上細虛線會時有時無）
  // · .ink：浮現時「由模糊到清楚」的模糊做在這一層，它比章大一圈（每邊 8 像素）。
  //   模糊直接做在有框的那層的話，iPhone 會在框的邊上裁掉一條，左邊虛線缺一截、動畫完才跳出來（Chris 2026-11-20）
  // · .tseal：章本身，填滿 .tbox，字居中
  return (
    <span className="tbox" style={{ width: w, height: h }}>
      <span className="ink">
        <span className={`tseal tseal-${tone}`} style={{ fontSize: font, letterSpacing: `${SEAL_TRACK}em`, paddingLeft: `${SEAL_TRACK}em` }}>
          {name}
        </span>
      </span>
    </span>
  )
}

/** p：位置（排版那一份）；live：最新位置算出來的能不能蓋、距離 */
export function RadarStamp({ p, live, tone, selected, onClick }: { p: Placed; live: RadarSpot; tone: Tone; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`rs rs-${tone}${live.almost ? ' rs-almost' : ''}${selected ? ' sel' : ''}`}
      style={{ left: Math.round(p.x - p.w / 2), top: Math.round(p.y - p.h / 2), width: p.w, height: p.h }}
      data-r={p.r}
      onClick={onClick}
      aria-label={`${p.spot.name}，${live.can ? '在範圍裏，可以蓋章' : `距離 ${dist(live.d)}`}`}
    >
      <TextSeal name={shortName(p.spot.name)} font={p.font} tone={tone} w={p.w} h={p.h} />
    </button>
  )
}
