// 首頁「蓋章」（2026-11-20 Chris 定稿，取代舊的「我在哪」卡片）
//
// 一打開是一張空白的紙：正中只有一點，波紋一圈圈往外擴散，沒有字、沒有導航。
// 按一下 → 讀位置（波紋變快；第一個能用的位置一到，約 1 秒，就出結果，之後在原地悄悄變準）→ 一圈波紋慢慢掃出去，最近的 10 個景點的長條章（只有字）
// 在原地慢慢浮現，像雷達找到東西：方向是真的（上北下南），離中心越遠 = 實際越遠，近的先出現。同時抬頭（收集進度）和底部導航一起浮現。
// 已經在範圍裏的那個景點落在正中（大一號的實心紅章），亮一圈印泥紅，按它蓋章。讀位置失敗也一樣浮現，正中寫原因。
// 定位只在按的那一下讀一次，不在背景追蹤。
//
// 分工（改哪樣只動哪個檔案）：
// · here/session.ts：讀位置的流程（過期、切後台停止、測試假位置、順手點亮地方）
// · lib/radar.ts：揀哪 10 個景點、放在哪裏（方向、距離壓縮、不重疊）
// · here/seals.tsx：長條章的樣子；here/useEmerge.ts：浮現動畫；here/text.ts：文字
// · 這個檔案：把上面拼成畫面（選中的章、小卡片、打開蓋章頁）
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { label, type Spot } from '../lib/catalog'
import { summary, useCountedStamps, useDistricts, useProgressReady } from '../lib/progress'
import { monthDay } from '../lib/format'
import type { Fix } from '../lib/locate'
import { RADAR_N, layoutRadar, radarSpots, shortName, type RadarSpot } from '../lib/radar'
import { navToSpot } from '../lib/where'
import { openBook } from '../lib/nav'
import type { Stamp } from '../lib/stamps'
import { StampPage } from '../components/StampPage'
import { BrowserWarnSheet, mustInstallToStamp } from '../components/BrowserWarn'
import { MOCK, params, useLocateSession } from './here/session'
import { AT_FONT, CENTER_ME, RadarStamp, TextSeal, centerAt, type Tone } from './here/seals'
import { clock, dist, errorText } from './here/text'
import { useEmerge } from './here/useEmerge'

export { HOME_MOCK_REVEALED } from './here/session'

