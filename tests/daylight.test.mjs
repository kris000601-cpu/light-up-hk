// 日夜（3D 版首頁）：香港真的日出日落，跟天文台公佈的時間對（src/lib/daylight.ts）
import test from 'node:test'
import assert from 'node:assert/strict'
import { isDark, sunHeight } from '../src/lib/daylight.ts'

const hk = (day, time) => Date.parse(`${day}T${time}:00+08:00`)
/** 太陽剛好碰到地平線（天文台的日出日落：-0.833 度）的時間，跟公佈的差幾分鐘 */
const off = (day, time) => {
  for (let m = 0; m <= 30; m++)
    for (const s of [m, -m]) {
      const t = hk(day, time) + s * 6e4
      if (Math.sign(sunHeight(t) + 0.833) !== Math.sign(sunHeight(t + 6e4) + 0.833)) return Math.abs(s)
    }
  return 99
}

test('日出日落跟天文台差不過 3 分鐘（夏至、冬至、春分）', () => {
  for (const [day, rise, set] of [['2026-06-21', '05:40', '19:10'], ['2026-12-22', '06:58', '17:44'], ['2026-03-20', '06:25', '18:32']]) {
    assert.ok(off(day, rise) <= 3, `${day} 日出差 ${off(day, rise)} 分`)
    assert.ok(off(day, set) <= 3, `${day} 日落差 ${off(day, set)} 分`)
  }
})

test('日落後約一刻鐘才算天黑；正午、下午是白天，晚上、凌晨是夜晚', () => {
  assert.equal(isDark(hk('2026-12-28', '17:50')), false)
  assert.equal(isDark(hk('2026-12-28', '18:10')), true)
  for (const t of ['08:00', '12:00', '16:30']) assert.equal(isDark(hk('2026-12-28', t)), false, t)
  for (const t of ['20:00', '23:59', '00:01', '05:30']) assert.equal(isDark(hk('2026-12-28', t)), true, t)
  assert.equal(isDark(hk('2026-06-21', '19:15')), false)
  assert.equal(isDark(hk('2026-06-21', '19:40')), true)
})
