// 印章冊用到的紙和章：一頁紙（章按蓋的位置重現）、單獨一枚小章、沒去過的空章位、一頁的完整內容。
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react'
import { PAPER_H, PAPER_W, faceOfStamp, fullDate, placeStamps, shortDistrict } from '../lib/book'
import type { Stamp } from '../lib/stamps'
import { DryStamp } from './StampArt'
import { AlbumPage, usePhotoPicker } from './PhotoBack'
import { PageTurn } from './PageTurn'
import { usePhotos } from '../lib/photos'
import { deleteBackfill } from '../lib/backfill'
import { useWidth } from '../lib/useWidth'
import { appLink } from '../lib/shareCard'
import { shareOptions } from '../lib/shareOptions'
import { stampContent } from '../lib/shareStamp'
import { ShareSheet } from './ShareSheet'
import { POP } from '../pop/spots'
import { PopOver } from '../pop/PopOver'
import { PopSound } from '../pop/sound'
import type { PageOnScreen } from '../pop/cover'

interface PaperProps {
  stamps: Stamp[]
  /** 縮圖：不加紙紋 */
  lite?: boolean
  /** 加上下兩條細線（跟蓋章頁的紙一樣） */
  ruled?: boolean
  className?: string
  /** 只看清這一枚（uid）：其他章退到很淡，這一枚放到最上面 */
  focus?: string | null
  children?: ReactNode
}

/** 一頁紙：寬度跟着外面，高度按比例；章按蓋的時候的位置和角度放 */
export function BookPaper({ stamps, lite, ruled, className, focus, children }: PaperProps) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const k = w / PAPER_W
  return (
    <div ref={ref} className={`paper${ruled ? ' ruled' : ''}${className ? ' ' + className : ''}`} style={{ aspectRatio: `${PAPER_W} / ${PAPER_H}` }}>
      {w > 0 && (
        <div className="paper-inner" style={{ width: PAPER_W, height: PAPER_H, transform: `scale(${k})` }} aria-hidden="true">
          {placeStamps(stamps).map((o) => (
            <DryStamp
              key={o.stamp.uid ?? o.stamp.id}
              f={o.face}
              seed={o.seed}
              lite={lite}
              style={{
                left: o.px * PAPER_W - 115,
                top: o.py * PAPER_H - 95,
                transform: `rotate(${o.rot}deg)`,
                opacity: focus && o.stamp.uid !== focus ? 0.12 : 1,
                zIndex: focus && o.stamp.uid === focus ? 2 : undefined,
                transition: 'opacity 0.2s',
              }}
            />
          ))}
        </div>
      )}
      {children}
    </div>
  )
}

/** 一枚小章（按蓋的時候的角度），寬度 width 像素 */
export function MiniStamp({ stamp, width, lite = true }: { stamp: Stamp; width: number; lite?: boolean }) {
  const k = width / 230
  return (
    <span className="mini-stamp" style={{ width, height: Math.round(190 * k) }} aria-hidden="true">
      <span className="mini-stamp-in" style={{ transform: `scale(${k})` }}>
        <DryStamp f={faceOfStamp(stamp)} lite={lite} style={{ transform: `rotate(${stamp.rot ?? -4}deg)` }} />
      </span>
    </span>
  )
}

/** 還沒蓋的章位：虛線八角 */
/** fine：大尺寸用的細線（線寬、虛線間距按螢幕像素固定，不隨大小變粗） */
export function EmptyOct({ width, mark = '？', fine }: { width: number; mark?: string; fine?: boolean }) {
  const k = 210 / width
  return (
    <span className="empty-oct" style={{ width, height: Math.round((width * 170) / 210) }} aria-hidden="true">
      <svg viewBox="0 0 210 170" width="100%" height="100%">
        <path
          d="M30 4H180L206 30V140L180 166H30L4 140V30Z"
          fill="none"
          stroke="currentColor"
          strokeWidth={fine ? 1.6 * k : 4}
          strokeDasharray={fine ? `${6 * k} ${5 * k}` : '10 9'}
          strokeLinejoin="round"
        />
      </svg>
      {mark && <span className="empty-oct-mark">{mark}</span>}
    </span>
  )
}

/**
 * 一頁的完整內容：標題、紙、蓋章記錄。
 * 同一景點來很多次，章會疊得看不清：按紙面就逐個看（最近 → 最舊 → 全部），按記錄就直接看那一枚。
 * 被看的那枚放到最上面、其他退到很淡；紙上的位置一點都不動。
 */
