# 堅尼地城海旁立體書：用 Blender 搭模型 → pop.glb（只有形狀，貼圖另外載入）+ path.json（電車走的路）
# blender --background --factory-startup --python design/popup/s005/build.py
# 場景坐標：x 左→右 0–8，y 書脊 0 → 前緣 10，z 向上；網頁裏是 (x-4, z, y)
import bpy, json, math, os, random
from mathutils import Vector
from mathutils.geometry import tessellate_polygon
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')); OUT = os.path.join(ROOT, 'tools', '.cache', '3d', 'out')
CUT = json.load(open(os.path.join(OUT, 'cut.json'))); F = json.load(open(os.path.join(OUT, 'faces.json')))
bpy.ops.wm.read_factory_settings(use_empty=True)
random.seed(5)
MATS = {}
def mat(n):
    if n not in MATS: MATS[n] = bpy.data.materials.new(n)
    return MATS[n]

class Mesh:
    """收集面：每面自帶材質和 UV（v 由上往下，跟圖一樣）"""
    def __init__(s): s.v, s.f, s.uv, s.m = [], [], [], []
    def face(s, pts, m, uvs=None, flip=False):
        if flip: pts = pts[::-1]; uvs = uvs[::-1] if uvs else None
        i = len(s.v); s.v += [tuple(p) for p in pts]; s.f.append(tuple(range(i, i + len(pts)))); s.m.append(m); s.uv.append(uvs or [(0, 0)] * len(pts))
    def box(s, c, d, m, uv=None):
        (x, y, z), (a, b, h) = c, (d[0] / 2, d[1] / 2, d[2] / 2)
        P = lambda i, j, k: (x + i * a, y + j * b, z + k * h)
        u = [uv] * 4 if uv else [(0, 0), (1, 0), (1, 1), (0, 1)]
        for q in ([(-1, 1, 1), (-1, 1, -1), (1, 1, -1), (1, 1, 1)], [(1, -1, 1), (1, -1, -1), (-1, -1, -1), (-1, -1, 1)], [(1, 1, 1), (1, 1, -1), (1, -1, -1), (1, -1, 1)], [(-1, -1, 1), (-1, -1, -1), (-1, 1, -1), (-1, 1, 1)], [(-1, -1, 1), (-1, 1, 1), (1, 1, 1), (1, -1, 1)], [(-1, 1, -1), (-1, -1, -1), (1, -1, -1), (1, 1, -1)]):
            s.face([P(*p) for p in q], m, u)
    def tube(s, pts, r, m, n=6, uv=(0.5, 0.5), cap=True):
        """沿着一串點的圓棍；r 可以是一個數或每點一個"""
        R = r if isinstance(r, (list, tuple)) else [r] * len(pts); pts = [Vector(p) for p in pts]; rings = []
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); a = t.cross(Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))).normalized(); b = t.cross(a)
            rings.append([p + (a * math.cos(k / n * math.tau) + b * math.sin(k / n * math.tau)) * R[i] for k in range(n)])
        for A, B in zip(rings, rings[1:]):
            for k in range(n): s.face([A[k], B[k], B[(k + 1) % n], A[(k + 1) % n]], m, [uv] * 4, flip=True)
        if cap: s.face(rings[0], m, [uv] * n, flip=True); s.face(rings[-1], m, [uv] * n)
    def disc(s, c, axis, r, h, m, uvf=None, side='navy', n=20, dome=0.0):
        """貼在牆上的圓片（車燈、輪）：axis 是朝外的方向"""
        c, ax = Vector(c), Vector(axis).normalized(); up = Vector((0, 0, 1)); rt = up.cross(ax).normalized()
        rx, rz = r if isinstance(r, tuple) else (r, r)
        ring = [(math.cos(k / n * math.tau), math.sin(k / n * math.tau)) for k in range(n)]
        P = lambda a, b, d: c + rt * (a * rx) + up * (b * rz) + ax * d
        uv = uvf or (lambda a, b: (0.5, 0.5))
        for k in range(n):
            (a, b), (e, f) = ring[k], ring[(k + 1) % n]
            s.face([P(a, b, 0), P(e, f, 0), P(e, f, h), P(a, b, h)], side, [(0.5, 0.5)] * 4)
            s.face([P(0, 0, h + dome), P(a * .6, b * .6, h + dome * .75), P(e * .6, f * .6, h + dome * .75)], m, [uv(0, 0), uv(a * .6, b * .6), uv(e * .6, f * .6)])
            s.face([P(a * .6, b * .6, h + dome * .75), P(a, b, h), P(e, f, h), P(e * .6, f * .6, h + dome * .75)], m, [uv(a * .6, b * .6), uv(a, b), uv(e, f), uv(e * .6, f * .6)])
    def make(s, name, origin=(0, 0, 0), props=None, parent=None, smooth=None):
        ox, oy, oz = origin
        me = bpy.data.meshes.new(name); me.from_pydata([(x, -y, z) for x, y, z in s.v], [], s.f)
        names = sorted(set(s.m)); [me.materials.append(mat(n)) for n in names]
        uvl = me.uv_layers.new(name='UVMap')
        for p, m, uv in zip(me.polygons, s.m, s.uv):
            p.material_index = names.index(m)
            for li, (u, v) in zip(p.loop_indices, uv): uvl.data[li].uv = (u, 1 - v)
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        o.location = ((ox - 4) if not parent else ox, -oy, oz)
        if parent: o.parent = parent
        for k, v in (props or {}).items(): o[k] = v
        import bmesh
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(me); bm.free()
        if smooth:
            for p in me.polygons: p.use_smooth = True
            me.set_sharp_from_angle(angle=math.radians(smooth))
        return o

