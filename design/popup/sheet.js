// 自查用（在瀏覽器控制台或 javascript_tool 裏貼上）：把立體書不同時刻 / 角度排成一張大圖蓋在頁面上
// popSheet([{t:1.5},{t:3}], 列數)；popSheet([{t:30,az:0,el:0,k:3,px:0,py:0}], 2)；popSheet(null) 收起
window.popSheet = (shots, cols = 4) => {
  document.getElementById('pop-sheet')?.remove()
  if (!shots) return
  const p = window.__pop, src = document.querySelector('.pop-canvas'), W = innerWidth, H = innerHeight, D = 2
  const c = document.createElement('canvas'); c.id = 'pop-sheet'; c.width = W * D; c.height = H * D
  c.style.cssText = `position:fixed;inset:0;width:${W}px;height:${H}px;z-index:99;background:#fff`
  const g = c.getContext('2d'), w = (W * D) / cols, rows = Math.ceil(shots.length / cols), h = (H * D) / rows
  if (!p.opened) p.open()
  shots.forEach((s, i) => {
    if (s.t && s.t > p.debug.T) p.seek(s.t)
    for (const k of ['az', 'el', 'k', 'px', 'py']) if (k in s) p[k] = s[k]
    p.applyCamera(); p.draw(true)
    const cy = s.cy ?? 0.5, sw = src.width, sh = Math.min(src.height, (sw * h) / w), ww = sh < (sw * h) / w ? (sh * w) / h : sw
    g.drawImage(src, (sw - ww) / 2, (src.height - sh) * cy, ww, sh, (i % cols) * w, Math.floor(i / cols) * h, w - 4, h - 4)
    g.fillStyle = '#000'; g.font = '22px sans-serif'; g.fillText(s.n ?? `${p.debug.T.toFixed(1)}s`, (i % cols) * w + 8, Math.floor(i / cols) * h + 26)
  })
  document.body.appendChild(c)
  return JSON.stringify(p.debug)
}
