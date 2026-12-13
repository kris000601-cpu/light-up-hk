// 做一張帶拍攝時間和 GPS 的測試相（JPEG），試「補錄以前去過的地方」用（不用真的出門拍相）。
// 用法：node tools/make-test-photo.mjs 輸出.jpg 緯度 經度 "2026:12:11 12:42:58" [誤差米]
//       緯度寫 none 就做一張沒有位置的相。
import sharp from 'sharp'
import fs from 'node:fs'

const [out, latArg, lngArg, when = '2026:12:11 12:42:58', accArg] = process.argv.slice(2)
if (!out || !latArg) {
  console.error('用法：node tools/make-test-photo.mjs 輸出.jpg 緯度 經度 "YYYY:MM:DD HH:MM:SS" [誤差米]')
  process.exit(1)
}
const withGps = latArg !== 'none'

// ---- 砌一段 TIFF（大端序）：IFD0 → Exif IFD（拍攝時間、時區）、GPS IFD（緯度、經度、誤差）----
const parts = []
let size = 0
const blob = (b) => {
  const at = size
  parts.push(b)
  size += b.length
  return at
}
const u16 = (v) => Buffer.from([(v >> 8) & 255, v & 255])
const u32 = (v) => Buffer.from([(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255])
const rational = (vals) => Buffer.concat(vals.flatMap(([n, d]) => [u32(n), u32(d)]))
const dms = (deg) => {
  const d = Math.floor(deg)
  const m = Math.floor((deg - d) * 60)
  const s = Math.round(((deg - d) * 60 - m) * 60 * 10000)
  return [[d, 1], [m, 1], [s, 10000]]
}

// 先排好位置：header(8) + IFD0 + Exif IFD + GPS IFD + 數據
const entry = (tag, type, count, valueOrOffset) => Buffer.concat([u16(tag), u16(type), u32(count), valueOrOffset])
const ifdSize = (n) => 2 + n * 12 + 4
const ifd0At = 8
const exifAt = ifd0At + ifdSize(withGps ? 2 : 1)
const gpsAt = exifAt + ifdSize(2)
let dataAt = gpsAt + (withGps ? ifdSize(5) : 0)
const data = []
const put = (buf) => {
  const at = dataAt
  data.push(buf)
  dataAt += buf.length
  return at
}
const dateOff = put(Buffer.from(when + '\0', 'ascii'))
const tzOff = put(Buffer.from('+08:00\0', 'ascii'))
let gpsEntries = []
if (withGps) {
  const lat = Number(latArg), lng = Number(lngArg)
  const latOff = put(rational(dms(Math.abs(lat))))
  const lngOff = put(rational(dms(Math.abs(lng))))
  const accOff = put(rational([[Math.round(Number(accArg ?? 10) * 100), 100]]))
  const ascii2 = (c) => Buffer.from([c.charCodeAt(0), 0, 0, 0])
  gpsEntries = [
    entry(1, 2, 2, ascii2(lat >= 0 ? 'N' : 'S')),
    entry(2, 5, 3, u32(latOff)),
    entry(3, 2, 2, ascii2(lng >= 0 ? 'E' : 'W')),
    entry(4, 5, 3, u32(lngOff)),
    entry(0x1f, 5, 1, u32(accOff)),
  ]
}
blob(Buffer.from('MM'))
blob(u16(42))
blob(u32(ifd0At))
const ifd0 = [entry(0x8769, 4, 1, u32(exifAt))]
if (withGps) ifd0.push(entry(0x8825, 4, 1, u32(gpsAt)))
blob(Buffer.concat([u16(ifd0.length), ...ifd0, u32(0)]))
blob(Buffer.concat([u16(2), entry(0x9003, 2, when.length + 1, u32(dateOff)), entry(0x9011, 2, 7, u32(tzOff)), u32(0)]))
if (withGps) blob(Buffer.concat([u16(gpsEntries.length), ...gpsEntries, u32(0)]))
for (const d of data) blob(d)
const tiff = Buffer.concat(parts)

const app1Body = Buffer.concat([Buffer.from('Exif\0\0', 'binary'), tiff])
const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), u16(app1Body.length + 2), app1Body])

// 一張簡單的相：紙色底 + 一個墨藍方塊（看得出是測試相）
const jpg = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#F3EDDF' } })
  .composite([{ input: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect x="220" y="140" width="200" height="200" fill="#2D3E5C"/></svg>') }])
  .jpeg()
  .toBuffer()
// 插在 JPEG 開頭（FFD8）後面
fs.writeFileSync(out, Buffer.concat([jpg.subarray(0, 2), app1, jpg.subarray(2)]))
console.log(`→ ${out}（${withGps ? `${latArg}, ${lngArg}` : '沒有位置'}，${when}）`)
