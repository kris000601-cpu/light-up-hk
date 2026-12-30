// 夜晚的船（3D 版首頁）：航線全程在水上（src/city/routes.ts 對 public/city/model.bin 的海岸線）
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { ROUTES, smoothPath } from '../src/city/routes.ts'

/** 最底那層地：每塊陸地的外圈和洞（地圖格），讀法跟 src/city/modelData.ts 一樣 */
function coast() {
  const b = gunzipSync(fs.readFileSync(new URL('../public/city/model.bin', import.meta.url))), buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.length)
  const n = new DataView(buf).getUint32(0, true), { sec } = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), at = 4 + Math.ceil(n / 4) * 4
  const u16 = (k) => new Uint16Array(buf, at + sec[k][1], sec[k][2]), sum = (a) => { let p = 0; return Uint16Array.from(a, (v) => (p = (p + v) & 65535)) }
  const x = sum(u16('x')), y = sum(u16('y')), pr = u16('pr'), rn = u16('rn'), rings = []
  let r = 0, p = 0
  for (let i = 0; i < u16('lp')[0]; i++) for (let k = 0; k < pr[i]; k++) { const a = p; p += rn[r++]; rings.push(Array.from({ length: p - a }, (_, j) => [x[a + j] / 64, y[a + j] / 64])) }
  return rings
}
const rings = coast()
const land = ([x, z]) => {
  let on = false
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < ((r[j][0] - r[i][0]) * (z - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) on = !on
  return on
}

test('海岸線讀得對：市中心在陸上，維港和南面的大海在水上', () => {
  assert.ok(land([535, 505]) && land([540, 462]), '中環、油麻地應該是陸地')
  assert.ok(!land([541.5, 487]) && !land([500, 700]), '維港、南面大海應該是水')
})
for (const [name, path] of Object.entries(ROUTES))
  test(`航線 ${name}：由頭到尾不上岸`, () => {
    const bad = smoothPath(path).filter(land)
    assert.equal(bad.length, 0, `有 ${bad.length} 點在陸地上，第一點 ${bad[0]?.map((v) => v.toFixed(1))}`)
  })
