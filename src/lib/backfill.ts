// 補錄以前去過的地方（M4，2026-11-24 朋友提議、Chris 定方向；2026-12-13 做）：
// 用戶在相簿裏揀以前在外面拍的相 → 讀相片的拍攝時間和位置（exif.ts）→ 位置落在景點範圍裏，就算去過。
//   · 補錄章：虛線、寫「補錄」、不佔 No.，日子是相片拍攝的那天；一個景點最多一個，已經現場蓋過章的不用補錄
//   · 相片所在的「地方」也一起點亮（時間也是拍攝時間）
//   · 先列出找到的景點，讓用戶自己揀要哪幾個，按了才寫進手機
// 全部在手機上計算，相片不上傳、不存起來（照片紀念冊另外做）。
import { SPOTS, type Spot } from './catalog'
import { LIT, PHOTOS, PLACES, STAMPS, transact, uuid } from './db'
import type { PhotoMeta } from './exif'
import { mergeLit, reloadLit, type Lit } from './lit'
import { reloadPhotos } from './photos'
import { ACC_LIMIT } from './locate'
import { placeAt } from './places'
import { metresToRange } from './range'
import { reloadStamps, requestPersist, stampsMocked, type Stamp } from './stamps'
import { holdUpdates } from './updates'

/** 相片沒記定位誤差時當它幾米（相機定位一般比按一下讀的準） */
const PHOTO_ACC = 20

/** 香港的大概範圍：外面拍的相直接略過 */
const inHK = (lat: number, lng: number) => lat > 22.13 && lat < 22.58 && lng > 113.82 && lng < 114.45

export interface BackfillSpot {
  spot: Spot
  /** 最早那張相的拍攝時間（補錄章的日子） */
  at: number
  lat: number
  lng: number
  /** 有幾張相落在這個景點 */
  photos: number
  /** 最早那張相（planBackfill 收到的列表裏的位置）：放進紀念冊只放這一張，同一個地方拍了二十張也不會全部塞進去 */
  first: number
  /** new：可以補錄；stamped：已經現場蓋過章；backfilled：以前補錄過 */
  status: 'new' | 'stamped' | 'backfilled'
}

export interface BackfillPlan {
  /** 揀了幾張 */
  total: number
  /** 有位置和拍攝時間的 */
  usable: number
  /** 在香港拍的 */
  inHK: number
  /** 在香港拍、但相機記下的定位誤差超過 100 米（室內、剛出地鐵時的基站粗定位）：不算 */
  rough: number
  spots: BackfillSpot[]
  /** 相片所在、手機裏還沒亮的地方（地方編號 → 最早的拍攝時間） */
  places: { id: string; at: number }[]
}

/**
 * 算出補錄會發生甚麼（還沒寫進手機）。
 * stamps：手機裏全部的章；lit：現在已經亮了的地方（包括由章推出來的）。
 */
export async function planBackfill(photos: PhotoMeta[], stamps: Stamp[], lit: Set<string>): Promise<BackfillPlan> {
  type Usable = PhotoMeta & { at: number; lat: number; lng: number; i: number }
  const usable = photos.map((p, i) => ({ ...p, i })).filter((p): p is Usable => p.at !== undefined && p.lat !== undefined && p.lng !== undefined)
  const hk = usable.filter((p) => inHK(p.lat, p.lng))
  // 跟現場蓋章、點亮地方同一條線：誤差超過 100 米的位置不算（2026-12-13 Gemini 審查指出）
  const local = hk.filter((p) => p.acc === undefined || p.acc <= ACC_LIMIT)
  const live = new Set(stamps.filter((s) => !s.test && !s.backfill).map((s) => s.spotId))
  const filled = new Set(stamps.filter((s) => s.backfill).map((s) => s.spotId))

  const bySpot = new Map<string, BackfillSpot>()
  const byPlace = new Map<string, number>()
  for (const p of local) {
    const acc = Math.min(p.acc ?? PHOTO_ACC, 50)
    for (const spot of SPOTS) {
      if (metresToRange(p.lat, p.lng, acc, spot) > 0) continue
      const had = bySpot.get(spot.id)
      if (!had) {
        bySpot.set(spot.id, { spot, at: p.at, lat: p.lat, lng: p.lng, photos: 1, first: p.i, status: live.has(spot.id) ? 'stamped' : filled.has(spot.id) ? 'backfilled' : 'new' })
      } else {
        had.photos++
        if (p.at < had.at) Object.assign(had, { at: p.at, lat: p.lat, lng: p.lng, first: p.i })
      }
    }
    try {
      const place = await placeAt(p.lat, p.lng)
      if (place && !lit.has(place.id)) byPlace.set(place.id, Math.min(byPlace.get(place.id) ?? Infinity, p.at))
    } catch {
      /* 地方的形狀載入不到（離線又未緩存）：只補錄景點 */
    }
  }
  // 可以補錄的排前面，同類按時間（早的先）
  const rank = { new: 0, backfilled: 1, stamped: 2 }
  const spots = [...bySpot.values()].sort((a, b) => rank[a.status] - rank[b.status] || a.at - b.at)
  return { total: photos.length, usable: usable.length, inHK: hk.length, rough: hk.length - local.length, spots, places: [...byPlace].map(([id, at]) => ({ id, at })) }
}

