// 紀念冊的相片（M4，2026-11-24 朋友提議；2026-12-13 做，用 Claude 推薦的乙「背面」：印章冊那一頁翻到背面放相）。
//
// · 只有蓋過章（包括補錄）的景點才可以放相；每張相連着那個景點的某一次來（stampUid：拍攝那天的章，沒有就最近一次）
// · 相片只存在這部手機（IndexedDB 的 photos 表），縮到長邊最多 1600 像素的 JPEG，不上傳
// · 跟章一起備份（備份 v4，見 backup.ts）
import { useSyncExternalStore } from 'react'
import { MOCK, PHOTOS, PLACES, transact, uuid } from './db'
import { readPhotoMeta } from './exif'
import type { Stamp } from './stamps'
import { holdUpdates } from './updates'
import type { Place } from './album'

export interface Photo {
  uid: string
  spotId: string
  /** 連着哪一次來（那一枚章的 uid） */
  stampUid?: string
  /** 拍攝時間（相片裏讀到的；讀不到就是加進來的時間） */
  at: number
  /** 加進紀念冊的時間 */
  added: number
  w: number
  h: number
  /** 在紀念冊那一頁人手擺過的位置（沒有 = 按張數自動擺）；2026-12-13 加，不用升數據庫版本 */
  place?: Place
  /** 縮好的 JPEG */
  blob: Blob
}

/** 長邊最多幾像素（手機上看夠清楚，一張約 200–400 KB） */
const MAX_SIDE = 1600
/** 一個景點最多幾張（紀念冊不是相簿，揀最喜歡的幾張；2026-12-13 由 12 減到 6：一頁紙鋪得下、擺得整齊） */
export const MAX_PER_SPOT = 6

// ---------- 每個景點的相片（用到哪個景點才讀哪個） ----------
const cache = new Map<string, Photo[]>()
const listeners = new Set<() => void>()
let version = 0
const emit = () => {
  version++
  listeners.forEach((l) => l())
}

/** 正在讀的景點（讀完才放進 cache：讀的途中重畫不會誤當成「沒有相片」） */
const inflight = new Set<string>()
/** 讀失敗的景點：當沒有相片顯示，回到前台時再讀（iPhone 從後台回來，數據庫連接可能剛斷過） */
const failed = new Set<string>()

/** places 表的一條：一張相片在紀念冊那一頁的位置（keyPath = 相片 uid） */
interface PlaceRec {
  uid: string
  spotId: string
  place: Place
}

/**
 * 擺好了、還沒確定寫進數據庫的位置（相片 uid → 記錄）。畫面一直照這裏顯示：
 * 寫不進就過一陣再寫，永遠不把畫面退回去（2026-12-14 Chris：「拖動後直接彈回去」）
 */
const pending = new Map<string, PlaceRec>()

/** 相片記錄 + places 表的位置（新的優先）+ 還沒寫進去的位置（最新） */
function withPlaces(list: Photo[], recs: PlaceRec[]): Photo[] {
  const at = new Map(recs.map((r) => [r.uid, r.place]))
  for (const [uid, r] of pending) at.set(uid, r.place)
  return list.map((p) => (at.has(p.uid) ? { ...p, place: at.get(p.uid) } : p))
}

async function load(spotId: string) {
  if (MOCK) {
    if (!cache.has(spotId)) {
      cache.set(spotId, [])
      queueMicrotask(emit) // 在畫面重畫時被叫到：不要同步通知
    }
    return
  }
  if (inflight.has(spotId)) return
  inflight.add(spotId)
  try {
    const list = await transact<Photo[], [typeof PHOTOS, typeof PLACES]>([PHOTOS, PLACES], 'readonly', ([s, pl], done) => {
      s.index('spotId').getAll(spotId).onsuccess = (e) => {
        const photos = (e.target as IDBRequest<Photo[]>).result
        pl.index('spotId').getAll(spotId).onsuccess = (ev) => done(withPlaces(photos, (ev.target as IDBRequest<PlaceRec[]>).result))
      }
    })
    cache.set(spotId, list.sort((a, b) => a.at - b.at))
    failed.delete(spotId)
  } catch {
    cache.set(spotId, [])
    failed.add(spotId)
  } finally {
    inflight.delete(spotId)
  }
  emit()
}

if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (pending.size) flushPlaces() // 上次寫不進的位置：回到前台再寫
    if (!failed.size) return
    const ids = [...failed]
    failed.clear()
    ids.forEach((id) => {
      cache.delete(id)
      load(id)
    })
  })

/** 一個景點的相片（按拍攝時間）；null = 還在讀 */
export function usePhotos(spotId: string | null): Photo[] | null {
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version,
  )
  if (!spotId) return null
  const got = cache.get(spotId)
  if (!got) {
    load(spotId) // 讀的途中再畫也不會重複讀（inflight）
    return null
  }
  return got
}

