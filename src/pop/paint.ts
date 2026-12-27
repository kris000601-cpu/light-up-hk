// 立體書裏要寫字的地方（封面、紙條、招牌、路線牌）和幾種小紋理：用 canvas 即場畫，字體跟 App 一樣
const SERIF = '"Noto Serif TC", serif'

function sheet(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}
let seed = 1
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647

/** 等字體到（最多 2.5 秒；沒網絡就用系統的襯線體） */
export async function fontsReady(text: string) {
  const all = Promise.all([document.fonts.load(`900 64px ${SERIF}`, text), document.fonts.load(`700 64px ${SERIF}`, text)])
  await Promise.race([all.catch(() => {}), new Promise((r) => setTimeout(r, 2500))])
}

/** 蠟筆塗色：底色上一道道深淺不一的斜線，留一點白紙的顆粒 */
function crayon(g: CanvasRenderingContext2D, w: number, h: number, color: string) {
  g.fillStyle = color
  g.fillRect(0, 0, w, h)
  g.save()
  g.lineCap = 'round'
  const n = Math.round((w * h) / 260)
  for (let i = 0; i < n; i++) {
    const x = rnd() * w
    const y = rnd() * h
    const l = 18 + rnd() * 46
    const a = -0.9 + rnd() * 0.5
    g.globalAlpha = 0.05 + rnd() * 0.13
    g.strokeStyle = rnd() < 0.5 ? '#fff' : '#26160a'
    g.lineWidth = 1 + rnd() * 3
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l)
    g.stroke()
  }
  g.globalAlpha = 0.4
  g.fillStyle = '#fffaf0'
  for (let i = 0; i < n * 1.4; i++) g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 1.6, 1 + rnd() * 1.2)
  g.restore()
}

/** 蠟筆寫的字：邊緣有顆粒 */
function crayonText(g: CanvasRenderingContext2D, w: number, h: number, ink: string, draw: (t: CanvasRenderingContext2D) => void) {
  const [c, t] = sheet(w, h)
  t.fillStyle = ink
  t.strokeStyle = ink
  t.textAlign = 'center'
  t.textBaseline = 'middle'
  draw(t)
  t.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < (w * h) / 60; i++) {
    t.globalAlpha = 0.25 + rnd() * 0.5
    t.fillRect(rnd() * w, rnd() * h, 0.8 + rnd() * 1.6, 0.8 + rnd() * 1.2)
  }
  g.drawImage(c, 0, 0)
}

export function signCanvas(text: string, bg: string, ink: string) {
  const [c, g] = sheet(128, 436)
  crayon(g, 128, 436, bg)
  g.strokeStyle = ink
  g.lineWidth = 5
  g.strokeRect(11, 11, 106, 414)
  crayonText(g, 128, 436, ink, (t) => {
    t.font = `900 92px ${SERIF}`
    const n = text.length
    ;[...text].forEach((ch, i) => t.fillText(ch, 64, 218 + (i - (n - 1) / 2) * (n > 2 ? 118 : 150)))
  })
  return c
}

export function destCanvas(text: string) {
  const [c, g] = sheet(384, 142)
  crayon(g, 384, 142, '#f0a92b')
  crayonText(g, 384, 142, '#1d2747', (t) => {
    t.font = `900 82px ${SERIF}`
    t.fillText(text, 192, 74, 356)
  })
  return c
}

/** 電車站牌：透明底，只有字 */
export function stopCanvas() {
  const [c, g] = sheet(160, 160)
  crayonText(g, 160, 160, '#fbf6e6', (t) => {
    t.font = `900 62px ${SERIF}`
    t.fillText('電車', 80, 52)
    t.fillText('站', 80, 114)
  })
  return c
}

