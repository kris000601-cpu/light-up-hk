// 朋友（M5）：伺服器那邊的規矩（supabase/setup.sql，用真的 Postgres 跑）和手機那邊的行為（src/lib/friends.ts）
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { newDb, asAnon, rpc, SQL } from './friends-db.mjs'
import { newPhone, closePhone, reopen } from './phone.mjs'

let db
before(async () => { db = await newDb() })
after(async () => { await closePhone(); await db.close() })
const secret = () => randomBytes(32).toString('base64url')
const call = (name, args) => rpc(db, `friends_${name}`, args)
async function person(name, lit = '', full = '') {
  const p_secret = secret()
  assert.deepEqual(await call('join', { p_secret, p_name: name, p_lit: lit, p_full: full }), { ok: true })
  return p_secret
}
const befriend = async (a, b) => {
  const { code } = await call('invite', { p_secret: a })
  return call('accept', { p_secret: b, p_code: code })
}
const list = async (s) => (await call('sync', { p_secret: s })).friends

test('App 的身份碰不到任何表，也叫不到內部函數', async () => {
  await person('阿明', 'A')
  for (const sql of [
    'select * from lhk.people',
    'select * from lhk.friends',
    'select * from lhk.invites',
    "insert into lhk.people (secret_hash, name) values ('\\x00', 'x')",
    "update lhk.people set name = 'x'",
    'delete from lhk.people',
    "select lhk.who('x')",
    'select lhk.friends_of(gen_random_uuid())',
  ]) await assert.rejects(asAnon(db, sql), /permission denied/, sql)
  const inner = await db.query("select has_schema_privilege('anon', 'lhk', 'usage') as s, bool_or(has_function_privilege('anon', p.oid, 'execute')) as f from pg_proc p where pronamespace = 'lhk'::regnamespace")
  assert.deepEqual(inner.rows[0], { s: false, f: false })
  // 表都開了行級權限，而且一條放行的規則都沒有
  const t = await db.query("select relname, relrowsecurity from pg_class where relnamespace = 'lhk'::regnamespace and relkind = 'r'")
  assert.equal(t.rows.length, 3)
  assert.ok(t.rows.every((r) => r.relrowsecurity))
  assert.equal((await db.query("select count(*)::int as n from pg_policies where schemaname = 'lhk'")).rows[0].n, 0)
})

test('public 裏只有那 8 個函數，全部固定 search_path；登入用戶那個角色叫不到', async () => {
  const f = await db.query("select p.proname, p.prosecdef, p.proconfig, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as auth from pg_proc p where pronamespace = 'public'::regnamespace order by 1")
  assert.deepEqual(f.rows.map((r) => r.proname), ['accept', 'invite', 'join', 'leave', 'peek', 'ping', 'remove', 'sync'].map((x) => `friends_${x}`))
  for (const r of f.rows) {
    assert.ok(r.prosecdef && r.anon && !r.auth, r.proname)
    assert.deepEqual(r.proconfig, ['search_path=""'], r.proname)
  }
})

test('密鑰不存原文', async () => {
  const s = await person('密密')
  const all = JSON.stringify((await db.query("select encode(secret_hash, 'hex') as h, encode(secret_hash, 'escape') as e, name from lhk.people")).rows)
  assert.ok(all.includes('密密') && !all.includes(s))
})

test('互加之後兩邊都看得到對方：只有名字和亮了的區', async () => {
  const a = await person('阿明', 'AC', 'C')
  const b = await person('小美', 'T')
  assert.deepEqual(await list(a), [])
  const res = await befriend(a, b)
  assert.deepEqual(res.friends, [{ id: res.id, name: '阿明', lit: 'AC', full: 'C' }])
  const mine = await list(a)
  assert.deepEqual(mine.map(({ id: _, ...x }) => x), [{ name: '小美', lit: 'T', full: '' }])
  // 之後對方亮了新的區，我就看得到；改名也是
  await call('sync', { p_secret: b, p_lit: 'TS', p_full: 'T' })
  await call('join', { p_secret: b, p_name: '美美', p_lit: 'TS', p_full: 'T' })
  assert.deepEqual((await list(a)).map(({ id: _, ...x }) => x), [{ name: '美美', lit: 'ST', full: 'T' }])
  // 不給區 = 不改
  await call('sync', { p_secret: b })
  assert.equal((await list(a))[0].lit, 'ST')
})