export function HerePage({ active, revealed, onReveal }: { active: boolean; revealed: boolean; onReveal: () => void }) {
  const [sel, setSel] = useState<string | null>(MOCK ? params.get('sel') : null)
  // 蓋章頁：記下打開時的位置。位置過期、或者重新定位，都不會把開着的蓋章頁關掉，也不會留下舊的
  const [stampAt, setStampAt] = useState<{ it: RadarSpot; fix: Fix } | null>(null)
  const stampOpen = useRef(false)
  useEffect(() => {
    stampOpen.current = stampAt !== null
  }, [stampAt])
  const [warnFor, setWarnFor] = useState<RadarSpot | null>(null)
  const [just, setJust] = useState<Stamp | null>(null)

  // 結果作廢或重新讀位置時，畫面上跟舊結果有關的都清走（重新讀時連蓋章頁也關掉）
  const onReset = useCallback((why: 'run' | 'expire') => {
    setSel(null)
    setJust(null)
    setWarnFor(null)
    if (why === 'run') setStampAt(null)
  }, [])
  const { state, round, slow, refining, basis, arrivedRef, run, stillFresh } = useLocateSession({ active, onReveal, onReset, stampOpen })

  const districts = useDistricts()
  const counted = useCountedStamps()
  const ready = useProgressReady()
  const s = summary(districts)
  const latest = counted.at(-1)

  const timesBySpot = useMemo(() => {
    const m: Record<string, number> = {}
    for (const x of counted) m[x.spotId] = (m[x.spotId] ?? 0) + 1
    return m
  }, [counted])
  const codeOf = useMemo(() => Object.fromEntries(districts.map((d) => [d.fullName, d])), [districts])
  const districtLabel = (spot: Spot) => (codeOf[spot.district] ? label(codeOf[spot.district]) : spot.district)

  // 紙面大小（雷達按它排）
  const padRef = useRef<HTMLDivElement>(null)
  const [pad, setPad] = useState({ w: 358, h: 480, ox: 179, oy: 240 })
  useLayoutEffect(() => {
    const el = padRef.current
    if (!el) return
    // 雷達的中心（ox、oy）要落在畫面的整數像素上：例如 iPhone 15 闊 393，正中是 196.5，
    // 所有章就會落在半個像素上，細虛線框在手機上時有時無
    const measure = () => {
      // 切到別的分頁時首頁藏起來，量到 0：不理（不然回來時章會從錯的位置滑回來）
      if (!el.clientWidth || !el.clientHeight) return
      const r = el.getBoundingClientRect()
      setPad({ w: el.clientWidth, h: el.clientHeight, ox: Math.round(r.left + r.width / 2) - r.left, oy: Math.round(r.top + r.height / 2) - r.top })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fix = state.k === 'done' ? state.fix : null
  // 最新（最準）的位置：顏色、距離、能不能蓋都跟它
  // （arrivedRef 在交位置時 onFix 裏已經更新好，所以只跟 fix）
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo(() => (fix ? radarSpots(fix, RADAR_N, arrivedRef.current) : null), [fix])
  const live = useMemo(() => new Map([data?.center, ...(data?.around ?? [])].filter((x): x is RadarSpot => !!x).map((x) => [x.spot.id, x])), [data])
  const liveOf = (p: RadarSpot) => live.get(p.spot.id) ?? p
  // 排位置的那一份
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const geo = useMemo(() => (basis ? radarSpots(basis.fix, RADAR_N, arrivedRef.current) : null), [basis])
  const [fontsVer, setFontsVer] = useState(0)
  useEffect(() => {
    document.fonts?.ready.then(() => setFontsVer(1))
  }, [])
  // fontsVer：網頁字體載入之後重排一次（章的寬度是用真的字體量的）
  const layout = useMemo(
    () => (geo ? layoutRadar(geo, pad.w, pad.h, geo.center ? centerAt(geo.center.spot) : CENTER_ME) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [geo, pad, fontsVer],
  )
  const center = geo?.center ? liveOf(geo.center) : null
  const atBox = geo?.center ? centerAt(geo.center.spot) : null
  const selectedP = layout?.placed.find((p) => p.spot.id === sel) ?? null
  const selected = selectedP ? liveOf(selectedP) : null

  const radarRef = useRef<HTMLDivElement>(null)
  useEmerge(radarRef, layout ? layout.R : null, round)

  // 按正中的大章：先檢查位置還有效、iPhone 瀏覽器要先加主畫面，然後打開蓋章頁（真正存章在蓋章頁壓到底那一下）
  const stamp = (it: RadarSpot) => {
    if (!fix || !stillFresh(fix)) return
    // 假位置蓋的是測試章，不怕丟，在 Safari 也可以試
    if (mustInstallToStamp() && !fix?.fake) {
      setWarnFor(it)
      return
    }
    setStampAt({ it, fix })
  }
  const closeStamp = useCallback(() => setStampAt(null), [])

  const tone = (it: RadarSpot): Tone => (it.can ? 'can' : 'todo')
  const k = state.k

  return (
    <div className={`home st-${k}`}>
      <div className={revealed ? 'home-chrome' : 'home-chrome off'} inert={!revealed}>
        <span className="eyebrow">遊歷護照 · 編號 0008</span>
        <h1 className="app-title">點亮香港</h1>
        <p className="here-stats">
          已點亮 <b>{ready ? s.lit : '–'}</b> / 18 區　景點章 <b>{ready ? s.stamps : '–'}</b> / {s.total} 枚
          {latest && <span>　最近 {monthDay(latest.at)}</span>}
        </p>
      </div>

      <div
        className="home-pad"
        ref={padRef}
        onClick={(e) => {
          if (e.target === e.currentTarget) setSel(null)
        }}
      >
        {/* 還沒有結果：整張紙都可以按（看起來只有正中一點） */}
        {(k === 'idle' || k === 'error') && <button type="button" className="pad-all" onClick={run} aria-label="讀取位置，看看附近可以蓋甚麼章" />}
        <div className="radar" ref={radarRef} style={{ left: pad.ox, top: pad.oy }}>
          {/* 還沒有結果：正中一點 + 波紋 */}
          {(k === 'idle' || k === 'locating') && (
            <span className="ripples" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}

          {layout && k === 'done' && (
            <>
              <span className="sweep" style={{ left: -layout.R - 20, top: -layout.R - 20, width: layout.R * 2 + 40, height: layout.R * 2 + 40 }} aria-hidden="true" />
              <span className="north" style={{ top: -layout.R - 19 }} aria-hidden="true">
                北
              </span>
              {layout.placed.map((p) => (
                <RadarStamp key={p.spot.id} p={p} live={liveOf(p)} tone={tone(liveOf(p))} selected={sel === p.spot.id} onClick={() => setSel(sel === p.spot.id ? null : p.spot.id)} />
              ))}
            </>
          )}

          {/* 正中：可以蓋的大章，或者你的位置點 */}
          {center && fix && atBox && k === 'done' ? (
            <button
              type="button"
              className="at"
              style={{ left: -Math.round(atBox.w / 2), top: -Math.round(atBox.h / 2), width: Math.round(atBox.w), height: Math.round(atBox.h) }}
              onClick={() => stamp(center)}
              aria-label={`你已到達${center.spot.name}，按一下蓋章`}
            >
              <span className="arrive" aria-hidden="true" />
              <span className="at-top">你已到達</span>
              <TextSeal name={shortName(center.spot.name)} font={AT_FONT} tone="can" w={atBox.seal.w} h={atBox.seal.h} />
              <span className="at-hint">
                {just?.spotId === center.spot.id && counted.some((x) => x.uid === just.uid) ? (just.test ? '測試章已蓋好 · 可以再蓋' : `No. ${just.no} 已蓋好 · 可以再蓋`) : timesBySpot[center.spot.id] ? `第 ${timesBySpot[center.spot.id] + 1} 次來 · 按一下蓋章` : '第一次來 · 按一下蓋章'}
              </span>
            </button>
          ) : k === 'done' ? (
            <button type="button" className="me" onClick={run} aria-label="你在這裏 · 按一下重新讀取位置">
              <span className="me-dot" aria-hidden="true" />
            </button>
          ) : (
            <span className="me" aria-hidden="true">
              <span className="me-dot" />
            </span>
          )}

          {k === 'error' && (
            <p className="home-msg" role="alert">
              {errorText(state.err)}
              <br />
              <b>按中間的點再試一次</b>
            </p>
          )}
          {k === 'idle' && state.expired && <p className="home-msg">剛才的位置已經過了 5 分鐘，按中間的點再讀一次</p>}
          {k === 'locating' && slow && (
            <p className="home-msg home-slow" role="status">
              訊號比較弱，再等幾秒……
              <br />
              在室內或高樓之間會慢一點
            </p>
          )}
        </div>

        {/* 按了某個小章：名字、距離、帶我去 */}
        {selected && fix && (
          <div className="rs-card" role="dialog" aria-label={selected.spot.name}>
            <div className="rs-card-text">
              <b>{selected.spot.name}</b>
              <span>
                {selected.spot.area === districtLabel(selected.spot) ? districtLabel(selected.spot) : `${selected.spot.area} · ${districtLabel(selected.spot)}`}
                {' · '}
                {selected.can ? '在範圍裏' : `距離 ${dist(selected.d)}`}
              </span>
              <span>
                {timesBySpot[selected.spot.id] ? (
                  <button type="button" className="link" onClick={() => openBook(selected.spot.id)}>
                    蓋過 {timesBySpot[selected.spot.id]} 次 · 看印章冊
                  </button>
                ) : (
                  '還沒有來過'
                )}
              </span>
            </div>
            {selected.can ? (
              <button type="button" className="btn-seal" onClick={() => stamp(selected)}>
                蓋章
              </button>
            ) : (
              <a className="go-btn" href={navToSpot(selected.spot, fix)} target="_blank" rel="noopener">
                帶我去 ›
              </a>
            )}
          </div>
        )}
      </div>

      <p className={revealed && fix ? 'home-status' : 'home-status off'}>
        {fix && (
          <>
            {fix.fake ? '假位置（試用）' : `${clock(fix.at)} 的位置`} · 誤差約 {fix.acc} 米
            {refining ? ' · 還在對準…' : data && !data.accurate && ' · 太大，暫時不能蓋章'} ·{' '}
            <button type="button" className="link" onClick={run}>
              重新定位
            </button>
          </>
        )}
      </p>

      {stampAt && <StampPage spot={stampAt.it.spot} fix={fix ?? stampAt.fix} distance={stampAt.it.d} onClose={closeStamp} onSaved={setJust} />}
      <BrowserWarnSheet open={warnFor !== null} onClose={() => setWarnFor(null)} />
    </div>
  )
}
