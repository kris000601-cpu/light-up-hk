// 印章存在手機裏（IndexedDB），不上網。
//
// 每蓋一次存一條記錄；同一景點再去可以再蓋（疊蓋），所以一個景點可以有多條。
// 記錄裏另存一份景點名和區名：以後景點清單改了，舊章仍然知道自己是甚麼。
// 每條記錄有全球唯一的 uid：以後導入備份、同步到網上時，靠它認出「這個章已經有了」。
import { useSyncExternalStore } from 'react'
import { MOCK, STAMPS, transact, uuid } from './db'
import { holdUpdates } from './updates'

export interface Stamp {
  /** 這部手機裏的自動編號（只在本機有意義） */
  id: number
  /** 全球唯一身份碼，跨手機 / 備份 / 同步都不變 */
  uid: string
  /** 第幾枚（章面上的 No.）：蓋的時候定下，以後不變；測試章不佔號 */
  no: number
  spotId: string
  spotName: string
  district: string
  /** 蓋章時間（毫秒） */
  at: number
  /** 蓋章時的位置和定位誤差（米）；測試章沒有 */
  lat?: number
  lng?: number
  acc?: number
  /** 測試模式蓋的章：只在測試模式開着時才算進進度，可以一鍵清走 */
  test?: boolean
  /**
   * 補錄章（M4，2026-12-13）：從相簿照片的位置補回以前去過的地方，不是現場蓋的。
   * 章面是虛線、寫「補錄」，不佔 No.（no 是 0），時間是照片拍攝的時間。算「去過」（進度、地方點亮），一個景點最多一個。
   */
  backfill?: true
  /** 章蓋在紙上的位置（紙面寬高的比例 0–1）和角度（度）；印章冊照着重現 */
  px?: number
  py?: number
  rot?: number
}

export type NewStamp = Omit<Stamp, 'id' | 'uid' | 'no' | 'at'>

interface State {
  ready: boolean
  stamps: Stamp[]
  /** 讀不到 / 存不了時的原因 */
  error: string | null
}

let state: State = { ready: false, stamps: [], error: null }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}

const byTime = (a: Stamp, b: Stamp) => a.at - b.at || a.id - b.id

/** 這枚章佔不佔 No.（第幾枚）：只有現場蓋的正式章佔；測試章、補錄章都不佔 */
export const takesNo = (s: Pick<Stamp, 'test' | 'backfill'>) => !s.test && !s.backfill
const READ_ERROR = '讀取不到印章。如果開了私密瀏覽（無痕模式），請改用一般模式打開；否則按「再試一次」。'

// 設計稿截圖用：網址加 ?mock=1，用一套假印章代替手機裏的（不讀也不寫數據庫）。
// 一載入就看網址，不等 App 叫 mockStamps()：不然開頭那一次 reloadStamps() 會先讀了真數據庫
let mocked = MOCK
export function mockStamps(list: Stamp[]) {
  mocked = true
  set({ ready: true, stamps: [...list].sort(byTime), error: null })
}

/** 截圖模式（?mock=1）不讀寫數據庫：備份、測試工具要知道 */
export const stampsMocked = () => mocked

/** 從數據庫重新讀一次（打開 App、回到前台、出錯重試時）。截圖模式不讀數據庫；dropTest：截圖模式下清走測試章 */
export async function reloadStamps(opt: { dropTest?: boolean } = {}) {
  if (mocked) {
    if (opt.dropTest) set({ stamps: state.stamps.filter((x) => !x.test) })
    return
  }
  try {
    const all = await transact<Stamp[], [typeof STAMPS]>([STAMPS], 'readonly', ([s], done) => {
      s.getAll().onsuccess = (e) => done((e.target as IDBRequest<Stamp[]>).result)
    })
    if (mocked) return
    set({ ready: true, stamps: all.sort(byTime), error: null })
    // 之前沒批的，這次可能會批（例如剛加到主畫面）
    if (all.length) requestPersist()
  } catch {
    if (!mocked) set({ ready: true, error: READ_ERROR })
  }
}
reloadStamps()
// 在另一個分頁蓋了章、或 App 在後台放了很久：回來時重讀，免得各看各的
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') reloadStamps()
})

/** 蓋一個章；寫進手機成功才回傳，失敗會拋出錯誤（由蓋章頁提示重試） */
export async function addStamp(s: NewStamp & { at?: number }): Promise<Stamp> {
  if (mocked) {
    // 截圖模式：只加在畫面上，不寫進手機
    const no = state.stamps.reduce((m, x) => (takesNo(x) ? Math.max(m, x.no) : m), 0) + 1
    const stamp: Stamp = { ...s, uid: uuid(), no, at: s.at ?? Date.now(), id: -(state.stamps.length + 1) }
    set({ stamps: [...state.stamps, stamp] })
    return stamp
  }
  // 寫進手機期間不讓自動更新重新載入頁面（蓋章頁剛好關掉也一樣）
  const release = holdUpdates()
  const stamp = await transact<Stamp, [typeof STAMPS]>([STAMPS], 'readwrite', ([store], done) => {
    // 編號在同一個交易裏數：兩個分頁同時蓋也不會撞號；清走測試章也不會影響
    store.getAll().onsuccess = (e) => {
      const all = (e.target as IDBRequest<Stamp[]>).result
      const no = all.reduce((m, x) => (takesNo(x) ? Math.max(m, x.no) : m), 0) + 1
      const rec = { ...s, uid: uuid(), no, at: s.at ?? Date.now() }
      store.add(rec).onsuccess = (ev) => done({ ...rec, id: Number((ev.target as IDBRequest).result) })
    }
  }).finally(release)
  await reloadStamps()
  // 有章了才申請「持久儲存」：瀏覽器空間不夠時不要清走印章
  requestPersist()
  return stamp
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** 現在手機裏的章（不用 hook 的地方用，例如寫完補錄章之後馬上要用） */
export const currentStamps = () => state.stamps

export function useStamps(): State {
  return useSyncExternalStore(subscribe, () => state)
}

// ---------- 持久儲存 ----------
// 瀏覽器預設的儲存是「盡量保留」：手機空間不夠、或 iPhone 上很久沒打開，可能被清走。
// 申請成「持久」之後，除非用戶自己清，否則不會被刪。
// 不是每個瀏覽器都會批：安卓 Chrome 通常加到主畫面或常用就批；iPhone 要加到主畫面。

export type Persist = 'yes' | 'no' | 'unsupported'
let persist: Persist = 'no'
const persistListeners = new Set<() => void>()
const setPersist = (p: Persist) => {
  persist = p
  persistListeners.forEach((l) => l())
}

async function checkPersist() {
  if (!navigator.storage?.persisted) return setPersist('unsupported')
  try {
    setPersist((await navigator.storage.persisted()) ? 'yes' : 'no')
  } catch {
    setPersist('unsupported')
  }
}
checkPersist()

export async function requestPersist() {
  if (persist === 'yes' || !navigator.storage?.persist) return
  try {
    setPersist((await navigator.storage.persist()) ? 'yes' : 'no')
  } catch {
    /* 不批就算了，下次蓋章再試 */
  }
}

export function usePersist(): Persist {
  return useSyncExternalStore(
    (l) => {
      persistListeners.add(l)
      return () => persistListeners.delete(l)
    },
    () => persist,
  )
}