test('不是朋友就看不到：朋友的朋友、陌生人、亂寫的密鑰', async () => {
  const [a, b, c] = [await person('甲'), await person('乙'), await person('丙')]
  await befriend(a, b)
  await befriend(b, c)
  assert.deepEqual((await list(a)).map((x) => x.name), ['乙'])
  assert.deepEqual((await list(c)).map((x) => x.name), ['乙'])
  for (const s of [secret(), '', "' or 1=1 --", null]) {
    assert.deepEqual(await call('sync', { p_secret: s }), { error: 'gone' })
    assert.deepEqual(await call('invite', { p_secret: s }), { error: 'gone' })
    assert.deepEqual(await call('remove', { p_secret: s, p_id: (await list(a))[0].id }), { error: 'gone' })
    await call('leave', { p_secret: s })
  }
  assert.equal((await list(b)).length, 2)
})

test('邀請碼：重複拿是同一個；自己用、亂寫、過期、用滿都不行；再加一次不會重複', async () => {
  const [a, b] = [await person('甲', 'A'), await person('乙')]
  const { code } = await call('invite', { p_secret: a })
  assert.match(code, /^[2-9B-DF-HJKMNP-TV-Z]{8}$/)
  assert.equal((await call('invite', { p_secret: a })).code, code)
  assert.deepEqual(await call('peek', { p_code: code }), { name: '甲', lit: 'A', full: '' })
  assert.deepEqual(await call('accept', { p_secret: a, p_code: code }), { error: 'self' })
  assert.deepEqual(await call('accept', { p_secret: secret(), p_code: code }), { error: 'gone' })
  for (const bad of ['ZZZZZZZZ', '', '%', null]) {
    assert.deepEqual(await call('peek', { p_code: bad }), { error: 'code' })
    assert.deepEqual(await call('accept', { p_secret: b, p_code: bad }), { error: 'code' })
  }
  await call('accept', { p_secret: b, p_code: code })
  assert.equal((await call('accept', { p_secret: b, p_code: code })).friends.length, 1)
  assert.equal((await db.query('select uses from lhk.invites where code = $1', [code])).rows[0].uses, 1)
  // 快到期的換新的，舊的到期之前照樣用得到；到期就不行
  await db.query("update lhk.invites set until = now() + interval '1 day' where code = $1", [code])
  const next = (await call('invite', { p_secret: a })).code
  assert.notEqual(next, code)
  assert.equal((await call('peek', { p_code: code })).name, '甲')
  await db.query("update lhk.invites set until = now() - interval '1 second' where code = $1", [code])
  assert.deepEqual(await call('peek', { p_code: code }), { error: 'code' })
  assert.deepEqual(await call('accept', { p_secret: await person('戊'), p_code: code }), { error: 'code' })
  await db.query('update lhk.invites set uses = 30 where code = $1', [next])
  assert.deepEqual(await call('accept', { p_secret: await person('丁'), p_code: next }), { error: 'code' })
  assert.notEqual((await call('invite', { p_secret: a })).code, next)
})

test('移除朋友：兩邊都不見，舊的邀請碼加不回來；移除不是朋友的人沒有影響', async () => {
  const [a, b, c] = [await person('甲'), await person('乙'), await person('丙')]
  await befriend(a, b)
  await befriend(a, c)
  const { code } = await call('invite', { p_secret: a })
  const idB = (await list(a)).find((x) => x.name === '乙').id
  const res = await call('remove', { p_secret: a, p_id: idB })
  assert.deepEqual(res.friends.map((x) => x.name), ['丙'])
  assert.deepEqual(await list(b), [])
  assert.deepEqual(await call('accept', { p_secret: b, p_code: code }), { error: 'code' })
  await call('remove', { p_secret: b, p_id: (await list(a))[0].id })
  assert.equal((await list(a)).length, 1)
})

