// 讀照片裏的拍攝時間和位置（EXIF），補錄以前去過的地方用（M4）。全部在手機裏讀，不上傳、不存相片。
//
// JPEG 和 iPhone 的 HEIC 都是在檔案裏找「Exif\0\0」，後面接 TIFF 結構（標籤表）。
// 先只讀檔案開頭 512 KB（JPEG 的 EXIF 一定在最前面，HEIC 通常也在前面），找不到才讀整個檔案。
// 2026-12-13 Chris 在 iPhone 上測過（check/photo-test.html）：網頁選相時位置保留着。

export interface PhotoMeta {
  name: string
  /** 拍攝時間（毫秒）；讀不到就沒有 */
  at?: number
  lat?: number
  lng?: number
  /** 相機記下的定位誤差（米），有的照片有 */
  acc?: number
}

const HEAD = 512 * 1024

function findExif(u8: Uint8Array): number {
  for (let i = 0; i < u8.length - 6; i++)
    if (u8[i] === 0x45 && u8[i + 1] === 0x78 && u8[i + 2] === 0x69 && u8[i + 3] === 0x66 && u8[i + 4] === 0 && u8[i + 5] === 0) return i + 6
  return -1
}

/** 「2026:12:11 12:42:58」+ 時區（例如「+08:00」，沒有就當香港時間）→ 毫秒 */
export function exifTime(s: string, offset?: string): number | undefined {
  const m = s.match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/)
  if (!m) return undefined
  const off = offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : '+08:00'
  const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${off}`)
  return Number.isFinite(t) && t > 0 ? t : undefined
}

/** 從檔案內容（ArrayBuffer）讀 EXIF；不是照片或者沒有 EXIF 就回傳 null */
export function parseExif(buf: ArrayBuffer): Omit<PhotoMeta, 'name'> | null {
  const at = findExif(new Uint8Array(buf))
  if (at < 0 || at + 8 > buf.byteLength) return null
  const dv = new DataView(buf, at)
  const order = dv.getUint16(0)
  if (order !== 0x4949 && order !== 0x4d4d) return null
  const le = order === 0x4949
  const u16 = (o: number) => dv.getUint16(o, le)
  const u32 = (o: number) => dv.getUint32(o, le)
  const ifd = (off: number) => {
    const tags: Record<number, { count: number; val: number }> = {}
    const n = u16(off)
    for (let i = 0; i < n; i++) {
      const e = off + 2 + i * 12
      tags[u16(e)] = { count: u32(e + 4), val: e + 8 }
    }
    return tags
  }
  const rat = (o: number) => {
    const d = u32(o + 4)
    return d ? u32(o) / d : NaN
  }
  const str = (t: { count: number; val: number }) => {
    const o = t.count > 4 ? u32(t.val) : t.val
    let s = ''
    for (let i = 0; i < t.count - 1; i++) s += String.fromCharCode(dv.getUint8(o + i))
    return s
  }
  const out: Omit<PhotoMeta, 'name'> = {}
  const ifd0 = ifd(u32(4))
  if (ifd0[0x8769]) {
    const ex = ifd(u32(ifd0[0x8769].val))
    // 0x9003 拍攝時間、0x9011 拍攝時的時區
    const when = ex[0x9003] ?? ex[0x9004]
    if (when) out.at = exifTime(str(when), ex[0x9011] ? str(ex[0x9011]) : undefined)
  }
  if (ifd0[0x8825]) {
    const g = ifd(u32(ifd0[0x8825].val))
    if (g[2] && g[4]) {
      const dms = (t: { val: number }) => {
        const o = u32(t.val)
        return rat(o) + rat(o + 8) / 60 + rat(o + 16) / 3600
      }
      let lat = dms(g[2])
      let lng = dms(g[4])
      if (g[1] && str(g[1]) === 'S') lat = -lat
      if (g[3] && str(g[3]) === 'W') lng = -lng
      if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
        out.lat = lat
        out.lng = lng
      }
      // 0x1F 水平定位誤差（米）
      if (g[0x1f]) {
        const e = rat(u32(g[0x1f].val))
        if (Number.isFinite(e) && e >= 0) out.acc = e
      }
    }
  }
  return out
}

/**
 * 讀一張照片的拍攝時間和位置（先讀開頭；開頭找不到 EXIF 才讀整個檔案）。
 * 開頭已經有 EXIF 但沒有位置，就是拍的時候沒記位置（位置和時間在同一段 EXIF 裏），不用再讀整張。
 */
export async function readPhotoMeta(file: File): Promise<PhotoMeta> {
  try {
    let r: ReturnType<typeof parseExif> = null
    try {
      r = parseExif(await file.slice(0, HEAD).arrayBuffer())
    } catch {
      /* EXIF 剛好被開頭切斷：下面讀整個檔案 */
    }
    if (!r && file.size > HEAD) r = parseExif(await file.arrayBuffer())
    return { name: file.name, ...(r ?? {}) }
  } catch {
    return { name: file.name }
  }
}