export function PageBody({ name, area, district, stamps }: { name: string; area?: string; district: string; stamps: Stamp[] }) {
  const n = stamps.length
  const [focus, setFocus] = useState<string | null>(null)
  const newest = [...stamps].reverse()
  const cycle = () => {
    if (n < 2) return
    const i = focus ? newest.findIndex((s) => s.uid === focus) : -1
    setFocus(i + 1 < n ? newest[i + 1].uid : null)
  }
  // 有立體書的景點：按一下這一頁，它就翻起來（逐個看章改用下面的日子）
  const hasPop = n > 0 && !!POP[stamps[0].spotId]
  const sheet = useRef<HTMLDivElement>(null)
  const [popSound] = useState(() => new PopSound())
  const [pop, setPop] = useState<PageOnScreen | null>(null)
  useEffect(() => () => popSound.close(), [popSound])
  const rise = () => {
    const r = sheet.current?.getBoundingClientRect()
    if (!r || pop) return
    popSound.unlock()
    const k = r.width / PAPER_W
    setPop({
      rect: { x: r.x, y: r.y, w: r.width, h: r.height },
      stamps: placeStamps(stamps).map((o) => ({ face: o.face, x: o.px * r.width, y: o.py * PAPER_H * k, rot: o.rot, k, alpha: focus && o.stamp.uid !== focus ? 0.12 : 1 })),
    })
  }
  const tap = hasPop ? rise : cycle
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      tap()
    }
  }
  const focused = focus ? newest.findIndex((s) => s.uid === focus) : -1
  // 分享：正在看哪一枚就分享哪一枚，沒有就最近那一枚（測試章不可以分享）
  const [sharing, setSharing] = useState(false)
  const shareable = newest.find((s) => s.uid === focus && !s.test) ?? newest.find((s) => !s.test)
  // 紀念冊：紙角翻起，翻到背面是相片（乙「背面」）。只有蓋過章的景點才有
  const [back, setBack] = useState(false)
  const photos = usePhotos(n ? stamps[0].spotId : null)
  const picker = usePhotoPicker(n ? stamps[0].spotId : '', stamps)
  // 補錄章可以刪（一個景點最多一個；現場蓋的不能刪）：按一次問清楚，再按才刪
  const filled = stamps.find((s) => s.backfill)
  const [sure, setSure] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const dropFilled = async () => {
    if (!filled || deleting) return
    if (!sure) return setSure(true)
    setDeleting(true)
    try {
      await deleteBackfill(filled)
    } finally {
      setDeleting(false)
      setSure(false)
    }
  }
  const paper =
    n > 1 || hasPop ? (
      <div ref={sheet} className="pv-paper-tap" role="button" tabIndex={0} aria-label={hasPop ? '打開立體書' : '逐個看清每個章'} onClick={tap} onKeyDown={onKey}>
        <BookPaper stamps={stamps} ruled focus={focused >= 0 ? focus : null} />
      </div>
    ) : (
      <BookPaper stamps={stamps} ruled>
        {n === 0 && (
          <span className="pv-empty">
            <EmptyOct width={150} />
            <span>到了這裏，在「蓋章」頁按一下中間的點就可以蓋章</span>
          </span>
        )}
      </BookPaper>
    )
  return (
    <div className="pv">
      <div className="pv-head">
        <h2 className="pv-title">{name}</h2>
        {/* 翻到相片那一頁時收起：相片要分享哪一張，在大圖裏按 */}
        {shareable && (
          <button type="button" className="pv-share" aria-label="分享這枚章" style={{ visibility: back ? 'hidden' : undefined }} onClick={() => setSharing(true)}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 15V3M7.5 7L12 2.5L16.5 7M8 10.5H5.5V21H18.5V10.5H16" />
            </svg>
          </button>
        )}
        <span className="pv-sub">
          {area ? `${area} · ` : ''}
          {shortDistrict(district)} · {n ? `來過 ${n} 次` : '還沒來過'}
        </span>
      </div>
      {n === 0 ? (
        paper
      ) : (
        <div className={hasPop ? 'pv-pop' : undefined} style={hasPop ? ({ '--under': `url(${import.meta.env.BASE_URL}share-art/${stamps[0].spotId}-crayon.webp)` } as CSSProperties) : undefined}>
          <PageTurn
            turned={back}
            onTurned={setBack}
            front={paper}
            backside={<BookPaper stamps={stamps} lite className="turn-backside" />}
            back={(awake) => <AlbumPage photos={photos} onAdd={picker.open} busy={picker.busy} asleep={!awake} />}
          />
        </div>
      )}
      {pop && <PopOver spot={stamps[0].spotId} page={pop} sound={popSound} onClose={() => setPop(null)} />}
      {n > 1 && !back && !hasPop && (
        <p className="pv-hint" aria-live="polite">
          {focused < 0 ? '章疊在一起看不清？按一下紙面，逐個看' : `正在看第 ${n - focused} 次的章 · 再按看下一個`}
        </p>
      )}
      {n > 0 && (
        <ol className="pv-log" aria-label="蓋章記錄">
          {newest.map((s, i) => {
            const row = (
              <>
                <span className="pv-no">{s.test ? '測試' : s.backfill ? '補錄' : `No.${s.no}`}</span>
                <span className="pv-date">{fullDate(s.at)}</span>
                <span className="pv-nth">{n - i === 1 ? '第一次來' : `第 ${n - i} 次`}</span>
              </>
            )
            return (
              <li key={s.uid ?? s.id}>
                {n > 1 ? (
                  <button type="button" className={s.uid === focus ? 'pv-row on' : 'pv-row'} aria-pressed={s.uid === focus} onClick={() => setFocus(s.uid === focus ? null : s.uid)}>
                    {row}
                  </button>
                ) : (
                  <span className="pv-row">{row}</span>
                )}
              </li>
            )
          })}
        </ol>
      )}
      {n > 0 && picker.input}
      {shareable && (
        <ShareSheet
          open={sharing}
          label="分享這枚章"
          make={() => stampContent(shareable)}
          options={shareOptions(shareable.spotId)}
          text={`${name} · 點亮香港 ${appLink()}`}
          fileName={`點亮香港-${name}`}
          onClose={() => setSharing(false)}
        />
      )}
      {filled && !back && (
        <p className="pv-del">
          <button type="button" className={sure ? 'link danger' : 'link'} disabled={deleting} onClick={dropFilled}>
            {sure
              ? `確定刪除補錄章？${n > 1 ? '現場蓋的章不會刪' : photos?.length ? `這一頁和 ${photos.length} 張相會一起拿走` : '這一頁會一起拿走'}`
              : '刪除補錄章'}
          </button>
        </p>
      )}
    </div>
  )
}
