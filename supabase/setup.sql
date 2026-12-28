-- 點亮香港 · 朋友（M5）的數據庫。整份貼到 Supabase 的 SQL Editor 執行一次就行；重複執行也不會弄壞已有的資料。
--
-- 只存三樣：名字（用戶自己打的，最多 12 字）、亮了哪些區（18 個字母）、誰跟誰是朋友。
-- 不存位置、不存時間、不存章、不存相片、不存電郵或電話。
--
-- 誰都不能直接讀寫表：表放在不對外的 lhk，開了行級權限（RLS）而且一條放行的規則都沒有。
-- App 只能叫下面 8 個 public.friends_… 函數，每個都先認「密鑰」（手機自己產生的 256 位亂數，伺服器只存它的 SHA-256）。
-- 朋友看得到的只有：名字、亮了哪些區、哪些區全亮了。
--
-- 改這份檔案之後：npm test 會用真的 Postgres（PGlite）跑一遍 tests/friends.test.mjs。

create schema if not exists lhk;
revoke all on schema lhk from public;

create table if not exists lhk.people (
  id uuid primary key default gen_random_uuid(),
  secret_hash bytea not null unique,
  name text not null check (char_length(name) between 1 and 12),
  lit text not null default '',
  full_lit text not null default ''
);

create table if not exists lhk.friends (
  a uuid not null references lhk.people on delete cascade,
  b uuid not null references lhk.people on delete cascade,
  n bigint generated always as identity,
  primary key (a, b),
  check (a < b)
);
create index if not exists friends_b on lhk.friends (b);

create table if not exists lhk.invites (
  code text primary key,
  owner uuid not null references lhk.people on delete cascade,
  until timestamptz not null,
  uses int not null default 0
);
create index if not exists invites_owner on lhk.invites (owner);

alter table lhk.people enable row level security;
alter table lhk.friends enable row level security;
alter table lhk.invites enable row level security;
revoke all on all tables in schema lhk from public;

-- ---------- 內部用 ----------

-- 密鑰 → 是誰（不是我們的格式、或沒有這個人 → null）
create or replace function lhk.who(p_secret text) returns uuid
language sql stable set search_path = '' as $$
  select id from lhk.people
  where p_secret ~ '^[A-Za-z0-9_-]{43}$' and secret_hash = sha256(convert_to(p_secret, 'UTF8'))
$$;

-- 名字：去掉看不見的字元、多餘的空格，最多 12 字
create or replace function lhk.clean_name(p text) returns text
language sql immutable set search_path = '' as $$
  select btrim(left(btrim(regexp_replace(regexp_replace(coalesce(p, ''), '[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]', '', 'g'), '\s+', ' ', 'g')), 12))
$$;

-- 區的代號：只留地圖上那 18 個字母，去重、排好
create or replace function lhk.clean_codes(p text) returns text
language sql immutable set search_path = '' as $$
  select coalesce(string_agg(c, '' order by c collate "C"), '')
  from (select distinct unnest(string_to_array(left(p, 40), null)) as c) x
  where position(c in 'ABCDEFGHJKLMNPQRST') > 0
$$;

-- 一個人的朋友（先加的在前）
create or replace function lhk.friends_of(p_me uuid) returns json
language sql stable set search_path = '' as $$
  select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'lit', p.lit, 'full', p.full_lit) order by f.n), '[]'::json)
  from lhk.friends f join lhk.people p on p.id = case when f.a = p_me then f.b else f.a end
  where p_me in (f.a, f.b)
$$;

create or replace function lhk.count_friends(p_me uuid) returns bigint
language sql stable set search_path = '' as $$
  select count(*) from lhk.friends where p_me in (a, b)
$$;

revoke all on all functions in schema lhk from public;

-- ---------- App 叫的 8 個函數 ----------