/** 全部相片（備份用；連最新的位置） */
export async function allPhotos(): Promise<Photo[]> {
  if (MOCK) return [...cache.values()].flat()
  return transact<Photo[], [typeof PHOTOS, typeof PLACES]>([PHOTOS, PLACES], 'readonly', ([s, pl], done) => {
    s.getAll().onsuccess = (e) => {
      const photos = (e.target as IDBRequest<Photo[]>).result
      pl.getAll().onsuccess = (ev) => done(withPlaces(photos, (ev.target as IDBRequest<PlaceRec[]>).result))
    }
  })
}

/** 重新讀（導入備份後） */
export function reloadPhotos() {
  const ids = [...cache.keys()]
  cache.clear()
  failed.clear()
  ids.forEach((id) => load(id))
  emit()
}

// ---------- 縮圖 ----------
async function decode(file: Blob): Promise<{ draw: CanvasImageSource; w: number; h: number; close: () => void }> {
  try {
    // 直接按相片裏的方向轉正（iPhone 直影的相）
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' })
    return { draw: bmp, w: bmp.width, h: bmp.height, close: () => bmp.close() }
  } catch {
    // 舊瀏覽器：用 <img> 解（也會按方向轉正）
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.src = url
    try {
      await img.decode()
    } catch (e) {
      URL.revokeObjectURL(url)
      throw e
    }
    return { draw: img, w: img.naturalWidth, h: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  }
}

async function shrink(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  const src = await decode(file)
  try {
    const k = Math.min(1, MAX_SIDE / Math.max(src.w, src.h))
    const w = Math.max(1, Math.round(src.w * k))
    const h = Math.max(1, Math.round(src.h * k))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    try {
      canvas.getContext('2d')!.drawImage(src.draw, 0, 0, w, h)
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), 'image/jpeg', 0.82))
      return { blob, w, h }
    } finally {
      // iPhone 的畫布記憶體有上限：用完馬上放掉，不等回收（連續縮幾張 4800 萬像素的相時）
      canvas.width = 0
      canvas.height = 0
    }
  } finally {
    src.close()
  }
}

const hkDay = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong' }).format(ms)

/**
 * 把相片加進一個景點的紀念冊。stamps：這個景點的章（連着拍攝那天的那一次；沒有同一天的就連最近一次）。
 * 超過每個景點的上限就只加到上限。回傳加了幾張。
 */
export async function addPhotos(spotId: string, stamps: Stamp[], files: File[], onProgress?: (done: number) => void): Promise<number> {
  // 已經有幾張：從數據庫數（這個景點的相片可能還沒讀進來）
  const have = MOCK
    ? (cache.get(spotId)?.length ?? 0)
    : await transact<number, [typeof PHOTOS]>([PHOTOS], 'readonly', ([st], done) => {
        st.index('spotId').count(spotId).onsuccess = (e) => done((e.target as IDBRequest<number>).result)
      }).catch(() => cache.get(spotId)?.length ?? 0)
  const room = Math.max(0, MAX_PER_SPOT - have)
  const list: Photo[] = []
  for (const f of files.slice(0, room)) {
    const meta = await readPhotoMeta(f)
    const { blob, w, h } = await shrink(f)
    const at = meta.at ?? Date.now()
    const sameDay = stamps.filter((s) => hkDay(s.at) === hkDay(at))
    const stamp = (sameDay.length ? sameDay : stamps).at(-1)
    list.push({ uid: uuid(), spotId, stampUid: stamp?.uid, at, added: Date.now(), w, h, blob })
    onProgress?.(list.length)
  }
  if (!list.length) return 0
  if (!MOCK) {
    const release = holdUpdates()
    try {
      await transact<void, [typeof PHOTOS]>([PHOTOS], 'readwrite', ([s], done) => {
        done()
        for (const p of list) s.put(p)
      })
    } finally {
      release()
    }
  }
  // 這個景點的相片已經讀進來的話直接加上；沒有讀過就等用到時再讀
  if (cache.has(spotId)) cache.set(spotId, [...(cache.get(spotId) ?? []), ...list].sort((a, b) => a.at - b.at))
  else load(spotId)
  emit()
  return list.length
}

/** 正在寫位置；寫的途中又擺了：寫完再寫一次 */
let writing: Promise<boolean> | null = null
let again = false
let retryTimer = 0
let retries = 0

/** 把還沒寫進去的位置寫進 places 表（只寫幾個數字，不碰相片）。回傳寫進去沒有 */
function flushPlaces(): Promise<boolean> {
  if (MOCK || !pending.size) return Promise.resolve(true)
  if (writing) {
    again = true
    return writing
  }
  clearTimeout(retryTimer)
  const batch = [...pending.values()]
  writing = transact<void, [typeof PLACES]>([PLACES], 'readwrite', ([s], done) => {
    done()
    for (const r of batch) s.put(r)
  }).then(
    () => {
      // 寫進去了：寫的途中沒有再擺過的才可以拿走（再擺過的是新的位置，下一次寫）
      for (const r of batch) if (pending.get(r.uid) === r) pending.delete(r.uid)
      retries = 0
      return true
    },
    () => {
      // 寫不進（例如 iPhone 剛在後台關了數據庫連接）：畫面不動，過一陣再寫；回到前台也會再寫
      retries++
      retryTimer = window.setTimeout(flushPlaces, Math.min(30_000, 1000 * 2 ** Math.min(retries, 5)))
      return false
    },
  )
  const w = writing
  return w.finally(() => {
    writing = null
    if (again) {
      again = false
      flushPlaces()
    }
  })
}

