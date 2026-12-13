// 「我的」頁：補錄以前去過的地方（M4）。揀相 → 讀位置 → 列出找到的景點讓用戶揀 → 按了才寫進手機。
// 規則和寫入在 lib/backfill.ts，讀相片在 lib/exif.ts；這裏只管畫面。
import { useEffect, useRef, useState } from 'react'
import { PLACE_NAMES } from '../lib/catalog'
import { readPhotoMeta } from '../lib/exif'
import { planBackfill, writeBackfill, type BackfillPlan } from '../lib/backfill'
import { useLitPlaces } from '../lib/progress'
import { currentStamps, useStamps } from '../lib/stamps'
import { addPhotos } from '../lib/photos'
import { fullDate } from '../lib/book'

type Phase =
  | { k: 'idle' }
  | { k: 'reading'; done: number; total: number }
  | { k: 'plan'; plan: BackfillPlan; picked: Set<string>; lightPlaces: boolean; album: boolean }
  | { k: 'writing' }

/** 列明 HEIC：iPhone 可能直接交原檔，不用先轉成 JPEG（轉格式是揀完相要等幾秒的主因，見 check/photo-test.html） */
const ACCEPT = 'image/heic,image/heif,image/jpeg,image/png'

export function BackfillCard() {
  const { stamps, ready } = useStamps()
  const lit = useLitPlaces()
  const [phase, setPhase] = useState<Phase>({ k: 'idle' })
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  // 按了「揀相」到相片交過來之間（iPhone 在處理相片）：先顯示「準備中」，免得以為沒反應又再按
  const [waiting, setWaiting] = useState(false)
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
    setWaiting(false)
    const files = list ? [...list] : []
    if (file.current) file.current.value = ''
    if (!files.length) return
    picks.current = files
    setMsg(null)
    setPhase({ k: 'reading', done: 0, total: files.length })
    const metas = []
    for (let i = 0; i < files.length; i++) {
      metas.push(await readPhotoMeta(files[i]))
      setPhase({ k: 'reading', done: i + 1, total: files.length })
    }
    const plan = await planBackfill(metas, stamps, lit)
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
      // 相片放進紀念冊：揀了的補錄景點，和本來已經有章的景點（相片連着拍攝那天的那一次來）
      let saved = 0
      if (album) {
        const all = currentStamps()
        for (const x of plan.spots) {
          if (x.status === 'new' && !picked.has(x.spot.id)) continue
          const mine = all.filter((s) => s.spotId === x.spot.id && !s.test)
          if (!mine.length) continue
          saved += await addPhotos(x.spot.id, mine, x.idx.map((i) => picks.current[i]).filter(Boolean))
        }
      }
      picks.current = []
      setPhase({ k: 'idle' })
      setMsg({
        ok: true,
        text:
          r.stamps || r.places || saved
            ? `${r.stamps ? `補錄了 ${r.stamps} 個景點` : ''}${r.places ? `${r.stamps ? '，' : ''}點亮了 ${r.places} 個地方` : ''}${saved ? `${r.stamps || r.places ? '，' : ''}${saved} 張相放進了紀念冊` : ''}。印章冊和地圖已經更新。`
            : '沒有要補錄的（可能剛剛已經加過）。',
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
          setWaiting(true)
          file.current?.click()
        }}
      >
        從相簿揀相
      </button>
      <input ref={file} type="file" accept={ACCEPT} multiple hidden onChange={(e) => onPick(e.target.files)} />
      <p className="fine">可以一次揀很多張。揀完按「完成」之後，iPhone 要先處理相片，張數多要等幾秒，按一次就好。</p>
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
          <label className="bf-places">
            <input type="checkbox" checked={phase.album} onChange={() => setPhase({ ...phase, album: !phase.album })} />
            <span>把這些相片也放進紀念冊（印章冊那一頁的背面，每個景點最多 12 張）</span>
          </label>
          <div className="backup-btns">
            <button type="button" className="btn-primary" disabled={!phase.picked.size && !(phase.lightPlaces && phase.plan.places.length) && !(phase.album && phase.plan.spots.some((x) => x.status !== 'new'))} onClick={confirm}>
              {phase.picked.size ? `補錄 ${phase.picked.size} 個景點` : phase.lightPlaces && phase.plan.places.length ? '點亮這些地方' : '放進紀念冊'}
            </button>
            <button type="button" className="btn-small" onClick={() => setPhase({ k: 'idle' })}>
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
    </section>
  )
}

/** 一個景點、一個新地方都找不到時，說清楚原因 */
function emptyText(p: BackfillPlan): string {
  if (!p.usable) return `揀了 ${p.total} 張，但相片裏都沒有位置（截圖、從網上存的相、或者拍的時候關了定位都沒有）。`
  if (!p.inHK) return `揀了 ${p.total} 張，有位置的都不是在香港拍的。`
  if (p.spots.length) return `揀了 ${p.total} 張，落在 ${p.spots.length} 個景點範圍裏（${p.spots.map((x) => x.spot.name).slice(0, 3).join('、')}${p.spots.length > 3 ? '……' : ''}），但都已經蓋過章或補錄過了，相片所在的地方也已經亮了。`
  return `揀了 ${p.total} 張，${p.inHK} 張在香港拍，但都不在景點範圍裏，相片所在的地方也已經亮了。`
}
