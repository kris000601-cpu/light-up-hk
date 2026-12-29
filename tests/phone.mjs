// 測試用的「假手機」：每次 newPhone() 都是一部全新的手機（空的數據庫、全新載入的 App 代碼）。
// 跑的是 src/lib 裏真正的代碼（由 Vite 即時轉譯），只有瀏覽器本身是模擬的：IndexedDB 用 fake-indexeddb。
// 模擬不到 iPhone 自己的毛病（後台斷線、相片 Blob 寫入失敗…），那些仍要真機試。
import { setMaxListeners } from 'node:events'
import { createServer, createServerModuleRunner } from 'vite'
import * as fake from 'fake-indexeddb'

const g = globalThis
const put = (k, v) => Object.defineProperty(g, k, { value: v, configurable: true, writable: true })
for (const [k, v] of Object.entries(fake)) if (/^(IDB|FDB)/.test(k)) put(k.replace(/^FDB/, 'IDB'), v)

setMaxListeners(0) // 每部新手機都會在 window / document 上加監聽，不用提醒
class Target extends EventTarget {}
put('window', g)
put('document', Object.assign(new Target(), { visibilityState: 'visible', getElementById: () => null }))
put('location', new URL('http://localhost/'))
put('navigator', { userAgent: 'test', maxTouchPoints: 0, onLine: true })
if (!g.addEventListener) {
  const t = new Target()
  put('addEventListener', t.addEventListener.bind(t))
  put('removeEventListener', t.removeEventListener.bind(t))
}
put('matchMedia', () => ({ matches: false, addEventListener() {} }))
// 只有備份相片時用到：把 Blob 讀成 data: 網址
put('FileReader', class {
  readAsDataURL(b) {
    b.arrayBuffer().then((a) => {
      this.result = `data:${b.type};base64,${Buffer.from(a).toString('base64')}`
      this.onload?.()
    }, (e) => { this.error = e; this.onerror?.() })
  }
})

let server, runner
async function boot() {
  server ??= await createServer({
    configFile: false,
    logLevel: 'error',
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    plugins: [
      {
        name: 'no-service-worker',
        resolveId: (id) => (id === 'virtual:pwa-register' ? '\0pwa' : null),
        load: (id) => (id === '\0pwa' ? 'export const registerSW = () => () => {}' : null),
      },
    ],
  })
  runner ??= createServerModuleRunner(server.environments.ssr, { hmr: false })
}

/** 關掉 App 再打開：數據照舊，代碼全新載入 */
export const reopen = (phone) => newPhone(null, phone)

export async function closePhone() {
  await runner?.close()
  await server?.close()
}

/** 一部新手機。old(factory)：App 打開之前先放進舊版數據庫（測升級用）；same：不是新手機，是關掉 App 再打開（數據照舊） */
export async function newPhone(old, same) {
  await boot()
  const idb = same?.idb ?? new fake.IDBFactory()
  put('indexedDB', idb)
  const store = same?.saved ?? new Map()
  const ls = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) }
  put('localStorage', ls)
  put('sessionStorage', g.localStorage)
  await old?.(idb)
  runner.clearCache()
  const load = (n) => runner.import(`/src/lib/${n}.ts`)
  const [db, stamps, lit, backup, photos, backfill, testData, range, catalog, friends, progress] = await Promise.all(
    ['db', 'stamps', 'lit', 'backup', 'photos', 'backfill', 'testData', 'range', 'catalog', 'friends', 'progress'].map(load),
  )
  /** 直接看數據庫裏某個表有甚麼（不經 App 的記憶體） */
  const rows = (name) => db.transact([name], 'readonly', ([s], done) => { s.getAll().onsuccess = (e) => done(e.target.result) })
  const write = (name, list) => db.transact([name], 'readwrite', ([s], done) => { done(); for (const x of list) s.put(x) })
  /** 同一個測試裏有幾部手機時：輪到這部用（它自己的 localStorage 和數據庫） */
  const use = () => { put('localStorage', ls); put('indexedDB', idb) }
  return { idb, db, stamps, lit, backup, photos, backfill, testData, range, catalog, friends, progress, rows, write, use, saved: store }
}

/** 用舊版本的樣子建一個數據庫 */
export const oldDb = (version, build, fill) => (idb) =>
  new Promise((ok, no) => {
    const r = idb.open('light-up-hk', version)
    r.onupgradeneeded = () => build(r.result)
    r.onerror = () => no(r.error)
    r.onsuccess = () => {
      const d = r.result
      const t = d.transaction([...d.objectStoreNames], 'readwrite')
      fill(t)
      t.oncomplete = () => { d.close(); ok() }
      t.onerror = () => no(t.error)
    }
  })