def uvin(box, u, v): return (box[0] + box[2] * u, box[1] + box[3] * v)
def clip(poly, inside, cross):
    out = []
    for i, p in enumerate(poly):
        q = poly[i - 1]
        if inside(p):
            if not inside(q): out.append(cross(q, p))
            out.append(p)
        elif inside(q): out.append(cross(q, p))
    return out

T = 0.05
STOP_C = 0.284 # 站牌圓心離頂
def cutout(id, width=None, height=None, sink=0.0, xr=None, t=T, both=False, name=None, squash=1.0, anchor='base'):
    """一件剪紙：正面是畫，側邊是白紙，背面是白紙或者反過來的畫（both）"""
    c = CUT[id]; s = (width / c['w']) if width else (height / c['h']); w, h = c['w'], c['h']
    loops = [[Vector((x, y)) for x, y in l] for l in c['loops']]
    if xr: # 只要左右某一段（比例）
        a, b = xr[0] * w, xr[1] * w
        cr = lambda X: lambda q, p: Vector((X, q.y + (p.y - q.y) * (X - q.x) / ((p.x - q.x) or 1e-9)))
        loops = [clip(clip(l, lambda p: p.x >= a, cr(a)), lambda p: p.x <= b, cr(b)) for l in loops]
    if sink: # 插進紙縫，紙面以下的部分剪掉
        Y = h - sink / s / squash; loops = [clip(l, lambda p: p.y <= Y, lambda q, p: Vector((q.x + (p.x - q.x) * (Y - q.y) / ((p.y - q.y) or 1e-9), Y))) for l in loops]
    loops = [l for l in loops if len(l) > 2]
    cx = (xr[0] + xr[1]) / 2 * w if xr else w / 2; base = h - (sink / s / squash if sink else 0) if anchor == 'base' else h / 2
    pos = lambda p, y: ((p.x - cx) * s, y, (base - p.y) * s * squash); uv = lambda p: uvin(c['uv'], p.x / w, p.y / h)
    m = Mesh(); flat = [p for l in loops for p in l]
    for tri in tessellate_polygon([[Vector((p.x, p.y, 0)) for p in l] for l in loops]):
        a, b, d = (flat[i] for i in tri)
        if (b - a).cross(d - a) > 0: b, d = d, b # 統一成面向觀眾
        m.face([pos(p, t / 2) for p in (a, b, d)], 'cut', [uv(p) for p in (a, b, d)])
        m.face([pos(p, -t / 2) for p in (a, d, b)], 'cut' if both else 'paper', [uv(p) for p in (a, d, b)])
    for l in loops:
        ar = sum(l[i - 1].x * l[i].y - l[i].x * l[i - 1].y for i in range(len(l))); outer = l is loops[0]
        L = l if (ar > 0) == outer else l[::-1]
        for i in range(len(L)):
            p, q = L[i - 1], L[i]
            m.face([pos(p, t / 2), pos(p, -t / 2), pos(q, -t / 2), pos(q, t / 2)], 'paper', flip=True)
    return m

