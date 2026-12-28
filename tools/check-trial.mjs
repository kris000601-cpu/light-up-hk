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
async function run(name, { old, entry, book, offline, play, early, fresh }, n) {
  let root = old ? OLD : NEW
  let down = false
  if (SHOT) early = false // 留畫面時會先等動畫演完，就沒有「途中」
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
  const p = spawn(ch, ['--headless=new', `--user-data-dir=${dir}`, `--remote-debugging-port=${port}`, '--no-first-run', '--mute-audio', '--use-angle=d3d11', '--ignore-gpu-blocklist', 'about:blank'], { stdio: 'ignore' })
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
    if (fresh && LIVE) return `${name}：跳過（要兩個本機版本互換，對着網上測不到）`
    if (fresh) { // 存着上一版 3D，出了新版，一打開就碰畫面：都要是最新那版；之後斷網也打得開
      const js = `[...document.scripts].map((s)=>s.src.split('/').pop()).find((s)=>s.startsWith('index-'))`
      const want = fs.readFileSync(path.join(NEW, 'check/3d/index.html'), 'utf8').match(/index-[\w-]+\.js/)[0]
      root = OLD
      await send('Page.navigate', { url: U + entry })
      await until(`(await navigator.serviceWorker.getRegistration())?.active?.state==='activated'&&!!navigator.serviceWorker.controller`)
      await wait(1500)
      const was = await ev(`return ${js}`)
      root = NEW
      await send('Page.navigate', { url: U + entry })
      await until(`!!q('button[aria-label^="讀取位置"]')`)
      await press(`q('button[aria-label^="讀取位置"]')`)
      const now = await ev(`return ${js}`)
      await wait(3500)
      const stay = await ev(`return !!q('.home-slot button')`)
      await until(`!!q('.city.up')`, 15000)
      // 引擎和沙盤的數據都存好了（後台存，約幾秒）
      const kept = await until(`(await (await caches.open('city')).keys()).length>=3&&(await (await caches.open('pop')).keys()).filter((r)=>r.url.includes('engine-')).length>=2`, 12000)
      await wait(500)
      down = true
      await send('Page.navigate', { url: U + entry })
      const off = await until(`!!q('.city.up')&&${js}`, 15000) // 斷網也要是沙盤，不是後備的舊首頁
      return `${name}：${was === want ? '（兩版一樣，測不到）' : now === want ? '✓ 是最新版' : '✗ 還是舊版'}，用着時沒有跳走${stay ? '✓' : '✗'}，斷網${off === want ? '✓' : `✗ ${off}（存好了：${kept}）`}`
    }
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
    let first = ''
    if (offline && !LIVE) { // 上網看過一次，斷網再開
      await until(`(await navigator.serviceWorker.getRegistration())?.active?.state==='activated'&&!!navigator.serviceWorker.controller`)
      await ev(`await fetch(location.pathname+'pop/s005/still.webp?v=2')`)
      first = (await flow()) + '；斷網後 '
      await wait(2500)
      down = true
      await send('Page.navigate', { url: U + entry })
      await until(`!!${DOT}`)
      await wait(1000)
    }
    return `${name}：${first}${await flow()}${logs.length ? ' ⚠ ' + logs.join(' / ').slice(0, 300) : ''}`

    async function shot(k) {
      const d = (await send('Page.captureScreenshot', { format: 'jpeg', quality: 80 })).result?.data
      if (d) fs.writeFileSync(path.join(SHOT, `trial-${n}-${k}.jpg`), Buffer.from(d, 'base64'))
    }
    // 每個 Chrome 只把玩一次：兩指之後再換頁，隱藏 Chrome 就不再把觸摸送進網頁（跟我們的代碼無關）
    // 動畫完了之後把玩：一指拖 = 轉，兩指 = 放大，連按兩下 = 還原，按電車 = 再開一圈（引擎的狀態由 ?popdebug=1 露出來）
    async function hands() {
      const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) })
      const look = () => ev(`const p=window.__pop;return {az:p.az,el:p.el,k:p.k,run:p.running,touching:p.touching}`)
      const drag = async (from, to) => {
        await touch('touchStart', from(0))
        for (let i = 1; i <= 12; i++) { await touch('touchMove', from(i / 12)); await wait(16) }
        await touch('touchEnd', [])
        await wait(to ?? 700)
      }
      // 動畫途中就碰：按、拖、兩指、一隻手指一直按着，都不可以弄壞之後的把玩
      const mid = []
      if (early) {
        const T = () => ev(`return window.__pop.T`)
        await touch('touchStart', [[200, 300]]); await touch('touchEnd', [])
        // 途中：手指按着時輕輕讓一讓，放手彈回
        const nudge = async (from) => {
          await touch('touchStart', from(0))
          for (let i = 1; i <= 10; i++) { await touch('touchMove', from(i / 10)); await wait(16) }
          const v = await look()
          await touch('touchEnd', [])
          await wait(900)
          const w = await look()
          mid.push([v.az, v.k, w.az, w.k].map((x) => +x.toFixed(2)))
        }
        await nudge((k) => [[120 + 150 * k, 420]])
        await nudge((k) => [[165 - 70 * k, 420], [225 + 70 * k, 420]])
        while ((await T()) < 5) await wait(100)
        await touch('touchStart', [[200, 300]]) // 一直按到動畫完
        await wait(500)
      }
      await until(`window.__pop&&!window.__pop.running&&!window.__pop.first`, 20000)
      let soon = ''
      if (early) {
        await wait(150)
        const v = await look()
        for (let i = 1; i <= 10; i++) { await touch('touchMove', [[200 + 12 * i, 300]]); await wait(16) }
        const w = await look()
        await touch('touchEnd', [])
        await wait(900)
        await ev(`window.__pop.reset()`)
        await wait(800)
        const [a, b] = mid
        soon = `途中碰：輕輕讓${a[0] && Math.abs(a[0]) < 0.45 && b[1] > 1.02 && b[1] < 1.2 ? '✓' : '✗'} 放手彈回${!a[2] && b[3] === 1 ? '✓' : '✗'} 一直按到動畫完就接手${Math.abs(w.az - v.az) > 0.2 ? '✓' : '✗'}；完了之後 `
      }
      await wait(300)
      await ev(`window.__n=0;window.addEventListener('touchmove',()=>window.__n++,true)`)
      const a = await look()
      await drag((k) => [[120 + 150 * k, 420 + 40 * k]])
      const b = await look()
      await drag((k) => [[195 - 30 - 70 * k, 420], [195 + 30 + 70 * k, 420]])
      const c = await look()
      if (SHOT) await shot('hands')
      for (let i = 0; i < 2; i++) { await touch('touchStart', [[60, 120]]); await touch('touchEnd', []); await wait(90) }
      await wait(900)
      const d = await look()
      const at = await ev(`const p=window.__pop;for(let y=300;y<760;y+=6)for(let x=20;x<370;x+=6)if(p.hitTram(x,y))return [x,y]`)
      if (at) { await wait(400); await touch('touchStart', [at]); await touch('touchEnd', []); await wait(400) }
      const e = await look()
      const yes = (v) => (v ? '✓' : '✗')
      if (!(await ev(`return window.__n`))) return '（工具沒把觸摸送進網頁，這次不算）'
      return `${soon}轉${yes(Math.abs(b.az - a.az) > 0.2)} 放大${yes(c.k > b.k * 1.5)} 還原${yes(Math.abs(d.k - 1) < 0.01 && Math.abs(d.az) < 0.01 && c.k > 1.5)} 按電車${yes(e.run)}${e.touching ? '（手指放了，書還以為按着）' : ''}`
    }
    async function flow() {
    // 3D 版：沙盤出來、紅點滑到位才按
    if (book) await until(`!!q('.city.up')`, 20000), await wait(1200)
    STEP(n, '按點 ' + (await ev(`return location.href+' '+!!(${DOT})`)) + ' ' + logs.join('/').slice(0, 300))
    await press(DOT)
    await until(`!!q('.home-slot button[aria-label^="你已到達"]')`, 15000)
    await wait(book ? 2200 : 2600) // 等長條章浮現完
    await press(`[...document.querySelectorAll('.home-slot button')].find((b)=>(b.getAttribute('aria-label')||'').startsWith('你已到達'))`)
    STEP(n, '蓋章頁')
    await wait(900)
      if (await ev(`return !!q('.warn-body')`)) return '被「先加到主畫面」擋住'
      if (book) await until(`!!q('.pop-over .pop-ready')`)
      // 按到蓋好才放手：隱藏 Chrome 第一次畫章紋很慢（每格約 0.3 秒），真手機 0.7 秒就好
      await press(`q('.sp-hit')`, `!!q('.sp-stage.ph-done')`)
      STEP(n, '蓋好')
      const t0 = Date.now()
      const up = await until(`!!q('.pop-over.is-live .pop-canvas')`, book ? 9000 : 3500)
      const t1 = Date.now() - t0
      if (up && SHOT) await shot('pop')
      await wait(1500)
      if (up && SHOT) { await shot('up'); await wait(11000); await shot('end') }
      const seen = up ? `放手 ${(t1 / 1000).toFixed(1)} 秒內接手` : `停在蓋章頁，沒有立體書（${await ev(`return q('.sp-stage')?.className+'，立體書元件 '+document.querySelectorAll('.pop-over').length`)}）`
      const did = up && !down && play === 'stamp' ? '；把玩 ' + (await hands()) : ''
      STEP(n, '印章冊')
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
      let play2 = ''
      if (up && play === 'album') {
        // 直接在那一頁上轉；按一下 = 放大到整個畫面
        await until(`!!q('.pop-live.on')&&!!window.__pop`)
        await wait(600)
        const r = await ev(`const r=q('.pop-sheet').getBoundingClientRect();return [r.x+r.width*0.62,r.y+r.height*0.3]`)
        const t = (type, x) => send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: r[1] }] })
        await t('touchStart', r[0])
        for (let i = 1; i <= 10; i++) { await t('touchMove', r[0] - 7 * i); await wait(16) }
        await t('touchEnd')
        await wait(900)
        const v = await ev(`return {az:window.__pop.az,full:!!q('.pop-over'),title:q('.pv-title')?.textContent}`)
        const on = Math.abs(v.az) > 0.2 && !v.full && v.title === '堅尼地城海旁'
        await t('touchStart', r[0]); await wait(40); await t('touchEnd')
        const grown = await until(`!!q('.pop-over.is-page .pop-canvas')`, 4000)
        await wait(1200)
        play2 = `，頁裏直接轉${on ? '✓' : '✗'} 按一下放大到整個畫面${grown ? '✓' : '✗'}，` + (await hands())
      }
      const page = await ev(`return q('.pop-sheet img')?.naturalWidth?'那一頁是立體書':q('.pv .paper')?'那一頁是章':'沒有那一頁 '+document.body.innerText.slice(0,80)`)
      const dbs = await ev(`return (await indexedDB.databases()).map((d)=>d.name).filter((x)=>x.startsWith('light')).join('、')`)
      await send('Page.navigate', { url: U + entry })
      await until(`!!${DOT}`)
      await wait(800)
      return `${seen}${did}；印章冊${page}${play2}；資料庫 ${dbs}`
    }
  } finally {
    p.kill()
    srv.close()
    srv.closeAllConnections()
  }
}
// 三個情況互不相干，一起跑
const STEP = process.env.STEP ? (n, m) => console.log(((performance.now() / 1000) | 0) + 's', n, m) : () => {}
const kill = setTimeout(() => { console.log('超時'); kids.forEach((k) => k.kill()); process.exit(1) }, 100000)
const all = [
  ['正式版（存着上一版，經 try.html 換新）', { old: true, entry: 'check/try.html?at=s005' }],
  ['3D 版（存着上一版正式版）', { old: true, entry: 'check/3d/?popdebug=1', book: true, play: 'stamp', early: true }],
  ['3D 版（第一次開，之後斷網再蓋一次）', { entry: 'check/3d/?popdebug=1', book: true, offline: true, play: 'album' }],
  ['3D 版（存着上一版 3D，一打開就碰）', { entry: 'check/3d/', fresh: true }],
]
// ONLY=2 = 只跑第二個（量「放手到彈開」要多久時用：三個一起跑會互相拖慢）
await Promise.all(all.map(async ([name, o], i) => (process.env.ONLY && +process.env.ONLY !== i + 1) || console.log(await run(name, o, i + 1).catch((e) => `${name}：出錯 ${e.message}`))))
clearTimeout(kill)
process.exit(0)
