// 「我的」頁：補錄以前去過的地方（M4）。揀相 → 讀位置 → 列出找到的景點讓用戶揀 → 按了才寫進手機。
// 規則和寫入在 lib/backfill.ts，讀相片在 lib/exif.ts；這裏只管畫面。
import { useEffect, useMemo, useRef, useState } from 'react'
import { PLACE_NAMES, SPOT_PLACE } from '../lib/catalog'
import { readPhotoMeta } from '../lib/exif'
import { planBackfill, writeBackfill, type BackfillPlan } from '../lib/backfill'
import { useLit } from '../lib/lit'
import { useProgressReady } from '../lib/progress'
import { currentStamps, useStamps } from '../lib/stamps'
import { addPhotos } from '../lib/photos'
import { fullDate } from '../lib/book'
import { useTestMode } from '../lib/testMode'

type Phase =
  | { k: 'idle' }
  | { k: 'reading'; done: number; total: number }
  | { k: 'plan'; plan: BackfillPlan; picked: Set<string>; lightPlaces: boolean; album: boolean }
  | { k: 'writing' }

/**
 * 用 image/*，不要逐個列格式。2026-12-13 查過 WebKit 源碼（WKFileUploadPanel.mm 的 _preferredAssetRepresentationMode）：
 * 列明格式（例如 image/heic,image/jpeg）一定拿「兼容格式」（iPhone 把 HEIC 轉成 JPEG）；只有 accept 含 image/*、
 * 而且瀏覽器開了內部設定 PhotoPickerPrefersOriginalImageFormat（預設關）時才交原檔。所以 image/* 不會比較慢，有機會快。
 * 揀完相要等幾秒的原因不在這裏：iPhone 逐張準備好全尺寸相片（轉格式、相片在 iCloud 就先下載）才關上相簿交給網頁，
 * 網頁不能只要位置。測試模式下這張卡會寫出每一步用了多久（diagText）。
 */
const ACCEPT = 'image/*'

