// 朋友功能（M5）開通後、或者改了 supabase/setup.sql 之後，對着真的 Supabase 走一遍。
//   node tools/check-friends.mjs <Project URL> <publishable key>
// 開兩個臨時的人 → 互加 → 看得到對方 → 移除 → 兩個都刪掉（不留東西）；順便確認直接讀表讀不到。
import { randomBytes } from 'node:crypto'

const [url, key] = process.argv.slice(2)
if (!url || !key) throw new Error('用法：node tools/check-friends.mjs <Project URL> <publishable key>')
if (/^sb_secret_/.test(key)) throw new Error('這條是 secret key，不可以用在 App 裏。要 publishable key（sb_publishable_ 開頭）。')
const post = async (path, body) => {
  const r = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, { method: body ? 'POST' : 'GET', headers: { apikey: key, 'content-type': 'application/json' }, ...(body && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(15000) })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const call = async (name, args = {}) => (await post(`rpc/friends_${name}`, args)).body
let bad = 0
const ok = (what, yes, got) => {
  console.log(yes ? '✓' : '✗', what, yes ? '' : JSON.stringify(got))
  if (!yes) bad++
}

const [a, b] = [0, 1].map(() => randomBytes(32).toString('base64url'))
try {
  let r = await call('join', { p_secret: a, p_name: '測試甲', p_lit: 'AC', p_full: 'C' })
  ok('加入', r?.ok === true, r)
  await call('join', { p_secret: b, p_name: '測試乙', p_lit: '', p_full: '' })
  const { code } = (await call('invite', { p_secret: a })) ?? {}
  ok('邀請碼', /^[2-9B-DF-HJKMNP-TV-Z]{8}$/.test(code ?? ''), code)
  r = await call('accept', { p_secret: b, p_code: code })
  ok('互加，看得到名字和區', r?.friends?.length === 1 && r.friends[0].name === '測試甲' && r.friends[0].lit === 'AC' && r.friends[0].full === 'C', r)
  r = await call('sync', { p_secret: randomBytes(32).toString('base64url') })
  ok('陌生人看不到', r?.error === 'gone', r)
  r = await call('sync', { p_secret: a })
  r = await call('remove', { p_secret: a, p_id: r?.friends?.[0]?.id })
  ok('移除', r?.friends?.length === 0, r)
  for (const t of ['people', 'friends', 'invites']) {
    r = await post(t)
    ok(`直接讀 ${t} 表：不准`, r.status >= 400, r)
  }
} finally {
  await call('leave', { p_secret: a })
  await call('leave', { p_secret: b })
}
const r = await call('sync', { p_secret: a })
ok('臨時的人已經刪掉', r?.error === 'gone', r)
if (bad) process.exitCode = 1
