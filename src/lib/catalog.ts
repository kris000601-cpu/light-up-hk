// 靜態資料：景點、區、地方的名字和形狀（打包時就定好，App 運行時不會變）。
// 這裏不讀手機裏的章、不管測試模式——那些在 progress.ts。
// 想改「有哪些景點 / 區 / 地方」就改 data/ 和 tools/，這個檔案只是把生成好的數據交給 App。
import mapData from '../data/hkmap.json'
import spotsData from '../../data/spots.json'
import type { Range } from './range'

export type Region = '港島' | '九龍' | '新界'
export const REGIONS: Region[] = ['港島', '九龍', '新界']

export interface Spot {
  id: string
  district: string
  area: string
  name: string
  tip: string
  lat: number
  lng: number
  kind: string
  verified: boolean
  /** 可蓋章範圍，見 range.ts */
  range: Range
}

/** 一個區的固定資料（進度另外算，見 progress.ts） */
export interface DistrictBase {
  code: string
  /** 簡稱，例如「東」 */
  name: string
  /** 正式名，例如「東區」 */
  fullName: string
  region: Region
  center: [number, number]
  /** 區界的 SVG 路徑（已裁掉海面） */
  d: string
  spots: Spot[]
  /** 這區的地方（編號） */
  places: string[]
}

export const MAP_W = mapData.width
export const MAP_H = mapData.height

export const SPOTS = spotsData as Spot[]
export const SPOT_BY_ID: Record<string, Spot> = Object.fromEntries(SPOTS.map((s) => [s.id, s]))

/** 地方的名字（形狀在 places.ts，用到時才載入） */
export const PLACE_NAMES: Record<string, string> = mapData.placeNames
/** 每個景點在哪個地方（tools/build-map.mjs 算好；座標在水面上的歸同一區最近的地方） */
export const SPOT_PLACE: Record<string, string> = mapData.spotPlace

/** 單字區名要加「區」（東區、南區、北區），其他用簡稱也自然 */
export const label = (d: { name: string }) => (d.name.length === 1 ? d.name + '區' : d.name)

export const DISTRICT_BASE: DistrictBase[] = mapData.districts.map((m) => {
  const fullName = m.name + '區'
  return {
    code: m.code,
    name: m.name,
    fullName,
    region: m.region as Region,
    center: m.center as [number, number],
    d: m.d,
    spots: SPOTS.filter((s) => s.district === fullName),
    places: m.places,
  }
})