test('不再分享：伺服器上甚麼都不剩，朋友那邊也看不到了', async () => {
  const [a, b] = [await person('甲'), await person('乙')]
  await befriend(a, b)
  await call('leave', { p_secret: a })
  assert.deepEqual(await call('sync', { p_secret: a }), { error: 'gone' })
  assert.deepEqual(await list(b), [])
  const left = await db.query("select (select count(*) from lhk.friends f where not exists (select 1 from lhk.people p where p.id = f.a) or not exists (select 1 from lhk.people p where p.id = f.b))::int as f, (select count(*) from lhk.invites i where not exists (select 1 from lhk.people p where p.id = i.owner))::int as i")
  assert.deepEqual(left.rows[0], { f: 0, i: 0 })
})

test('伺服器自己洗乾淨收到的東西：名字、區的代號', async () => {
  const s = await person('  一二三四五六七八九十甲乙丙丁\u202e\n ', 'aZZ;TBAA<script>', 'BC')
  const b = await person('b')
  await befriend(s, b)
  assert.deepEqual((await list(b)).map(({ id: _, ...x }) => x), [{ name: '一二三四五六七八九十甲乙', lit: 'ABT', full: 'B' }])
  for (const bad of ['', '  \u200b ', null]) assert.deepEqual(await call('join', { p_secret: secret(), p_name: bad, p_lit: '', p_full: '' }), { error: 'bad' })
  for (const bad of ['short', '', null, 'x'.repeat(44)]) assert.deepEqual(await call('join', { p_secret: bad, p_name: 'x', p_lit: '', p_full: '' }), { error: 'bad' })
  await assert.rejects(call('remove', { p_secret: s, p_id: 'x' }))
})

test('一個人最多 100 個朋友', async () => {
  const a = await person('多朋友')
  await db.exec(`with me as (select id from lhk.people where name = '多朋友'), n as (insert into lhk.people (secret_hash, name) select sha256(convert_to('many' || i, 'UTF8')), 'n' || i from generate_series(1, 100) i returning id)
    insert into lhk.friends (a, b) select least(me.id, n.id), greatest(me.id, n.id) from me, n`)
  const b = await person('第一百零一個')
  assert.deepEqual(await befriend(a, b), { error: 'full' })
  assert.deepEqual(await befriend(b, a), { error: 'full' })
  assert.equal((await list(a)).length, 100)
})

test('setup.sql 再跑一次：資料都在，規矩不變', async () => {
  const a = await person('再來', 'A')
  await db.exec(SQL)
  assert.deepEqual(await call('sync', { p_secret: a }), { friends: [] })
  assert.equal(await call('ping'), 'ok')
  await assert.rejects(asAnon(db, 'select * from lhk.people'), /permission denied/)
})

// ---------- 手機那邊（src/lib/friends.ts），接上面那個數據庫 ----------

process.env.VITE_FRIENDS_URL = 'http://friends.test'
process.env.VITE_FRIENDS_KEY = 'sb_publishable_test'
let down = false
let sent = []
globalThis.fetch = async (url, o) => {
  if (down) throw new TypeError('Failed to fetch')
  const name = String(url).replace('http://friends.test/rest/v1/rpc/', '')
  assert.equal(o.headers.apikey, 'sb_publishable_test')
  sent.push([name, JSON.parse(o.body)])
  return new Response(JSON.stringify(await rpc(db, name, JSON.parse(o.body))))
}
const NONE = { lit: '', full: '' }
const phone = async (name, shown = NONE) => {
  const p = await newPhone()
  await p.friends.joinFriends(name, shown)
  return p
}
const saved = (p) => JSON.parse(p.saved.get('lhk.friends') ?? 'null')
const names = (p) => saved(p).friends.map((f) => f.name)

