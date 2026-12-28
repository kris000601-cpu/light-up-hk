// 首頁的「讀位置」流程：按一下 → 讀位置（先出結果，再悄悄變準）→ 結果 5 分鐘有效。
// 只管位置和狀態，不管畫面（畫面在 HerePage.tsx，雷達排版在 lib/radar.ts）。
// 規則：只在按的那一下讀，切到後台立刻停；位置過期要重按；假位置（測試 / ?at=）蓋的一律是測試章。
import { TRIAL_SPOT } from '../../lib/edition'
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { SPOT_BY_ID } from '../../lib/catalog'
import { FIX_TTL, SETTLE, startLocate, type Fix, type LocateError, type LocateHandlers } from '../../lib/locate'
import { lightAtFix } from '../../lib/lit'
import { RADAR_N, radarSpots } from '../../lib/radar'
import { getFakeLocation, useFakeLocation, useTestMode } from '../../lib/testMode'

export type State =
  | { k: 'idle'; expired?: boolean }
  | { k: 'locating' }
  | { k: 'error'; err: LocateError }
  | { k: 'done'; fix: Fix }

export const params = new URLSearchParams(window.location.search)
export const MOCK = params.get('mock') === '1'

/** 試用：?at=s026（假裝在某景點）或 ?at=22.3076,114.2598（假裝在某處）。假位置蓋的章一律是測試章。 */
function demoAt(): { lat: number; lng: number } | null {
  const v = params.get('at') ?? TRIAL_SPOT
  if (!v) return null
  if (SPOT_BY_ID[v]) return SPOT_BY_ID[v]
  const [lat, lng] = v.split(',').map(Number)
  return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null
}
const DEMO = demoAt()

/**
 * 假位置也照真的定位那樣交結果：約 0.9 秒先交一個粗的（60 米），1.4 秒後變準（12 米）。
 * 測試工具指定了假誤差（例如 400 米，試「誤差太大不給蓋」）就一直用那個誤差。
 */
function fakeLocate(at: { lat: number; lng: number; acc?: number }, h: LocateHandlers): () => void {
  const fix = (acc: number): Fix => ({ lat: at.lat, lng: at.lng, acc, at: Date.now(), fake: true })
  if (at.acc !== undefined) {
    const t = setTimeout(() => {
      const only = fix(at.acc!)
      h.onFix(only)
      h.onDone(only)
    }, 900)
    return () => clearTimeout(t)
  }
  const t1 = setTimeout(() => h.onFix(fix(60)), 900)
  const t2 = setTimeout(() => {
    const best = fix(12)
    h.onFix(best)
    h.onDone(best)
  }, 2300)
  return () => {
    clearTimeout(t1)
    clearTimeout(t2)
  }
}

/** 設計稿截圖：?mock=1&here=locating / here=done&lat=..&lng=..（或 &spot=s026）/ here=error */
export function mockState(): State {
  const h = MOCK ? params.get('here') : null
  if (h === 'locating') return { k: 'locating' }
  if (h === 'error') return { k: 'error', err: 'denied' }
  if (h === 'done') {
    const s = SPOT_BY_ID[params.get('spot') ?? '']
    return { k: 'done', fix: { lat: Number(params.get('lat') ?? s?.lat), lng: Number(params.get('lng') ?? s?.lng), acc: 12, at: Date.now() } }
  }
  return { k: 'idle' }
}
export const HOME_MOCK_REVEALED = MOCK && !!params.get('here') && params.get('here') !== 'idle'

/** 排位置用的那個位置（見 HerePage：章一出來就定住，只有正中換了才重排） */
export interface Basis {
  fix: Fix
  centerId: string | null
}

/**
 * onReset：結果作廢（'expire'：過期 / 測試模式關掉）或重新讀位置（'run'）時，畫面要清走的東西（選中的章、剛蓋好的提示……）。
 * stampOpen：蓋章頁開着時不作廢（蓋章頁用的是打開時的位置）。
 */
