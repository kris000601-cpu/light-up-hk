// 測試數據（測試模式蓋的章、用假位置點亮的地方）：一鍵清走。
// 章和地方在同一個交易裏刪，要麼全刪，要麼都不刪。開關測試模式本身在 testMode.ts。
import { LIT, STAMPS, transact } from './db'
import { reloadLit } from './lit'
import { reloadStamps, stampsMocked } from './stamps'

/** 清走所有測試章（連同測試模式下點亮的地方） */
export async function clearTestData() {
  if (stampsMocked()) {
    await Promise.all([reloadStamps({ dropTest: true }), reloadLit({ dropTest: true })])
    return
  }
  await transact<void, [typeof STAMPS, typeof LIT]>([STAMPS, LIT], 'readwrite', ([store, litStore], done) => {
    done()
    for (const s of [store, litStore])
      s.openCursor().onsuccess = (e) => {
        const cur = (e.target as IDBRequest<IDBCursorWithValue | null>).result
        if (!cur) return
        if (cur.value.test) cur.delete()
        cur.continue()
      }
  })
  await Promise.all([reloadStamps(), reloadLit()])
}