test('兩部手機：開始 → 邀請 → 加 → 對方亮了新的區 → 我看得到 → 移除 → 不再分享', async () => {
  const a = await phone('阿明', { lit: 'A', full: '' })
  assert.match(saved(a).me.secret, /^[\w-]{43}$/)
  const code = await a.friends.getInvite()
  const b = await phone('小美')
  b.friends.setInvited(code)
  assert.deepEqual(await b.friends.peekInvite(code), { name: '阿明', lit: 'A', full: '' })
  const id = await b.friends.acceptInvite(code)
  assert.equal(saved(b).friends[0].id, id)
  assert.equal(saved(b).invited, null)
  await b.friends.syncFriends({ lit: 'BC', full: 'C' })
  a.use()
  await a.friends.syncFriends({ lit: 'A', full: '' })
  assert.deepEqual(saved(a).friends.map(({ id: _, ...x }) => x), [{ name: '小美', lit: 'BC', full: 'C' }])
  await a.friends.removeFriend(saved(a).friends[0].id)
  assert.deepEqual(names(a), [])
  b.use()
  await b.friends.syncFriends(null)
  assert.deepEqual(names(b), [])
  await b.friends.leaveFriends()
  assert.equal(saved(b).me, null)
})

test('送出去的只有密鑰、名字、區的代號；沒開始之前甚麼都不送', async () => {
  sent = []
  const p = await newPhone()
  await p.stamps.addStamp({ spotId: 's001', spotName: '獅子亭', district: '中西區', at: 1.8e12, lat: 22.27, lng: 114.15, acc: 9 })
  await p.friends.syncFriends(p.friends.shownOf(await p.rows('stamps'), []))
  assert.deepEqual(sent, [])
  await p.friends.joinFriends('甲', p.friends.shownOf(await p.rows('stamps'), []))
  await p.friends.syncFriends({ lit: 'AB', full: '' })
  await p.friends.syncFriends({ lit: 'AB', full: '' })
  const secret = saved(p).me.secret
  assert.deepEqual(sent, [
    ['friends_join', { p_secret: secret, p_name: '甲', p_lit: 'A', p_full: '' }],
    ['friends_sync', { p_secret: secret, p_lit: 'AB', p_full: '' }],
    ['friends_sync', { p_secret: secret, p_lit: null, p_full: null }],
  ])
})

test('朋友看得到的我：補錄的算；測試章、假位置點亮的不算；全區亮了才是「全亮」', async () => {
  const p = await newPhone()
  const { shownOf } = p.friends
  const east = p.catalog.DISTRICT_BASE.find((d) => d.code === 'C').places
  const lit = east.map((place) => ({ place, at: 1 }))
  const st = (spotId, more) => ({ spotId, at: 1, ...more })
  assert.deepEqual(shownOf([], []), NONE)
  assert.deepEqual(shownOf([st('s001', { test: true })], [{ place: 'p120', at: 1, test: true }]), NONE)
  assert.deepEqual(shownOf([st('s001', { backfill: true })], []), { lit: 'A', full: '' })
  assert.deepEqual(shownOf([st('s001')], lit), { lit: 'AC', full: 'C' })
  assert.deepEqual(shownOf([], lit.slice(1)), { lit: 'C', full: '' })
  assert.deepEqual(shownOf([], [{ ...lit[0], test: true }, ...lit.slice(1)]), { lit: 'C', full: '' })
})

