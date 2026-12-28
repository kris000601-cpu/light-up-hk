// 朋友（M5）：互相看「點亮了哪些區」。伺服器那邊的規矩在 supabase/setup.sql。
//
// 沒有帳號、沒有密碼：每部手機自己產生一條密鑰（256 位亂數），只存在這部手機和它的備份裏。
// 送出去的只有三樣：名字、亮了哪些區、哪些區全亮了。位置、時間、章、相片一律不送，連「地方」都不送。
// 沒按過「好」之前甚麼都不送；朋友的地圖存一份在手機，沒網絡也看得到上次的樣子。
import { useEffect, useSyncExternalStore } from 'react'
import { DISTRICT_BASE } from './catalog'
import { MOCK } from './db'
import { FRIENDS_KEY, FRIENDS_URL } from './friendsConfig'
import { useLit, type Lit } from './lit'
import { MOCK_FRIENDS } from './mockData'
import { buildDistricts, litPlacesOf } from './progress'
import { useStamps, type Stamp } from './stamps'

export interface Friend {
  id: string
  name: string
  /** 亮了的區（代號連起來，例如 "ABT"）；full：全部地方都亮了的區 */
  lit: string
  full: string
}
/** 朋友看得到的我 */
export type Shown = Pick<Friend, 'lit' | 'full'>
/** 這部手機的身份（連同備份檔一起帶去新手機） */
export interface FriendIdentity {
  secret: string
  name: string
}
export type FriendError = 'net' | 'code' | 'self' | 'full' | 'bad'

interface State {
  me: FriendIdentity | null
  friends: Friend[]
  /** 上次送出去的 lit|full：一樣就不用再送 */
  sent: string | null
  /** 收到、還沒加的邀請碼 */
  invited: string | null
}

export const FRIENDS_ON = MOCK || !!FRIENDS_URL
export const NAME_MAX = 12

const KEY = 'lhk.friends'
const EMPTY: State = { me: null, friends: [], sent: null, invited: null }
const isFriend = (x: unknown): x is Friend => !!x && typeof x === 'object' && (['id', 'name', 'lit', 'full'] as const).every((k) => typeof (x as Friend)[k] === 'string')

/** 備份檔 / 手機裏讀到的身份：格式不對就當沒有 */
export function cleanIdentity(x: unknown): FriendIdentity | null {
  const m = x as FriendIdentity | null
  if (!m || typeof m !== 'object' || typeof m.secret !== 'string' || !/^[\w-]{43}$/.test(m.secret) || typeof m.name !== 'string') return null
  const name = cleanName(m.name)
  return name ? { secret: m.secret, name } : null
}

// 一打開就要用到，所以這裏叫到的都要是 function（const 寫在後面的話，這時還沒有）
function read(): State {
  if (MOCK) return { ...EMPTY, me: { secret: '', name: 'Chris' }, friends: MOCK_FRIENDS }
  try {
    const d = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<State> | null
    return {
      me: cleanIdentity(d?.me),
      friends: Array.isArray(d?.friends) ? d.friends.filter(isFriend) : [],
      sent: typeof d?.sent === 'string' ? d.sent : null,
      invited: findCode(d?.invited ?? ''),
    }
  } catch {
    return EMPTY
  }
}

const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())
let state = read()
function set(patch: Partial<State>) {
  state = { ...state, ...patch }
  if (!MOCK)
    try {
      localStorage.setItem(KEY, JSON.stringify(state))
    } catch {
      /* 存不了就只在這次有效 */
    }
  emit()
}
// 同一部手機開了兩個分頁：跟着另一個分頁改
window.addEventListener('storage', (e) => {
  if (e.key !== KEY && e.key !== null) return
  state = read()
  emit()
})

export const useFriends = (): State =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
export const friendIdentity = () => (MOCK ? null : state.me)

// ---------- 名字、邀請碼 ----------

/** 名字：去掉多餘的空格和看不見的字元，最多 12 個字（跟伺服器同一套規矩） */
export function cleanName(s: string): string {
  const visible = s.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, '').replace(/\s+/g, ' ').trim()
  return [...visible].slice(0, NAME_MAX).join('').trim()
}

/** 從朋友傳來的整段話、網址，或者自己打的字裏找出邀請碼（8 個字，沒有會看錯的 0 O 1 I L，也沒有 A E U） */
export function findCode(text: string): string | null {
  if (typeof text !== 'string') return null
  const C = '([2-9B-DF-HJKMNP-TV-Z]{8})(?![0-9A-Z])'
  const m = text.match(new RegExp(`[?&]f=${C}`, 'i')) ?? text.match(new RegExp(`邀請碼[：:\\s]*${C}`, 'i')) ?? text.trim().replace(/[\s-]/g, '').match(new RegExp(`^${C}$`, 'i'))
  return m ? m[1].toUpperCase() : null
}

