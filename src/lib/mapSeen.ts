// 地圖上「新亮的地方」：上次打開地圖之後才亮的地方，這次打開地圖時那一塊墨暈開一次（只一次）。
// 跟事件掛鈎（真的點亮了新地方），不是每次點區都播（2026-12-10 決定不做霧時說好的）。
// 只記在這部手機（localStorage）；從沒記過（第一次打開地圖、舊版升上來）就甚麼都不播，免得整張地圖一起暈開。
import { OWN } from './edition'
import { MOCK } from './db'

const KEY = 'lhk.mapSeen' + OWN

function read(): Set<string> | null {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? new Set(JSON.parse(raw) as string[]) : null
  } catch {
    return null
  }
}

/** 這次打開地圖要暈開的地方（上次之後才亮的），並記住現在亮了的全部 */
export function takeFresh(lit: Set<string>): Set<string> {
  // ?mock=1（截圖 / 試動畫）用的是假數據：不播，也不改這部手機記住的東西
  if (MOCK) return new Set()
  const seen = read()
  const fresh = seen ? new Set([...lit].filter((p) => !seen.has(p))) : new Set<string>()
  try {
    localStorage.setItem(KEY, JSON.stringify([...lit]))
  } catch {
    /* 存不了就算了：下次照樣不播 */
  }
  return fresh
}