# ---------- 書 ----------
def slab(w, d, z0, z1, r, side, top=None, bottom=None, y0=0.0, inset=0.0, x0=0.0):
    """圓角的板：頂面 UV 0–1"""
    m = Mesh(); pts = []
    X0, X1, Y0, Y1 = x0 - w / 2, x0 + w / 2, y0, y0 + d
    for cx, cy, a0, rr in ((X1 - r, Y1 - r, 0, r), (X0 + r, Y1 - r, 90, r), (X0, Y0, 180, 0), (X1, Y0, 270, 0)): # 書脊那邊是直角
        if not rr: pts.append((cx, cy)); continue
        pts += [(cx + rr * math.cos(math.radians(a0 + k * 15)), cy + rr * math.sin(math.radians(a0 + k * 15))) for k in range(7)]
    uv = lambda x, y: ((x - X0) / w, (y - Y0) / d)
    if top: m.face([(x, y, z1) for x, y in pts], top, [uv(x, y) for x, y in pts], flip=True)
    if bottom: m.face([(x, y, z0) for x, y in pts], bottom, [uv(x, y) for x, y in pts])
    run = 0
    for i in range(len(pts)):
        a, b = pts[i - 1], pts[i]; L = math.dist(a, b)
        m.face([(*a, z1), (*a, z0), (*b, z0), (*b, z1)], side, [(run, 0), (run, 1), (run + L, 1), (run + L, 0)], flip=True); run += L
    return m
slab(8.36, 10.2, -0.44, -0.34, 0.42, 'board', 'board', 'board').make('base_cover', (4, 0, 0))
slab(8, 10, -0.34, 0, 0.3, 'edge', 'page', 'edge').make('base_pages', (4, 0, 0))
# 背景頁：先平放着造（天空向下、封面向上），網頁裏繞書脊掀起
slab(8, 10, 0.004, 0.26, 0.3, 'edge', 'edge', 'sky').make('back_pages', (4, 0, 0))
slab(8.36, 10.2, 0.26, 0.36, 0.42, 'board', 'cover', 'board').make('back_cover', (4, 0, 0))

# ---------- 電車走的路 ----------
CX, CY1, CY2, RR = 2.8, 4.85, 6.35, 1.95
def loop_pt(d):
    """由環線後面的頂點起計，順着走 d 單位 → (x, y, 方向角)；方向角 0 = 向觀眾"""
    q, st = math.pi * RR, CY2 - CY1; L = 2 * q + 2 * st; d %= L
    if d < q / 2: a = d / RR; return CX + RR * math.sin(a), CY1 - RR * math.cos(a), math.pi / 2 - a
    d -= q / 2
    if d < st: return CX + RR, CY1 + d, 0.0
    d -= st
    if d < q: a = d / RR; return CX + RR * math.cos(a), CY2 + RR * math.sin(a), -a
    d -= q
    if d < st: return CX - RR, CY2 - d, -math.pi
    d -= st; a = d / RR; return CX - RR * math.cos(a), CY1 - RR * math.sin(a), -math.pi - a
LOOP = 2 * math.pi * RR + 2 * (CY2 - CY1)
JOIN = RR * math.pi / 4 # 支線接上環線的地方（後面頂點過 45°）
jx, jy, _ = loop_pt(JOIN); P0, P1, P2, P3 = Vector((-0.1, 1.42)), Vector((2.35, 1.42)), Vector((jx - 0.92, jy - 0.92)), Vector((jx, jy))
bez = lambda t: P0 * (1 - t) ** 3 + P1 * 3 * t * (1 - t) ** 2 + P2 * 3 * t * t * (1 - t) + P3 * t ** 3
def spur(n=60):
    fine = [bez(i / 600) for i in range(601)]; acc = [0]
    for a, b in zip(fine, fine[1:]): acc.append(acc[-1] + (b - a).length)
    out, k = [], 0
    for i in range(n + 1):
        d = acc[-1] * i / n
        while k < 599 and acc[k + 1] < d: k += 1
        f = (d - acc[k]) / (acc[k + 1] - acc[k] or 1); p = fine[k].lerp(fine[k + 1], f); t = (fine[min(k + 1, 600)] - fine[max(k - 1, 0)]).normalized()
        e = i / n; out.append((p.x, p.y, math.atan2(t.x, t.y), 0.42 + 0.58 * (e * e * (3 - 2 * e)))) # 遠小近大
    return out, acc[-1]
SP, SPL = spur()
ring = [(*loop_pt(LOOP * i / 180), 1.0) for i in range(181)]
json.dump({'spur': [[round(v, 4) for v in p] for p in SP], 'spurLen': round(SPL, 4), 'join': round(JOIN, 4), 'r': RR, 'cx': CX, 'cy1': CY1, 'cy2': CY2}, open(os.path.join(OUT, 'path.json'), 'w'))
NAVY = (0.5, 0.5)
def rails(pts, z, half, hgt, wdt, m, name, props=None):
    M = Mesh()
    for side in ((-1, 1) if half else (0,)):
        rows = []
        for x, y, a, s in pts:
            nx, ny = math.cos(a), -math.sin(a); c = side * half * s; w = wdt * s / 2
            rows.append([(x + nx * (c - w), y + ny * (c - w), z * (s if not half else 1)), (x + nx * (c - w), y + ny * (c - w), z * (s if not half else 1) + hgt), (x + nx * (c + w), y + ny * (c + w), z * (s if not half else 1) + hgt), (x + nx * (c + w), y + ny * (c + w), z * (s if not half else 1))])
        for A, B in zip(rows, rows[1:]):
            for k in range(3 if half else 4): M.face([A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]], m, [NAVY] * 4)
    M.v = [(x - 4, y, zz) for x, y, zz in M.v]
    return M.make(name, (4, 0, 0), props)