/** 傳給朋友的那句話。邀請碼另外寫出來：iPhone 上網址只會在瀏覽器打開，要抄到主畫面的 App 裏 */
export const inviteText = (code: string, link: string) => `加我做朋友，看看大家點亮了香港哪些區：${link}?f=${code}\n邀請碼 ${code}`

/** 這次打開是不是要馬上開「朋友」面板（按了邀請連結進來的）；分頁裏記住，新版本換上時重新載入也還在 */
const OPEN = 'lhk.friendsOpen'
export function keepFriendsOpen(on: boolean) {
  try {
    if (on) sessionStorage.setItem(OPEN, '1')
    else sessionStorage.removeItem(OPEN)
  } catch {
    /* 記不住不要緊 */
  }
}

/**
 * App 一打開時叫一次：網址有 ?f=邀請碼 就記住它，把網址洗乾淨（之後再打開、加到主畫面都不會又跳出來）。
 * 回傳要不要馬上打開「朋友」面板。
 */
export function takeInviteLink(): boolean {
  if (!FRIENDS_ON) return false
  const url = new URL(window.location.href)
  if (MOCK) {
    // 截圖：&friends=1 名單 / start 還沒開始 / invite 收到邀請
    const v = url.searchParams.get('friends')
    if (v === 'start' || v === 'invite') state = { ...state, me: null, friends: [], invited: v === 'invite' ? 'H7KM3XQP' : null }
    return !!v
  }
  const code = findCode(url.search)
  if (url.searchParams.has('f')) {
    url.searchParams.delete('f')
    window.history.replaceState(window.history.state, '', url)
  }
  if (code) {
    setInvited(code)
    keepFriendsOpen(true)
  }
  try {
    return sessionStorage.getItem(OPEN) === '1'
  } catch {
    return !!code
  }
}

/** 收到（或不要）一個邀請碼 */
export const setInvited = (code: string | null) => set({ invited: code })

// ---------- 叫伺服器 ----------

type Reply = { ok?: true; error?: string; code?: string; id?: string; friends?: Friend[] } & Partial<Friend>

async function call(name: string, args: Record<string, string | null>): Promise<Reply> {
  let r: Reply
  const stop = new AbortController()
  const timer = setTimeout(() => stop.abort(), 12_000)
  try {
    const res = await fetch(`${FRIENDS_URL}/rest/v1/rpc/friends_${name}`, {
      method: 'POST',
      headers: { apikey: FRIENDS_KEY, 'content-type': 'application/json' },
      body: JSON.stringify(args),
      signal: stop.signal,
    })
    if (!res.ok) throw new Error(String(res.status))
    r = await res.json()
    if (!r || typeof r !== 'object') throw new Error('reply')
  } catch {
    throw 'net' satisfies FriendError
  } finally {
    clearTimeout(timer)
  }
  if (r.error === 'gone') {
    // 伺服器已經沒有這個人（在另一部手機按了「不再分享」，或者伺服器重開過）：朋友關係也早就沒有了，回到還沒開始的樣子
    if (state.me && state.me.secret === args.p_secret) set({ me: null, friends: [], sent: null })
    throw 'bad' satisfies FriendError
  }
  if (r.error) throw (['code', 'self', 'full'].includes(r.error) ? r.error : 'bad') as FriendError
  return r
}
const friendsOf = (r: Reply) => (Array.isArray(r.friends) ? r.friends.filter(isFriend) : state.friends)