/** 「點亮香港」圓印：兩圈線 + 兩行兩字 */
function seal(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  g.save()
  g.strokeStyle = color
  g.fillStyle = color
  g.lineWidth = r * 0.055
  g.beginPath()
  g.arc(x, y, r, 0, 7)
  g.stroke()
  g.lineWidth = r * 0.022
  g.beginPath()
  g.arc(x, y, r * 0.88, 0, 7)
  g.stroke()
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 ${r * 0.56}px ${SERIF}`
  ;['點', '亮', '香', '港'].forEach((ch, i) => g.fillText(ch, x + (i % 2 ? 1 : -1) * r * 0.3, y + (i > 1 ? 1 : -1) * r * 0.29 + r * 0.03))
  g.restore()
}

/** 前緣的紙條：地名 + 地區、日子 + 紅印 */
export function labelCanvas(name: string, sub: string) {
  const [c, g] = sheet(1320, 200)
  g.fillStyle = '#fbf8f0'
  g.fillRect(0, 0, 1320, 200)
  g.fillStyle = '#1e2b3c'
  g.textBaseline = 'middle'
  g.font = `900 104px ${SERIF}`
  const w = Math.min(g.measureText(name).width, 760)
  g.fillText(name, 54, 104, 760)
  g.fillStyle = '#5c667a'
  g.font = `700 44px ${SERIF}`
  g.fillText(sub, 54 + w + 36, 118, 1090 - w - 90)
  seal(g, 1212, 100, 78, '#b9473a')
  return c
}

/** 封面：墨藍布面，紙色燙線（跟護照同一套顏色） */
export function coverCanvas(name: string, district: string) {
  const W = 1024
  const H = 1250
  const [c, g] = sheet(W, H)
  g.fillStyle = '#2d3e5c'
  g.fillRect(0, 0, W, H)
  // 布紋
  for (let i = 0; i < 26000; i++) {
    g.globalAlpha = 0.03 + rnd() * 0.05
    g.fillStyle = rnd() < 0.5 ? '#fff' : '#0b1424'
    if (rnd() < 0.5) g.fillRect(rnd() * W, rnd() * H, 5 + rnd() * 10, 1)
    else g.fillRect(rnd() * W, rnd() * H, 1, 5 + rnd() * 10)
  }
  g.globalAlpha = 1
  const ink = '#efe6d2'
  g.strokeStyle = ink
  g.lineWidth = 4
  g.beginPath()
  g.roundRect(62, 62, W - 124, H - 124, 26)
  g.stroke()
  g.lineWidth = 1.5
  g.beginPath()
  g.roundRect(78, 78, W - 156, H - 156, 18)
  g.stroke()
  seal(g, W / 2, 500, 205, ink)
  g.fillStyle = ink
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.font = `900 78px ${SERIF}`
  const chars = [...name]
  const gap = Math.min(98, 760 / chars.length)
  chars.forEach((ch, i) => g.fillText(ch, W / 2 + (i - (chars.length - 1) / 2) * gap, 905))
  g.font = `700 38px ${SERIF}`
  ;[...district].forEach((ch, i, a) => g.fillText(ch, W / 2 + (i - (a.length - 1) / 2) * 56, 1010))
  return c
}

/** 封面打開後在背面：掉轉，由後面看字是正的 */
export function flipped(src: HTMLCanvasElement) {
  const [c, g] = sheet(src.width, src.height)
  g.translate(src.width, src.height)
  g.rotate(Math.PI)
  g.drawImage(src, 0, 0)
  return c
}

/** 書口：一頁頁紙的線 */
export function edgeCanvas() {
  const [c, g] = sheet(64, 64)
  g.fillStyle = '#f6f0e2'
  g.fillRect(0, 0, 64, 64)
  for (let y = 2; y < 64; y += 5) {
    g.globalAlpha = 0.16 + rnd() * 0.2
    g.fillStyle = '#8c7f68'
    g.fillRect(0, y, 64, 1.4)
  }
  return c
}

/** 車輪：墨藍蠟筆，中間淺色輪轂和幾條輻 */
export function hubCanvas() {
  const [c, g] = sheet(128, 128)
  crayon(g, 128, 128, '#28345a')
  g.strokeStyle = '#8f9dbd'
  g.lineWidth = 7
  g.beginPath()
  g.arc(64, 64, 45, 0, 7)
  g.stroke()
  for (let i = 0; i < 6; i++) {
    g.beginPath()
    g.moveTo(64, 64)
    g.lineTo(64 + Math.cos((i / 3) * Math.PI) * 44, 64 + Math.sin((i / 3) * Math.PI) * 44)
    g.stroke()
  }
  g.fillStyle = '#e9c777'
  g.beginPath()
  g.arc(64, 64, 14, 0, 7)
  g.fill()
  return c
}

/** 一團柔光（燈、書底的影） */
export function glowCanvas(rgb: string) {
  const [c, g] = sheet(128, 128)
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, `rgba(${rgb},1)`)
  r.addColorStop(0.25, `rgba(${rgb},.55)`)
  r.addColorStop(0.6, `rgba(${rgb},.14)`)
  r.addColorStop(1, `rgba(${rgb},0)`)
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  return c
}
