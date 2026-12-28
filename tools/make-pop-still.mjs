// 由真的立體書「拍」一張打開好的樣子（透明底），給印章冊那一頁用；順手做 3D 試用版的 App 圖標。約 20 秒
// 先開 npm run dev:3d，再：node tools/make-pop-still.mjs <chrome.exe> <放臨時文件的資料夾> [景點編號]
// 印出來的 still 數字抄進 src/pop/spots.ts（書在圖裏佔哪裏、郵戳四個角落在哪裏）
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
const [ch, tmp, spot = 's005'] = process.argv.slice(2)
const URL0 = 'http://localhost:5176/'
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const port = 9480
const kid = spawn(ch, ['--headless=new', `--user-data-dir=${path.join(tmp, 'still-' + process.pid)}`, `--remote-debugging-port=${port}`, '--no-first-run', '--mute-audio', 'about:blank'], { stdio: 'ignore' })
try {
  let t
  for (let i = 0; i < 60 && !t; i++) { await wait(250); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page') } catch {} }
  const ws = new WebSocket(t.webSocketDebuggerUrl)
  await new Promise((r) => (ws.onopen = r))
  let id = 0
  const pend = new Map()
  ws.onmessage = (e) => { const m = JSON.parse(e.data); pend.get(m.id)?.(m); pend.delete(m.id) }
  const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })) })
  await send('Page.enable'); await send('Runtime.enable')
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true })
  await send('Page.navigate', { url: URL0 })
  await wait(2500)
  const r = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async()=>{
    const { createPop } = await import('/src/pop/engine.ts')
    const host = document.createElement('div')
    host.style.cssText = 'position:fixed;inset:0;z-index:99'
    document.body.append(host)
    const b = await createPop(host, { spot: '${spot}', base: '/', opened: true, standby: true, reduced: false })
    b.renderer.setPixelRatio(3); b.resize(); b.pose(b.T)
    b.renderer.shadowMap.needsUpdate = true
    const cv = b.renderer.domElement, W = cv.width, H = cv.height
    const shot = (c) => { b.renderer.setClearColor(c); b.draw(true); const o = document.createElement('canvas'); o.width = W; o.height = H; const g = o.getContext('2d', { willReadFrequently: true }); g.drawImage(cv, 0, 0); return g.getImageData(0, 0, W, H) }
    const w = shot('#ffffff'), k = shot('#000000')
    // 白底和黑底各拍一次，算回透明度
    for (let i = 0; i < w.data.length; i += 4) {
      const a = 255 - Math.max(0, w.data[i + 1] - k.data[i + 1])
      for (let c = 0; c < 3; c++) w.data[i + c] = a ? Math.min(255, (k.data[i + c] * 255) / a) : 0
      w.data[i + 3] = a < 3 ? 0 : a
    }
    const q = b.bounds(), s = W / 390
    const mx = q.w * 0.09, top = q.h * 0.04, bot = q.h * 0.09
    const cx = q.x - mx, cy = q.y - top, cw = q.w + 2 * mx, chh = q.h + top + bot
    const src = document.createElement('canvas'); src.width = W; src.height = H; src.getContext('2d').putImageData(w, 0, 0)
    const out = document.createElement('canvas'); out.width = 960; out.height = Math.round(960 * chh / cw)
    const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, cx * s, cy * s, cw * s, chh * s, 0, 0, out.width, out.height)
    // 地上的淡影（很透明的那些）向圖邊漸漸化開，不要見到一條直邊；書本身不動
    const im = g.getImageData(0, 0, out.width, out.height), OW = out.width, OH = out.height
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) { const p = (y * OW + x) * 4 + 3; if (im.data[p] > 44) continue; const k = Math.max(0, Math.min(1, x / (OW * 0.24), (OW - 1 - x) / (OW * 0.24), (OH - 1 - y) / (OH * 0.11))); im.data[p] *= k * k * (3 - 2 * k) }
    g.putImageData(im, 0, 0)
    // 郵戳四個角（左上、右上、右下、左下），圖裏的比例
    b.mark.scale.setScalar(1); b.mark.position.set(2.72, 0.3, 9.35); b.mark.updateMatrixWorld(true)
    const V = b.mark.position.constructor, gw = b.mark.geometry.parameters.width / 2, gh = b.mark.geometry.parameters.height / 2
    const mark = [[-gw, gh], [gw, gh], [gw, -gh], [-gw, -gh]].map(([x, y]) => { const p = new V(x, y, 0).applyMatrix4(b.mark.matrixWorld).project(b.cam); return [+((((p.x + 1) / 2) * 390 - cx) / cw).toFixed(4), +((((1 - p.y) / 2) * 844 - cy) / chh).toFixed(4)] })
    const icon = (n) => { const o = document.createElement('canvas'); o.width = o.height = n; const x = o.getContext('2d'); x.fillStyle = '#f3eddf'; x.fillRect(0, 0, n, n); x.imageSmoothingQuality = 'high'; const h = n * 0.98, ww = h * out.width / out.height; x.drawImage(out, (n - ww) / 2, n * 0.03, ww, h); return o.toDataURL('image/png') }
    return { still: out.toDataURL('image/webp', 0.86), i180: icon(180), i192: icon(192), i512: icon(512), info: { ratio: +(out.width / out.height).toFixed(4), box: [mx / cw, top / chh, q.w / cw, q.h / chh].map((v) => +v.toFixed(4)), mark } }
  })()` })
  const v = r.result?.result?.value
  if (!v) throw new Error(JSON.stringify(r.result ?? r).slice(0, 600))
  const save = (f, d) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(d.split(',')[1], 'base64')); console.log(f, Math.round(fs.statSync(f).size / 1024) + ' KB') }
  save(`public/pop/${spot}/still.webp`, v.still)
  if (spot === 's005') { save('public/icon-3d/apple-touch-icon-180x180.png', v.i180); save('public/icon-3d/pwa-192x192.png', v.i192); save('public/icon-3d/pwa-512x512.png', v.i512) }
  console.log('still:', JSON.stringify(v.info))
  ws.close()
} finally {
  kid.kill()
}
process.exit(0)