rails(ring, 0.0, 0.27, 0.028, 0.06, 'navy', 'rails_loop'); rails(SP, 0.0, 0.27, 0.028, 0.06, 'navy', 'rails_spur')
WIRE = 3.12

# ---------- 電車（車頭向觀眾，原點在路軌面中央） ----------
TW, TL, TH, TZ, TR = 1.2, 2.7, 2.0, 0.27, 0.11
def rnd(p):
    x, y, z = p; q = Vector((max(-TW / 2 + TR, min(TW / 2 - TR, x)), max(-TL / 2 + TR, min(TL / 2 - TR, y)), min(TZ + TH - TR, z)))
    d = Vector(p) - q; n = d.normalized() if d.length > 1e-6 else Vector((0, 0, 1)); return q + n * TR, n
def shell(M, key, size, P, wins, depth):
    """一面車身：窗位凹進去，角位是圓的"""
    W_, H_ = size; uvb = F['uv'][key]
    e = [TR / W_ * k / 4 for k in range(5)]; f = [TR / H_ * k / 4 for k in range(5)]
    xs = sorted(set([round(v, 5) for v in e + [1 - v for v in e] + [0.5] + [v for r in wins for v in (r['x'], r['x'] + r['w'])]]))
    ys = sorted(set([round(v, 5) for v in f + [1.0] + [v for r in wins for v in (r['y'], r['y'] + r['h'])]]))
    hit = lambda u, v: any(r['x'] < u < r['x'] + r['w'] and r['y'] < v < r['y'] + r['h'] for r in wins)
    cell = {}
    for i in range(len(xs) - 1):
        for j in range(len(ys) - 1): cell[i, j] = hit((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)
    def pt(u, v, d):
        p, n = rnd(P(u, v)); return p - n * d
    for (i, j), w in cell.items():
        a, b, c, d = xs[i], xs[i + 1], ys[j], ys[j + 1]; q = [(a, c), (a, d), (b, d), (b, c)]; dp = depth if w else 0
        M.face([pt(u, v, dp) for u, v in q], 'tram', [uvin(uvb, u, v) for u, v in q])
        if w:
            for (di, dj), (p1, p2) in {(-1, 0): ((a, d), (a, c)), (1, 0): ((b, c), (b, d)), (0, -1): ((a, c), (b, c)), (0, 1): ((b, d), (a, d))}.items():
                if not cell.get((i + di, j + dj), False): M.face([pt(*p1, 0), pt(*p1, depth), pt(*p2, depth), pt(*p2, 0)], 'tram', [uvin(uvb, *p1), uvin(uvb, *p1), uvin(uvb, *p2), uvin(uvb, *p2)], flip=True)
top = TZ + TH
M = Mesh()
shell(M, 'door', (TL, TH), lambda u, v: (TW / 2, TL / 2 - u * TL, top - v * TH), F['win']['door'], 0.04)
shell(M, 'off', (TL, TH), lambda u, v: (-TW / 2, -TL / 2 + u * TL, top - v * TH), F['win']['off'], 0.04)
shell(M, 'front', (TW, TH), lambda u, v: (-TW / 2 + u * TW, TL / 2, top - v * TH), F['win']['front'], 0.045)
shell(M, 'back', (TW, TH), lambda u, v: (TW / 2 - u * TW, -TL / 2, top - v * TH), F['win']['back'], 0.045)
ub = F['uv']['troof']; e = [0, .25, .5, .75, 1]
gx = sorted(set([round(TR / TL * k, 5) for k in e] + [round(1 - TR / TL * k, 5) for k in e] + [.3056, .6944])); gy = sorted(set([round(TR / TW * k, 5) for k in e] + [round(1 - TR / TW * k, 5) for k in e] + [.25, .75]))
RP = lambda u, v, d=0: tuple(rnd((TW / 2 - v * TW, TL / 2 - u * TL, top))[0] + Vector((0, 0, d)))
for a, b in zip(gx, gx[1:]):
    for c, d in zip(gy, gy[1:]): q = [(a, c), (a, d), (b, d), (b, c)]; M.face([RP(*p) for p in q], 'tram', [uvin(ub, *p) for p in q], flip=True)
M.face([(-TW / 2 + TR, -TL / 2, TZ), (TW / 2 - TR, -TL / 2, TZ), (TW / 2 - TR, TL / 2, TZ), (-TW / 2 + TR, TL / 2, TZ)], 'navy')
# 車頂：電阻箱、兩條長脊、集電杆座
def lump(u0, u1, v0, v1, h, sk=0.0):
    q = [(u0, v0), (u0, v1), (u1, v1), (u1, v0)]; lo = [RP(*p) for p in q]; hi = [Vector(RP(u0 + sk, v0 + sk * 2, h)), Vector(RP(u0 + sk, v1 - sk * 2, h)), Vector(RP(u1 - sk, v1 - sk * 2, h)), Vector(RP(u1 - sk, v0 + sk * 2, h))]
    uv = [uvin(ub, *p) for p in q]; M.face([tuple(p) for p in hi], 'tram', uv, flip=True)
    for i in range(4): j = (i + 1) % 4; a, b = q[i], q[j]; cu, cv = (u0 + u1) / 2, (v0 + v1) / 2; ins = lambda p: uvin(ub, p[0] + (cu - p[0]) * .1, p[1] + (cv - p[1]) * .1); M.face([lo[i], lo[j], tuple(hi[j]), tuple(hi[i])], 'tram', [uv[i], uv[j], ins(b), ins(a)], flip=True)
lump(.3056, .6944, .25, .75, 0.17, 0.012); lump(.058, .94, .088, .16, 0.03); lump(.058, .94, .838, .91, 0.03)
M.tube([(0, -0.42, top + .16), (0, -0.42, top + .25)], [.09, .06], 'navy', 10); M.tube([(0, -0.40, top + .24), (0, -0.95, top + .52), (0, -1.55, WIRE - .03)], [.024, .02, .014], 'navy', 6)
M.tube([(-.035, -1.56, WIRE - .035), (.035, -1.56, WIRE - .035)], .045, 'navy', 10); M.tube([(-.07, -0.36, top + .2), (-.05, -0.62, top + .33)], .014, 'navy', 5); M.tube([(.07, -0.36, top + .2), (.05, -0.62, top + .33)], .014, 'navy', 5)
# 車頭燈（大眼睛）、車尾燈、路線牌
def lampy(key, cx, cz, r, h, dome, sgn):
    b = F['uv'][key]; w = 556.6; u, v = cx / w, cz / 880; R = (r / w * TW, r / 880 * TH); x = (u - .5) * TW * sgn
    M.disc((x, sgn * TL / 2 - sgn * .004, top - v * TH), (0, sgn, 0), R, h, 'tram', lambda a, c: uvin(b, u + a * r / w, v - c * r / 880), dome=dome)
for cx in (108, 448.6): lampy('front', cx, 752, 47, .035, .03, 1)
lampy('front', 278.3, 764, 32, .05, .035, 1); [lampy('back', cx, 770, 22, .03, .02, -1) for cx in (80, 476.6)]
for key, s in (('front', 1), ('back', -1)):
    a, b, c, d = 178 / 556.6, 378 / 556.6, 379 / 880, 453 / 880; U = F['uv'][key]; X = lambda u: (u - .5) * TW * s; Z = lambda v: top - v * TH; y0, y1 = s * TL / 2, s * (TL / 2 + .055)
    q = [(a, c), (a, d), (b, d), (b, c)]; M.face([(X(u), y1, Z(v)) for u, v in q], 'tram', [uvin(U, *p) for p in q])
    for i in range(4): p1, p2 = q[i], q[(i + 1) % 4]; M.face([(X(p1[0]), y0, Z(p1[1])), (X(p2[0]), y0, Z(p2[1])), (X(p2[0]), y1, Z(p2[1])), (X(p1[0]), y1, Z(p1[1]))], 'navy')
    g = .02; q = [(a + g, c + g * .6), (a + g, d - g * .6), (b - g, d - g * .6), (b - g, c + g * .6)]; M.face([(X(u), y1 + s * .004, Z(v)) for u, v in q], 'dest', [(0, 0), (0, 1), (1, 1), (1, 0)])
# 轉向架、輪、防撞欄、倒後鏡、踏板
M.box((0, 0, .215), (.86, 1.9, .11), 'navy')
for y in (-.55, .55):
    M.tube([(-.4, y, .195), (.4, y, .195)], .03, 'navy', 8)
    for s in (-1, 1): M.box((s * .455, y, .2), (.09, .2, .13), 'navy')
for s in (-1, 1): M.box((0, s * (TL / 2 + .03), .2), (TW * .86, .06, .1), 'navy'); M.tube([(-TW * .36, s * (TL / 2 - .02), .24), (-TW * .36, s * (TL / 2 + .09), .13), (TW * .36, s * (TL / 2 + .09), .13), (TW * .36, s * (TL / 2 - .02), .24)], .02, 'navy', 6)
for s in (-1, 1): M.tube([(s * (TW / 2 - .02), TL / 2 - .12, 1.32), (s * (TW / 2 + .1), TL / 2 - .06, 1.34)], .012, 'navy', 5); M.box((s * (TW / 2 + .11), TL / 2 - .06, 1.27), (.03, .07, .17), 'navy')
for y in (TL / 2 - .27, -TL / 2 + .27): M.box((TW / 2 - .02, y, .2), (.12, .36, .03), 'navy')
TRAM = M.make('tram', (4, 0, 0), smooth=38)
for i, (s, y) in enumerate(((-1, -.55), (1, -.55), (-1, .55), (1, .55))): # 輪子分開，行車時會轉
    m = Mesh(); m.disc((0, 0, 0), (s, 0, 0), .175, .08, 'hub', lambda a, c: (.5 + a * .5, .5 - c * .5), n=22); m.make(f'wheel{i}', (s * .31, y, .2), {}, parent=TRAM)

# ---------- 唐樓 ----------
BX, BW, BD = 2.8, 1.9, 1.07
def house(i, id, h, aw, props):
    m = Mesh(); y0 = -BD / 2; q01 = [(0, 0), (0, 1), (1, 1), (1, 0)]
    fu, su, ru = F['uv']['f' + id], F['uv']['s' + id], F['uv']['r' + id]; a, b = BW / 2, BD / 2
    m.face([(-a, b, h), (-a, b, 0), (a, b, 0), (a, b, h)], 'bld', [uvin(fu, *p) for p in q01]); m.face([(a, -b, h), (a, -b, 0), (-a, -b, 0), (-a, -b, h)], 'bld', [uvin(fu, 1 - p[0], p[1]) for p in q01])
    m.face([(a, b, h), (a, b, 0), (a, -b, 0), (a, -b, h)], 'bld', [uvin(su, *p) for p in q01]); m.face([(-a, -b, h), (-a, -b, 0), (-a, b, 0), (-a, b, h)], 'bld', [uvin(su, 1 - p[0], p[1]) for p in q01])
    # 天台：矮牆一圈，地台低一點
    rx, ry, dz = .055, .09, .09; R = lambda u, v, z: (-a + u * BW, -b + v * BD, z)
    o, n = [(0, 0), (0, 1), (1, 1), (1, 0)], [(rx, ry), (rx, 1 - ry), (1 - rx, 1 - ry), (1 - rx, ry)]
    for k in range(4): l = (k + 1) % 4; m.face([R(*o[k], h), R(*o[l], h), R(*n[l], h), R(*n[k], h)], 'bld', [uvin(ru, *p) for p in (o[k], o[l], n[l], n[k])]); m.face([R(*n[k], h), R(*n[l], h), R(*n[l], h - dz), R(*n[k], h - dz)], 'bld', [uvin(ru, *p) for p in (n[k], n[l], n[l], n[k])])
    m.face([R(*p, h - dz) for p in n], 'bld', [uvin(ru, *p) for p in n])
    # 遮陽篷：由牆身斜出來
    def awn(P, U, u0, u1, z1, z0, out):
        vt, vb = 1 - z1 / h, 1 - z0 / h; q = [P(u0, z1 + .01, 0), P(u0, z0 + .03, out), P(u1, z0 + .03, out), P(u1, z1 + .01, 0)]; uv = [uvin(U, u0, vt), uvin(U, u0, vb), uvin(U, u1, vb), uvin(U, u1, vt)]
        m.face(q, 'bld', uv); m.face(q, 'navy', flip=True)
        for u, fl in ((u0, True), (u1, False)): m.face([P(u, z1 + .01, 0), P(u, z0 + .03, 0), P(u, z0 + .03, out)], 'bld', [uvin(U, .5, vt), uvin(U, .5, vb), uvin(U, .5, vb)], flip=not fl)
    for u0, u1 in aw: awn(lambda u, z, d: (-a + u * BW, b + d, z), fu, u0, u1, .735, .565, .17)
    awn(lambda u, z, d: (a + d, b - u * BD, z), su, .04, .957, .725, .57, .15)
    # 魚骨天線
    ax, ay = (-.55, -.2) if i % 2 else (.5, .1); m.tube([(ax, ay, h - .09), (ax, ay, h + .5)], .012, 'navy', 5); m.tube([(ax - .2, ay, h + .44), (ax + .2, ay, h + .5)], .01, 'navy', 5)
    for k in range(5): t = k / 4; x, z = ax - .2 + .4 * t, h + .44 + .06 * t; m.tube([(x, ay - .08 + .02 * k, z), (x, ay + .08 - .02 * k, z)], .008, 'navy', 4)
    m.make('bld_' + id, (BX, 4.0 + BD * (i + .5), 0), props)
one, two = [(.026, .978)], [(.02, .613), (.654, .978)]
house(0, 'a', 3.4, two, {'pop': 'fold', 'dir': -1, 'at': 0.34}); house(1, 'b', 4.2, one, {'pop': 'fold', 'dir': -1, 'at': 0.42}); house(2, 'c', 3.0, two, {'pop': 'fold', 'dir': -1, 'at': 0.52})

# ---------- 紙片 ----------
def put(id, x, y, at, d=1, name=None, z=0.0, **k):
    extra = k.pop('props', {}); return cutout(id, **k).make(name or id, (x, y, z), {'pop': 'fold', 'dir': d, 'at': at, **extra})
put('hills', 4.35, 0.22, 0.02, width=7.1, sink=.04)
put('island', 5.75, 0.62, 0.10, width=3.5, sink=.05)
put('towers', 1.5, 0.95, 0.12, height=5.5)
put('towers2', 1.0, 1.86, 0.24, height=2.0)
put('barge', 3.95, 1.02, 0.18, width=1.25, sink=.05, props={'float': 1})
put('wave1', 5.6, 1.22, 0.16, width=8.0, sink=.40, xr=(.42, .985), props={'sway': 1})
put('ship', 6.0, 1.78, 0.26, width=2.05, sink=.10, props={'float': 2})
put('wave2', 5.6, 1.50, 0.22, width=8.0, sink=.66, xr=(.42, .985), props={'sway': -1})
put('wave3', 5.6, 2.03, 0.30, width=8.0, sink=.98, xr=(.42, .985), props={'sway': 1})
put('sampan', 7.05, 5.2, 0.44, width=1.05, sink=.05, props={'float': 3})
put('tree2', 0.42, 2.72, 0.36, height=1.75, both=True); put('tree', 0.62, 9.05, 0.62, d=-1, height=1.75, both=True)
for i, (x, y) in enumerate(((5.62, 3.9), (5.6, 9.3))): put('lamp', x, y, .46 + i * .14, d=-1, name=f'lamp{i}', height=2.0, both=True, props={'lamp': 1})
put('stop', 5.62, 7.0, 0.56, d=-1, height=1.35, both=True)
put('post', 5.12, 9.2, 0.66, d=-1, height=.72, both=True)
put('cat', 5.5, 9.68, 0.70, d=-1, height=.56, both=True)
put('stool', 5.62, 8.42, 0.68, height=.38, both=True); put('bucket', 5.32, 8.62, 0.72, height=.36, both=True)

# 站牌上的字（圓牌中心，網頁裏寫）
c = CUT['stop']; s = 1.35 / c['h']; m = Mesh(); r = .2
for k in (1, -1): q = [(-1, 1), (-1, -1), (1, -1), (1, 1)]; m.face([(a * r * k, k * (T / 2 + .004), b * r) for a, b in q], 'stopt', [(0, 0), (0, 1), (1, 1), (1, 0)])
m.make('stopt', (5.62, 7.0, 1.35 - STOP_C), {'on': 'stop'})

# 天上的（掛在背景頁上，坐標：x、離紙面、離書脊的高度）
def sky(id, x, d, z, at, **k):
    extra = k.pop('props', {}); cutout(id, anchor='mid', **k).make(id, (x, d, z), {'pop': 'sky', 'at': at, **extra})
sky('sun', 5.55, 0.10, 4.9, 0.30, width=3.7); sky('cloud1', 2.75, 0.34, 8.2, 0.42, width=3.5, props={'drift': 1}); sky('cloud2', 6.85, 0.26, 7.95, 0.48, width=1.9, props={'drift': -1}); sky('cloud3', 4.45, 0.46, 7.15, 0.54, width=1.35, props={'drift': 1})
sky('gull1', 4.0, 0.9, 5.75, 0.66, width=.85, props={'gull': 1}); sky('gull2', 6.9, 1.2, 6.45, 0.72, width=.7, props={'gull': 2})

# ---------- 石壆、欄杆、電線杆、電線、釣魚竿 ----------
m = Mesh(); W0 = 5.95
ys = [2.45 + .5 * i for i in range(16)]
for y in ys: m.tube([(0, y, 0), (0, y, .52)], .026, 'navy', 6); m.disc((0, y, .55), (0, 1, 0), .045, .0, 'navy') if False else None; m.box((0, y, .54), (.07, .07, .06), 'navy')
for z in (.2, .34, .48): m.tube([(0, ys[0], z), (0, ys[-1], z)], .016 if z < .48 else .024, 'navy', 6)
m.make('rail', (W0, 0, 0), {'pop': 'rise', 'at': .4})
m = Mesh()
def wire(pts): m.tube([(x - 4, y, WIRE * s if s < 1 else WIRE) for x, y, a, s in pts], .011, 'navy', 4, cap=False)
wire(ring)
poles = [(5.82, 3.3, 4.55, 3.95), (5.82, 6.3, 4.75, 6.3), (.12, 3.6, 1.2, 3.75), (.12, 7.6, 1.2, 7.45)]
for x, y, tx, ty in poles: m.tube([(x - 4, y, 0), (x - 4, y, .5), (x - 4, y, 3.35)], [.06, .038, .03], 'navy', 8); m.tube([(x - 4, y, 3.3), (tx - 4, ty, 3.2)], .016, 'navy', 5); m.tube([(x - 4, y, 3.05), (x - 4 + (tx - x) * .45, y + (ty - y) * .45, 3.24)], .012, 'navy', 5); m.box((x - 4, y, 3.38), (.09, .09, .06), 'navy')
m.make('wires', (4, 0, 0), {'pop': 'rise', 'at': .5})
m = Mesh(); rod = [(-.25, 0, .05), (.1, -.02, .56), (.55, -.05, 1.12), (.95, -.08, 1.42), (1.25, -.1, 1.5)]
m.tube(rod, [.03, .024, .017, .012, .007], 'wood', 6); m.tube([rod[-1], (1.27, -.1, .06)], .004, 'navy', 3); m.box((.0, -.03, .42), (.07, .05, .07), 'navy'); m.disc((1.27, -.1, .05), (0, 1, 0), .045, .03, 'red', side='red', n=10)
m.make('rod', (5.85, 8.3, 0), {'pop': 'rise', 'at': .74})
# 掛在牆外的招牌（字在網頁裏寫）
for i, (y, z, id) in enumerate(((4.98, 1.62, 'b'), (6.12, 1.3, 'c'), (4.45, 2.2, 'a'))):
    m = Mesh(); w, h, t = .27, .92, .05; m.box((w / 2 + .05, 0, 0), (w, t, h), 'navy')
    for s in (1, -1): q = [(-1, 1), (-1, -1), (1, -1), (1, 1)]; m.face([(w / 2 + .05 + s * a * (w / 2 - .012), s * (t / 2 + .003), b * (h / 2 - .012)) for a, b in q], f'sign{i}', [(0, 0), (0, 1), (1, 1), (1, 0)])
    m.tube([(0, 0, h / 2 - .1), (.08, 0, h / 2 - .1)], .012, 'navy', 5); m.tube([(0, 0, -h / 2 + .1), (.08, 0, -h / 2 + .1)], .012, 'navy', 5)
    m.make(f'sign{i}', (BX + BW / 2, y, z), {'on': 'bld_' + id})
# 前緣的紙條（地名、日子由網頁寫上去）
m = Mesh(); w, h, t = 3.95, .6, .03; ca, sa = math.cos(math.radians(38)), math.sin(math.radians(38))
R = lambda a, b, c: (a, -b * ca + c * sa, b * sa + c * ca)
q = [(-w / 2, h), (-w / 2, 0), (w / 2, 0), (w / 2, h)]; m.face([R(a, b, t) for a, b in q], 'label', [(0, 0), (0, 1), (1, 1), (1, 0)]); m.face([R(a, b, 0) for a, b in q], 'paper', flip=True)
for i in range(4): p1, p2 = q[i], q[(i + 1) % 4]; m.face([R(*p1, t), R(*p1, 0), R(*p2, 0), R(*p2, t)], 'paper')
m.make('label', (2.75, 9.9, 0.0), {'pop': 'fold', 'dir': -1, 'amt': 38 / 90, 'at': .7})

bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, 'pop.glb'), export_extras=True, export_yup=True, export_apply=True, export_animations=False, export_materials='EXPORT', export_normals=True)
tri = sum(len(p.vertices) - 2 for o in bpy.data.objects if o.type == 'MESH' for p in o.data.polygons)
print('OBJECTS', len(bpy.data.objects), 'TRIANGLES', tri, 'GLB KB', os.path.getsize(os.path.join(OUT, 'pop.glb')) // 1024)
