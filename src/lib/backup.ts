// 備份：把手機裏的章導出成一個檔案；換手機、清了瀏覽器資料、或者把 iPhone Safari 裏蓋的章搬到主畫面 App 時，再導入。
//
// 導入只會「加」：靠每枚章的 uid 認出手機裏已經有的，跳過；手機裏現有的章不刪、不覆蓋。
// 唯一會改的是 No.：兩部手機（或 Safari 和主畫面 App）各自從 No.1 數起，合併後號碼會撞，
// 這時才把全部正式章按蓋章時間重新編號，並且在導入前講清楚。
//
// 版本：v1 只有章；v2（M3，2026-11-24）加上點亮的地方（lit：地方編號 + 第一次亮的時間）；
// v3（M4，2026-12-13）章可以是「補錄章」（backfill: true，no 是 0）。舊的 v1、v2 檔案照樣能還原；
// 舊版 App 讀到 v3 會說「來自較新版本」（不然它會把補錄章當成壞資料）。
// v4（M4，2026-12-13）加上紀念冊的相片（photos：base64 JPEG）；沒有相片的備份也是 v4。
// 2026-12-28（M5）起可以多一個 friends（朋友功能的身份：密鑰 + 名字），用過朋友功能的才有。不升版本號：
// 舊版 App 不認得它就略過，章照樣還原得到——比整份拒絕好。
import { OWN } from './edition'
import { useSyncExternalStore } from 'react'
import { LIT, MOCK, STAMPS, transact } from './db'
import { cleanIdentity, friendIdentity, type FriendIdentity } from './friends'
import { isIOS } from './install'
import { mergeLit, reloadLit, type Lit } from './lit'
import { reloadStamps, requestPersist, stampsMocked, takesNo, type Stamp } from './stamps'
import { holdUpdates } from './updates'
import { photoFromBackup, putPhotos, type BackupPhoto } from './photos'

const FORMAT = 'light-up-hk/stamps'
const VERSION = 4

export type BackupStamp = Omit<Stamp, 'id'>

export type BackupError = 'notOurs' | 'broken' | 'newer' | 'tooBig'

const hkDate = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Hong_Kong', year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms)

/**
 * 備份檔案的內容和檔名。內容是一段段的 JSON 文字（parts，接起來就是整個檔案）：
 * 相片一張一段，直接交給 File 拼起來，不先拼成一條幾十 MB 的大字串（iPhone 記憶體吃不消）。
 */
export function makeBackup(stamps: Stamp[], lit: Lit[], photos: BackupPhoto[] = []) {
  const now = Date.now()
  const friends = friendIdentity()
  const head = {
    format: FORMAT,
    version: VERSION,
    app: '點亮香港',
    exportedAt: new Date(now).toISOString(),
    count: stamps.length,
    stamps: stamps.map(({ id: _id, ...rest }) => rest),
    lit: lit.map((x) => (x.test ? { place: x.place, at: x.at, test: true } : { place: x.place, at: x.at })),
    ...(friends && { friends }),
  }
  const text = JSON.stringify(head, null, 1)
  const parts = [text.slice(0, text.lastIndexOf('}')).trimEnd(), ',\n "photos": [']
  photos.forEach((p, i) => parts.push((i ? ',' : '') + '\n  ' + JSON.stringify(p)))
  parts.push(photos.length ? '\n ]\n}' : ']\n}')
  return { name: `點亮香港備份-${hkDate(now)}.json`, parts }
}

/**
 * 把備份交給用戶保存。
 * iPhone：用分享選單（可以「儲存到檔案」、傳給自己、AirDrop）；主畫面 App 裏直接下載常常沒反應。
 * 其他：直接下載（安卓 Chrome 的分享不收 .json 檔）。
 * 一定要在按鈕的點擊裏直接呼叫（中間不要 await），否則 iPhone 不准彈分享選單。
 */
export async function saveBackup(stamps: Stamp[], lit: Lit[], photos: BackupPhoto[] = []): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const { name, parts } = makeBackup(stamps, lit, photos)
  const file = new File(parts, name, { type: 'application/json' })
  // 有些 iPhone 版本不肯分享 .json 類型：退一步當純文字分享（檔名不變，導入時一樣認得）。
  // 用一個很小的樣本問 canShare，不要為了問而把整個備份再複製一份
  const type = ['application/json', 'text/plain'].find((t) => navigator.canShare?.({ files: [new File(['{}'], name, { type: t })] }))
  if (isIOS && type) {
    try {
      await navigator.share({ files: [type === file.type ? file : new File([file], name, { type })], title: '點亮香港備份' })
      return 'shared'
    } catch (e) {
      const why = (e as DOMException).name
      // 用戶取消；或者上一個分享選單還開着（連按了兩下）：都不要另外再下載一份
      if (why === 'AbortError' || why === 'InvalidStateError') return 'cancelled'
      // 其他錯誤：退回直接下載
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30_000)
  return 'downloaded'
}