/** 新的密鑰：43 個字的 base64url（256 位） */
function newSecret() {
  const b = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

// 密鑰先記住再送：回覆在半路斷了，再按一次還是同一個人，伺服器上不會多出一個沒人認領的
let trying = ''

/** 第一次開始，或者改名 */
export async function joinFriends(name: string, shown: Shown) {
  const n = cleanName(name)
  if (!n) throw 'bad' satisfies FriendError
  if (MOCK) return set({ me: { secret: '', name: n } })
  const secret = state.me?.secret ?? (trying ||= newSecret())
  await call('join', { p_secret: secret, p_name: n, p_lit: shown.lit, p_full: shown.full })
  trying = ''
  set({ me: { secret, name: n }, sent: `${shown.lit}|${shown.full}` })
}

/** 拿朋友最新的地圖；自己亮了新的區就順便送上去。兩個一起叫只送一次 */
let syncing: Promise<void> | null = null
export function syncFriends(shown: Shown | null): Promise<void> {
  if (MOCK || !state.me) return Promise.resolve()
  syncing ??= (async () => {
    const me = state.me!
    const key = shown && `${shown.lit}|${shown.full}`
    const send = key !== null && key !== state.sent
    const r = await call('sync', { p_secret: me.secret, p_lit: send ? shown!.lit : null, p_full: send ? shown!.full : null })
    if (state.me?.secret !== me.secret) return // 等回覆的時候按了「不再分享」
    set({ friends: friendsOf(r), ...(send ? { sent: key } : {}) })
  })().finally(() => (syncing = null))
  return syncing
}

export async function getInvite(): Promise<string> {
  if (MOCK) return 'H7KM3XQP'
  const r = await call('invite', { p_secret: state.me!.secret })
  if (!r.code) throw 'net' satisfies FriendError
  return r.code
}

/** 加之前先看看是誰 */
export async function peekInvite(code: string): Promise<Omit<Friend, 'id'>> {
  if (MOCK) return { name: '阿樂', lit: 'ABEJQ', full: 'E' }
  const r = await call('peek', { p_code: code })
  return { name: r.name ?? '', lit: r.lit ?? '', full: r.full ?? '' }
}

/** 加朋友；回傳新朋友的 id */
export async function acceptInvite(code: string): Promise<string> {
  if (MOCK) {
    set({ friends: [...state.friends.filter((f) => f.id !== 'm9'), { id: 'm9', ...(await peekInvite(code)) }], invited: null })
    return 'm9'
  }
  const r = await call('accept', { p_secret: state.me!.secret, p_code: code })
  set({ friends: friendsOf(r), invited: null })
  return r.id ?? ''
}

export async function removeFriend(id: string) {
  if (MOCK) return set({ friends: state.friends.filter((f) => f.id !== id) })
  const r = await call('remove', { p_secret: state.me!.secret, p_id: id })
  set({ friends: friendsOf(r) })
}

/** 不再分享：伺服器刪掉之後，手機才忘記 */
export async function leaveFriends() {
  if (!MOCK) await call('leave', { p_secret: state.me!.secret })
  set({ me: null, friends: [], sent: null })
}

/** 還原備份：這部手機還沒有身份，才用備份裏那個 */
export function restoreIdentity(id: FriendIdentity | null | undefined): boolean {
  if (MOCK || !id || state.me) return false
  set({ me: id, friends: [], sent: null })
  return true
}

// ---------- 上次看到之後，朋友新亮了哪些區 ----------

const SEEN = 'lhk.friendsSeen'
/**
 * 上次在面板裏看到之後才亮的區（朋友 id → 區的代號），取一次就記住已經看過：那幾區慢慢暈開一次。
 * 新朋友（例如有人用了我的邀請碼）整張都算新的。
 */
export function takeFriendNews(): Record<string, string> {
  if (MOCK) return {}
  let seen: Record<string, string> = {}
  try {
    seen = JSON.parse(localStorage.getItem(SEEN) ?? '{}') ?? {}
    localStorage.setItem(SEEN, JSON.stringify(Object.fromEntries(state.friends.map((f) => [f.id, f.lit]))))
  } catch {
    /* 記不住：下次再暈一次，不要緊 */
  }
  const out: Record<string, string> = {}
  for (const f of state.friends) {
    const codes = [...f.lit].filter((c) => !String(seen[f.id] ?? '').includes(c)).join('')
    if (codes) out[f.id] = codes
  }
  return out
}

// ---------- 我亮了哪些區 ----------

/** 只算真的：測試章、用假位置點亮的一律不算（就算測試模式開着） */
export function shownOf(stamps: Stamp[], lit: Lit[]): Shown {
  const real = stamps.filter((s) => !s.test)
  const ds = buildDistricts(real, litPlacesOf(real, lit.filter((x) => !x.test)))
  const codes = (min: (d: (typeof ds)[number]) => boolean) =>
    ds
      .filter(min)
      .map((d) => d.code)
      .sort()
      .join('')
  return { lit: codes((d) => d.litPlaces.length > 0), full: codes((d) => d.frac >= 1) }
}

/** 朋友看得到的我；章或地方還沒讀到、讀取失敗時是 null（這時絕不能送，會把伺服器上的抹掉） */
export function useShown(): Shown | null {
  const s = useStamps()
  const l = useLit()
  return s.ready && l.ready && !s.error && !l.error ? shownOf(s.stamps, l.lit) : null
}

/** 掛在 App 上：自己亮了新的區就送上去；送不到的，回到前台或者有網絡時再試 */
export function useFriendSync() {
  const { me, sent } = useFriends()
  const shown = useShown()
  const key = shown && `${shown.lit}|${shown.full}`
  const need = !MOCK && FRIENDS_ON && !!me && key !== null && key !== sent
  useEffect(() => {
    if (!need || !key) return
    const [lit, full] = key.split('|')
    const go = () => document.visibilityState === 'visible' && navigator.onLine && syncFriends({ lit, full }).catch(() => {})
    go()
    window.addEventListener('online', go)
    document.addEventListener('visibilitychange', go)
    return () => {
      window.removeEventListener('online', go)
      document.removeEventListener('visibilitychange', go)
    }
    // sent 也要看：剛才那次還在送、自己又亮了一區，送完要接着送新的
  }, [need, key, sent])
}

/** 18 個區按代號找 */
export const DISTRICT_BY_CODE = Object.fromEntries(DISTRICT_BASE.map((d) => [d.code, d]))
