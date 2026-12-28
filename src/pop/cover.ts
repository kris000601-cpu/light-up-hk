// 立體書的封面 = 剛才畫面上那一頁紙：同一種紙、章在同一個位置和角度，所以看起來是那一頁自己翻起來
import { MARK_H, MARK_W } from './size'
import { STAMP_H, STAMP_W, drawFace, stampFonts } from '../lib/shareStamp'
import type { FaceData } from '../lib/face'

/** 紙上一枚章：x、y = 章的中心離紙的左上角幾多像素；k = 放大幾多 */
export interface OnPage {
  face: FaceData
  x: number
  y: number
  rot: number
  k?: number
  alpha?: number
  ink?: string
}
export interface PageOnScreen {
  rect: { x: number; y: number; w: number; h: number }
  stamps: OnPage[]
}

export async function pageCover({ rect, stamps }: PageOnScreen) {
  await Promise.all(stamps.map((s) => stampFonts(s.face)))
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 1250
  const g = c.getContext('2d')!
  // 3D 的燈光偏暖，紙色先補回一點綠和藍，照出來剛好是 App 的紙色 #f3eddf
  g.fillStyle = '#f3f6e7'
  g.fillRect(0, 0, c.width, c.height)
  // 護照內頁的水紋（跟蓋章頁的底紋一樣大）
  const k = c.width / rect.w
  g.scale(k, k)
  g.strokeStyle = '#e4e3cb'
  g.lineWidth = 0.5
  const H = c.height / k
  for (let y = 6; y < H; y += 12) {
    g.beginPath()
    g.moveTo(0, y)
    for (let x = 0; x < rect.w; x += 15) g.quadraticCurveTo(x + 7.5, y + ((x / 15) % 2 ? 3.8 : -3.8), x + 15, y)
    g.stroke()
  }
  g.translate(0, (H - rect.h) / 2) // 紙的正中 = 封面的正中
  for (const s of stamps) {
    g.save()
    g.globalAlpha = s.alpha ?? 1
    g.translate(s.x, s.y)
    g.rotate((s.rot * Math.PI) / 180)
    g.scale(s.k ?? 1, s.k ?? 1)
    g.translate(-STAMP_W / 2, -STAMP_H / 2)
    drawFace(g, s.face, s.ink)
    g.restore()
  }
  return c
}

/** 落在書角的小紙片：齒孔郵票紙，上面是這次蓋的章（日子、編號看得清） */
export async function markCanvas(face: FaceData) {
  await stampFonts(face)
  const c = document.createElement('canvas')
  c.width = MARK_W
  c.height = MARK_H
  const g = c.getContext('2d')!
  const r = 13, gap = 40
  g.fillStyle = '#fbfaf4'
  g.fillRect(r, r, c.width - 2 * r, c.height - 2 * r)
  g.globalCompositeOperation = 'destination-out'
  const hole = (x: number, y: number) => {
    g.beginPath()
    g.arc(x, y, r, 0, 7)
    g.fill()
  }
  for (let x = gap / 2 + 0; x < c.width; x += gap) for (const y of [r, c.height - r]) hole(x, y)
  for (let y = gap / 2 + 0; y < c.height; y += gap) for (const x of [r, c.width - r]) hole(x, y)
  g.globalCompositeOperation = 'source-over'
  g.translate(c.width / 2, c.height / 2)
  g.scale(2.95, 2.95)
  g.translate(-STAMP_W / 2, -STAMP_H / 2)
  drawFace(g, face)
  return c
}