const str = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length < 200
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const optNum = (v: unknown) => v === undefined || num(v)

/** 檢查一枚章的記錄；不合格就丟掉（不讓壞資料進手機） */
function clean(x: unknown): BackupStamp | null {
  if (!x || typeof x !== 'object') return null
  const s = x as Record<string, unknown>
  if (!str(s.uid) || !str(s.spotId) || !str(s.spotName) || !str(s.district) || !num(s.at) || !num(s.no)) return null
  // 編號要是正整數（補錄章是 0）、時間要是正數（手改壞了的檔案不要弄亂手機裏的編號）
  const backfill = s.backfill === true
  if (!Number.isInteger(s.no) || (backfill ? s.no !== 0 : (s.no as number) < 1) || (s.at as number) <= 0) return null
  if (![s.lat, s.lng, s.acc, s.px, s.py, s.rot].every(optNum)) return null
  const out: BackupStamp = {
    uid: s.uid as string,
    no: s.no as number,
    spotId: s.spotId as string,
    spotName: s.spotName as string,
    district: s.district as string,
    at: s.at as number,
  }
  for (const k of ['lat', 'lng', 'acc', 'px', 'py', 'rot'] as const) if (num(s[k])) out[k] = s[k] as number
  if (s.test === true) out.test = true
  if (backfill) out.backfill = true
  return out
}

/** 檢查一個點亮的地方的記錄 */
function cleanLit(x: unknown): Lit | null {
  if (!x || typeof x !== 'object') return null
  const s = x as Record<string, unknown>
  if (typeof s.place !== 'string' || !/^p\d{3,}$/.test(s.place) || !num(s.at) || (s.at as number) <= 0) return null
  return s.test === true ? { place: s.place, at: s.at as number, test: true } : { place: s.place, at: s.at as number }
}

export interface BackupData {
  stamps: BackupStamp[]
  lit: Lit[]
  /** v4 起：紀念冊的相片 */
  photos: BackupPhoto[]
  /** 朋友功能的身份（沒用過、或者壞了 = null，不影響還原其他東西） */
  friends: FriendIdentity | null
}

/** 檢查一張相片的記錄 */
function cleanPhoto(x: unknown): BackupPhoto | null {
  if (!x || typeof x !== 'object') return null
  const p = x as Record<string, unknown>
  if (!str(p.uid) || !str(p.spotId) || !num(p.at) || !num(p.added) || !num(p.w) || !num(p.h)) return null
  if (typeof p.data !== 'string' || p.data.length < 100 || !/^[A-Za-z0-9+/=]+$/.test(p.data.slice(0, 200))) return null
  const out: BackupPhoto = { uid: p.uid as string, spotId: p.spotId as string, at: p.at as number, added: p.added as number, w: p.w as number, h: p.h as number, data: p.data }
  if (str(p.stampUid)) out.stampUid = p.stampUid as string
  // 紀念冊裏人手擺過的位置（2026-12-13 起；沒有或壞了就當自動擺，不影響還原）
  const pl = p.place as Record<string, unknown> | undefined
  if (pl && typeof pl === 'object' && [pl.x, pl.y, pl.w, pl.rot, pl.z].every(num))
    out.place = { x: pl.x as number, y: pl.y as number, w: pl.w as number, rot: pl.rot as number, z: pl.z as number }
  return out
}

