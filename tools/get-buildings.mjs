// 下載沙盤用的樓：地政總署「Building」（輪廓、底高、頂高，DATA.GOV.HK / 空間數據共享平台，免費、註明來源）。
// 按 OBJECTID 分批讀，斷了可以接着跑；約 100 MB → tools/.cache/city/bld/（不入庫）。之後跑 tools/build-dem.mjs、npm run city
import fs from 'node:fs'
fs.mkdirSync('tools/.cache/city/bld', { recursive: true })
const D = 'tools/.cache/city/bld/', U = 'https://portal.csdi.gov.hk/server/rest/services/common/landsd_rcd_1637211194312_35158/FeatureServer/0/query'
const q = async (p) => { for (let i = 0; i < 5; i++) { try { const r = await fetch(U + '?' + new URLSearchParams(p), { signal: AbortSignal.timeout(90000) }); if (!r.ok) throw new Error('HTTP ' + r.status); const t = await r.text(); const j = JSON.parse(t); if (j.error) throw new Error(JSON.stringify(j.error)); return [j, t] } catch (e) { console.log('再試', p.where, String(e).slice(0, 120)); await new Promise((r) => setTimeout(r, 4000 * (i + 1))) } } throw new Error('讀不到') }
const jobs = []; for (let a = 1; a <= 341716; a += 2500) jobs.push(a)
let bytes = 0, done = 0, n = 0
await Promise.all([0, 1, 2].map(async () => { while (jobs.length) { const a = jobs.shift(); const f = `${D}${String(a).padStart(6, '0')}.json`; if (!fs.existsSync(f)) { const [j, t] = await q({ where: `OBJECTID>=${a} AND OBJECTID<${a + 2500} AND Shape__Area>=45`, outFields: 'BaseHeight,TopHeight,BuildingBlockType', outSR: '4326', geometryPrecision: '5', maxAllowableOffset: '0.00002', f: 'geojson' }); if (j.exceededTransferLimit || j.properties?.exceededTransferLimit) console.log('⚠ 超出', a); fs.writeFileSync(f, t); bytes += t.length; n += j.features.length } if (++done % 15 === 0) console.log(done, n, (bytes / 1e6).toFixed(1) + ' MB') } }))
console.log('完', done, n, (bytes / 1e6).toFixed(1) + ' MB')
