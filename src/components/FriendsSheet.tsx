// 朋友（M5）：地圖頁下面「朋友」打開的面板。
//   · 還沒開始：一張「朋友看到的你」，填了名字就開始
//   · 開始了：每人一張小地圖（自己排第一，其他照加入的先後，不排名），最後一格虛線是「邀請朋友」
//   · 收到邀請（按了朋友的連結、或者貼了邀請碼）：先看到是誰，再按「加朋友」
// iPhone 的瀏覽器和主畫面 App 分開存東西：在瀏覽器裏只給邀請碼，叫人從主畫面打開再貼。
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { MAP_H, MAP_W, DISTRICT_BASE, label } from '../lib/catalog'
import { acceptInvite, findCode, getInvite, inviteText, joinFriends, leaveFriends, NAME_MAX, peekInvite, removeFriend, setInvited, syncFriends, takeFriendNews, useFriends, useShown, type Friend, type FriendError, type Shown } from '../lib/friends'
import { appLink } from '../lib/shareCard'
import { mustInstallToStamp } from './BrowserWarn'
import { InstallSteps } from './InstallHint'
import { Sheet } from './Sheet'

const ERRORS: Record<FriendError, string> = {
  net: '連不上，遲些再試。',
  code: '這個邀請碼用不到了，請朋友再傳一次。',
  self: '這是你自己的邀請碼。',
  full: '朋友太多，加不到了。',
  bad: '做不到，請再試一次。',
}
const why = (e: unknown) => ERRORS[(e as FriendError) in ERRORS ? (e as FriendError) : 'bad']
const NOTHING: Shown = { lit: '', full: '' }

/** 一張 18 區小地圖。形狀共用（<use>），有很多朋友也不會重複幾十份 */
function DistrictMap({ shown, fresh, name }: { shown: Shown; fresh?: string; name: string }) {
  const lit = DISTRICT_BASE.filter((d) => shown.lit.includes(d.code))
  return (
    <svg className="fmap" viewBox={`-4 -4 ${MAP_W + 8} ${MAP_H + 8}`} role="img" aria-label={`${name}的地圖：${lit.length ? lit.map(label).join('、') : '還沒點亮'}`}>
      {lit.map((d) => (
        <use key={d.code} href={`#fd-${d.code}`} className={`${shown.full.includes(d.code) ? 'full' : 'lit'}${fresh?.includes(d.code) ? ' fresh' : ''}`} />
      ))}
      {DISTRICT_BASE.map((d) => (
        <use key={d.code} href={`#fd-${d.code}`} className="line" />
      ))}
    </svg>
  )
}
const Shapes = () => (
  <svg className="fmap-defs" width="0" height="0" aria-hidden="true">
    <defs>
      {DISTRICT_BASE.map((d) => (
        <path key={d.code} id={`fd-${d.code}`} d={d.d} />
      ))}
    </defs>
  </svg>
)

/** 要按兩次的按鈕（回不了頭的事）：第一下變成確認，4 秒不按就變回去 */
function TwiceButton({ children, sure, onSure, disabled }: { children: string; sure: string; onSure: () => void; disabled: boolean }) {
  const [asked, setAsked] = useState(false)
  useEffect(() => {
    if (!asked) return
    const t = setTimeout(() => setAsked(false), 4000)
    return () => clearTimeout(t)
  }, [asked])
  return (
    <button type="button" className={asked ? 'btn-text sure' : 'btn-text'} disabled={disabled} onClick={() => (asked ? onSure() : setAsked(true))}>
      {asked ? sure : children}
    </button>
  )
}

type View = { at: 'root' } | { at: 'friend'; id: string } | { at: 'me' } | { at: 'code' }
const ROOT: View = { at: 'root' }

export function FriendsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return open ? createPortal(<Panel onClose={onClose} />, document.body) : null
}