/** 讀備份檔案；不是我們的檔案、壞了、太新，都拋出 BackupError */
export async function readBackup(file: File): Promise<BackupData> {
  // 連相片的備份可以很大（一張約 300 KB，base64 之後再大三成）；太大就不像是我們的檔案
  if (file.size > 300_000_000) throw 'tooBig' satisfies BackupError
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw 'notOurs' satisfies BackupError
  }
  const d = data as { format?: unknown; version?: unknown; stamps?: unknown; lit?: unknown; photos?: unknown; friends?: unknown }
  if (!d || d.format !== FORMAT || !Array.isArray(d.stamps)) throw 'notOurs' satisfies BackupError
  if (typeof d.version !== 'number' || !Number.isFinite(d.version) || d.version < 1) throw 'notOurs' satisfies BackupError
  if (d.version > VERSION) throw 'newer' satisfies BackupError
  const list = d.stamps.map(clean)
  if (list.some((x) => !x)) throw 'broken' satisfies BackupError
  // v1 沒有 lit；v2 有的話要是一個列表
  if (d.lit !== undefined && !Array.isArray(d.lit)) throw 'broken' satisfies BackupError
  const lits = ((d.lit as unknown[] | undefined) ?? []).map(cleanLit)
  if (lits.some((x) => !x)) throw 'broken' satisfies BackupError
  // v4 起有 photos
  if (d.photos !== undefined && !Array.isArray(d.photos)) throw 'broken' satisfies BackupError
  const photos = ((d.photos as unknown[] | undefined) ?? []).map(cleanPhoto)
  if (photos.some((x) => !x)) throw 'broken' satisfies BackupError
  // 同一個檔案裏重複的 uid 只留一個；同一個地方合併成一條
  const seen = new Set<string>()
  const byPlace = new Map<string, Lit>()
  for (const x of lits as Lit[]) byPlace.set(x.place, mergeLit(byPlace.get(x.place), x) ?? byPlace.get(x.place)!)
  const seenPhoto = new Set<string>()
  return {
    stamps: (list as BackupStamp[]).filter((s) => !seen.has(s.uid) && seen.add(s.uid)),
    lit: [...byPlace.values()],
    photos: (photos as BackupPhoto[]).filter((p) => !seenPhoto.has(p.uid) && seenPhoto.add(p.uid)),
    friends: cleanIdentity(d.friends),
  }
}

/**
 * 補錄章一個景點最多一個，已經有章（現場或補錄）的景點不補錄：導入時照樣守這條規則。
 * 例如在 Safari 補錄過某景點、在主畫面 App 現場蓋了同一個景點，再把 Safari 的備份導入 App：補錄章不再加進去。
 */
function dropExtraBackfill<T extends Pick<Stamp, 'spotId' | 'test' | 'backfill'>>(existing: Pick<Stamp, 'spotId' | 'test'>[], fresh: T[]): T[] {
  const taken = new Set(existing.filter((s) => !s.test).map((s) => s.spotId))
  for (const s of fresh) if (!s.test && !s.backfill) taken.add(s.spotId)
  return fresh.filter((s) => {
    if (!s.backfill) return true
    if (taken.has(s.spotId)) return false
    taken.add(s.spotId)
    return true
  })
}

export interface ImportPlan {
  /** 手機裏還沒有、會加進去的章 */
  fresh: BackupStamp[]
  /** 合併後 No. 會撞號，要按時間重新編號 */
  renumber: boolean
  /** 備份裏的地方（全部交給數據庫合併）；其中手機裏還沒亮的有幾個 */
  lit: Lit[]
  newPlaces: number
  /** 手機裏還沒有、會加回來的相片 */
  newPhotos: number
}

/** 算出導入會發生甚麼（導入前給用戶看，真正導入時在數據庫交易裏再算一次） */
export function planImport(
  existing: Pick<Stamp, 'uid' | 'no' | 'test' | 'backfill' | 'spotId'>[],
  existingLit: Lit[],
  incoming: BackupData,
  existingPhotos: Set<string> = new Set(),
): ImportPlan {
  const have = new Set(existing.map((s) => s.uid))
  const fresh = dropExtraBackfill(
    existing,
    incoming.stamps.filter((s) => !have.has(s.uid)),
  )
  const nos = [...existing, ...fresh].filter(takesNo).map((s) => s.no)
  // 跟真正寫入時（importStamps）同一套規則：本來沒亮的、或本來只是測試亮的，都算會加進去
  const mine = new Map(existingLit.map((x) => [x.place, x]))
  const newPlaces = incoming.lit.filter((x) => {
    const rec = mergeLit(mine.get(x.place), x)
    return !!rec && (!mine.has(x.place) || (mine.get(x.place)!.test && !rec.test))
  }).length
  const newPhotos = incoming.photos.filter((p) => !existingPhotos.has(p.uid)).length
  return { fresh, renumber: new Set(nos).size !== nos.length, lit: incoming.lit, newPlaces, newPhotos }
}

// ---------- 寫進手機 ----------