export function BackfillCard() {
  const { stamps } = useStamps()
  const { lit: litRecs } = useLit()
  // 章和點亮的地方都讀到了才可以揀相（不然會把已經亮了的地方當成新的）
  const ready = useProgressReady()
  // 已經「真的」亮了的地方：只算正式的（不算測試模式點亮的、測試章推出來的）——
  // 不然測試模式開着時補錄，會把只是測試亮了的地方當成已經亮了而跳過，清走測試數據後那一塊反而是暗的
  const lit = useMemo(() => {
    const s = new Set<string>()
    for (const x of litRecs) if (!x.test) s.add(x.place)
    for (const x of stamps) if (!x.test && SPOT_PLACE[x.spotId]) s.add(SPOT_PLACE[x.spotId])
    return s
  }, [litRecs, stamps])
  const [phase, setPhase] = useState<Phase>({ k: 'idle' })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // 按了「揀相」到相片交過來之間（iPhone 在處理相片）：先顯示「準備中」，免得以為沒反應又再按
  const [waiting, setWaiting] = useState(false)
  const test = useTestMode()
  // 測試模式：按「揀相」的時間（Date.now），和揀相每一步用了多久
  const tapAt = useRef(0)
  const [diag, setDiag] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  // 揀了的相片（放進紀念冊時要用原檔）
  const picks = useRef<File[]>([])
  // 在相簿按了「取消」：收起「等相片」（React 沒有 onCancel，直接聽 input 的 cancel 事件）
  useEffect(() => {
    const el = file.current
    if (!el) return
    const off = () => setWaiting(false)
    el.addEventListener('cancel', off)
    return () => el.removeEventListener('cancel', off)
  }, [])

  const onPick = async (list: FileList | null) => {
    const got = Date.now()
    setWaiting(false)
    const files = list ? [...list] : []
    if (file.current) file.current.value = ''
    if (!files.length) return
    picks.current = files
    setMsg(null)
    setPhase({ k: 'reading', done: 0, total: files.length })
    const t0 = performance.now()
    const metas = []
    for (let i = 0; i < files.length; i++) {
      metas.push(await readPhotoMeta(files[i]))
      setPhase({ k: 'reading', done: i + 1, total: files.length })
    }
    const t1 = performance.now()
    const plan = await planBackfill(metas, stamps, lit)
    setDiag(diagText(files, tapAt.current, got, t1 - t0, performance.now() - t1))
    const picked = new Set(plan.spots.filter((x) => x.status === 'new').map((x) => x.spot.id))
    // 一個景點、一個新地方都沒找到：直接說清楚。找到的景點都蓋過章的話，仍然可以把相片放進紀念冊
    if (!plan.spots.length && !plan.places.length) {
      setPhase({ k: 'idle' })
      setMsg({ ok: false, text: emptyText(plan) })
      return
    }
    setPhase({ k: 'plan', plan, picked, lightPlaces: true, album: false })
  }

  const confirm = async () => {
    if (phase.k !== 'plan') return
    const { plan, picked, lightPlaces, album } = phase
    setPhase({ k: 'writing' })
    try {
      const r = await writeBackfill(
        plan.spots.filter((x) => x.status === 'new' && picked.has(x.spot.id)),
        lightPlaces ? plan.places : [],
      )
      // 相片放進紀念冊：揀了的補錄景點，和本來已經有章的景點，每個景點只放最早那一張（相片連着拍攝那天的那一次來）。
      // 章和地方已經寫好了；相片一張張加，某一張壞了 / 手機滿了只少那一張，並且如實說
      let saved = 0
      let failed = 0
      if (album) {
        const all = currentStamps()
        for (const x of plan.spots) {
          if (x.status === 'new' && !picked.has(x.spot.id)) continue
          const mine = all.filter((s) => s.spotId === x.spot.id && !s.test)
          if (!mine.length) continue
          const one = picks.current[x.first]
          if (!one) continue
          try {
            saved += await addPhotos(x.spot.id, mine, [one])
          } catch {
            failed++
          }
        }
      }
      picks.current = []
      setPhase({ k: 'idle' })
      const done = [r.stamps ? `補錄了 ${r.stamps} 個景點` : '', r.places ? `點亮了 ${r.places} 個地方` : '', saved ? `${saved} 張相放進了紀念冊` : ''].filter(Boolean).join('，')
      setMsg({
        ok: !failed,
        text:
          (done ? `${done}。印章冊和地圖已經更新。` : failed ? '' : '沒有要補錄的（可能剛剛已經加過）。') +
          (failed ? `有 ${failed} 張相放不進紀念冊（相片讀不到，或者手機空間不夠），可以之後在印章冊那一頁再加。` : ''),
      })
    } catch {
      setPhase({ k: 'idle' })
      setMsg({ ok: false, text: '寫不進手機，甚麼都沒有加。再試一次。' })
    }
  }

  const toggle = (id: string) => {
    if (phase.k !== 'plan') return
    const picked = new Set(phase.picked)
    if (picked.has(id)) picked.delete(id)
    else picked.add(id)
    setPhase({ ...phase, picked })
  }

  const busy = phase.k === 'reading' || phase.k === 'writing'
  return (
    <section className="card-block backfill" aria-labelledby="backfill-title">
      <h2 id="backfill-title" className="block-title">
        補錄以前去過的地方
      </h2>
      <p className="block-text small">
        在相簿裏揀以前在外面拍的相。相片的位置落在景點範圍裏，就當你去過：加一個虛線的「補錄」章（日子是拍相那天），地圖上那一塊也會亮。相片只在手機裏讀，不會上傳；你揀「放進紀念冊」才會存一份在手機裏。
      </p>
      <button
        type="button"
        className="btn-outline"
        disabled={!ready || busy}
        onClick={() => {
          setMsg(null)
          setDiag(null)
          setWaiting(true)
          tapAt.current = Date.now()
          file.current?.click()
        }}
      >
        從相簿揀相
      </button>
      <input ref={file} type="file" accept={ACCEPT} multiple hidden onChange={(e) => onPick(e.target.files)} />
      <p className="fine">揀完按一次「完成」就好：iPhone 要逐張準備相片，相簿會停住一陣才關上，張數越多越久。同一個地方揀一張就夠。</p>
      {waiting && phase.k === 'idle' && (
        <p className="backup-state" role="status">
          等相片……
        </p>
      )}
      {phase.k === 'reading' && (
        <p className="backup-state" role="status">
          讀取相片的位置：{phase.done} / {phase.total}
        </p>
      )}
      {phase.k === 'writing' && (
        <p className="backup-state" role="status">
          寫進手機……
        </p>
      )}

      {phase.k === 'plan' && (
        <div className="backup-confirm backfill-plan" role="alertdialog" aria-label="確認補錄">
          <p>
            揀了 {phase.plan.total} 張，{phase.plan.inHK} 張在香港拍、有位置；落在 <b>{phase.plan.spots.length}</b> 個景點範圍裏。
          </p>
          {phase.plan.spots.length > 0 && (
            <ul className="backfill-list">
              {phase.plan.spots.map((x) => {
                const can = x.status === 'new'
                return (
                  <li key={x.spot.id} className={can ? '' : 'off'}>
                    <label>
                      <input type="checkbox" disabled={!can} checked={can && phase.picked.has(x.spot.id)} onChange={() => toggle(x.spot.id)} />
                      <span className="bf-name">{x.spot.name}</span>
                      <span className="bf-note">
                        {x.status === 'stamped' ? '已經蓋過章' : x.status === 'backfilled' ? '以前補錄過' : `${fullDate(x.at)} · ${x.photos} 張相`}
                      </span>
                    </label>
                  </li>
                )
              })}
            </ul>
          )}
          {phase.plan.places.length > 0 && (
            <label className="bf-places">
              <input type="checkbox" checked={phase.lightPlaces} onChange={() => setPhase({ ...phase, lightPlaces: !phase.lightPlaces })} />
              <span>
                同時點亮相片所在的 {phase.plan.places.length} 個地方（{phase.plan.places
                  .slice(0, 4)
                  .map((p) => PLACE_NAMES[p.id] ?? p.id)
                  .join('、')}
                {phase.plan.places.length > 4 ? '……' : ''}）
              </span>
            </label>
          )}
          {phase.plan.spots.length > 0 && (
            <label className="bf-places">
              <input type="checkbox" checked={phase.album} onChange={() => setPhase({ ...phase, album: !phase.album })} />
              <span>每個景點放一張相進紀念冊（最早那張，放在印章冊那一頁的背面）</span>
            </label>
          )}
          <div className="backup-btns">
            <button type="button" className="btn-primary" disabled={!phase.picked.size && !(phase.lightPlaces && phase.plan.places.length) && !(phase.album && phase.plan.spots.some((x) => x.status !== 'new'))} onClick={confirm}>
              {phase.picked.size ? `補錄 ${phase.picked.size} 個景點` : phase.lightPlaces && phase.plan.places.length ? '點亮這些地方' : '放進紀念冊'}
            </button>
            <button
              type="button"
              className="btn-small"
              onClick={() => {
                picks.current = []
                setPhase({ k: 'idle' })
              }}
            >
              取消
            </button>
          </div>
        </div>
      )}
      {msg && (
        <p className={msg.ok ? 'backup-msg' : 'warn'} role="status">
          {msg.text}
        </p>
      )}
      {test && diag && <p className="fine">測試：{diag}</p>}
    </section>
  )
}

