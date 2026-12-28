// 用戶的章和相片不可以丟：存章、數據庫升級、備份還原（src/lib/db.ts、stamps.ts、backup.ts…）
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { newPhone, oldDb, closePhone } from './phone.mjs'
after(closePhone)

const T = Date.UTC(2026, 11, 1)
const DAY = 864e5
const spot = (n) => ({ spotId: `s00${n}`, spotName: `景點${n}`, district: '東區' })
const file = (x) => new File(typeof x === 'string' ? [x] : Array.isArray(x) ? x : [JSON.stringify(x)], '點亮香港備份.json')
const noId = (list) => list.map(({ id: _, ...s }) => s).sort((a, b) => a.uid.localeCompare(b.uid))
const jpeg = (n, size = 900) => Uint8Array.from({ length: size }, (_, i) => (i * 31 + n * 7) % 256)
const photo = (n, more = {}) => ({ uid: `photo-${n}`, spotId: 's001', at: T + n, added: T + n, w: 1600, h: 1200, blob: new Blob([jpeg(n)], { type: 'image/jpeg' }), ...more })
const bytes = async (b) => [...new Uint8Array(await b.arrayBuffer())]
/** 匯出成檔案（跟備份卡一樣的次序） */
const exportFrom = async (p, stamps) => file(p.backup.makeBackup(stamps ?? (await p.rows('stamps')), await p.rows('lit'), await p.photos.photosForBackup()).parts)
const importTo = async (p, f) => {
  const d = await p.backup.readBackup(f)
  return p.backup.importBackup(d.stamps, d.lit, d.photos)
}

/** 一部用了一陣的手機：兩個現場章、一個補錄章、一個測試章、兩個地方、兩張相（一張人手擺過） */
async function usedPhone() {
  const p = await newPhone()
  const a = await p.stamps.addStamp({ ...spot(1), at: T, lat: 22.27, lng: 114.15, acc: 12, px: 0.4, py: 0.6, rot: -7 })
  await p.stamps.addStamp({ ...spot(2), at: T + DAY })
  await p.stamps.addStamp({ ...spot(3), at: T + 2 * DAY, test: true })
  await p.backfill.writeBackfill([{ spot: { id: 's004', name: '景點4', district: '東區' }, at: T - 300 * DAY, lat: 22.28, lng: 114.16 }], [{ id: 'p021', at: T - 300 * DAY }])
  await p.lit.lightPlace('p001', false, T)
  await p.photos.putPhotos([photo(1, { stampUid: a.uid }), photo(2)])
  await p.write('places', [{ uid: 'photo-2', spotId: 's001', place: { x: 100.5, y: 80, w: 210, rot: 12, z: 3 } }])
  return p
}

test('No. 順着數；測試章和補錄章不佔號；同時蓋兩個不撞號', async () => {
  const p = await usedPhone()
  await Promise.all([p.stamps.addStamp(spot(5)), p.stamps.addStamp(spot(6))])
  const all = await p.rows('stamps')
  assert.deepEqual(all.filter((s) => !s.test && !s.backfill).map((s) => s.no).sort(), [1, 2, 3, 4])
  assert.deepEqual(all.filter((s) => s.backfill).map((s) => s.no), [0])
  assert.equal(new Set(all.map((s) => s.uid)).size, all.length)
})

test('備份 → 新手機還原：章、地方、相片（連擺過的位置）一樣不少', async () => {
  const old = await usedPhone()
  const before = { stamps: await old.rows('stamps'), lit: await old.rows('lit'), photos: await old.photos.allPhotos() }
  const f = await exportFrom(old)
  const p = await newPhone()
  const res = await importTo(p, f)
  assert.deepEqual(res, { added: 4, renumbered: false, places: 2, photos: 2, photosFailed: 0 })
  assert.deepEqual(noId(await p.rows('stamps')), noId(before.stamps))
  assert.deepEqual(await p.rows('lit'), before.lit)
  const got = await p.photos.allPhotos()
  assert.equal(got.length, 2)
  for (const [i, x] of got.entries()) {
    const { blob, ...rest } = x
    const { blob: b0, ...rest0 } = before.photos[i]
    assert.deepEqual(rest, rest0)
    assert.deepEqual(await bytes(blob), await bytes(b0))
  }
  assert.deepEqual(got[1].place, { x: 100.5, y: 80, w: 210, rot: 12, z: 3 })
})

test('同一份備份還原兩次：第二次甚麼都不加，手機裏現有的不變', async () => {
  const p = await usedPhone()
  const before = [await p.rows('stamps'), await p.rows('lit'), (await p.rows('photos')).length]
  const res = await importTo(p, await exportFrom(p))
  assert.deepEqual(res, { added: 0, renumbered: false, places: 0, photos: 0, photosFailed: 0 })
  assert.deepEqual([await p.rows('stamps'), await p.rows('lit'), (await p.rows('photos')).length], before)
})