test('沒網絡：說連不上，手機裏朋友的地圖還在；開始到一半斷了，再按不會多出一個人', async () => {
  const a = await phone('阿明', { lit: 'A', full: '' })
  const b = await phone('小美')
  a.use()
  const code = await a.friends.getInvite()
  b.use()
  await b.friends.acceptInvite(code)
  down = true
  for (const f of [() => b.friends.syncFriends(null), () => b.friends.getInvite(), () => b.friends.leaveFriends(), () => b.friends.removeFriend(saved(b).friends[0].id)]) await assert.rejects(f, (e) => e === 'net')
  assert.deepEqual(names(b), ['阿明'])
  assert.ok(saved(b).me)
  down = false
  // 伺服器收到了、回覆卻斷了
  const c = await newPhone()
  const real = globalThis.fetch
  globalThis.fetch = async (...x) => { await real(...x); throw new TypeError('lost') }
  const before = (await db.query('select count(*)::int as n from lhk.people')).rows[0].n
  await assert.rejects(c.friends.joinFriends('丙', NONE), (e) => e === 'net')
  globalThis.fetch = real
  assert.equal(saved(c)?.me ?? null, null)
  await c.friends.joinFriends('丙', NONE)
  assert.equal((await db.query('select count(*)::int as n from lhk.people')).rows[0].n, before + 1)
})

test('關掉 App 再打開：身份、朋友、收到的邀請碼都在', async () => {
  const a = await phone('阿明', { lit: 'A', full: '' })
  const code = await a.friends.getInvite()
  let b = await phone('小美')
  await b.friends.acceptInvite(code)
  b.friends.setInvited('H7KM3XQP')
  const before = saved(b)
  b = await reopen(b)
  assert.deepEqual(b.friends.friendIdentity(), before.me)
  await b.friends.syncFriends(null)
  assert.deepEqual(saved(b), before)
  assert.deepEqual(names(b), ['阿明'])
})

test('朋友新亮的區只算一次新；在後台更新了也不會漏掉', async () => {
  const a = await phone('阿明', { lit: 'A', full: '' })
  const code = await a.friends.getInvite()
  const b = await phone('小美')
  const id = await b.friends.acceptInvite(code)
  assert.deepEqual(b.friends.takeFriendNews(), { [id]: 'A' })
  assert.deepEqual(b.friends.takeFriendNews(), {})
  a.use()
  await a.friends.syncFriends({ lit: 'ABT', full: '' })
  b.use()
  await b.friends.syncFriends({ lit: 'E', full: '' }) // 自己亮了新的區，在後台順便拿到朋友的
  await b.friends.syncFriends(null) // 打開面板
  assert.deepEqual(b.friends.takeFriendNews(), { [id]: 'BT' })
  assert.deepEqual(b.friends.takeFriendNews(), {})
})

test('伺服器已經沒有我：回到還沒開始的樣子，不會一直出錯', async () => {
  const a = await phone('阿明')
  await rpc(db, 'friends_leave', { p_secret: saved(a).me.secret })
  await assert.rejects(a.friends.syncFriends(null), (e) => e === 'bad')
  assert.equal(saved(a).me, null)
  await a.friends.joinFriends('阿明', NONE)
  assert.ok(saved(a).me)
})

test('邀請碼：整段話、網址、自己打的都認得到；普通的字不會認錯', async () => {
  const { friends } = await newPhone()
  const { findCode, inviteText } = friends
  const link = 'https://kris000601-cpu.github.io/light-up-hk/'
  for (const t of ['H7KM3XQP', ' h7km3xqp ', 'H7KM 3XQP', 'H7KM-3XQP', `${link}?f=H7KM3XQP`, `${link}?a=1&f=h7km3xqp#x`, inviteText('H7KM3XQP', link), '邀請碼：H7KM3XQP', '你好 邀請碼 H7KM3XQP 快來']) assert.equal(findCode(t), 'H7KM3XQP', t)
  for (const t of ['', '你好', link, 'H7KM3XQ', 'H7KM3XQPA', 'H0KM3XQP', 'HAKM3XQP', 'https://a.b/?f=H7KM3XQPZ', null, 5]) assert.equal(findCode(t), null, String(t))
})