/**
 * 測試模式：揀相每一步用了多久、iPhone 交過來的是甚麼格式（查「揀相慢」用，只有開了測試模式才顯示）。
 * iPhone 逐張準備好相片才一次過交給網頁；如果檔案時間是這次揀相時才寫的，相鄰兩張相差多少就是準備一張用了多久。
 */
function diagText(files: File[], tap: number, got: number, readMs: number, planMs: number): string {
  const sec = (ms: number) => (ms / 1000).toFixed(1)
  const types = new Map<string, number>()
  for (const f of files) types.set(f.type || '?', (types.get(f.type || '?') ?? 0) + 1)
  const mb = files.reduce((n, f) => n + f.size, 0) / 1e6
  const parts = [
    `由按「從相簿揀相」到收到相片 ${tap ? sec(got - tap) : '?'} 秒（包括你揀相的時間）`,
    `收到 ${files.length} 張：${[...types].map(([t, n]) => `${t} ×${n}`).join('、')}，共 ${mb.toFixed(1)} MB（例如 ${files[0].name}）`,
  ]
  const times = files.map((f) => f.lastModified).sort((a, b) => a - b)
  if (tap && times[0] >= tap - 2000 && times[times.length - 1] <= got + 2000) {
    const gaps = times.slice(1).map((t, i) => sec(t - times[i]))
    parts.push(
      `檔案寫好的時間：第一張在按掣後 ${sec(times[0] - tap)} 秒${gaps.length ? `，之後每張相隔 ${gaps.join('、')} 秒` : ''}，最後一張寫好到交給網頁 ${sec(got - times[times.length - 1])} 秒`,
    )
  } else parts.push('檔案時間是相片原本的時間，推算不到 iPhone 每張準備了多久')
  parts.push(`這個 App 讀位置 ${Math.round(readMs)} 毫秒，對景點和地方 ${Math.round(planMs)} 毫秒`)
  return parts.join('；') + '。'
}

/** 一個景點、一個新地方都找不到時，說清楚原因 */
function emptyText(p: BackfillPlan): string {
  if (!p.usable) return `揀了 ${p.total} 張，但相片裏都沒有位置（截圖、從網上存的相、拍的時候關了定位，或者揀相時在「選項」裏關了「位置」，都會這樣）。`
  if (!p.inHK) return `揀了 ${p.total} 張，有位置的都不是在香港拍的。`
  if (p.spots.length) return `揀了 ${p.total} 張，落在 ${p.spots.length} 個景點範圍裏（${p.spots.map((x) => x.spot.name).slice(0, 3).join('、')}${p.spots.length > 3 ? '……' : ''}），但都已經蓋過章或補錄過了，相片所在的地方也已經亮了。`
  if (p.rough === p.inHK) return `揀了 ${p.total} 張，在香港拍的 ${p.inHK} 張位置都太粗略（相機記下的誤差超過 100 米，多數是在室內或剛出地鐵時拍的），不能算。`
  return `揀了 ${p.total} 張，${p.inHK} 張在香港拍，但都不在景點範圍裏，相片所在的地方也已經亮了。${p.rough ? `（其中 ${p.rough} 張位置太粗略，沒有算。）` : ''}`
}
