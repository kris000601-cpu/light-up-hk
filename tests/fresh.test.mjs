// 白模首頁（3D 版）：剛去過的地方最鮮明，之後慢慢褪淡（src/lib/progress.ts 的 freshness / freshOf）
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { newPhone, closePhone } from './phone.mjs'
after(closePhone)

const DAY = 864e5, NOW = Date.UTC(2026, 11, 29)

test('第一天全新，七天後全部褪完，中間只會越來越淡', async () => {
  const { progress: p } = await newPhone()
  for (const d of [0, 0.5, 1]) assert.equal(p.freshness(d * DAY), 1)
  for (const d of [7, 8, 400]) assert.equal(p.freshness(d * DAY), 0)
  assert.equal(p.freshness(-3 * DAY), 1, '手機時間調過（章在將來）：當剛去')
  let last = 1
  for (let h = 24; h <= 168; h += 6) {
    const v = p.freshness((h / 24) * DAY)
    assert.ok(v <= last && v >= 0, `第 ${h} 小時`)
    last = v
  }
})

test('每個地方看最近一次；補錄按相片的日子；舊了的不列', async () => {
  const { progress: p, catalog } = await newPhone()
  const place = (s) => catalog.SPOT_PLACE[s]
  const stamp = (spotId, days, more = {}) => ({ spotId, at: NOW - days * DAY, ...more })
  const m = p.freshOf([stamp('s001', 300), stamp('s001', 0.2), stamp('s005', 3), stamp('s030', 200, { backfill: true })], [{ place: 'p152', at: NOW - 0.1 * DAY }, { place: 'p100', at: NOW - 30 * DAY }], NOW)
  assert.equal(m.get(place('s001')), 1, '再去一次就重新變鮮明')
  assert.ok(m.get(place('s005')) > 0 && m.get(place('s005')) < 1)
  assert.equal(m.get('p152'), 1, '只是到過、沒蓋章的地方也算')
  assert.ok(!m.has('p100') && !m.has(place('s030')))
  assert.equal(p.freshOf([], [], NOW).size, 0)
  assert.equal(p.freshOf([stamp('s999', 0)], [], NOW).size, 0, '不認識的景點不會弄壞')
})
