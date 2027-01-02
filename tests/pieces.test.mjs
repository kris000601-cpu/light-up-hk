// 首頁的 18 塊紙（3D 版）：public/city/pieces.bin 跟地圖數據對得上，沒有漏掉任何一區、任何一個地方
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { gunzipSync } from 'node:zlib'

const read = (f) => {
  const b = gunzipSync(fs.readFileSync(new URL('../public/city/' + f, import.meta.url))), n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n).toString()), at = 4 + Math.ceil(n / 4) * 4
  return { head, u8: (k) => b.subarray(at + head.sec[k][1], at + head.sec[k][1] + head.sec[k][2]) }
}
const { head, u8 } = read('pieces.bin'), map = JSON.parse(fs.readFileSync(new URL('../src/data/hkmap.json', import.meta.url), 'utf8'))

test('18 區、152 個地方全部有一塊，次序跟地圖一樣', () => {
  assert.deepEqual(head.places, map.districts.flatMap((d) => d.places))
  assert.deepEqual(head.districts, map.districts.map((d) => d.places.length))
  const own = [...u8('ow')]
  assert.equal(new Set(own.slice(0, head.slabs)).size, 18)
  assert.equal(new Set(own.slice(head.slabs)).size, head.places.length)
})
test('每個地方在白模裏都找得到編號', () => {
  const ids = new Set(read('model.bin').head.places)
  assert.deepEqual(head.places.filter((p) => !ids.has(p)), [])
})
