import { useCallback, useEffect, useState } from 'react'
import { TabBar } from './components/TabBar'
import { FriendsSheet } from './components/FriendsSheet'
import type { Tab } from './lib/nav'
import { MapPage } from './pages/MapPage'
import { MePage } from './pages/MePage'
import { BookPage } from './pages/BookPage'
import { HOME_MOCK_REVEALED, HerePage } from './pages/HerePage'
import { CityHome } from './pages/CityHome'
import { StampPreview } from './pages/StampPreview'
import { FramePreview } from './pages/FramePreview'
import { BOOKS } from './lib/edition'
import { PopView } from './pop/PopView'
import { POP } from './pop/spots'
import { mockStamps } from './lib/stamps'
import { MOCK_LIT, MOCK_STAMPS, manyStamps } from './lib/mockData'
import { mockLit } from './lib/lit'
import { clearNav, useNavRequest } from './lib/nav'
import { loadPlaces } from './lib/places'
import { takeReopen } from './lib/updates'
import { useLook } from './lib/daylight'
import { skyOf, useCityStyle } from './lib/cityStyle'
import { FRIENDS_ON, keepFriendsOpen, takeInviteLink, useFriendSync } from './lib/friends'

const params = new URLSearchParams(window.location.search)
// 內部預覽：網址加 ?stamps=preview 看 8 個章面圖案（App 裏沒有入口）
const PREVIEW = params.get('stamps') === 'preview'
// 內部預覽：?frames=preview（配 ?mock=1）看分享卡片的六款邊框
const FRAME_PREVIEW = params.get('frames') === 'preview'
// 立體書單獨試看：?pop=s005（立體書只在 3D 版，正式版的舊網址轉過去）
const POP_SPOT = params.get('pop') ?? ''
if (POP_SPOT && !BOOKS && import.meta.env.PROD) window.location.replace(`${import.meta.env.BASE_URL}check/3d/${window.location.search}`)
// 設計稿截圖：?mock=1 用假印章（&many=1 = 每個景點兩個章，測章多了會不會慢）；?tab=book / me / map 直接打開那一格（地圖的 ?d=E 也會打開地圖）
if (params.get('mock') === '1') {
  mockStamps(params.get('many') === '1' ? manyStamps() : MOCK_STAMPS)
  mockLit(MOCK_LIT)
  // 截圖時不要動畫；加 &anim=1 就照樣播（用假數據在手機上試動畫，例如撥雲見霧）
  if (params.get('anim') !== '1') document.documentElement.classList.add('mock')
}
// 在「我的」頁按「有新版本，按這裏換上」重新載入的：回到「我的」頁
const reopen = takeReopen()
const wantTab = params.get('tab') ?? (params.get('d') ? 'map' : null) ?? reopen
const TAB0: Tab = wantTab === 'book' || wantTab === 'me' || wantTab === 'map' ? wantTab : 'here'

// 按了朋友傳來的邀請連結（?f=…）：一打開就看到是誰
const INVITED = takeInviteLink()

export default function App() {
  const [tab, setTab] = useState<Tab>(TAB0)
  // 首頁：一打開只有正中一點，按了讀位置之後（成功或失敗）抬頭和底部導航才浮現；浮現過就不再藏
  const [revealed, setRevealed] = useState(TAB0 !== 'here' || HOME_MOCK_REVEALED || BOOKS)
  const reveal = useCallback(() => setRevealed(true), [])
  // 跨分頁跳轉（區詳情 → 印章冊那一頁、首頁備份提示 → 我的）：切分頁，翻頁 / 捲動由那一頁自己處理
  // 地方的形狀比較大，打開後閒下來才載入（地圖要用、首頁按點時判斷在哪個地方也要用）
  useEffect(() => {
    const t = setTimeout(() => loadPlaces().catch(() => {}), 1500)
    return () => clearTimeout(t)
  }, [])
  const [friends, setFriends] = useState(INVITED)
  const openFriends = useCallback(() => setFriends(true), [])
  const closeFriends = useCallback(() => {
    setFriends(false)
    keepFriendsOpen(false)
  }, [])
  useFriendSync()
  const nav = useNavRequest()
  // 3D 版的首頁是沙盤；手機開不到 3D 就用原來那個首頁
  const [flat, setFlat] = useState(!BOOKS)
  const toFlat = useCallback(() => setFlat(true), [])
  const { night } = useLook()
  const style = useCityStyle()
  useEffect(() => {
    if (!BOOKS) return
    const r = document.documentElement, dark = night && !flat, sky = tab !== 'here' || flat ? '#F3EDDF' : skyOf(style, dark)
    r.dataset.edition = '3d'
    r.dataset.home = style
    r.classList.toggle('night', dark)
    r.classList.toggle('sky', tab === 'here' && !flat)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', sky)
    r.style.background = sky
  }, [night, flat, tab, style])
  useEffect(() => {
    if (!nav) return
    setTab(nav.tab)
    // 只有「翻到某一頁」「捲到某處」要那一頁自己處理完再清
    if (!nav.spotId && !nav.anchor) clearNav()
  }, [nav])
  if (PREVIEW) return <StampPreview />
  if (FRAME_PREVIEW) return <FramePreview />
  if (BOOKS && POP[POP_SPOT])
    return (
      <div className="pop-page">
        <PopView spot={POP_SPOT} />
      </div>
    )

  return (
    <div className="app">
      <main className="page">
        {/* 首頁一直掛着（切到別的分頁時只是藏起來），回來時剛才的結果還在 */}
        <div className={flat ? 'home-slot' : 'home-slot city-slot'} hidden={tab !== 'here'}>
          {!BOOKS || flat ? <HerePage active={tab === 'here'} revealed={revealed} onReveal={reveal} /> : <CityHome active={tab === 'here'} onReveal={reveal} onFail={toFlat} />}
        </div>
        {tab === 'map' && <MapPage onFriends={openFriends} />}
        {tab === 'me' && <MePage />}
        {tab === 'book' && <BookPage />}
      </main>
      <TabBar current={tab} onChange={setTab} hidden={!revealed} />
      {FRIENDS_ON && <FriendsSheet open={friends} onClose={closeFriends} />}
    </div>
  )
}
