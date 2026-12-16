// 分享面板裏可以揀的邊框：有插畫的景點先放兩張插畫（淡蠟筆、濃蠟筆），然後是六款通用邊框。地圖只有通用的。
import { hasArt, renderArtFrame } from './shareArt'
import { FRAMES, renderFrame, type ShareContent } from './shareFrames'

export interface ShareOption {
  /** 記住上次用的邊框用（每個景點的插畫算同一款） */
  key: string
  /** 讀屏用的名字，畫面上不寫 */
  name: string
  render: (c: ShareContent, scale: number, type: 'image/png' | 'image/jpeg') => Promise<Blob>
}

const GENERIC: ShareOption[] = FRAMES.map((f) => ({ key: f.id, name: f.name, render: (c, scale, type) => renderFrame(f, c, scale, type) }))

const STYLES: [string, string, string][] = [
  ['', 'art', '淡蠟筆插畫'],
  ['-crayon', 'art-crayon', '濃蠟筆插畫'],
]

export function shareOptions(spotId?: string): ShareOption[] {
  const art = spotId
    ? STYLES.filter(([suffix]) => hasArt(spotId + suffix)).map<ShareOption>(([suffix, key, name]) => ({
        key,
        name,
        render: (c, scale, type) => renderArtFrame(spotId + suffix, c, scale, type),
      }))
    : []
  return [...art, ...GENERIC]
}

// 未在真瀏覽器試過之前，只有網址加 ?share=1 才看得到新的分享面板
export const SHARE_ON = new URLSearchParams(location.search).has('share')

// 上次分享用哪一款（只記在這部手機），下次打開就停在那一款
const LAST = 'lhk.shareFrame'
export const lastFrame = () => {
  try {
    return localStorage.getItem(LAST)
  } catch {
    return null
  }
}
export const rememberFrame = (key: string) => {
  try {
    localStorage.setItem(LAST, key)
  } catch {
    /* 存不到就算 */
  }
}
