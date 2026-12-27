// 上線後自查：用獨立的隱藏 Chrome 開正式網址（不碰 Chris 的 Chrome）→ 離線功能、每秒幾格、斷網重開、有沒有報錯；約 25 秒
// 用法：node design/popup/live.mjs "C:/Program Files/Google/Chrome/Application/chrome.exe" <放臨時文件的資料夾>
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const [ch, sp] = process.argv.slice(2), port = 9377
const URL_ = 'https://kris000601-cpu.github.io/light-up-hk/?pop=s005&popdebug=1'
const p = spawn(ch, ['--headless=new', `--user-data-dir=${sp}/chrome-test`, `--remote-debugging-port=${port}`, '--no-first-run', '--mute-audio', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' })
const kill = setTimeout(() => { console.log('timeout'); p.kill(); process.exit(1) }, 80000)
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
let t; for (let i = 0; i < 40 && !t; i++) { await wait(250); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page') } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r))
let id = 0; const pend = new Map(), logs = []
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { pend.get(m.id)?.(m); pend.delete(m.id) } else if (m.method === 'Runtime.exceptionThrown') logs.push('EXC ' + m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description ?? '')); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') logs.push('ERR ' + m.params.args.map((a) => a.value ?? a.description).join(' ')) }
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
const ev = async (expression) => { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }); return r.result?.result?.value ?? JSON.stringify(r.result?.exceptionDetails?.exception?.description ?? r) }
await send('Runtime.enable'); await send('Network.enable'); await send('Page.enable')
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
const ready = `(async()=>{for(let i=0;i<60;i++){if(document.querySelector('.pop-ready'))return 'ready '+i*250+'ms';await new Promise(r=>setTimeout(r,250))}return 'not ready '+document.querySelector('.pop')?.className})()`
await send('Page.navigate', { url: URL_ }); await wait(1500); console.log('first', await ev(ready)); await wait(3000)
console.log('sw', await ev(`(async()=>{const r=await navigator.serviceWorker.getRegistration();return JSON.stringify([r?.active?.state,!!navigator.serviceWorker.controller,await caches.keys()])})()`))
await send('Page.navigate', { url: URL_ }); await wait(1500); console.log('second', await ev(ready)); await wait(1500)
console.log('cache', await ev(`(async()=>{const c=await caches.open('pop');return (await c.keys()).length})()`))
// 真正播一次，邊播邊數格
await ev(`__pop.open()`)
for (const s of [1, 3, 5, 8, 13]) { const n = await ev(`(async()=>{const f0=__pop.frame,T0=__pop.debug.T,t0=performance.now();while(__pop.debug.T<${s}&&performance.now()-t0<9000)await new Promise(r=>setTimeout(r,30));const dt=(performance.now()-t0)/1000;return JSON.stringify({T:+__pop.debug.T.toFixed(2),fps:Math.round((__pop.frame-f0)/dt),real:+dt.toFixed(2),ratio:__pop.debug.ratio})})()`); console.log(n) }
await wait(2500); console.log('end', await ev(`JSON.stringify([__pop.running,+__pop.debug.lit.toFixed(2),__pop.sound.ctx?.state])`))
const shot = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(`${sp}/live.png`, Buffer.from(shot.result.data, 'base64'))
// 斷網再開
await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 })
await send('Page.navigate', { url: URL_ }); await wait(1500); console.log('offline', await ev(ready), await ev('navigator.onLine'))
console.log('logs', logs.length, logs.slice(0, 5).join('\n'))
clearTimeout(kill); await send('Browser.close'); await wait(500); p.kill(); process.exit(0)