test('兩部手機合併撞號：現有的章一枚不少，按時間重新編號，跟事前說的一樣', async () => {
  const other = await newPhone()
  await other.stamps.addStamp({ ...spot(7), at: T - DAY })
  await other.stamps.addStamp({ ...spot(8), at: T + DAY / 2 })
  const f = await exportFrom(other)
  const p = await usedPhone()
  const mine = (await p.rows('stamps')).map((s) => s.uid)
  const plan = p.backup.planImport(await p.rows('stamps'), await p.rows('lit'), await p.backup.readBackup(f), await p.photos.photoUids())
  const res = await importTo(p, f)
  assert.deepEqual([plan.fresh.length, plan.renumber], [res.added, res.renumbered])
  assert.deepEqual([res.added, res.renumbered], [2, true])
  const all = await p.rows('stamps')
  for (const u of mine) assert.ok(all.some((s) => s.uid === u))
  const real = all.filter((s) => !s.test && !s.backfill).sort((a, b) => a.at - b.at)
  assert.deepEqual(real.map((s) => [s.spotId, s.no]), [['s007', 1], ['s001', 2], ['s008', 3], ['s002', 4]])
  assert.equal(all.find((s) => s.backfill).no, 0)
})

test('已經現場蓋過的景點，備份裏的補錄章不加；真的去過蓋過測試點亮', async () => {
  const other = await newPhone()
  await other.backfill.writeBackfill([{ spot: { id: 's001', name: '景點1', district: '東區' }, at: T - DAY, lat: 1, lng: 1 }], [{ id: 'p009', at: T - DAY }])
  const f = await exportFrom(other)
  const p = await newPhone()
  await p.stamps.addStamp(spot(1))
  await p.lit.lightPlace('p009', true, T - 9 * DAY)
  const res = await importTo(p, f)
  assert.deepEqual([res.added, res.places], [0, 1])
  assert.deepEqual(await p.rows('lit'), [{ place: 'p009', at: T - DAY }])
})

test('舊版備份（v1 只有章、v2 加地方、v3 加補錄）照樣還原得到', async () => {
  const s1 = { uid: 'old-1', no: 1, ...spot(1), at: T, lat: 22.27, lng: 114.15, acc: 20 }
  const lit = [{ place: 'p001', at: T }]
  const fill = { uid: 'old-2', no: 0, ...spot(2), at: T - DAY, backfill: true }
  const head = (version, more) => ({ format: 'light-up-hk/stamps', version, stamps: [s1], ...more })
  for (const [d, added, places] of [[head(1), 1, 0], [head(2, { lit }), 1, 1], [head(3, { lit, stamps: [s1, fill] }), 2, 1]]) {
    const p = await newPhone()
    const res = await importTo(p, file(d))
    assert.deepEqual([res.added, res.places], [added, places], `v${d.version}`)
    assert.deepEqual(noId(await p.rows('stamps')), noId(d.stamps), `v${d.version}`)
  }
})

test('壞檔、別的檔、太新的檔：整份拒絕，手機裏甚麼都沒變', async () => {
  const p = await usedPhone()
  const good = JSON.parse(await (await exportFrom(p)).text())
  const cases = [
    ['notOurs', '不是 JSON'],
    ['notOurs', { hello: 1 }],
    ['notOurs', { ...good, version: 'x' }],
    ['newer', { ...good, version: 99 }],
    ['broken', { ...good, stamps: [...good.stamps, { uid: 'x' }] }],
    ['broken', { ...good, stamps: [{ ...good.stamps[0], no: 0 }] }],
    ['broken', { ...good, lit: [{ place: '../x', at: 1 }] }],
    ['broken', { ...good, photos: [{ ...good.photos[0], data: '' }] }],
  ]
  const before = JSON.stringify([await p.rows('stamps'), await p.rows('lit')])
  for (const [why, d] of cases) await assert.rejects(importTo(p, file(d)), (e) => e === why, why)
  assert.equal(JSON.stringify([await p.rows('stamps'), await p.rows('lit')]), before)
})

test('備份檔中途斷了（只存了一半）：拒絕，不導入半份', async () => {
  const p = await usedPhone()
  const text = await (await exportFrom(p)).text()
  const q = await newPhone()
  await assert.rejects(importTo(q, file(text.slice(0, text.length / 2))), (e) => e === 'notOurs')
  assert.equal((await q.rows('stamps')).length, 0)
})

test('有一張相片解不開：其他照樣回來，並如實說有一張沒進', async () => {
  const p = await usedPhone()
  const d = JSON.parse(await (await exportFrom(p)).text())
  d.photos[0].data = d.photos[0].data.slice(0, 300) + '*壞*' + d.photos[0].data.slice(300)
  const q = await newPhone()
  const res = await importTo(q, file(d))
  assert.deepEqual([res.added, res.photos, res.photosFailed], [4, 1, 1])
})

