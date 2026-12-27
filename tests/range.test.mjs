// 「到了沒有」：站在哪裏可以蓋章（src/lib/range.ts + data/spots.json）
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { newPhone, closePhone } from './phone.mjs'

const { range: R, catalog } = await newPhone()
after(closePhone)
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} ${a} 應該約等於 ${b}（±${tol}）`)
const M_LNG = 111320 * Math.cos((22.3 * Math.PI) / 180)
/** 由一點向東 / 向北走幾米 */
const move = ([lat, lng], east, north) => [lat + north / R.M_LAT, lng + east / M_LNG]
const O = [22.3, 114.17]
const lngLat = ([lat, lng]) => [lng, lat]
const at = (e, n) => lngLat(move(O, e, n))

test('單點：外擴 50 米，誤差最多補 50 米', () => {
  const spot = { lat: O[0], lng: O[1], range: { r: 50 } }
  const gap = (m, acc) => R.metresToRange(...move(O, m, 0), acc, spot)
  near(gap(0, 0), -50, 0.5, '站在正中')
  near(gap(49, 0), -1, 0.5, '49 米')
  near(gap(51, 0), 1, 0.5, '51 米')
  near(gap(90, 40), 0, 0.5, '誤差 40 米補 40')
  near(gap(200, 100), 100, 0.5, '誤差 100 米也只補 50')
  near(gap(60, -5), 10, 0.5, '負數誤差當 0')
})

test('線：沿線都算，離線才計距離', () => {
  const spot = { lat: O[0], lng: O[1], range: { r: 150, lines: [[at(-1000, 0), at(1000, 0)]] } }
  near(R.distanceToShape(...move(O, 900, 0), spot), 0, 0.5, '線上遠離中心')
  near(R.distanceToShape(...move(O, 900, 120), spot), 120, 1, '線旁 120 米')
  near(R.distanceToShape(...move(O, 1300, 0), spot), 300, 2, '過了線尾 300 米')
  const to = R.navTarget(...move(O, 500, 400), spot)
  near(R.distance(to.lat, to.lng, ...move(O, 500, 0)), 0, 2, '導航到線上最近的一點')
})

test('面：裏面都是 0，凹進去的地方不算裏面', () => {
  // 「凹」字形：左右兩邊高，中間缺一塊
  const area = [at(-300, 0), at(300, 0), at(300, 300), at(100, 300), at(100, 100), at(-100, 100), at(-100, 300), at(-300, 300), at(-300, 0)]
  const spot = { lat: O[0], lng: O[1], range: { r: 80, areas: [area] } }
  assert.equal(R.distanceToShape(...move(O, 200, 200), spot), 0)
  assert.equal(R.distanceToShape(...move(O, 0, 50), spot), 0)
  near(R.distanceToShape(...move(O, 0, 180), spot), 80, 1, '缺口裏')
  near(R.distanceToShape(...move(O, 0, -70), spot), 70, 1, '外面')
})

// 三檔以外、特地放寬的（理由在 public/check/notes.js，Chris 在核對頁看過）
const WIDER = { s034: 100, s042: 120, s065: 200 }

test('每個景點：站在它的形狀上一定蓋得到，走開 2 公里一定蓋不到', () => {
  assert.ok(catalog.SPOTS.length >= 87)
  for (const s of catalog.SPOTS) {
    const { points = [], lines = [], areas = [] } = s.range
    const on = [...points, ...lines.map((l) => l[Math.floor(l.length / 2)]), ...areas.map((a) => a[0])]
    if (!on.length) on.push([s.lng, s.lat])
    for (const [lng, lat] of on) assert.ok(R.metresToRange(lat, lng, 0, s) <= 0, `${s.id} ${s.name} 站在上面卻蓋不到`)
    // 向北直走，直到離形狀至少 2 公里
    let lat = s.lat
    for (let i = 0; i < 200 && R.distanceToShape(lat, s.lng, s) < 2000; i++) lat += 0.005
    assert.ok(R.metresToRange(lat, s.lng, 100, s) > 0, `${s.id} ${s.name} 2 公里外還蓋得到`)
    if (WIDER[s.id]) assert.equal(s.range.r, WIDER[s.id], s.id)
    else assert.ok([50, 80, 150].includes(s.range.r), `${s.id} 外擴 ${s.range.r} 米不在三檔（50 / 80 / 150）裏`)
  }
})

test('每個景點：清單上的座標本身就在可以蓋的範圍裏', () => {
  const bad = catalog.SPOTS.filter((s) => R.metresToRange(s.lat, s.lng, 0, s) > 0).map((s) => `${s.id} ${s.name}`)
  assert.deepEqual(bad, [])
})