export function useLocateSession({
  active,
  onReveal,
  onReset,
  stampOpen,
}: {
  active: boolean
  onReveal: () => void
  onReset: (why: 'run' | 'expire') => void
  stampOpen: RefObject<boolean>
}) {
  const [state, setState] = useState<State>(mockState)
  const stateRef = useRef(state)
  useEffect(() => {
    stateRef.current = state
  }, [state])
  const resetRef = useRef(onReset)
  resetRef.current = onReset

  const [round, setRound] = useState(0) // 每讀一次位置 +1：重播散開的動畫
  const [slow, setSlow] = useState(false) // 定位超過 4.5 秒還沒有結果：正中下面說一句，免得以為卡住了
  const [refining, setRefining] = useState(false) // 已經出了結果，同一次按壓裏還在變準
  // 排位置用的那個位置：第一次出結果時定下；之後變準只更新顏色和距離，章留在原位不跳，
  // 只有正中換了（變準之後發現你已經到了）才重排。位置挪多少都不重排（Chris 2026-11-22：雷達只是大概方向，章一出來就定住）
  const [basis, setBasis] = useState<Basis | null>(() => {
    const st = mockState()
    return st.k === 'done' ? { fix: st.fix, centerId: null } : null
  })
  // 這一次按壓裏已經算「到了」的景點（變準之後照樣算，見 radarSpots）
  const arrivedRef = useRef(new Set<string>())
  const cancelRef = useRef<(() => void) | null>(null)

  const run = useCallback(() => {
    cancelRef.current?.()
    arrivedRef.current = new Set()
    resetRef.current('run')
    setBasis(null)
    setRefining(false)
    setState({ k: 'locating' })
    setSlow(false)
    const slowTimer = setTimeout(() => setSlow(true), SETTLE + 500)
    let first = true
    const litNow = new Set<string>() // 這次按壓已經點亮過的地方（位置變準時不重複寫）
    const handlers: LocateHandlers = {
      onFix: (f) => {
        // 一拿到夠準的位置就點亮人所在的地方，不等「對準」結束（中途切走、鎖屏也不會漏）
        lightAtFix(f, litNow)
        const d = radarSpots(f, RADAR_N, arrivedRef.current)
        for (const x of [d.center, ...d.around]) if (x?.can) arrivedRef.current.add(x.spot.id)
        const centerId = d.center?.spot.id ?? null
        setState({ k: 'done', fix: f })
        // 章一出來就定住：位置變準只在後台更新能不能蓋、距離，不換章、不挪位。只有正中換了（發現你已經到了）才重排
        setBasis((b) => (b && b.centerId === centerId ? b : { fix: f, centerId }))
        if (first) {
          first = false
          clearTimeout(slowTimer)
          setSlow(false)
          setRefining(true)
          setRound((r) => r + 1)
          onReveal() // 抬頭和導航一起浮現
        }
      },
      onDone: (best) => {
        cancelRef.current = null
        setRefining(false)
        lightAtFix(best, litNow)
      },
      onError: (err) => {
        cancelRef.current = null
        clearTimeout(slowTimer)
        setSlow(false)
        setState({ k: 'error', err })
        setRound((r) => r + 1)
        onReveal() // 讀不到也一樣浮現
      },
    }
    const fake = DEMO ?? getFakeLocation()
    const cancel = fake ? fakeLocate(fake, handlers) : startLocate(handlers)
    cancelRef.current = () => {
      cancel()
      clearTimeout(slowTimer)
    }
  }, [onReveal])
  useEffect(() => () => cancelRef.current?.(), [])

  // 作廢目前的結果，回到一點 + 波紋（位置太舊、或者測試模式關掉了）
  const expire = useCallback((expired: boolean) => {
    cancelRef.current?.()
    cancelRef.current = null
    setRefining(false)
    setState(expired ? { k: 'idle', expired: true } : { k: 'idle' })
    setBasis(null)
    resetRef.current('expire')
  }, [])

  // 測試模式關掉、或者「假裝在這」取消了：用假位置得出的結果作廢（假位置不會過期，不清的話會一直顯示「你已到達」）
  const testOn = useTestMode()
  const fakeNow = useFakeLocation()
  useEffect(() => {
    const st = stateRef.current
    if (MOCK || DEMO || st.k !== 'done' || !st.fix.fake) return
    if (!testOn || !fakeNow) expire(false)
  }, [testOn, fakeNow, expire])

  // 位置太舊就作廢（從後台回來、或者從別的分頁切回來時檢查），要再按一次
  useEffect(() => {
    const check = () => {
      if (document.visibilityState !== 'visible') {
        // 切到後台：立刻停止讀位置（規則：只在按的那一下讀，不在後台讀）
        if (cancelRef.current) {
          cancelRef.current()
          cancelRef.current = null
          setRefining(false)
          if (stateRef.current.k === 'locating') setState({ k: 'idle' })
        }
        return
      }
      // 正在蓋章（蓋章頁開着）時不作廢：蓋章頁用的是打開時的位置
      if (stampOpen.current) return
      const st = stateRef.current
      if (st.k !== 'done' || st.fix.fake || MOCK || Date.now() - st.fix.at <= FIX_TTL) return
      expire(true)
    }
    if (active) check()
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [active, expire, stampOpen])

  /** 位置還能用嗎（蓋章前檢查）：過期就作廢、回到一點 + 波紋 */
  const stillFresh = useCallback((fix: Fix) => {
    if (fix.fake || Date.now() - fix.at <= FIX_TTL) return true
    expire(true)
    return false
  }, [expire])

  return { state, round, slow, refining, basis, arrivedRef, run, stillFresh }
}
