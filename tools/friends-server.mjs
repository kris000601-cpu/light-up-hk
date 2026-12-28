// 朋友功能（M5）的本機試用：假 Supabase（真的 Postgres，見 tests/friends-db.mjs）+ 開發伺服器，資料只在記憶體裏，關掉就沒有。
//   npm run friends        → http://localhost:5174/ ，朋友功能是開着的；http://b.localhost:5174/ 是另一部手機（分開存）
// 另外有 POST /down（{"down":true}）假裝斷線、POST /sql 直接看數據庫，只給檢查用；只聽本機。
import http from 'node:http'
import { createServer } from 'vite'
import { newDb, rpc } from '../tests/friends-db.mjs'

const PORT = 5175
const db = await newDb()
let down = false
http
  .createServer(async (req, res) => {
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'content-type': 'application/json' }
    if (req.method === 'OPTIONS') return res.writeHead(204, headers).end()
    let body = ''
    for await (const x of req) body += x
    const reply = (status, v) => res.writeHead(status, headers).end(JSON.stringify(v ?? null))
    try {
      const args = body ? JSON.parse(body) : {}
      if (req.url === '/down') return reply(200, { down: (down = !!args.down) })
      if (req.url === '/sql') return reply(200, (await db.query(args.sql)).rows)
      if (down) return reply(503, { message: 'down' })
      if (req.headers.apikey !== 'sb_publishable_local') return reply(401, { message: 'no key' })
      reply(200, await rpc(db, req.url.replace('/rest/v1/rpc/', ''), args))
    } catch (e) {
      reply(400, { message: String(e.message) })
    }
  })
  .listen(PORT, '127.0.0.1')

process.env.VITE_FRIENDS_URL = `http://localhost:${PORT}`
process.env.VITE_FRIENDS_KEY = 'sb_publishable_local'
// 網址加 ?ua=ios：假裝是 iPhone 的 Safari（看「先加到主畫面」那一版）
const ios = {
  name: 'fake-ios',
  transformIndexHtml: () => [{ tag: 'script', injectTo: 'head-prepend', children: `if(/[?&]ua=ios/.test(location.search))Object.defineProperty(navigator,'userAgent',{get:()=>'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1'})` }],
}
const vite = await createServer({ plugins: [ios], server: { port: 5174, strictPort: true } })
await vite.listen()
vite.printUrls()
