// 沙盤的尺寸。一個單位 = 地圖一格（62.7 米），x 向東、z 向南、y 向上，原點在地圖正中。
// 高度是誇張過的（跟真的建築模型一樣，不誇張就像一張平紙）：改 ZT、ZB 要連 tools/build-city.mjs 一齊改、重跑（天光遮擋按它算）
import hk from '../data/hkmap.json'

export const MU = 62.7
export const ZT = 2.3
export const ZB = 3.0
/** 陸地比海面高多少 */
export const BASE = 0.35
/** 白模的白天拉到最遠：全港 18 塊紙，北面向上，剛好入鏡 */
export const FAR = { x: -4, z: 168, wide: 1060, az: 0, tilt: 0.1 }
export const W = hk.width
export const H = hk.height
const P = hk.proj

/** 經緯度 → 沙盤上的位置 */
export const toXZ = (lat: number, lng: number): [number, number] => [(lng * P.kx - P.minX) * P.s + P.pad - W / 2, (-lat - P.minY) * P.s + P.pad - H / 2]
export const groundY = (metres: number) => BASE + (metres / MU) * ZT