test('數據庫由每一個舊版本升上來：章、地方、相片都在', async () => {
  const stamp = (n, more) => ({ no: n, ...spot(n), at: T + n, ...more })
  const make = (v) =>
    oldDb(
      v,
      (d) => {
        const s = d.createObjectStore('stamps', { keyPath: 'id', autoIncrement: true })
        s.createIndex('spotId', 'spotId')
        if (v >= 2) s.createIndex('uid', 'uid', { unique: true })
        if (v >= 3) d.createObjectStore('lit', { keyPath: 'place' })
        if (v >= 4) d.createObjectStore('photos', { keyPath: 'uid' }).createIndex('spotId', 'spotId')
      },
      (t) => {
        for (const n of [1, 2]) t.objectStore('stamps').add(stamp(n, v >= 2 ? { uid: `u${n}` } : {}))
        if (v >= 3) t.objectStore('lit').put({ place: 'p001', at: T })
        if (v >= 4) t.objectStore('photos').put(photo(1, { place: { x: 1, y: 2, w: 3, rot: 4, z: 5 } }))
      },
    )
  for (const v of [1, 2, 3, 4]) {
    const p = await newPhone(make(v))
    const all = await p.rows('stamps')
    assert.deepEqual(all.map(({ uid: _, ...s }) => s), [1, 2].map((n) => ({ id: n, ...stamp(n) })), `v${v} 的章`)
    assert.ok(all.every((s) => s.uid) && all[0].uid !== all[1].uid, `v${v} 的 uid`)
    if (v >= 2) assert.deepEqual(all.map((s) => s.uid), ['u1', 'u2'])
    assert.equal((await p.rows('lit')).length, v >= 3 ? 1 : 0)
    const ph = await p.photos.allPhotos()
    assert.equal(ph.length, v >= 4 ? 1 : 0)
    if (v >= 4) assert.deepEqual(ph[0].place, { x: 1, y: 2, w: 3, rot: 4, z: 5 })
    // 升級之後照樣蓋得到章、接着數
    assert.equal((await p.stamps.addStamp(spot(9))).no, 3)
  }
})

test('清走測試章：正式章、補錄章和它們的相片都留着', async () => {
  const p = await usedPhone()
  await p.photos.putPhotos([photo(3, { spotId: 's003' })])
  await p.lit.lightPlace('p050', true, T)
  await p.testData.clearTestData()
  assert.deepEqual((await p.rows('stamps')).map((s) => s.spotId).sort(), ['s001', 's002', 's004'])
  assert.deepEqual((await p.rows('lit')).map((x) => x.place), ['p001', 'p021'])
  assert.deepEqual((await p.rows('photos')).map((x) => x.uid), ['photo-1', 'photo-2'])
})

test('只有補錄章刪得到；現場蓋的章刪不走', async () => {
  const p = await usedPhone()
  const all = await p.rows('stamps')
  for (const s of all) await p.backfill.deleteBackfill(s)
  assert.deepEqual((await p.rows('stamps')).map((s) => s.spotId).sort(), ['s001', 's002', 's003'])
  // 就算有人把現場章標成補錄傳進來，數據庫裏那枚是現場章，也不會刪
  await p.backfill.deleteBackfill({ ...all.find((s) => s.spotId === 's001'), backfill: true })
  assert.equal((await p.rows('stamps')).length, 3)
})

test('朋友的身份跟着備份走：新手機拿回來；已經有身份的不蓋掉；沒有或壞了都不影響還原', async () => {
  const me = { secret: 'a'.repeat(43), name: '阿明' }
  const p = await usedPhone()
  assert.ok(!('friends' in JSON.parse(await (await exportFrom(p)).text())), '沒用過朋友功能：備份裏沒有這一項')
  p.friends.restoreIdentity(me)
  const f = await exportFrom(p)
  const q = await newPhone()
  const d = await q.backup.readBackup(f)
  assert.deepEqual(d.friends, me)
  assert.equal(q.friends.restoreIdentity(d.friends), true)
  assert.deepEqual(q.friends.friendIdentity(), me)
  assert.equal(q.friends.restoreIdentity({ secret: 'b'.repeat(43), name: '別人' }), false)
  assert.deepEqual(q.friends.friendIdentity(), me)
  const good = JSON.parse(await f.text())
  for (const bad of [null, 1, {}, { secret: 'x', name: 'x' }, { ...me, name: ' ' }]) {
    const r = await q.backup.readBackup(file({ ...good, friends: bad }))
    assert.deepEqual([r.friends, r.stamps.length], [null, 4])
  }
})