-- 加入 / 改名
create or replace function public.friends_join(p_secret text, p_name text, p_lit text, p_full text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_name text := lhk.clean_name(p_name); v_lit text := lhk.clean_codes(p_lit);
begin
  if p_secret is null or p_secret !~ '^[A-Za-z0-9_-]{43}$' or v_name = '' then return json_build_object('error', 'bad'); end if;
  -- 有人惡意灌人頭時，免費空間不會被撐爆
  if lhk.who(p_secret) is null and (select count(*) from lhk.people) >= 20000 then return json_build_object('error', 'full'); end if;
  insert into lhk.people as p (secret_hash, name, lit, full_lit)
  values (sha256(convert_to(p_secret, 'UTF8')), v_name, v_lit, translate(lhk.clean_codes(p_full), translate('ABCDEFGHJKLMNPQRST', v_lit, ''), ''))
  on conflict (secret_hash) do update set name = excluded.name, lit = excluded.lit, full_lit = excluded.full_lit;
  return json_build_object('ok', true);
end $$;

-- 更新自己亮了哪些區（給 null = 不改），拿回朋友的地圖。伺服器已經沒有我 → gone
create or replace function public.friends_sync(p_secret text, p_lit text default null, p_full text default null) returns json
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := lhk.who(p_secret); v_lit text;
begin
  if v_me is null then return json_build_object('error', 'gone'); end if;
  if p_lit is not null then
    v_lit := lhk.clean_codes(p_lit);
    update lhk.people set lit = v_lit, full_lit = translate(lhk.clean_codes(p_full), translate('ABCDEFGHJKLMNPQRST', v_lit, ''), '') where id = v_me;
  end if;
  return json_build_object('friends', lhk.friends_of(v_me));
end $$;

-- 拿一個邀請碼：七日有效，最多 30 個人用；還剩三日以上的舊碼照用，不會每次都變
create or replace function public.friends_invite(p_secret text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := lhk.who(p_secret); v_code text; v_bytes bytea; v_abc constant text := '23456789BCDFGHJKMNPQRSTVWXYZ';
begin
  if v_me is null then return json_build_object('error', 'gone'); end if;
  delete from lhk.invites where until < now();
  select code into v_code from lhk.invites where owner = v_me and until > now() + interval '3 days' and uses < 30 order by until desc limit 1;
  while v_code is null loop
    -- 兩個 uuid 有 244 位真亂數；取 8 個字，每字 16 位再除 28，偏差可以不理
    -- 沒有 0 O 1 I L（會看錯），也沒有 A E U（不會湊出難聽的字）
    v_bytes := sha256(convert_to(gen_random_uuid()::text || gen_random_uuid()::text, 'UTF8'));
    select string_agg(substr(v_abc, 1 + (get_byte(v_bytes, i * 2) * 256 + get_byte(v_bytes, i * 2 + 1)) % 28, 1), '') into v_code from generate_series(0, 7) i;
    begin
      insert into lhk.invites (code, owner, until) values (v_code, v_me, now() + interval '7 days');
    exception when unique_violation then v_code := null;
    end;
  end loop;
  return json_build_object('code', v_code);
end $$;

-- 收到邀請碼，加入之前先看看是誰
create or replace function public.friends_peek(p_code text) returns json
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select json_build_object('name', p.name, 'lit', p.lit, 'full', p.full_lit)
     from lhk.invites i join lhk.people p on p.id = i.owner
     where i.code = p_code and i.until > now() and i.uses < 30),
    json_build_object('error', 'code'))
$$;

-- 用邀請碼互加朋友
create or replace function public.friends_accept(p_secret text, p_code text) returns json
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := lhk.who(p_secret); v_other uuid; v_new int;
begin
  if v_me is null then return json_build_object('error', 'gone'); end if;
  select owner into v_other from lhk.invites where code = p_code and until > now() and uses < 30 for update;
  if v_other is null then return json_build_object('error', 'code'); end if;
  if v_other = v_me then return json_build_object('error', 'self'); end if;
  if not exists (select 1 from lhk.friends where a = least(v_me, v_other) and b = greatest(v_me, v_other)) then
    if lhk.count_friends(v_me) >= 100 or lhk.count_friends(v_other) >= 100 then return json_build_object('error', 'full'); end if;
    insert into lhk.friends (a, b) values (least(v_me, v_other), greatest(v_me, v_other)) on conflict do nothing;
    get diagnostics v_new = row_count;
    update lhk.invites set uses = uses + v_new where code = p_code;
  end if;
  return json_build_object('id', v_other, 'friends', lhk.friends_of(v_me));
end $$;

-- 移除朋友：兩邊都看不到對方
create or replace function public.friends_remove(p_secret text, p_id uuid) returns json
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := lhk.who(p_secret);
begin
  if v_me is null then return json_build_object('error', 'gone'); end if;
  delete from lhk.friends where a = least(v_me, p_id) and b = greatest(v_me, p_id);
  -- 舊的邀請碼作廢：被移除的人不能拿着它自己加回來
  delete from lhk.invites where owner = v_me;
  return json_build_object('friends', lhk.friends_of(v_me));
end $$;

-- 不再分享：伺服器上關於我的東西全部刪掉
create or replace function public.friends_leave(p_secret text) returns json
language plpgsql security definer set search_path = '' as $$
begin
  delete from lhk.people where id = lhk.who(p_secret);
  return json_build_object('ok', true);
end $$;

-- 保活用：每星期叫一次，免費項目才不會因為七日沒有人用而暫停
create or replace function public.friends_ping() returns text
language sql stable security definer set search_path = '' as $$ select case when exists (select 1 from lhk.people) then 'ok' else 'empty' end $$;

-- 只准 App（anon）叫這幾個；其他人、其他函數一律不准
do $$
declare f text;
begin
  foreach f in array array['friends_join(text,text,text,text)', 'friends_sync(text,text,text)', 'friends_invite(text)', 'friends_peek(text)', 'friends_accept(text,text)', 'friends_remove(text,uuid)', 'friends_leave(text)', 'friends_ping()'] loop
    execute format('revoke all on function public.%s from public', f);
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function public.%s from authenticated', f); end if;
    execute format('grant execute on function public.%s to anon', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