function Panel({ onClose }: { onClose: () => void }) {
  const { me, friends, invited } = useFriends()
  const mine = useShown()
  const [view, setView] = useState<View>(ROOT)
  const [note, setNote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const go = useCallback((v: View) => {
    setView(v)
    setNote(null)
  }, [])

  /** 做一件要叫伺服器的事：做的時候按鈕按不到，做不成就說一句 */
  const run = async (f: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setNote(null)
    try {
      await f()
    } catch (e) {
      if (e === 'code' || e === 'self') setInvited(null)
      setNote(why(e))
    } finally {
      setBusy(false)
    }
  }

  // 打開時拿一次最新的；剛亮的區慢慢暈開一次（跟自己的地圖一樣）
  const [fresh, setFresh] = useState<Record<string, string>>({})
  const joined = !!me
  const friendsRef = useRef(friends)
  friendsRef.current = friends
  const mineRef = useRef(mine)
  mineRef.current = mine
  useEffect(() => {
    if (!joined) return
    let alive = true
    syncFriends(mineRef.current)
      .then(() => alive && setFresh(takeFriendNews()))
      .catch((e) => alive && setNote(e === 'net' && friendsRef.current.length ? '連不上，這是上次看到的樣子。' : why(e)))
    return () => {
      alive = false
    }
  }, [joined])

  // 邀請碼先拿好：iPhone 只准按了馬上叫出分享選單，不能按了才去拿
  const [code, setCode] = useState<string | null>(null)
  useEffect(() => {
    if (!joined) return setCode(null)
    let alive = true
    getInvite().then(
      (c) => alive && setCode(c),
      () => {},
    )
    return () => {
      alive = false
    }
  }, [joined])
  const send = (c: string) => {
    const text = inviteText(c, appLink())
    if (navigator.share) return navigator.share({ text }).catch(() => undefined) // 取消了：甚麼都不用說
    return navigator.clipboard.writeText(text).then(
      () => setNote('已複製，貼給朋友就行。'),
      () => setNote(text),
    )
  }
  const invite = () => {
    if (code) return void send(code)
    run(async () => {
      const c = await getInvite()
      setCode(c)
      await send(c)
    })
  }

  // 收到邀請：看看是誰
  const [guest, setGuest] = useState<Omit<Friend, 'id'> | null>(null)
  useEffect(() => {
    setGuest(null)
    if (!invited) return
    let alive = true
    peekInvite(invited).then(
      (g) => alive && setGuest(g),
      (e) => {
        if (!alive) return
        if (e === 'code') setInvited(null)
        setNote(why(e))
      },
    )
    return () => {
      alive = false
    }
  }, [invited])

  const start = (name: string) =>
    run(async () => {
      await joinFriends(name, mineRef.current ?? NOTHING)
      if (invited) await accept(invited)
      else go(ROOT)
    })
  const accept = async (c: string) => {
    await acceptInvite(c)
    setFresh(takeFriendNews())
    go(ROOT)
  }

  // ---- 手機的「返回」：先退回名單，再關面板，不離開這一頁（跟分享面板一樣） ----
  const nowRef = useRef({ view, onClose })
  nowRef.current = { view, onClose }
  useEffect(() => {
    const push = () => history.pushState({ ...history.state, friendsSheet: true }, '')
    if (!history.state?.friendsSheet) push()
    const onPop = () => {
      if (history.state?.friendsSheet) return
      if (nowRef.current.view.at === 'root') return nowRef.current.onClose()
      push()
      go(ROOT)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [go])
  const leaving = useRef(false)
  const close = () => {
    if (leaving.current) return
    leaving.current = true
    nowRef.current.view = ROOT
    if (history.state?.friendsSheet) history.back()
    else onClose()
  }

  // ---- 畫面 ----
  const inBrowser = !me && mustInstallToStamp()
  const friend = view.at === 'friend' ? friends.find((f) => f.id === view.id) : undefined
  // 看着的朋友剛好不見了（對方移除了我）：回到名單
  const at = view.at === 'friend' && !friend ? 'root' : view.at
  const wait = mine === null // 自己的章還沒讀到：這時開始會送出一張空的地圖

  const nameForm = (button: string, more?: ReactNode) => (
    <form
      className="fform"
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault()
        const name = String(new FormData(e.currentTarget).get('name') ?? '')
        if (name.trim()) start(name)
      }}
    >
      <input name="name" className="fname" defaultValue={me?.name ?? ''} placeholder="你的名字" aria-label="你的名字" autoComplete="nickname" enterKeyHint="done" maxLength={NAME_MAX * 2} required />
      <p className="fine">朋友只看得到你亮了哪些區，看不到位置和時間。</p>
      <div className="fbtns">
        <button type="submit" className="btn-primary" disabled={busy || wait}>
          {button}
        </button>
        {more}
      </div>
    </form>
  )

  let title = '朋友'
  let body: ReactNode
  if (at === 'root' && invited && !inBrowser) {
    title = guest ? guest.name : '朋友'
    const no = (
      <button type="button" className="btn-small" onClick={() => setInvited(null)}>
        不加
      </button>
    )
    body = (
      <>
        <DistrictMap shown={guest ?? NOTHING} name={title} />
        {!guest ? null : me ? (
          <div className="fbtns">
            <button type="button" className="btn-primary" disabled={busy} onClick={() => run(() => accept(invited))}>
              加朋友
            </button>
            {no}
          </div>
        ) : (
          nameForm('加朋友', no)
        )}
      </>
    )
  } else if (inBrowser) {
    title = invited && guest ? guest.name : '朋友'
    body = (
      <>
        {invited && guest && <DistrictMap shown={guest} name={guest.name} />}
        <div>
          <InstallSteps />
          {invited && <p className="install-steps">打開之後，在「地圖」頁按「朋友」，貼上邀請碼：</p>}
        </div>
        {invited && (
          <button
            type="button"
            className="fcode"
            onClick={() =>
              navigator.clipboard?.writeText(invited).then(
                () => setNote('已複製。'),
                () => {},
              )
            }
          >
            {invited}
          </button>
        )}
      </>
    )
  } else if (!me) {
    body = (
      <>
        <DistrictMap shown={mine ?? NOTHING} name="你" />
        {at === 'code' ? <CodeForm onCode={(c) => (setInvited(c), go(ROOT))} /> : nameForm('好')}
        {at !== 'code' && (
          <button type="button" className="btn-text" onClick={() => go({ at: 'code' })}>
            輸入邀請碼
          </button>
        )}
      </>
    )
  } else if (at === 'me') {
    title = '我'
    body = (
      <>
        <DistrictMap shown={mine ?? NOTHING} name="你" />
        {nameForm('好')}
        <TwiceButton
          sure="再按一次，朋友就看不到你"
          disabled={busy}
          onSure={() =>
            run(async () => {
              await leaveFriends()
              go(ROOT)
            })
          }
        >
          不再分享
        </TwiceButton>
      </>
    )
  } else if (at === 'friend' && friend) {
    title = friend.name
    body = (
      <>
        <DistrictMap shown={friend} name={friend.name} />
        <p className="fnames">
          {DISTRICT_BASE.map((d) => (
            <span key={d.code} className={friend.full.includes(d.code) ? 'full' : friend.lit.includes(d.code) ? 'on' : undefined}>
              {label(d)}
            </span>
          ))}
        </p>
        <TwiceButton
          sure={`再按一次，移除${friend.name}`}
          disabled={busy}
          onSure={() =>
            run(async () => {
              await removeFriend(friend.id)
              setCode(null) // 舊的邀請碼已經作廢
              go(ROOT)
              getInvite().then(setCode, () => {})
            })
          }
        >
          移除朋友
        </TwiceButton>
      </>
    )
  } else if (at === 'code') {
    title = '邀請碼'
    body = <CodeForm onCode={(c) => (setInvited(c), go(ROOT))} />
  } else {
    body = (
      <>
        <ul className="fgrid">
          <li>
            <button type="button" className="fcard" onClick={() => go({ at: 'me' })}>
              <DistrictMap shown={mine ?? NOTHING} name="你" />
              <span className="fcard-name">{me.name}</span>
            </button>
          </li>
          {friends.map((f) => (
            <li key={f.id}>
              <button type="button" className="fcard" onClick={() => go({ at: 'friend', id: f.id })}>
                <DistrictMap shown={f} fresh={fresh[f.id]} name={f.name} />
                <span className="fcard-name">{f.name}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="fcard finvite" disabled={busy} onClick={invite}>
              <span className="fcard-name">邀請朋友</span>
              <span className="finvite-code">{code}</span>
            </button>
          </li>
        </ul>
        <button type="button" className="btn-text" onClick={() => go({ at: 'code' })}>
          輸入邀請碼
        </button>
      </>
    )
  }

  const stop = (e: { stopPropagation: () => void }) => e.stopPropagation()
  return (
    // 手勢、點擊不要漏到後面的頁面（React 的事件會穿過 portal）
    <div className="friends-layer" onTouchStart={stop} onTouchEnd={stop} onTouchCancel={stop} onClick={stop}>
      <Sheet open label={title} onClose={close}>
        <Shapes />
        <div className="sheet-head fhead">
          {at !== 'root' && (
            <button type="button" className="fback" aria-label="返回" onClick={() => go(ROOT)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
          )}
          <h2 className="sheet-title">{title}</h2>
        </div>
        {body}
        {note && (
          <p className="fnote" role="status">
            {note}
          </p>
        )}
      </Sheet>
    </div>
  )
}

/** 貼上朋友傳來的整段話、或者自己打邀請碼：認得出就馬上去看是誰，不用再按 */
function CodeForm({ onCode }: { onCode: (code: string) => void }) {
  return (
    <input
      className="fname fname-code"
      aria-label="邀請碼"
      placeholder="貼上邀請碼"
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      autoFocus
      onChange={(e) => {
        const c = findCode(e.currentTarget.value)
        if (c) onCode(c)
      }}
    />
  )
}
