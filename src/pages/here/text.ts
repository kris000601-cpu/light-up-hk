// 首頁上的文字：讀不到位置的原因、時間、距離。改字只改這裏。
import { formatDistance, type LocateError } from '../../lib/locate'
import { isIOS, platform } from '../../lib/install'

const CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Hong_Kong', hour: '2-digit', minute: '2-digit', hour12: false })
/** 「14:05」（香港時間） */
export const clock = (ms: number) => CLOCK.format(ms)

/** 「350 米」「1.2 公里」 */
export const dist = (m: number) => {
  const f = formatDistance(m)
  return `${f.num} ${f.unit}`
}

/** 讀不到位置時，正中下面寫的原因 */
const ERROR_TEXT: Record<Exclude<LocateError, 'denied'>, string> = {
  unavailable: '讀不到位置。請確認手機已開啟定位服務，再試一次。',
  timeout: '定位太久沒有結果。走到比較空曠的地方，再試一次。',
  unsupported: '這個瀏覽器不支援定位，請改用 Safari 或 Chrome。',
}

function deniedText() {
  const p = platform()
  if (p === 'ios' || (p === 'installed' && isIOS))
    return '沒有定位權限。請到 iPhone「設定」→「私隱與安全性」→「定位服務」，確認已開啟，並允許 Safari 網站使用位置，然後回來再按一次。'
  return '沒有定位權限。請按網址列左邊的圖示（或手機「設定」→「應用程式」→ 瀏覽器 →「權限」），允許使用「位置」，然後再按一次。'
}

export const errorText = (err: LocateError) => (err === 'denied' ? deniedText() : ERROR_TEXT[err])
