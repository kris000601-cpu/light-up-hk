// 重演「手機裏存着上一版，再打開正式版 / 3D 版」：獨立的隱藏 Chrome 扮 iPhone Safari，真的觸摸。約 40 秒
// 用法：node tools/check-trial.mjs <chrome.exe> <舊版 dist> <新版 dist> <放臨時文件的資料夾>
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
const [ch, OLD, NEW, tmp] = process.argv.slice(2)
const B = '/light-up-hk/'
// LIVE=https://…/light-up-hk/ = 直接測已上線的網址（不測斷網；兩個 dist 隨便填）；SHOT=資料夾 = 留幾張畫面
const { LIVE, SHOT } = process.env
const TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1'

const kids = []
async function run(name, { old, entry, book, offline }, n) {
  let root = old ? OLD : NEW
  let down = false
  const srv = http.createServer((q, s) => {
    if (down) return q.socket.destroy()
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname)
    if (!p.startsWith(B)) return s.writeHead(404).end()
    p = p.slice(B.length)
    if (!p || p.endsWith('/')) p += 'index.html'
    const f = path.join(root, p)
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) return s.writeHead(404).end()
    s.writeHead(200, { 'content-type': TYPE[path.extname(f)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(fs.readFileSync(f))
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  const U = LIVE || `http://localhost:${srv.address().port}${B}`
  const port = 9400 + n
  const dir = path.join(tmp, `trial-${process.pid}-${n}`)
  const p = spawn(ch, ['--headless=new', `--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
  kids.push(p)
  try {
    let t
    for (let i = 0; i < 60 && !t; i++) { await wait(250); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page') } catch {} }
    const ws = new WebSocket(t.webSocketDebuggerUrl)
    await new Promise((r) => (ws.onopen = r))
    let id = 0
    const pend = new Map()
    const logs = []
    ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') logs.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); pend.get(m.id)?.(m); pend.delete(m.id) }
    const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); setTimeout(() => r({}), 4000) })
    const ev = async (x) => (await send('Runtime.evaluate', { expression: `(async()=>{const q=(s)=>document.querySelector(s);${x}})()`, awaitPromise: true, returnByValue: true })).result?.result?.value
    const until = async (x, ms = 12000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(100)) { const v = await ev(`return ${x}`).catch(() => null); if (v) return v } return null }
    const press = async (sel, done) => {
      const r = await until(`(()=>{const n=${sel};if(!n)return null;const r=n.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`)
      if (!r) return false
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: r[0], y: r[1] }] })
      if (done) await until(done, 6000)
      else await wait(60)
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
      return true
    }
    STEP(n, 'chrome 開了')
    await send('Page.enable'); await send('Runtime.enable')
    await send('Emulation.setUserAgentOverride', { userAgent: UA, platform: 'iPhone' })
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true })
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
    if (old) {
      await send('Page.navigate', { url: U })
      await until(`(await navigator.serviceWorker.getRegistration())?.active?.state==='activated'&&!!navigator.serviceWorker.controller`)
      STEP(n, '舊版存好 ' + (await ev(`return location.href+' '+navigator.serviceWorker?.controller?.state+' '+document.documentElement.outerHTML.length`)))
      root = NEW
    }
    await send('Page.navigate', { url: U + entry })
    STEP(n, '開 ' + entry)
    const DOT = `q('button[aria-label^="讀取位置"]')`
    await until(`!location.pathname.includes('try')&&!!${DOT}`, 20000)
    await wait(1500)
    if (offline && !LIVE) { // 上網看過一次，斷網再開
      await until(`(await navigator.serviceWorker.getRegistration())?.active?.state==='activated'&&!!navigator.serviceWorker.controller`)
      await ev(`await fetch(location.pathname+'pop/s005/still.webp?v=1')`)
      await flow()
      await wait(2500)
      down = true
      await send('Page.navigate', { url: U + entry })
      await until(`!!${DOT}`)
      await wait(1000)
    }
    return `${name}：${await flow()}${logs.length ? ' ⚠ ' + logs.join(' / ').slice(0, 300) : ''}`

    async function shot(k) {
      const d = (await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).result?.data
      if (d) fs.writeFileSync(path.join(SHOT, `trial-${n}-${k}.jpg`), Buffer.from(d, 'base64'))
    }
    async function flow() {
    STEP(n, '按點 ' + (await ev(`return location.href+' '+!!(${DOT})`)) + ' ' + logs.join('/').slice(0, 300))
    await press(DOT)
    await wait(3500) // 等長條章浮現完
    await press(`[...document.querySelectorAll('.home-slot button')].find((b)=>(b.getAttribute('aria-label')||'').startsWith('你已到達'))`)
    await wait(900)
      if (await ev(`return !!q('.warn-body')`)) return '被「先加到主畫面」擋住'
      if (book) await until(`!!q('.pop-over .pop-ready')`)
      // 按到蓋好才放手：隱藏 Chrome 第一次畫章紋很慢（每格約 0.3 秒），真手機 0.7 秒就好
      await press(`q('.sp-hit')`, `!!q('.sp-stage.ph-done')`)
      const t0 = Date.now()
      const up = await until(`!!q('.pop-over.is-live .pop-canvas')`, book ? 9000 : 3500)
      const t1 = Date.now() - t0
      if (up && SHOT) await shot('pop')
      await wait(1500)
      if (up && SHOT) { await shot('up'); await wait(11000); await shot('end') }
      const seen = up ? `放手 ${(t1 / 1000).toFixed(1)} 秒內彈開` : `停在蓋章頁，沒有立體書（${await ev(`return q('.sp-stage')?.className+'，立體書元件 '+document.querySelectorAll('.pop-over').length`)}）`
      // 印章冊那一頁
      await send('Page.navigate', { url: 'about:blank' })
      if (down) return seen
      await send('Page.navigate', { url: U + entry })
      await until(`!location.pathname.includes('try')&&!!${DOT}`, 20000)
      await wait(1000)
      await ev(`[...document.querySelectorAll('button')].find((b)=>b.innerText.trim()==='印章冊').click()`)
      await until(`!!q('.pv .paper')`, 5000)
      await wait(800)
      if (SHOT) await shot('book')
      const page = await ev(`return q('.pop-sheet img')?.naturalWidth?'那一頁是立體書':q('.pv .paper')?'那一頁是章':'沒有那一頁 '+document.body.innerText.slice(0,80)`)
      const dbs = await ev(`return (await indexedDB.databases()).map((d)=>d.name).filter((x)=>x.startsWith('light')).join('、')`)
      await send('Page.navigate', { url: U + entry })
      await until(`!!${DOT}`)
      await wait(800)
      return `${seen}；印章冊${page}；資料庫 ${dbs}`
    }
  } finally {
    p.kill()
    srv.close()
    srv.closeAllConnections()
  }
}
// 三個情況互不相干，一起跑
const STEP = process.env.STEP ? (n, m) => console.log(((performance.now() / 1000) | 0) + 's', n, m) : () => {}
const kill = setTimeout(() => { console.log('超時'); kids.forEach((k) => k.kill()); process.exit(1) }, 60000)
const all = [
  ['正式版（存着上一版，經 try.html 換新）', { old: true, entry: 'check/try.html?at=s005' }],
  ['3D 版（存着上一版正式版）', { old: true, entry: 'check/3d/', book: true }],
  ['3D 版（第一次開，之後斷網再蓋一次）', { entry: 'check/3d/', book: true, offline: true }],
]
// ONLY=2 = 只跑第二個（量「放手到彈開」要多久時用：三個一起跑會互相拖慢）
await Promise.all(all.map(async ([name, o], i) => (process.env.ONLY && +process.env.ONLY !== i + 1) || console.log(await run(name, o, i + 1).catch((e) => `${name}：出錯 ${e.message}`))))
clearTimeout(kill)
process.exit(0)
