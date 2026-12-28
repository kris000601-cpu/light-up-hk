// 印章冊裏的立體書逐條測（隱藏 Chrome，真的觸摸）：頁裏轉 / 放大 / 還原 / 電車、放大到整個畫面再返回、旁邊的紙照舊翻頁、看不見就停
// 用法（先 npm run dev:3d；a、b 兩半可以同時跑，各約 40 秒；同時跑多過兩個會太擠而超時）：
//   node tools/check-album.mjs <chrome.exe> <放臨時文件的資料夾> <a|b> [網址 = http://localhost:5176/] [寬] [高]
// 畫面排成一張 page-a.jpg / page-b.jpg；DPR=3 = 手機的清晰度
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const [ch, S, part, U = 'http://localhost:5176/', W = '390', H = '844'] = process.argv.slice(2)
const out = `page-${part}.jpg`
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const port = 9600 + (process.pid % 300)
const p = spawn(ch, ['--headless=new', `--user-data-dir=${S}/strip-${process.pid}`, `--remote-debugging-port=${port}`, '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
const shots = []
const kill = setTimeout(async () => { console.log('逾時'); p.kill(); process.exit(1) }, 75000)
let t
for (let i = 0; i < 60 && !t; i++) { await wait(200); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page') } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl)
await new Promise((r) => (ws.onopen = r))
let id = 0
const pend = new Map()
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.method === 'Runtime.exceptionThrown') console.log('⚠', (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text).slice(0, 300)); if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) console.log('console', m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 300)); pend.get(m.id)?.(m); pend.delete(m.id) }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (x) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{const q=(s)=>document.querySelector(s);${x}})()`, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) console.log('ev', r.result.exceptionDetails.exception?.description?.slice(0, 200)); return r.result?.result?.value }
const until = async (x, ms = 7000) => { for (const t0 = Date.now(); Date.now() - t0 < ms; await wait(50)) { const v = await ev(`return ${x}`); if (v) return v } console.log('等不到', x.slice(0, 120)); p.kill(); process.exit(1) }
const shot = async (n) => shots.push([n, (await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 })).result.data])
const touch = (type, pts) => send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, i], k) => ({ x, y, id: i ?? k })) })
const slide = async (f, n = 12, up = true) => { await touch('touchStart', f(0)); for (let i = 1; i <= n; i++) { await touch('touchMove', f(i / n)); await wait(16) } if (up) await touch('touchEnd', []) }
const tap = async (x, y) => { await touch('touchStart', [[x, y]]); await wait(40); await touch('touchEnd', []) }
const look = () => ev(`const b=window.__pop;return {az:+b.az.toFixed(3),el:+b.el.toFixed(3),k:+b.k.toFixed(2),run:b.running,asleep:b.asleep,inline:b.inline,full:!!q('.pop-over.is-page'),title:q('.pv-title')?.textContent,y:Math.round(scrollY+(q('.app-main')?.scrollTop||0)),n:document.querySelectorAll('canvas.pop-canvas').length}`)
const say = (n, ok, x) => console.log(ok ? '✓' : '✗', n, ok ? '' : JSON.stringify(x))
await send('Page.enable'); await send('Runtime.enable')
await send('Emulation.setDeviceMetricsOverride', { width: +W, height: +H, deviceScaleFactor: +(process.env.DPR || 1), mobile: true })
await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 })
await send('Page.navigate', { url: U + '?mock=1&many=1&anim=1&tab=book&page=s005&popdebug=1' })
const R = await until(`(()=>{const n=q('.pop-sheet img');if(!n||!n.naturalWidth)return null;const r=n.getBoundingClientRect();return r.width?[r.x,r.y,r.width,r.height]:null})()`)
await until(`q('.pv-title')?.textContent==='堅尼地城海旁'`)
const at = (u, v) => [R[0] + R[2] * u, R[1] + R[3] * v]
const t0 = Date.now()
// 未造好就按着拖
const [hx, hy] = at(0.6, 0.5)
await touch('touchStart', [[hx, hy]])
for (let i = 1; i <= 6; i++) { await touch('touchMove', [[hx - 5 * i, hy]]); await wait(16) }
await shot('圖')
await until(`!!q('.pop-live.on')&&!!window.__pop`)
console.log('造好', Date.now() - t0, 'ms')
await wait(60)
for (let i = 1; i <= 10; i++) { await touch('touchMove', [[hx - 30 - 6 * i, hy]]); await wait(16) }
let a = await look()
say('未造好就按着，造好接着跟手', a.az > 0.1 && !a.full && a.title === '堅尼地城海旁', a)
await wait(150)
await touch('touchEnd', [])
await wait(500)
await ev(`window.__pop.reset()`); await wait(900)
// 圖和真書疊得準不準
await until(`!window.__pop.running`)
await ev(`window.__pop.sleep(true);const b=window.__pop;b.clock=0;b.pose(b.T);b.draw(true)`)
await shot('真書')
await ev(`q('.pop-live').style.visibility='hidden';for(const n of document.querySelectorAll('.pop-sheet > *')){n.style.opacity=1;n.style.transition='none'}`)
await wait(80)
await shot('那張圖')
await ev(`q('.pop-live').style.visibility='';for(const n of document.querySelectorAll('.pop-sheet > *')){n.style.opacity='';n.style.transition=''};window.__pop.sleep(false)`)
const [bx, by] = at(0.62, 0.3)
const T = '堅尼地城海旁'
const [ex, ey] = [R[0] - 14, R[1] + 40]
let was
const home = async () => { await ev('const b=window.__pop;b.resetting=0;b.az=b.el=b.vaz=b.vel=b.px=b.py=0;b.k=1;b.applyCamera()'); await wait(400) }
const twice = async (x, y) => { for (let i = 0; i < 2; i++) { await touch('touchStart', [[x, y]]); await touch('touchEnd', []) } }
if (part === 'a') {
await slide((k) => [[bx - 90 * k, by]]); await wait(600)
a = await look(); say('書上橫拖 = 轉，不翻頁', Math.abs(a.az) > 0.2 && a.title === T, a)
await shot('轉了')
was = a
await slide((k) => [[bx - 70 * k, by]]); await wait(600)
a = await look(); say('在書轉開了的空位再拖 = 照樣轉', Math.abs(a.az - was.az) > 0.2 && a.title === T, a)
await home()
await slide((k) => [[bx, by + 80 * k]]); await wait(500)
a = await look(); say('書上直拖 = 俯仰，不捲頁', Math.abs(a.el) > 0.1 && a.y === 0, a)
await twice(bx, by); await wait(1000)
a = await look(); say('連按兩下 = 還原，不放大', Math.abs(a.el) < 0.02 && !a.full, a)
await slide((k) => [[bx - 20 - 40 * k, by + 60], [bx + 20 + 40 * k, by + 60]]); await wait(400)
a = await look(); say('兩指 = 放大', a.k > 1.5 && a.title === T, a)
await shot('放大')
await twice(bx, by); await wait(1000)
a = await look(); say('放大後連按兩下 = 還原', a.k === 1 && !a.full, a)
await home()
await touch('touchStart', [[ex, ey, 0]]); await wait(30)
await touch('touchStart', [[ex, ey, 0], [bx, by, 1]])
for (let i = 1; i <= 10; i++) { await touch('touchMove', [[ex, ey, 0], [bx + 6 * i, by, 1]]); await wait(16) }
await touch('touchEnd', [[ex, ey, 0]]); await wait(30); await touch('touchEnd', []); await wait(500)
a = await look(); say('先按紙、後按書，兩指 = 放大，放手不翻頁', a.k > 1.1 && a.title === T && !a.full, a)
await home()
} else {
await home()
const tram = () => ev(`const b=window.__pop,r=b.host.getBoundingClientRect(),v=b.tram.position.clone();v.y=1;v.project(b.cam);return [r.x+(v.x+1)/2*r.width,r.y+(1-v.y)/2*r.height]`)
await tap(...(await tram())); await wait(500)
a = await look(); say('按電車 = 開，不放大', a.run && !a.full, a)
await home()
await slide((k) => [[bx - 40 * k, by]]); await wait(900)
was = await look()
await tap(bx, by); a = await look(); await until(`!!q('.pop-over.is-page')`)
await wait(130); await shot('放大中'); await wait(700)
let b2 = await look(); say('轉過後按一下：放大到整個畫面，角度留着', !a.full && b2.full && !b2.inline && Math.abs(b2.az - was.az) < 0.03 && b2.n === 1, [a, b2, was])
await shot('整個畫面')
await slide((k) => [[140 + 110 * k, 420]]); await wait(700)
await slide((k) => [[180 - 40 * k, 500], [220 + 40 * k, 500]]); await wait(300)
a = await look(); was = a; say('整個畫面照樣轉、放大', Math.abs(a.az - b2.az) > 0.1 && a.k > 1.2, a)
await shot('整個畫面放大')
await ev(`q('.pop-back').click()`); await wait(150); await shot('縮回中'); await wait(120); await shot('縮回中2'); await until(`!q('.pop-over.is-page')`); await wait(200)
a = await look(); say('返回 = 縮回原位，角度留着，不放大', !a.full && a.inline && Math.abs(a.az - was.az) < 0.05 && a.k === 1 && a.title === T, [a, was])
await shot('回來')
await slide((k) => [[bx - 60 * k, by]]); await wait(500)
a = await look(); say('回來之後照樣轉得動', Math.abs(a.az - was.az) > 0.1, a)
await home(); await wait(500)
await tap(bx, by); a = await until(`!!q('.pop-over.is-page')`, 1500); say('沒轉過：按一下就放大', a)
await wait(100); await ev('history.back()'); a = await until(`!q('.pop-over.is-page')&&!!window.__pop.inline`, 3000); say('還在放大途中就返回：好好回到頁裏', a)
await wait(300); await shot('途中返回')
await ev(`q('.page').scrollTop=0`)
await ev(`const s=q('.pop-sheet-box').style;s.top='-1500px';s.position='relative'`); await wait(300)
a = await look(); say('捲走了看不見 = 停', a.asleep, a)
await ev(`q('.pop-sheet-box').style.top='';q('.pop-sheet-box').style.position=''`); await wait(300)
a = await look(); say('捲回來 = 醒', !a.asleep, a)
await ev(`q('.turn-corner').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:0}))`); await wait(1500)
a = await look(); say('翻到相片那面 = 停', a.asleep, a)
await shot('相片')
await ev(`q('.turn-corner').dispatchEvent(new MouseEvent('click',{bubbles:true,detail:0}))`); await wait(1500)
a = await look(); say('翻回來 = 醒', !a.asleep, a)
await slide((k) => [[ex - 20 + 80 * k, ey + 3 * k]]); await wait(500)
a = await ev(`return {title:q('.pv-title')?.textContent,n:document.querySelectorAll('canvas.pop-canvas').length}`); say('書旁邊的紙上橫掃 = 翻頁，書收走了', a.title && a.title !== T && a.n === 0, a)
for (let i = 0; i < 7; i++) { await ev(`q('.flip-btn[aria-label="${i % 2 ? '上一頁' : '下一頁'}"]')?.click()`); await wait(90) }
await wait(2500)
a = await ev(`return {title:q('.pv-title')?.textContent,n:document.querySelectorAll('canvas.pop-canvas').length}`); say('來回快翻之後只有一本書', a.n === (a.title === T ? 1 : 0), a)
}
const w = Math.floor(1600 / 6) - 6
fs.writeFileSync(`${S}/page.html`, `<meta charset=utf-8><body style="margin:0;background:#fff;font:700 15px 'Microsoft YaHei';display:grid;grid-template-columns:repeat(6,${w}px);gap:6px">${shots.map(([n, d]) => `<div style="position:relative"><img width=${w} src="data:image/jpeg;base64,${d}"><b style="position:absolute;left:30%;top:3px;background:#fffc">${n}</b></div>`).join('')}`)
await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: Math.ceil(Math.ceil(shots.length / 6) * (w * +H / +W + 6)), deviceScaleFactor: 1, mobile: false })
await send('Page.navigate', { url: `file:///${S}/page.html` })
await wait(700)
fs.writeFileSync(`${S}/${out}`, Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 86 })).result.data, 'base64'))
shots.forEach(([n, d]) => fs.writeFileSync(`${S}/pg-${n}.jpg`, Buffer.from(d, 'base64')))
clearTimeout(kill); p.kill(); process.exit(0)
