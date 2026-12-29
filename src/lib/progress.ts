// 收集進度：按手機裏的章和點亮的地方，算出每區亮了多少、集了幾個章。
// 規則（甚麼算亮、幾成算深色、測試章算不算）全部在這個檔案，改規則只改這裏。
import { useMemo } from 'react'
import { DISTRICT_BASE, SPOT_PLACE, type DistrictBase, type Region } from './catalog'
import { reloadStamps, useStamps, type Stamp } from './stamps'
import { useCountTests } from './testMode'
import { reloadLit, useLit, type Lit } from './lit'

/** 0 一塊都沒亮 · 1 亮了不到一半 · 2 亮了一半或以上 · 3 全部亮了（M3 起按「地方」算，以前按景點） */
export type Level = 0 | 1 | 2 | 3

/** 一個區（固定資料 + 進度） */
export interface District extends DistrictBase {
  /** 蓋過章的景點 → 最近一次蓋的章 */
  done: Record<string, Stamp>
  /** 蓋過章的景點數 / 景點總數 */
  visited: number
  total: number
  /** 這區亮了的地方（編號） */
  litPlaces: string[]
  /** 亮了幾成（0–1） */
  frac: number
  level: Level
}

/** 章和點亮的地方都讀到了，進度數字才準（之前顯示「–」） */
export function useProgressReady(): boolean {
  const stamps = useStamps().ready
  const lit = useLit().ready // 兩個 hook 都要每次調用（不能寫成 a && b，hook 的次序會變）
  return stamps && lit
}

/** 讀取失敗時的「再試一次」：章和點亮的地方一起重讀（進度靠兩者） */
export const reloadProgress = () => Promise.all([reloadStamps(), reloadLit()])

const levelOf = (lit: number, total: number): Level => (lit === 0 ? 0 : lit >= total ? 3 : lit * 2 >= total ? 2 : 1)

/** 按手機裏的印章和點亮的地方算出各區進度 */
export function buildDistricts(stamps: Stamp[], lit: Set<string>): District[] {
  const last: Record<string, Stamp> = {}
  // stamps 已按時間排好：顯示最近一次的正式章；只有測試章時才顯示測試章
  for (const st of stamps) if (!last[st.spotId] || last[st.spotId].test || !st.test) last[st.spotId] = st
  return DISTRICT_BASE.map((b) => {
    const done: Record<string, Stamp> = {}
    for (const s of b.spots) if (last[s.id]) done[s.id] = last[s.id]
    const visited = Object.keys(done).length
    const litPlaces = b.places.filter((p) => lit.has(p))
    return { ...b, done, visited, total: b.spots.length, litPlaces, frac: litPlaces.length / b.places.length, level: levelOf(litPlaces.length, b.places.length) }
  })
}

/** 算進度用的印章：測試章只在測試模式（或試用網址）才算 */
export function useCountedStamps(): Stamp[] {
  const { stamps } = useStamps()
  const test = useCountTests()
  return useMemo(() => (test ? stamps : stamps.filter((s) => !s.test)), [stamps, test])
}

/** 亮了的地方（規則見 useLitPlaces）；要不要算測試的，由叫的人先篩走 */
export function litPlacesOf(stamps: Stamp[], lit: Lit[]): Set<string> {
  const s = new Set<string>()
  for (const x of lit) s.add(x.place)
  for (const x of stamps) if (SPOT_PLACE[x.spotId]) s.add(SPOT_PLACE[x.spotId])
  return s
}

/**
 * 亮了的地方：在首頁按點時亮的（測試的只在測試模式開着時算）+ 蓋過章的景點所在的地方。
 * 後者由章推出來、不另外存：以前（M3 之前）蓋的章也照樣點亮。
 */
export function useLitPlaces(): Set<string> {
  const stamps = useCountedStamps()
  const { lit } = useLit()
  const test = useCountTests()
  return useMemo(() => litPlacesOf(stamps, test ? lit : lit.filter((x) => !x.test)), [stamps, lit, test])
}

const DAY = 864e5
/** 去過多久之後還有多「新」（1 = 剛去、0 = 舊了）：第一天整塊紅，之後六天慢慢褪淡（3D 版的白模首頁） */
export function freshness(age: number): number {
  const t = Math.min(1, Math.max(0, (age - DAY) / (6 * DAY)))
  return 1 - t * t * (3 - 2 * t)
}
/** 每個地方最近一次去是甚麼時候（蓋章或點亮；補錄的按相片的日子），換成有多新；舊了的不列 */
export function freshOf(stamps: Stamp[], lit: Lit[], now: number): Map<string, number> {
  const last = new Map<string, number>()
  const see = (p: string | undefined, at: number) => p && last.set(p, Math.max(last.get(p) ?? 0, at))
  for (const x of lit) see(x.place, x.at)
  for (const x of stamps) see(SPOT_PLACE[x.spotId], x.at)
  return new Map([...last].map(([p, at]): [string, number] => [p, freshness(now - at)]).filter(([, v]) => v > 0))
}
/** 只在打開 App 或記錄有變時算一次：用着的時候不會自己褪色 */
export function useFreshPlaces(): Map<string, number> {
  const stamps = useCountedStamps()
  const { lit } = useLit()
  const test = useCountTests()
  return useMemo(() => freshOf(stamps, test ? lit : lit.filter((x) => !x.test), Date.now()), [stamps, lit, test])
}

/** 各區（含進度），印章或點亮的地方一變就重算 */
export function useDistricts(): District[] {
  const stamps = useCountedStamps()
  const lit = useLitPlaces()
  return useMemo(() => buildDistricts(stamps, lit), [stamps, lit])
}

/** lit：點亮了的區（至少一塊亮了） */
export const summary = (ds: District[]) => {
  const lit = ds.filter((d) => d.litPlaces.length > 0).length
  const stamps = ds.reduce((a, d) => a + d.visited, 0)
  const total = ds.reduce((a, d) => a + d.total, 0)
  const places = ds.reduce((a, d) => a + d.litPlaces.length, 0)
  const placeTotal = ds.reduce((a, d) => a + d.places.length, 0)
  return { lit, stamps, total, places, placeTotal }
}

export const regionSummary = (all: District[], r: Region) => {
  const ds = all.filter((d) => d.region === r)
  return { lit: ds.filter((d) => d.litPlaces.length > 0).length, count: ds.length, stamps: ds.reduce((a, d) => a + d.visited, 0), spots: ds.reduce((a, d) => a + d.total, 0) }
}
