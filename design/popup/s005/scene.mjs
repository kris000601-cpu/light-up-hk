// 堅尼地城海旁：剪哪些東西（來源圖上的位置，像素）
export const ART = 'tools/.cache/3d/art'
export const ATLAS = [2048, 2048]
export const CUT = [
  { id: 'hills', src: 'hills', box: [40, 70, 1370, 220], res: 0.72 },
  { id: 'island', src: 'hills', box: [180, 340, 1090, 410], res: 0.85 },
  { id: 'ship', src: 'ships', box: [30, 130, 610, 290], res: 0.75 },
  { id: 'barge', src: 'ships', box: [665, 40, 560, 380], holes: 900, res: 0.75 },
  { id: 'sampan', src: 'ships', box: [80, 520, 530, 320], holes: 1e9, res: 0.65 },
  { id: 'gull1', src: 'ships', box: [635, 480, 440, 192], flat: false, res: 0.5 },
  { id: 'gull2', src: 'ships', box: [770, 674, 440, 200], flat: false, res: 0.5 },
  { id: 'wave1', src: 'waves', box: [40, 40, 1370, 225], eps: 0.6 },
  { id: 'wave2', src: 'waves', box: [40, 295, 1370, 220], eps: 0.6 },
  { id: 'wave3', src: 'waves', box: [40, 545, 1370, 225], eps: 0.6 },
  { id: 'towers', src: 'towers', box: [60, 70, 480, 950] },
  { id: 'towers2', src: 'towers', box: [565, 510, 500, 510], res: 0.9 },
  { id: 'sun', src: 'sun', box: [20, 20, 1240, 1230], flat: false, border: 14, res: 0.5 },
  { id: 'cloud1', src: 'clouds', box: [130, 80, 990, 360], flat: false, res: 0.6 },
  { id: 'cloud2', src: 'clouds', box: [40, 460, 605, 410], flat: false, res: 0.55 },
  { id: 'cloud3', src: 'clouds', box: [665, 505, 560, 340], flat: false, res: 0.55 },
  { id: 'tree', src: 'props', box: [25, 40, 345, 510] },
  { id: 'tree2', src: 'props', box: [380, 30, 280, 515], res: 0.95 },
  { id: 'lamp', src: 'props', box: [710, 25, 205, 520], flatN: 20 },
  { id: 'stop', src: 'props', box: [965, 50, 220, 500], flatN: 8, res: 0.7 },
  { id: 'cat', src: 'props', box: [85, 590, 240, 320], res: 0.7 },
  { id: 'bucket', src: 'props', box: [380, 595, 245, 300], res: 0.5 },
  { id: 'post', src: 'props', box: [682, 575, 200, 340], res: 0.7 },
  { id: 'stool', src: 'props', box: [940, 635, 260, 260], res: 0.5 },
]
