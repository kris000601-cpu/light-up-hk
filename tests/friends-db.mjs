// 朋友功能（M5）的「假 Supabase」：真的 Postgres（PGlite，WebAssembly 版，只在電腦上跑）+ supabase/setup.sql 原封不動。
// 自動測試（tests/friends.test.mjs）和本機試用的伺服器（tools/friends-server.mjs）都用它。
import fs from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

export const SQL = fs.readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8')

export async function newDb() {
  const db = await PGlite.create()
  // Supabase 本來就有的兩個角色，連同它的預設：public 裏的新函數、新表都自動放行給它們（所以 setup.sql 要自己收緊）
  await db.exec(`create role anon nologin; create role authenticated nologin;
    grant usage on schema public to anon, authenticated;
    alter default privileges in schema public grant all on functions to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;`)
  await db.exec(SQL)
  return db
}

/** 用 App 的身份（anon）跑一段 SQL */
export const asAnon = (db, sql, params = []) =>
  db.transaction(async (t) => {
    await t.exec('set local role anon')
    return t.query(sql, params)
  })

/** 跟 PostgREST 的 /rest/v1/rpc/<名字> 一樣：按參數名叫函數，回傳它的 JSON */
export async function rpc(db, name, args = {}) {
  if (!/^\w+$/.test(name) || !Object.keys(args).every((k) => /^\w+$/.test(k))) throw new Error('bad name')
  const keys = Object.keys(args)
  const res = await asAnon(db, `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`, Object.values(args))
  return res.rows[0].r
}