/**
 * 記下相片在紙上的位置（拖動、縮放之後）。畫面馬上改，之後才寫進數據庫；寫不進也不會把畫面退回去，會再寫。
 * 回傳第一次寫進去沒有（測試模式的除錯行用）
 */
export function savePlaces(spotId: string, places: Map<string, Place>): Promise<boolean> {
  const next = (cache.get(spotId) ?? []).map((p) => (places.has(p.uid) ? { ...p, place: places.get(p.uid) } : p))
  cache.set(spotId, next)
  emit()
  if (MOCK) return Promise.resolve(true)
  for (const [uid, place] of places) pending.set(uid, { uid, spotId, place })
  return flushPlaces()
}

/**
 * 準備「復原」用的相片：先把相片讀進記憶體（要在刪之前做）。
 * 從數據庫讀出來的 Blob 刪了之後可能讀不到，原樣寫回去在 iPhone 上也可能失敗（WebKit bug 235687）
 */
export async function keepForUndo(p: Photo): Promise<Photo> {
  if (MOCK) return p
  const blob = new Blob([await p.blob.arrayBuffer()], { type: p.blob.type || 'image/jpeg' })
  return { ...p, blob }
}

/** 放回剛刪掉的相片（拖去刪除之後按「復原」；p 由 keepForUndo 準備） */
export async function restorePhoto(p: Photo): Promise<void> {
  if (!MOCK)
    await transact<void, [typeof PHOTOS, typeof PLACES]>([PHOTOS, PLACES], 'readwrite', ([s, pl], done) => {
      done()
      s.put(p)
      if (p.place) pl.put({ uid: p.uid, spotId: p.spotId, place: p.place } satisfies PlaceRec)
    })
  cache.set(p.spotId, [...(cache.get(p.spotId) ?? []).filter((x) => x.uid !== p.uid), p].sort((a, b) => a.at - b.at))
  emit()
}

/** 刪一張相片（只刪相片和它的位置，章不動） */
export async function deletePhoto(p: Photo): Promise<void> {
  if (!MOCK)
    await transact<void, [typeof PHOTOS, typeof PLACES]>([PHOTOS, PLACES], 'readwrite', ([s, pl], done) => {
      done()
      s.delete(p.uid)
      pl.delete(p.uid)
    })
  pending.delete(p.uid)
  cache.set(p.spotId, (cache.get(p.spotId) ?? []).filter((x) => x.uid !== p.uid))
  emit()
}

/** 手機裏全部相片的編號（導入備份前算「會加回幾張」用） */
export async function photoUids(): Promise<Set<string>> {
  if (MOCK) return new Set([...cache.values()].flat().map((p) => p.uid))
  const keys = await transact<IDBValidKey[], [typeof PHOTOS]>([PHOTOS], 'readonly', ([s], done) => {
    s.getAllKeys().onsuccess = (e) => done((e.target as IDBRequest<IDBValidKey[]>).result)
  })
  return new Set(keys.map(String))
}

/** 從備份加回來的相片（已經有的按 uid 跳過）；在 backup.ts 的交易外面另外寫 */
export async function putPhotos(list: Photo[]): Promise<number> {
  if (MOCK || !list.length) return 0
  let added = 0
  await transact<void, [typeof PHOTOS]>([PHOTOS], 'readwrite', ([s], done) => {
    done()
    for (const p of list)
      s.get(p.uid).onsuccess = (e) => {
        if ((e.target as IDBRequest).result) return
        s.put(p)
        added++
      }
  })
  reloadPhotos()
  return added
}

// ---------- 備份（備份 v4 連相片；相片用 base64 放進 JSON） ----------

/** 備份檔裏的一張相片 */
export interface BackupPhoto extends Omit<Photo, 'blob'> {
  /** JPEG 的 base64 */
  data: string
}

const toBase64 = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result).replace(/^data:[^,]*,/, ''))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(b)
  })

/**
 * 全部相片轉成備份用的樣子（匯出前先準備好：iPhone 只准按了馬上分享，不能按了才慢慢轉）。
 * 一張張轉（不是全部同時）：相片多時同時開幾十個 FileReader 會把 iPhone 的記憶體一下子推高。
 */
export async function photosForBackup(): Promise<BackupPhoto[]> {
  const list = await allPhotos()
  const out: BackupPhoto[] = []
  for (const { blob, ...rest } of list) out.push({ ...rest, data: await toBase64(blob) })
  return out
}

/** 備份檔裏的相片 → 手機裏的相片 */
export function photoFromBackup({ data, ...rest }: BackupPhoto): Photo {
  const bin = atob(data)
  const u8 = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  return { ...rest, blob: new Blob([u8], { type: 'image/jpeg' }) }
}

/** 相片有沒有變過（加了 / 刪了）：備份卡用來重新準備 */
export function usePhotoVersion(): number {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => version,
  )
}