/**
 * 從備份導入（章和點亮的地方在同一個交易裏，要麼全進，要麼全不進）：
 * 只加手機裏還沒有的章（按 uid 認），現有的不刪、不覆蓋。
 * 合併後 No. 撞號（兩部手機各自從 No.1 數起）時，全部正式章按蓋章時間重新編號。
 * 地方：手機裏沒亮的加進去；兩邊都亮了，留較早那次（真的去過蓋過測試的）。
 */
export async function importBackup(
  list: BackupStamp[],
  lit: Lit[] = [],
  photos: BackupPhoto[] = [],
): Promise<{ added: number; renumbered: boolean; places: number; photos: number; photosFailed: number }> {
  if (stampsMocked()) return { added: 0, renumbered: false, places: 0, photos: 0, photosFailed: 0 }
  const res = { added: 0, renumbered: false, places: 0, photos: 0, photosFailed: 0 }
  const release = holdUpdates() // 導入期間不讓自動更新重新載入頁面
  await transact<typeof res, [typeof STAMPS, typeof LIT]>([STAMPS, LIT], 'readwrite', ([store, litStore], done) => {
    done(res) // 下面的回呼會填好數字；交易寫完才交出去
    store.getAll().onsuccess = (e) => {
      const all = (e.target as IDBRequest<Stamp[]>).result
      const have = new Set(all.map((s) => s.uid))
      // 複製一份：重新編號會改 no，不要改到傳進來的（失敗重試時要用原來的）
      const fresh = dropExtraBackfill(
        all,
        list.filter((s) => !have.has(s.uid)),
      ).map((s) => ({ ...s }))
      const nos = [...all, ...fresh].filter(takesNo).map((s) => s.no)
      const renumbered = new Set(nos).size !== nos.length
      if (renumbered) {
        const real = [...all, ...fresh].filter(takesNo).sort((a, b) => a.at - b.at || a.uid.localeCompare(b.uid))
        real.forEach((s, i) => (s.no = i + 1))
        for (const s of all) if (takesNo(s)) store.put(s)
      }
      for (const s of fresh) store.add(s)
      res.added = fresh.length
      res.renumbered = renumbered
    }
    if (lit.length)
      litStore.getAll().onsuccess = (e) => {
        const mine = new Map((e.target as IDBRequest<Lit[]>).result.map((x) => [x.place, x]))
        for (const x of lit) {
          const rec = mergeLit(mine.get(x.place), x)
          if (!rec) continue
          // 數「多亮了幾個」：本來沒亮的，或本來只是測試亮的（換成真的）
          if (!mine.has(x.place) || (mine.get(x.place)!.test && !rec.test)) res.places++
          litStore.put(rec)
        }
      }
  }).finally(release)
  // 相片另外寫（很大，不放進章的交易；已經有的按 uid 跳過）。章已經進了，相片寫不進只少了相片，並如實說幾張沒進
  if (photos.length) {
    const ok: ReturnType<typeof photoFromBackup>[] = []
    for (const p of photos)
      try {
        ok.push(photoFromBackup(p))
      } catch {
        res.photosFailed++ // 這一張的資料壞了：跳過，其他照樣加
      }
    try {
      res.photos = await putPhotos(ok)
    } catch {
      res.photosFailed += ok.length // 寫不進（多數是手機空間不夠）
    }
  }
  await Promise.all([reloadStamps(), reloadLit()])
  if (res.added || res.places || res.photos) requestPersist()
  return res
}

// ---------- 上次備份的時間（只記在這部手機） ----------

const KEY = 'lhk.lastBackup' + OWN
const listeners = new Set<() => void>()
const read = () => {
  try {
    return Number(localStorage.getItem(KEY)) || null
  } catch {
    return null
  }
}
let last = read()

export function markBackedUp() {
  if (MOCK) return // 截圖用的假數據：不改這部手機的「上次備份」
  last = Date.now()
  try {
    localStorage.setItem(KEY, String(last))
  } catch {
    /* 存不了就只在這次有效 */
  }
  listeners.forEach((l) => l())
}

export function useLastBackup(): number | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => last,
  )
}

// ---------- 首頁的備份提示：按「稍後」七天內不再出現 ----------

const HINT_KEY = 'backup-hint-hidden-until' + OWN
export function backupHintHidden(): boolean {
  try {
    return Number(localStorage.getItem(HINT_KEY) ?? 0) > Date.now()
  } catch {
    return false
  }
}
export function hideBackupHint(days = 7) {
  try {
    localStorage.setItem(HINT_KEY, String(Date.now() + days * 864e5))
  } catch {
    /* 存不了就算 */
  }
}
