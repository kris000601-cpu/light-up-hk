// 測試數據（測試模式蓋的章、用假位置點亮的地方）：一鍵清走。
// 章、地方、相片在同一個交易裏刪，要麼全刪，要麼都不刪。開關測試模式本身在 testMode.ts。
import { LIT, PHOTOS, PLACES, STAMPS, transact } from './db'
import { reloadLit } from './lit'
import { reloadPhotos } from './photos'
import { reloadStamps, stampsMocked, type Stamp } from './stamps'

/**
 * 清走所有測試章（連同測試模式下點亮的地方）。
 * 清完之後沒有正式章的景點，那一頁背面的相片也一起清走（2026-12-13 Gemini 審查指出：以前會留下來，
 * 匯出正式備份時夾帶、以後真的去那裏蓋章時突然出現）。有正式章的景點，相片照樣留着。
 */
export async function clearTestData() {
  if (stampsMocked()) {
    await Promise.all([reloadStamps({ dropTest: true }), reloadLit({ dropTest: true })])
    return
  }
  await transact<void, [typeof STAMPS, typeof LIT, typeof PHOTOS, typeof PLACES]>([STAMPS, LIT, PHOTOS, PLACES], 'readwrite', ([store, litStore, photoStore, placeStore], done) => {
    done()
    store.getAll().onsuccess = (e) => {
      const all = (e.target as IDBRequest<Stamp[]>).result
      for (const s of all) if (s.test) store.delete(s.id)
      const keep = new Set(all.filter((s) => !s.test).map((s) => s.spotId))
      photoStore.openCursor().onsuccess = (ev) => {
        const cur = (ev.target as IDBRequest<IDBCursorWithValue | null>).result
        if (!cur) return
        if (!keep.has(cur.value.spotId)) {
          cur.delete()
          placeStore.delete(cur.primaryKey) // 它在紀念冊的位置
        }
        cur.continue()
      }
    }
    litStore.openCursor().onsuccess = (e) => {
      const cur = (e.target as IDBRequest<IDBCursorWithValue | null>).result
      if (!cur) return
      if (cur.value.test) cur.delete()
      cur.continue()
    }
  })
  await Promise.all([reloadStamps(), reloadLit()])
  reloadPhotos()
}