/**
 * 寫進手機：揀了的景點各加一個補錄章，連同相片所在的地方（章和地方在同一個交易裏，要麼全進，要麼全不進）。
 * 交易裏再查一次：已經有現場章或補錄章的景點不再加（例如另一個分頁剛蓋了章）。
 */
export async function writeBackfill(spots: BackfillSpot[], places: { id: string; at: number }[]): Promise<{ stamps: number; places: number }> {
  const res = { stamps: 0, places: 0 }
  if (stampsMocked()) return res
  const release = holdUpdates() // 寫入期間不讓自動更新重新載入頁面
  try {
    await transact<typeof res, [typeof STAMPS, typeof LIT]>([STAMPS, LIT], 'readwrite', ([store, litStore], done) => {
      done(res)
      store.getAll().onsuccess = (e) => {
        const all = (e.target as IDBRequest<Stamp[]>).result
        const has = new Set(all.filter((s) => !s.test).map((s) => s.spotId))
        for (const b of spots) {
          if (has.has(b.spot.id)) continue
          has.add(b.spot.id)
          const rec: Omit<Stamp, 'id'> = { uid: uuid(), no: 0, backfill: true, spotId: b.spot.id, spotName: b.spot.name, district: b.spot.district, at: b.at, lat: b.lat, lng: b.lng }
          store.add(rec)
          res.stamps++
        }
      }
      if (places.length)
        litStore.getAll().onsuccess = (e) => {
          const mine = new Map((e.target as IDBRequest<Lit[]>).result.map((x) => [x.place, x]))
          for (const p of places) {
            const rec = mergeLit(mine.get(p.id), { place: p.id, at: p.at })
            if (!rec) continue
            if (!mine.has(p.id) || mine.get(p.id)!.test) res.places++
            litStore.put(rec)
          }
        }
    })
  } finally {
    release()
  }
  await Promise.all([reloadStamps(), reloadLit()])
  if (res.stamps || res.places) requestPersist()
  return res
}

/**
 * 刪一個補錄章（2026-12-13：補錄錯了要改得回，例如朋友傳來的相、坐車經過拍的相）。現場蓋的章不能刪。
 * 這個景點刪完就沒有章的話，印章冊那一頁會消失，所以那一頁的相片也一起刪（不然看不到又佔地方）；還有別的章就留着相片。
 * 地圖上已經點亮的地方不熄：跟其他情況一樣，地方一亮就不會熄；只是由這個章推出來的那一塊會跟着章消失。
 */
export async function deleteBackfill(stamp: Stamp): Promise<void> {
  if (!stamp.backfill || stampsMocked()) return
  const release = holdUpdates()
  try {
    await transact<void, [typeof STAMPS, typeof PHOTOS, typeof PLACES]>([STAMPS, PHOTOS, PLACES], 'readwrite', ([store, photoStore, placeStore], done) => {
      done()
      store.getAll().onsuccess = (e) => {
        const all = (e.target as IDBRequest<Stamp[]>).result
        const mine = all.find((s) => s.uid === stamp.uid && s.backfill)
        if (!mine) return
        store.delete(mine.id)
        if (all.some((s) => s.spotId === stamp.spotId && s.uid !== stamp.uid)) return
        photoStore.index('spotId').openKeyCursor(IDBKeyRange.only(stamp.spotId)).onsuccess = (ev) => {
          const cur = (ev.target as IDBRequest<IDBCursor | null>).result
          if (!cur) return
          photoStore.delete(cur.primaryKey)
          placeStore.delete(cur.primaryKey) // 相片在紀念冊的位置（places 表的 key 也是相片 uid）
          cur.continue()
        }
      }
    })
  } finally {
    release()
  }
  await reloadStamps()
  reloadPhotos()
}
