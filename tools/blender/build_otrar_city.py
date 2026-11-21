"""Реконструкция Отрара для сцены (художественное допущение) -> public/models/otrar_city.glb.

Опора (docs/sources.md, docs/refs.md):
  * аэрофото Отырар-тобе (Wikimedia Commons, CC BY 4.0): холм округлый, с крутыми краями;
    восстановленные ворота стоят на краю холма, город - на плато за стеной;
  * размеры из вторичных источников: холм ~20 га, ров 10-15 м, цитадель внутри холма;
  * ворота - по фото современной музейной реконструкции (не свидетельство облика 1219 г.).
ДОПУЩЕНИЯ: высота плато в 1219 г. (сегодняшние 15-18 м — слои XIII-XVIII вв.; восстановленные ворота стоят у подножия холма,
  значит, у ворот тогдашняя земля была низкой — взято 4 м с пологим подходом),
высота стен, форма башен, контур холма, место цитадели, планировка улиц, вид домов.

Запуск: Blender --background --python tools/blender/build_otrar_city.py -- public/models/otrar_city.glb
Координаты Blender: x вправо, y на север (three z = -y). Ворота в южной стене на y = -14.
"""
import sys, os, math, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from common import _make
import bmesh as _bm

out_path = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "otrar_city.glb"
import json
cmat("leaf", 0x6a7434, 1.0)
cmat("leaf2", 0x9c8a3c, 1.0)      # осень 1219 г.: часть листвы желтеет
cmat("bark", 0x4a3a2a, 1.0)
cmat("water", 0x5f5a47, 0.18)   # мутная вода арыков (как в оазисе)
cmat("terracotta", 0xa86f4c, 0.85)   # неглазурованная керамика Отрара — красно-бурая обожжённая глина
cmat("sackcloth", 0xb39d74, 1.0)     # мешковина
cmat("sheaf", 0xc6a65e, 1.0)         # солома снопа — ровный цвет: полосатая текстура на торцах давала «зебру»
cmat("melon", 0xcdb867, 0.7)         # продолговатые среднеазиатские дыни
cmat("rawclay", 0xc4aa82, 1.0)       # сырые, ещё не обожжённые сосуды на просушке
# ткани без современных полос: небелёная холстина, марена (красный) и индиго (синий) — красители Средней Азии
cmat("canvas_raw", 0xcfc2a0, 1.0, cull=False)
cmat("cloth_madder", 0x9a4a35, 1.0, cull=False)
cmat("cloth_indigo", 0x34465e, 1.0, cull=False)
cmat("soot", 0x2a231d, 1.0)          # закопчённое устье печи
MOSQUE = (72.0, 26.0)                # соборная мечеть: место — ДОПУЩЕНИЕ (у главной улицы, в шахристане)
POTTERS = (-380.0, 120.0)            # квартал гончаров в рабаде за рвом: по раскопкам мастерские — в рабаде; точка — ДОПУЩЕНИЕ


def tex_carpet(n, field, border, line, motif):
    """Ковёр: поле с решёткой ромбов, кайма и узкие полосы по краю (ворсовые ковры Средней Азии — облик условный)."""
    ys, xs = np.mgrid[0:n, 0:n]
    u, v = xs / n, ys / n
    img = np.broadcast_to(col(field), (n, n, 3)).copy()
    e = np.minimum(np.minimum(u, 1 - u), np.minimum(v, 1 - v))
    img = np.where((e < 0.14)[..., None], col(border)[None, None, :], img)
    img = np.where(((e > 0.035) & (e < 0.05) | (e > 0.125) & (e < 0.14))[..., None], col(line)[None, None, :], img)
    du, dv = (u * 6) % 1 - 0.5, (v * 4) % 1 - 0.5                         # гёли-ромбы на поле
    gul = (np.abs(du) + np.abs(dv) < 0.32) & (np.abs(du) + np.abs(dv) > 0.2) & (e > 0.16)
    img = np.where(gul[..., None], col(motif)[None, None, :], img)
    dot = (np.abs(du) + np.abs(dv) < 0.08) & (e > 0.16)
    img = np.where(dot[..., None], col(line)[None, None, :], img)
    return img * (0.86 + 0.2 * fbm(n, 5))[..., None]


tmat("carpet_a", tex_carpet(256, 0x8a2f24, 0x2c2f4a, 0xd8c9a6, 0x2c2f4a), 1.0, 1.7, cull=False)
tmat("carpet_b", tex_carpet(256, 0x3a3550, 0x7c2a22, 0xcfbf98, 0xb07a3a), 1.0, 1.7, cull=False)
TREES = []   # деревья дворов: строятся в браузере листвой, как в оазисе (src/oasis.js); здесь — только места


def lathe(name, prof, loc, mat, segs=14, rot=(0, 0, 0), scale=(1, 1, 1)):
    """Тело вращения по профилю [(радиус, высота)] снизу вверх: кувшины, хумы, мешки."""
    import bmesh
    def build(bm):
        rings = []
        for r, z in prof:
            if r < 1e-4:
                rings.append([bm.verts.new((0, 0, z))])
            else:
                rings.append([bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)) for a in (k / segs * math.tau for k in range(segs))])
        for A, B in zip(rings, rings[1:]):
            if len(A) == 1 and len(B) == 1: continue
            for k in range(segs):
                j = (k + 1) % segs
                if len(A) == 1: bm.faces.new((A[0], B[k], B[j]))
                elif len(B) == 1: bm.faces.new((A[k], A[j], B[0]))
                else: bm.faces.new((A[k], A[j], B[j], B[k]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    o = _make(name, build, loc, rot, scale, smooth=True)
    return reg(o, mat, name, "cyl")


# хум — большой зерновой кувшин: узкое дно, широкие плечи, короткое горло с венчиком (по находкам Отрара; высота ~1 м)
KHUM = [(0, 0), (0.15, 0), (0.24, 0.1), (0.38, 0.38), (0.42, 0.55), (0.38, 0.75), (0.24, 0.9), (0.15, 0.95), (0.15, 1.0), (0.19, 1.02), (0.17, 1.06), (0, 1.0)]
JUG = [(0, 0), (0.09, 0), (0.15, 0.08), (0.2, 0.25), (0.17, 0.4), (0.08, 0.5), (0.07, 0.6), (0.1, 0.63), (0.08, 0.66), (0, 0.6)]
SACK = [(0, 0), (0.24, 0.01), (0.31, 0.12), (0.32, 0.36), (0.27, 0.52), (0.12, 0.62), (0.06, 0.66), (0.09, 0.71), (0.11, 0.76), (0, 0.78)]


def khum(x, y, z, s=1.0, sunk=0.0):
    lathe("khum", [(r * s, h * s) for r, h in KHUM], (x, y, z - sunk), "terracotta", 16)


def jug(x, y, z, s=1.0):
    lathe("jug", [(r * s, h * s) for r, h in JUG], (x, y, z), "terracotta", 12)


def sack(x, y, z, s=1.0, yaw=0.0):
    lathe("sack", [(r * s, h * s) for r, h in SACK], (x, y, z), "sackcloth", 12, rot=(jr.uniform(-0.12, 0.12), jr.uniform(-0.12, 0.12), yaw), scale=(1.0, 0.82, 0.92))


def smoothstep(a, b, x):
    k = max(0.0, min(1.0, (x - a) / (b - a))); return k * k * (3 - 2 * k)

def relief(x, z):
    """Пологие увалы степи (координаты three: z к югу). Та же формула — в src/terrain.js."""
    d = math.hypot(x, z + 190.0)
    a = smoothstep(430.0, 650.0, d) * 1.2 + smoothstep(800.0, 1500.0, d) * 9.0
    if a <= 0: return 0.0
    b = 0.5 * math.sin(x * 0.013 + 1.3) * math.sin(z * 0.011 + 0.4) + 0.3 * math.sin(x * 0.031 - z * 0.024 + 2.1) + 0.15 * math.sin(x * 0.071 + z * 0.053)
    return a * (b + 0.95) / 1.9

LIGHTS = []  # огни на ночь: [x, y, z, вид] в координатах Blender, поднимаются вместе с домом
OBST = []   # препятствия для персонажей и свободной камеры (план, координаты three)

PH = 4.0            # высота плато (ДОПУЩЕНИЕ; 8 м противоречили воротам у подножия холма на фото)
H = 9.0             # высота стены над плато (ДОПУЩЕНИЕ)
T = 3.0
DD = 4.5            # глубина рва от уровня плато
CH = 7.0            # цитадель выше плато (ДОПУЩЕНИЕ)

# ---------- контур холма (выпуклый, сглаженный; южная сторона прямая через ворота) ----------
def chaikin(pts, it=4):
    for _ in range(it):
        q = []
        for i in range(len(pts)):
            a, b = pts[i], pts[(i + 1) % len(pts)]
            q += [(0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]), (0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1])]
        pts = q
    return pts

def resample(pts, step):
    out = []
    for i in range(len(pts)):
        a, b = pts[i], pts[(i + 1) % len(pts)]
        L = math.hypot(b[0] - a[0], b[1] - a[1]); n = max(1, int(L / step))
        for k in range(n):
            out.append((a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n))
    return out

# многоугольник против часовой стрелки
CTRL = [(-150, -14), (-60, -14), (60, -14), (150, -14), (235, 70), (230, 230), (110, 330), (-90, 335), (-230, 215), (-240, 60)]
K = 1.22
CTRL = [(x * K, (y + 14) * K - 14) for x, y in CTRL]
OUT = resample(chaikin(CTRL, 4), 3.0)
CIT = resample(chaikin([(-120, 62), (150, 66), (15, 330)], 3), 3.0)   # «треугольная» цитадель (условно)

def area(p):
    return 0.5 * sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))
print("MOUND_HA", round(area(OUT) / 1e4, 1), "CITADEL_HA", round(area(CIT) / 1e4, 1))

def normals(p):
    ns = []
    for i in range(len(p)):
        a, b = p[i - 1], p[(i + 1) % len(p)]
        tx, ty = b[0] - a[0], b[1] - a[1]; L = math.hypot(tx, ty) or 1
        ns.append((ty / L, -tx / L))   # наружу для CCW
    return ns

def sdist(p, x, y):
    """Знаковое расстояние до контура: <0 внутри."""
    best = 1e9; inside = False
    for i in range(len(p)):
        (ax, ay), (bx, by) = p[i], p[(i + 1) % len(p)]
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay + 1e-12) + ax:
            inside = not inside
        vx, vy = bx - ax, by - ay
        t = max(0, min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy + 1e-12)))
        best = min(best, math.hypot(x - ax - t * vx, y - ay - t * vy))
    return -best if inside else best

# профиль снаружи стены: берма, ров, берма, пологий спуск к равнине
PROF = [(-2.0, PH), (2.5, PH), (3.0, PH - DD), (12.0, PH - DD), (12.5, PH), (14.0, PH), (60.0, 0.0), (90.0, 0.0)]

def prof(d):
    if d <= PROF[0][0]: return PH
    for (d0, h0), (d1, h1) in zip(PROF, PROF[1:]):
        if d <= d1:
            k = (d - d0) / (d1 - d0); return h0 + (h1 - h0) * k
    return 0.0

def cprof(d):  # склон цитадели
    if d <= 0: return PH + CH
    if d >= 9: return PH
    return PH + CH * (1 - d / 9)

def gate_apron(x, y):
    """Ровная площадка перед южными воротами (как на фото восстановленных ворот). Та же формула — в src/terrain.js."""
    dz = -y - 14.0
    if dz < 14.0: return -1e9
    return 4.0 * (1 - smoothstep(20.0, 170.0, dz)) * (1 - smoothstep(14.0, 70.0, abs(x)))

def ground(x, y):
    d = sdist(OUT, x, y)
    if d > 0: return max(prof(d), gate_apron(x, y))
    dc = sdist(CIT, x, y)
    return cprof(dc) if dc < 9 else PH

def band(name, poly, d0, h0, d1, h1, mat):
    ns = normals(poly); n = len(poly)
    verts = [(p[0] + nn[0] * d0, p[1] + nn[1] * d0, h0) for p, nn in zip(poly, ns)] + [(p[0] + nn[0] * d1, p[1] + nn[1] * d1, h1) for p, nn in zip(poly, ns)]
    # обход против часовой при взгляде сверху: нормали смотрят вверх/наружу (раньше были перевёрнуты)
    faces = [(n + i, n + (i + 1) % n, (i + 1) % n, i) for i in range(n)]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return reg(o, mat, name, "box")

def fan(name, poly, d, h, mat):
    ns = normals(poly)
    cx = sum(p[0] for p in poly) / len(poly); cy = sum(p[1] for p in poly) / len(poly)
    verts = [(cx, cy, h)] + [(p[0] + nn[0] * d, p[1] + nn[1] * d, h) for p, nn in zip(poly, ns)]
    n = len(poly)
    faces = [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)]
    me = bpy.data.meshes.new(name); me.from_pydata(verts, [], faces); me.update()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return reg(o, mat, name, "box")

# ---------- рельеф ----------
# Ровный диск земли убран: степь с увалами и травой строится в браузере (src/terrain.js).
fan("plateau", OUT, -2.0, PH, "packed")
band("berm_in", OUT, -2.0, PH, 2.5, PH, "packed")
band("ditch_in", OUT, 2.5, PH, 3.0, PH - DD, "adobe_d")
band("ditch_floor", OUT, 3.0, PH - DD, 12.0, PH - DD, "packed")
band("ditch_out", OUT, 12.0, PH - DD, 12.5, PH, "adobe_d")
band("berm_out", OUT, 12.5, PH, 14.0, PH, "ground")
band("glacis", OUT, 14.0, PH, 60.0, 0.0, "ground")   # откос — тем же материалом, что степь: на аэрофото склоны сливаются со степью, без «бортика»
# цитадель: возвышение с крутым откосом и стеной
band("cit_slope", CIT, 0.0, PH + CH, 9.0, PH, "adobe_d")
fan("cit_top", CIT, 0.0, PH + CH, "packed")

# ---------- стены и башни по контуру ----------
def merlon(x, y, z, ang=0.0, plain=False):
    """Зубец. У ворот и рядом — со скруглённым верхом, как у реконструкции ворот Отрара."""
    if plain:
        box("merlon", (0.9, 0.9, 1.0), (x, y, z + 0.5), "brick", rot=(0, 0, ang)); return
    box("merlon", (0.9, 0.8, 0.75), (x, y, z + 0.375), "brick", rot=(0, 0, ang))
    # чуть тоньше и уже бруска: совпадающие грани мерцали (z-fighting)
    o = cyl("merlon_top", 0.447, 0.786, (x, y, z + 0.75), "brick", 14, rot=(math.pi / 2, 0, ang))
    UVMODE[o.name] = "box"   # кирпич ложится так же, как на брусок: цилиндрическая развёртка искажала рельеф (рябь)


def merlon_pointed(x, y, z, ang=0.0, w=0.8, d=0.7, h0=0.7, hp=0.45, mat="brick"):
    """Зубец ворот с острым верхом, как на музейной реконструкции ворот Отрара: брусок, сверху — щипец."""
    prof = [(-w / 2, 0.0), (w / 2, 0.0), (w / 2, h0), (0.0, h0 + hp), (-w / 2, h0)]
    def build(bm):
        f = [bm.verts.new((px, -d / 2, pz)) for px, pz in prof]
        b = [bm.verts.new((px, d / 2, pz)) for px, pz in prof]
        bm.faces.new(f); bm.faces.new(b[::-1])
        for i in range(len(prof)):
            j = (i + 1) % len(prof)
            bm.faces.new((f[j], f[i], b[i], b[j]))
        _bm.ops.recalc_face_normals(bm, faces=bm.faces)
    o = _make("merlon_pt", build, (x, y, z), (0, 0, ang))
    return reg(o, mat, "merlon_pt", "box")


def merlon_clay(x, y, z, ang, mat="adobe_a"):
    """Зубец пахсовой стены: невысокий брусок со скруглённым верхом (как на восстановленных стенах Отрара и Саурана)."""
    box("merlon", (1.0, 0.7, 0.75), (x, y, z + 0.375), mat, rot=(0, 0, ang))
    o = cyl("merlon_top", 0.497, 0.686, (x, y, z + 0.75), mat, 12, rot=(math.pi / 2, 0, ang))
    UVMODE[o.name] = "box"


def along(pts, step, closed, start=0.0):
    """Точки через равные промежутки вдоль ломаной: (x, y, угол участка, нормаль наружу)."""
    segs = list(zip(pts, pts[1:] + (pts[:1] if closed else [])))
    out, t = [], start
    for (x0, y0), (x1, y1) in segs:
        L = math.hypot(x1 - x0, y1 - y0)
        if L < 1e-6: continue
        while t <= L:
            k = t / L
            out.append((x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, math.atan2(y1 - y0, x1 - x0), ((y1 - y0) / L, -(x1 - x0) / L)))
            t += step
        t -= L
    return out


def arch_win(name, px, py, z0, w, h, depth, ang, mat="dark"):
    """Проём с полукруглым верхом (окно, ниша): прямоугольник + полуцилиндр сверху. z0 — низ проёма."""
    hb = h - w / 2
    box(name, (w, depth, hb), (px, py, z0 + hb / 2), mat, rot=(0, 0, ang))
    o = cyl(name + "_top", w / 2 - 0.003, depth - 0.012, (px, py, z0 + hb), mat, 12, rot=(math.pi / 2, 0, ang))
    UVMODE[o.name] = "box"


def ribbon(name, pts, z0, z1, thick, mat, closed, bat_out=0.0, bat_in=0.0):
    """Сплошная стена вдоль ломаной: внешняя и внутренняя грани, верх, торцы. Нормали контура
    усреднены, поэтому соседние участки не перекрываются и не мерцают.
    bat_out / bat_in — насколько низ стены шире верха снаружи и изнутри (наклон пахсовой стены)."""
    import bmesh
    n = len(pts)
    ns = []
    for i in range(n):
        a = pts[i - 1] if (closed or i > 0) else pts[i]
        b = pts[(i + 1) % n] if (closed or i < n - 1) else pts[i]
        tx, ty = b[0] - a[0], b[1] - a[1]; L = math.hypot(tx, ty) or 1
        ns.append((ty / L, -tx / L))
    bm = bmesh.new()
    h = thick / 2
    ob = [bm.verts.new((p[0] + q[0] * (h + bat_out), p[1] + q[1] * (h + bat_out), z0)) for p, q in zip(pts, ns)]
    ot = [bm.verts.new((p[0] + q[0] * h, p[1] + q[1] * h, z1)) for p, q in zip(pts, ns)]
    ib = [bm.verts.new((p[0] - q[0] * (h + bat_in), p[1] - q[1] * (h + bat_in), z0)) for p, q in zip(pts, ns)]
    it = [bm.verts.new((p[0] - q[0] * h, p[1] - q[1] * h, z1)) for p, q in zip(pts, ns)]
    m = n if closed else n - 1
    for i in range(m):
        j = (i + 1) % n
        bm.faces.new((ob[i], ob[j], ot[j], ot[i]))
        bm.faces.new((ib[j], ib[i], it[i], it[j]))
        bm.faces.new((ot[i], ot[j], it[j], it[i]))
    if not closed:
        bm.faces.new((ib[0], ob[0], ot[0], it[0]))
        bm.faces.new((ob[-1], ib[-1], it[-1], ot[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    return reg(o, mat, name, "box")


def wall_ring(poly, base, height, thick, skip=None, step_tower=42.0, mat="adobe_a", tower_r=3.0, tower_from=None,
              bat_out=0.0, bat_in=0.0, merlon_skip=None, peg_rows=()):
    # участки подряд без пропусков — одна лента
    n = len(poly)
    keep = [not (skip and skip((poly[i][0] + poly[(i + 1) % n][0]) / 2, (poly[i][1] + poly[(i + 1) % n][1]) / 2)) for i in range(n)]
    runs = []
    if all(keep):
        runs.append((list(poly), True))
    else:
        s0 = keep.index(False)
        cur = []
        for k in range(1, n + 1):
            i = (s0 + k) % n
            if keep[i]:
                if not cur: cur.append(poly[i])
                cur.append(poly[(i + 1) % n])
            elif cur:
                runs.append((cur, False)); cur = []
        if cur: runs.append((cur, False))
    for pts, closed in runs:
        # пахсовая стена: заметно шире внизу, без карнизов и пилястр (по фото стен Отрара и Саурана)
        ribbon("wall", pts, base, base + height, thick, mat, closed, bat_out, bat_in)
        top = base + height
        # зубцы по внешнему краю — за ними остаётся проход для стражи
        for (mx, my, ang, (nx, ny)) in along(pts, 1.9, closed, 0.9):
            if merlon_skip and merlon_skip(mx, my): continue
            off = thick / 2 - 0.36
            merlon_clay(mx + nx * off, my + ny * off, top, ang, mat)
        # концы деревянных связей в теле стены торчат рядами (так на стенах Саурана; ДОПУЩЕНИЕ для Отрара)
        for zr in peg_rows:
            z = base + zr
            f = 1 - zr / height
            for (mx, my, ang, (nx, ny)) in along(pts, 2.3, closed, 1.1 + zr * 0.37):
                off = thick / 2 + bat_out * f + 0.12
                box("wall_peg", (0.14, 0.42, 0.14), (mx + nx * off, my + ny * off, z), "wood_d", rot=(0, 0, ang))
        for i in range(len(pts) - 1):
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]
            OBST.append({"t": "seg", "a": [round(x0, 2), round(-y0, 2)], "b": [round(x1, 2), round(-y1, 2)], "r": round(thick / 2 + 0.25 + bat_in * 0.7, 2), "y0": round(base, 2), "y1": round(base + height, 2)})
        if closed:
            (x0, y0), (x1, y1) = pts[-1], pts[0]
            OBST.append({"t": "seg", "a": [round(x0, 2), round(-y0, 2)], "b": [round(x1, 2), round(-y1, 2)], "r": round(thick / 2 + 0.25 + bat_in * 0.7, 2), "y0": round(base, 2), "y1": round(base + height, 2)})
    acc = 0.0
    for i in range(n):
        if not keep[i]: continue
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % n]
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        acc += math.hypot(x1 - x0, y1 - y0)
        if acc >= step_tower:
            acc = 0.0
            # башня выступает наружу на свой радиус, проход по стене идёт за ней (как у башен Отрара и Саурана).
            # Раньше башня стояла на оси стены — бегущие по стене защитники проходили сквозь неё
            Lseg = math.hypot(x1 - x0, y1 - y0) or 1
            mx += (y1 - y0) / Lseg * tower_r; my += -(x1 - x0) / Lseg * tower_r
            tb = tower_from if tower_from is not None else base
            th = base + height + 3.0 - tb
            # башня — усечённый конус из той же глины: внизу шире, как стена
            cone("tower", tower_r + 0.9, tower_r, th, (mx, my, tb + th / 2), mat, 28, True)
            for k in range(11):
                a = k / 11 * math.tau
                merlon_clay(mx + math.cos(a) * (tower_r - 0.3), my + math.sin(a) * (tower_r - 0.3), tb + th, a + math.pi / 2, mat)
            # бойницы башни
            for k in range(3):
                a = k / 3 * math.tau + 0.4
                zs = base + height - 1.5; rr = tower_r + 0.9 * (1 - (zs - tb) / th) - 0.12   # радиус конуса на этой высоте
                box("slit_v", (0.22, 0.4, 0.9), (mx + math.cos(a) * rr, my + math.sin(a) * rr, zs), "dark", rot=(0, 0, a + math.pi / 2))
            OBST.append({"t": "c", "p": [round(mx, 2), round(-my, 2)], "r": tower_r + 0.6, "y0": round(tb, 2), "y1": round(tb + th + 1.0, 2)})

near_gate = lambda x, y: abs(x) < 7.6 and y < 0   # стена заходит внутрь башен ворот — без зазора
wall_ring(OUT, PH - DD, H + DD, T, skip=near_gate, tower_from=PH - DD, bat_out=1.1, bat_in=0.35, peg_rows=(DD + 2.2, DD + 5.6))
# у цитадели не ставим зубцы там, где штурмующие перелезают по лестницам (src/stories/otrar.js, ladders)
LADDER_X = (9.7, 15.0, 21.0)
cit_gap = lambda x, y: y < 70 and any(abs(x - lx) < 1.3 for lx in LADDER_X)
# основание стены цитадели — на 2 м ниже края площадки: откос под стеной круто уходит вниз, и расширенный книзу
# низ стены (вынос 1,6 м от оси) повисал над склоном — снаружи была видна щель с огнями домов. Высота над площадкой та же
wall_ring(CIT, PH + CH - 2.0, 8.0, 2.4, step_tower=36.0, tower_r=2.6, tower_from=PH, bat_out=0.45,   # башни встают от подножия откоса: с выносом наружу широкий низ иначе висел над склоном «луковицей»
          bat_in=0.2, merlon_skip=cit_gap, peg_rows=(4.4,))

# ---------- всё, что ниже, строится от z=0 и поднимается на нужную отметку ----------
def lifted(fn, dz):
    k0 = len(CREATED)
    fn()
    for o in CREATED[k0:]:
        try:
            ok = o.type == "MESH"
        except ReferenceError:
            continue
        if ok:
            o.location.z += dz(o.location.x, o.location.y) if callable(dz) else dz

def build_gate():
    # ---------- ворота по образцу фото музейной реконструкции (круглые башни, стрельчатая арка) ----------
    GW = 4.6                 # ширина проезда
    BLK = 3.3                # полуширина блока между башнями
    GH = 11.0                # верх блока
    TH = 13.0                # верх башен

    def pointed_cutter(name, w, spring, y, depth):
        """Призма со стрельчатым (равносторонним) сводом, ось по y."""
        import bmesh
        r = w
        pts = [(-w / 2, -1.0), (-w / 2, spring)]
        for i in range(1, 12):
            a = math.radians(0 + 60 * i / 12)
            pts.append((w / 2 - r * math.cos(a) , spring + r * math.sin(a)))  # левая дуга: центр (+w/2)
        for i in range(11, -1, -1):
            a = math.radians(60 * i / 12)
            pts.append((-w / 2 + r * math.cos(a), spring + r * math.sin(a)))  # правая дуга: центр (-w/2)
        pts.append((w / 2, spring)); pts.append((w / 2, -1.0))
        # убрать дубли вершины
        clean = []
        for p in pts:
            if not clean or abs(p[0] - clean[-1][0]) + abs(p[1] - clean[-1][1]) > 1e-4:
                clean.append(p)
        me = bpy.data.meshes.new(name)
        bm = bmesh.new()
        v0 = [bm.verts.new((px, y - depth / 2, pz)) for px, pz in clean]
        v1 = [bm.verts.new((px, y + depth / 2, pz)) for px, pz in clean]
        bm.faces.new(v0[::-1]); bm.faces.new(v1)
        for i in range(len(clean)):
            j = (i + 1) % len(clean)
            bm.faces.new((v0[i], v0[j], v1[j], v1[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
        return reg(o, "iron", name, "box")

    # Как на фото реконструкции: проезд прямоугольный, с плоской перемычкой, а стрельчатая арка над ним —
    # неглубокая ниша в лицевой плите; в её поле (тимпане) три узких окошка со скруглённым верхом.
    PH_ = 4.3                # высота проезда
    blk = box("gate_block", (2 * BLK + 0.8, 4.4, GH), (0, -14, GH / 2), "brick")
    cut(blk, box("cutA", (GW, 6.0, PH_ + 0.5), (0, -14, (PH_ - 0.5) / 2), "iron"))
    plate = box("gate_plate", (2 * BLK + 0.8, 0.5, GH), (0, -16.45, GH / 2), "brick")
    cut(plate, pointed_cutter("cutB", GW + 0.4, PH_, -16.45, 1.5))
    for k in (-1, 0, 1):
        arch_win("gate_win", k * 0.95, -16.22, PH_ + 1.25, 0.3, 0.8, 0.12, 0.0)
    box("gate_band", (2 * BLK + 0.8, 4.5, 0.4), (0, -14, GH - 0.2), "brick")
    # прямоугольная рама вокруг стрельчатой арки (как пештак на фото реконструкции): две пилястры и перемычка
    FY = -16.82
    for sx in (-1, 1):
        box("gate_frame", (0.45, 0.26, 9.2), (sx * 3.42, FY, 4.6), "brick")
    box("gate_frame", (7.3, 0.26, 0.45), (0, FY, 9.2), "brick")
    # карниз, ряд арочных окошек под зубцами
    box("gate_cornice", (2 * BLK + 0.8, 0.5, 0.2), (0, -16.62, 9.85), "brick")
    for k in (-2, -1, 0, 1, 2):
        arch_win("gate_open", k * 1.2, -16.72, 10.0, 0.6, 0.85, 0.12, 0.0)
    # зубцы блока
    for i in range(-6, 7):
        merlon_pointed(i * 0.95, -16.0, GH, 0.0)
        merlon_pointed(i * 0.95, -12.0, GH, 0.0)

    for sgn, nm in ((-1, "l"), (1, "r")):
        tx, ty = sgn * 6.4, -14.9
        # башня сужается кверху (как на фото реконструкции): 4,0 м радиус у дна рва, 3,45 м наверху
        R0, R1 = 4.0, 3.45
        rz = lambda z: R0 + (R1 - R0) * (z + DD) / (TH + DD)
        cone(f"gate_tower_{nm}", R0, R1, TH + DD, (tx, ty, (TH - DD) / 2), "brick", 40, True)
        cyl(f"gate_tower_cap_{nm}", R1 + 0.25, 0.5, (tx, ty, TH + 0.25), "brick", 40, True)
        cyl(f"gate_tower_band_{nm}", rz(TH - 2.2) + 0.12, 0.3, (tx, ty, TH - 2.2), "brick", 40, True)
        for k in range(16):
            a = k / 16 * math.tau
            merlon_pointed(tx + math.cos(a) * (R1 + 0.05), ty + math.sin(a) * (R1 + 0.05), TH + 0.5, a + math.pi / 2)
        # выносные балки у верха башен, наружу (как на фото реконструкции). Левая — чуть вперёд; правая — назад,
        # к городу: вплотную справа стоит башня стены, и балка вперёд целиком уходила в неё.
        yaw = math.radians(15 if sgn < 0 else 35)
        bx, by, bz = sgn * math.cos(yaw), sgn * math.sin(yaw), TH - 1.0
        cyl("gate_beam", 0.11, 4.6, (tx + bx * (R1 + 1.0), ty + by * (R1 + 1.0), bz + 0.15), "wood_d", 10,
            rot=(0, sgn * math.radians(82), yaw))
        # арочные проёмы в парапете и крестообразные бойницы
        for k in range(8):
            a = math.radians(200 + k * 17) if sgn < 0 else math.radians(-20 + k * 17)
            px, py = tx + math.cos(a) * 3.62, ty + math.sin(a) * 3.62
            if py > -14.0:
                continue
            rr = rz(TH - 1.2) - 0.03
            arch_win("tw_arch", tx + math.cos(a) * rr, ty + math.sin(a) * rr, TH - 1.75, 0.62, 1.05, 0.12, a + math.pi / 2)
        # бойницы — узкие вертикальные щели (без «креста»)
        for (z, da) in ((9.0, -90), (6.6, -55), (6.6, -125), (4.2, -90), (2.0, -55), (2.0, -125)):
            a = math.radians(da)
            # глубже, чем раньше: на сужающейся башне неглубокая щель срезалась наклонной стеной снизу («флажок»)
            # лицо щели на 2,5 см снаружи стены: на наклоне её низ не уходит внутрь, а выступ не виден
            px, py = tx + math.cos(a) * (rz(z) - 0.125), ty + math.sin(a) * (rz(z) - 0.125)
            box("slit_v", (0.16, 0.3, 0.85), (px, py, z), "dark", rot=(0, 0, a + math.pi / 2))
        # круглые гнёзда от балок строительных лесов: ряды со сдвигом, только на видимой снаружи половине
        for row, z in enumerate([1.1 + 1.15 * i for i in range(9)]):
            for k in range(13):
                da = 190 + k * 13.3 + (6.6 if row % 2 else 0)
                a = math.radians(da)
                if math.sin(a) > -0.05:
                    continue
                if any(abs(z - sz) < 0.6 and abs(da - (360 + sa)) < 9 for sz, sa in ((9.0, -90), (6.6, -55), (6.6, -125), (4.2, -90), (2.0, -55), (2.0, -125))):
                    continue
                cyl("putlog", 0.045, 0.12, (tx + math.cos(a) * (rz(z) - 0.06), ty + math.sin(a) * (rz(z) - 0.06), z), "dark", 10, rot=(math.pi / 2, 0, a + math.pi / 2))

    # створки распахнуты внутрь проезда
    for sgn, nm in ((-1, "l"), (1, "r")):
        box(f"door_{nm}", (0.18, 3.8, 3.6), (sgn * (GW / 2 - 0.05), -13.1, 1.8), "wood")
        for z in (0.7, 1.8, 2.9):
            box("door_strap", (0.21, 3.8, 0.12), (sgn * (GW / 2 - 0.05), -13.1, z), "iron")
    box("gate_sill", (GW, 4.4, 0.14), (0, -14, 0.07), "cobble")


def build_bridge():
    BW = 6.4
    box("bridge_deck", (BW, 11.2, 0.28), (0, -21.6, -0.06), "wood")
    for bx in (-2.4, 0.0, 2.4):
        cyl("bridge_beam", 0.18, 11.6, (bx, -21.6, -0.34), "wood_d", 10, rot=(math.pi / 2, 0, 0))
    for sy in (-19.4, -23.8):
        box("bridge_pier", (BW - 0.6, 1.4, DD - 0.2), (0, sy, -DD / 2 - 0.1), "brick")
    for sg in (-1, 1):
        x = sg * (BW / 2 + 0.05)
        cyl("rail_top", 0.11, 11.0, (x, -21.6, 1.1), "wood", 10, rot=(math.pi / 2, 0, 0))
        ys = [-16.6 - 0.7 - i * 1.0 for i in range(10)]
        for y in ys:
            cyl("rail_post", 0.11, 1.15, (x, y, 0.55), "wood", 8)
        for y0, y1 in zip(ys[:-1], ys[1:]):
            ym = (y0 + y1) / 2
            for ang in (35, -35):
                box("rail_brace", (0.07, 1.25, 0.07), (x, ym, 0.6), "wood", rot=(math.radians(ang), 0, 0))
        cyl("rail_end", 0.15, 1.5, (x, -16.4, 0.7), "wood_d", 8)
        cyl("rail_end", 0.15, 1.5, (x, -27.0, 0.7), "wood_d", 8)


lifted(build_gate, PH)
lifted(build_bridge, PH)

# ---------- подъездная дорога по склону: одна полоса по рельефу ----------
def road_strip():
    import bmesh
    bm = bmesh.new(); rows = []
    for k in range(0, 41):
        y = -27.0 - k * 4.0; z = ground(0, y) + 0.06
        rows.append((bm.verts.new((-3.0, y, z)), bm.verts.new((3.0, y, z))))
    for (a0, a1), (b0, b1) in zip(rows, rows[1:]):
        bm.faces.new((a0, a1, b1, b0))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0: f.normal_flip()
    me = bpy.data.meshes.new("road_out"); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new("road_out", me); bpy.context.collection.objects.link(o)
    reg(o, "packed", "road_out", "box")
road_strip()

# ---------- город на плато ----------
def ob_box(x, y, w, d, ang=0.0, z0=0.0, z1=3.0, pad=0.25):
    """Препятствие-прямоугольник (координаты Blender -> three: z = -y)."""
    OBST.append({"t": "b", "p": [round(x, 2), round(-y, 2)], "h": [round(w / 2 + pad, 2), round(d / 2 + pad, 2)], "a": round(-ang, 3), "y0": round(z0, 2), "y1": round(z1, 2), "lift": 1})

def ob_c(x, y, r, z0=0.0, z1=2.0):
    OBST.append({"t": "c", "p": [round(x, 2), round(-y, 2)], "r": round(r + 0.25, 2), "y0": round(z0, 2), "y1": round(z1, 2), "lift": 1})

def blob(name, r, loc, mat, scale=(1, 1, 1)):
    """Низкополигональная «шапка» кроны (икосфера), чтобы сотни деревьев не утяжеляли сцену."""
    import bmesh
    o = _make(name, lambda bm: bmesh.ops.create_icosphere(bm, subdivisions=1, radius=r), loc, scale=scale)
    me = o.data
    for v in me.vertices:
        k = 1 + (rnd.random() - 0.5) * 0.35
        v.co.x *= k; v.co.y *= k; v.co.z *= 1 + (rnd.random() - 0.5) * 0.3
    return reg(o, mat, name, "cyl")

def tree(x, y, s=1.0, kind=None):
    """Дерево во дворе: тополь (узкий) или карагач (раскидистый). Порода и число деревьев — допущение.
    Само дерево строится в браузере (листва пучками, как в оазисе); здесь — место, размер и препятствие."""
    kind = kind or rnd.choice(["poplar", "elm", "elm"])
    h = (rnd.uniform(5.5, 8.5) if kind == "poplar" else rnd.uniform(3.6, 5.2)) * s
    TREES.append([x, y, 0.0, h, "poplar" if kind == "poplar" else "round"])
    ob_c(x, y, 0.25, 0, h)

def roof_clutter(x, y, w, d, h):
    """Быт на плоской крыше: снопы, ковёр на просушке (перекинут через парапет), кувшины, хворост."""
    r = rnd.random()
    if r < 0.3:
        for k in range(rnd.randint(2, 4)):   # снопы: связка соломы, перетянутая жгутом, лежит на крыше
            sx, sy, yaw = x + rnd.uniform(-w / 3, w / 3), y + rnd.uniform(-d / 3, d / 3), rnd.uniform(0, math.pi)
            L = rnd.uniform(0.8, 1.0)
            cyl("sheaf", 0.17, L, (sx, sy, h + 0.17), "sheaf", 18, True, rot=(0, math.pi / 2, yaw))   # 18 граней и сглаживание: вблизи были восьмигранные брусья
            cyl("sheaf_tie", 0.18, 0.06, (sx, sy, h + 0.17), "rope", 10, rot=(0, math.pi / 2, yaw))
    elif r < 0.5:
        # ковёр сушится: лежит на крыше у края и свисает через парапет на улицу
        cw = min(w * 0.6, 1.6); m = rnd.choice(["carpet_a", "carpet_b"]); cx_ = x + rnd.uniform(-w / 6, w / 6)
        box("carpet", (cw, 0.9, 0.02), (cx_, y - d / 2 + 0.75, h + 0.02), m)
        box("carpet", (cw, 0.3, 0.02), (cx_, y - d / 2 + 0.12, h + 0.31), m)
        box("carpet", (cw, 0.02, 1.0), (cx_, y - d / 2 - 0.04, h + 0.3 - 0.5), m)
    elif r < 0.65:
        for k in range(rnd.randint(1, 3)):
            jug(x + rnd.uniform(-w / 3, w / 3), y + rnd.uniform(-d / 3, d / 3), h, rnd.uniform(0.8, 1.1))
    elif r < 0.8:
        for k in range(5):
            cyl("brushwood", 0.05, 1.4, (x + rnd.uniform(-0.3, 0.3), y + rnd.uniform(-d / 4, d / 4), h + 0.08 + k * 0.06), "wood_d", 6, rot=(0, math.radians(90), rnd.uniform(0, 3)))

def torch(x, y, z, nx, ny):
    """Факел на кронштейне у стены: (nx, ny) — наружу от стены."""
    box("torch_arm", (0.05 + abs(nx) * 0.3, 0.05 + abs(ny) * 0.3, 0.05), (x + nx * 0.15, y + ny * 0.15, z), "iron")
    cyl("torch_stick", 0.035, 0.42, (x + nx * 0.3, y + ny * 0.3, z + 0.12), "wood_d", 6)
    cone("torch_flame", 0.07, 0.0, 0.22, (x + nx * 0.3, y + ny * 0.3, z + 0.42), "flame", 6)
    LIGHTS.append([x + nx * 0.35, y + ny * 0.35, z + 0.45, "t"])

def pole_torch(x, y, h=2.4):
    cyl("torch_pole", 0.06, h, (x, y, h / 2), "wood_d", 8)
    cyl("torch_cup", 0.12, 0.12, (x, y, h + 0.04), "iron", 8)
    cone("torch_flame", 0.11, 0.0, 0.32, (x, y, h + 0.25), "flame", 7)
    LIGHTS.append([x, y, h + 0.35, "t"])

def brazier(x, y):
    cyl("brazier", 0.38, 0.5, (x, y, 0.55), "iron", 12)
    for k in range(3):
        a = k / 3 * math.tau
        cyl("brazier_leg", 0.03, 0.4, (x + math.cos(a) * 0.3, y + math.sin(a) * 0.3, 0.2), "iron", 5)
    cone("brazier_fire", 0.32, 0.0, 0.6, (x, y, 1.08), "flame", 8)
    LIGHTS.append([x, y, 1.4, "b"])
    ob_c(x, y, 0.4, 0, 1.4)

def house_detail(i, x, y):
    w, d = rnd.uniform(2.4, 3.4), rnd.uniform(2.4, 3.4)
    two = rnd.random() < 0.3
    h = rnd.uniform(3.4, 4.0) if two else rnd.uniform(1.9, 2.8)
    wall = rnd.choice(["adobe_a", "adobe_b", "plaster_w", "plaster"]) if not two else rnd.choice(["plaster_w", "adobe_b"])
    adobe(f"house_{i}", (w, d, h), (x, y, h / 2), wall, rings=(0.45, h - 0.4))
    ob_box(x, y, w, d, 0, 0, h)
    roof_clutter(x, y, w, d, h)
    pt = 0.18
    for (sx, sy, lx, ly) in ((w, pt, 0, d / 2 - pt / 2), (w, pt, 0, -d / 2 + pt / 2), (pt, d, w / 2 - pt / 2, 0), (pt, d, -w / 2 + pt / 2, 0)):
        adobe("parapet", (sx, sy, 0.3), (x + lx, y + ly, h + 0.15), "adobe_d", bev=0.0, batter=0.0, jit=0.03, rings=())
    s = -1 if x > 0 else 1
    box("door", (0.06, 0.75, 1.4), (x + s * (w / 2 + 0.01), y, 0.7), "wood_d")
    # деревянная рама и порог двери
    for dy in (-0.43, 0.43):
        box("door_frame", (0.1, 0.1, 1.55), (x + s * (w / 2 + 0.03), y + dy, 0.78), "wood")
    box("door_lintel", (0.12, 1.05, 0.12), (x + s * (w / 2 + 0.04), y, 1.58), "wood")
    box("door_step", (0.4, 1.0, 0.12), (x + s * (w / 2 + 0.2), y, 0.06), "adobe_d")
    if jr.random() < 0.35:   # факел у двери (для ночных сцен)
        torch(x + s * (w / 2), y + 0.75, 2.0, s, 0)
    if two:
        box("door_up", (0.06, 0.6, 0.9), (x + s * (w / 2 + 0.01), y + rnd.uniform(-0.6, 0.6), 2.7), "dark")
        box("balcony", (0.7, 1.4, 0.1), (x + s * (w / 2 + 0.35), y, 2.4), "wood")
    for k in (-1, 1):
        wx, wz = x + k * w * 0.22, h * 0.62
        box("win", (d * 0.18, 0.05, 0.5), (wx, y + d / 2 + 0.01, wz), "glow_win" if jr.random() < 0.45 else "dark")
        # решётка-панджара
        for q in (-1, 0, 1):
            box("lattice", (0.03, 0.04, 0.5), (wx + q * d * 0.05, y + d / 2 + 0.035, wz), "wood")
        box("lattice", (d * 0.18, 0.04, 0.03), (wx, y + d / 2 + 0.035, wz), "wood")
    if rnd.random() < 0.3:
        box("ladder", (0.5, 0.06, 2.2), (x + w / 2 + 0.05, y - d / 2, h / 2 + 0.2), "wood", rot=(math.radians(10), 0, 0))
    # выступающие балки перекрытия (концы брёвен над фасадом)
    for k in range(int(w / 0.6)):
        box("viga", (0.12, 0.45, 0.12), (x - w / 2 + 0.35 + k * 0.6, y - d / 2 - 0.15, h - 0.25), "wood_d")
    # водосток
    box("spout", (0.12, 0.6, 0.1), (x + rnd.uniform(-w / 3, w / 3), y + d / 2 + 0.25, h - 0.1), "wood")
    r2 = rnd.random()
    if r2 < 0.35:   # тандыр — глиняная печь
        tx, ty = x + rnd.choice((-1, 1)) * (w / 2 + 0.7), y + rnd.uniform(-0.6, 0.6)
        cyl("tandyr", 0.42, 0.55, (tx, ty, 0.27), "pot", 14, True)
        sphere("tandyr_top", 0.42, (tx, ty, 0.55), "pot", (1, 1, 0.55))
    elif r2 < 0.55:  # навес-айван на столбах
        s_ = -1 if x > 0 else 1
        for dy in (-d / 2 + 0.2, d / 2 - 0.2):
            cyl("ayvan_post", 0.07, 2.2, (x + s_ * (w / 2 + 1.1), y + dy, 1.1), "wood_d", 8)
        box("ayvan_roof", (1.4, d, 0.12), (x + s_ * (w / 2 + 0.7), y, 2.25), "wood")
        box("ayvan_mat", (1.2, d * 0.7, 0.04), (x + s_ * (w / 2 + 0.7), y, 0.03), rnd.choice(["straw", "carpet_a", "carpet_b"]))   # камышовая циновка или ковёр (полосатая сине-белая ткань выглядела современно)
    if rnd.random() < 0.4:   # кувшины-хумы у входа
        s_ = -1 if x > 0 else 1
        for k in range(rnd.randint(1, 3)):
            khum(x + s_ * (w / 2 + 0.45), y + 0.9 + k * 0.85, 0.0, rnd.uniform(0.75, 0.95))

def lowball(name, r, loc, mat, scale=(1, 1, 1)):
    """Лёгкая сфера для мелочи (кувшины, мешки): ~80 треугольников вместо 440."""
    import bmesh
    o = _make(name, lambda bm: bmesh.ops.create_uvsphere(bm, u_segments=10, v_segments=6, radius=r), loc, scale=scale, smooth=True)
    return reg(o, mat, name, "cyl")


def house_life(hx, hy, w, d, h, doorx, yard):
    """Быт у дома: дверная рама и порог, концы балок, камышовый свес, суфа, лестница на крышу, вещи у двери и во дворе.
    Случайности — из отдельного генератора jr: раскладка города и маршруты людей не меняются."""
    y0 = hy - d / 2                                   # передняя стена (дверь)
    for dx in (-0.44, 0.44):
        box("door_post", (0.09, 0.1, 1.5), (doorx + dx, y0 - 0.045, 0.75), "wood_d")
    box("door_lintel", (1.02, 0.13, 0.12), (doorx, y0 - 0.05, 1.47), "wood_d")
    box("door_sill", (0.95, 0.38, 0.1), (doorx, y0 - 0.2, 0.05), "adobe_d")
    if jr.random() < 0.5:   # концы потолочных балок над фасадом
        for k in range(max(2, int(w / 0.6))):
            cyl("viga", 0.055, 0.32, (hx - w / 2 + 0.35 + k * 0.6, y0 - 0.12, h - 0.2), "wood_d", 6, rot=(math.pi / 2, 0, 0))
    if jr.random() < 0.55:  # камышовый свес плоской крыши
        box("reed_eave", (w + 0.16, 0.22, 0.05), (hx, y0 - 0.08, h - 0.02), "straw")
    if jr.random() < 0.3:   # глиняная скамья-суфа у стены
        sw = min(w * 0.45, 2.0); sx = hx + (w / 4 if doorx < hx else -w / 4)
        adobe("supa", (sw, 0.42, 0.42), (sx, y0 - 0.205, 0.21), "adobe_d", bev=0.04, batter=0.0, jit=0.015, rings=())
    if jr.random() < 0.25:  # лестница-пандус на крышу вдоль боковой стены
        n = max(5, int(h / 0.3)); rise = h / n
        sxl = hx - w / 2 - 0.36
        for k in range(n):
            box("roof_step", (0.7, 0.32, rise * (k + 1)), (sxl, hy + d / 2 - 0.17 - k * 0.32, rise * (k + 1) / 2), "adobe_d")
        ob_box(sxl, hy + d / 2 - n * 0.16, 0.7, n * 0.32, 0, 0, h)
    if jr.random() < 0.5:   # водосток
        box("spout", (0.12, 0.55, 0.1), (hx + jr.uniform(-w / 3, w / 3), y0 - 0.25, h - 0.08), "wood")
    r = jr.random()          # вещи у двери
    side = 1 if doorx < hx else -1
    if r < 0.35:
        for k in range(jr.randint(1, 3)):
            khum(doorx + side * (0.85 + k * 0.7), y0 - 0.42, 0.0, jr.uniform(0.6, 0.8))
    elif r < 0.55:
        sack(doorx + side * 0.9, y0 - 0.38, 0.0, 1.0, jr.uniform(0, 3))
        sack(doorx + side * 1.45, y0 - 0.36, 0.0, 0.85, jr.uniform(0, 3))
    elif r < 0.7:
        cyl("basket", 0.24, 0.32, (doorx + side * 0.85, y0 - 0.35, 0.16), "rope", 10, True)
    if not yard:
        return
    # во дворе (между домом и стенкой двора)
    yx0, yy0 = hx + w / 2 + 0.3, hy + d / 2 + 0.45
    if jr.random() < 0.45:   # поленница и хворост
        for k in range(6):
            cyl("firewood", 0.07, 1.1, (yx0 + 0.6, yy0 + 0.2 + (k % 3) * 0.15, 0.08 + (k // 3) * 0.13), "wood_d", 6, rot=(0, math.pi / 2, jr.uniform(-0.1, 0.1)))
    if jr.random() < 0.3:    # верёвка с сохнущей тканью
        p0, p1 = (yx0 - 0.2, yy0 + 0.9), (yx0 - 2.4, yy0 + 0.9)
        for px, py in (p0, p1):
            cyl("line_post", 0.04, 1.8, (px, py, 0.9), "wood_d", 6)
        box("line_rope", (abs(p1[0] - p0[0]), 0.015, 0.015), ((p0[0] + p1[0]) / 2, py, 1.75), "rope")
        for k in range(2):
            box("laundry", (0.55, 0.012, 0.7), (p0[0] - 0.55 - k * 0.8, py, 1.38), jr.choice(["cloth_madder", "cloth_indigo", "canvas_raw", "cloth_g"]))
    if jr.random() < 0.35:   # кувшины-хумы
        for k in range(jr.randint(2, 3)):
            khum(yx0 + 0.3 + k * 0.8, yy0 + 0.9, 0.0, jr.uniform(0.8, 1.0), jr.uniform(0.0, 0.35))   # хумы часто вкапывали в землю
    if jr.random() < 0.15:   # корыто
        box("trough", (1.1, 0.38, 0.32), (yx0 - 1.0, yy0 + 0.2, 0.16), "wood")


def house_simple(i, x, y):
    # усадьба: дом, пристройка и стенка дворика (по фото раскопов — плотные кварталы с двориками)
    w, d = rnd.uniform(3.6, 5.6), rnd.uniform(3.4, 5.2)
    h = rnd.uniform(2.4, 3.4)
    mat = rnd.choice(["adobe_a", "adobe_b", "plaster_w"])
    far = i >= 10000          # посад за рвом виден только издали — без скруглений
    adobe(f"h{i}", (w, d, h), (x - 0.8, y - 0.6, h / 2), mat, bev=0.0 if far else 0.09)
    ob_box(x - 0.8, y - 0.6, w, d, 0, 0, h)
    if rnd.random() < 0.4: roof_clutter(x - 0.8, y - 0.6, w, d, h)
    doorx = x - 0.8 + rnd.uniform(-w / 4, w / 4)
    box("h_door", (0.75, 0.06, 1.4), (doorx, y - 0.6 - d / 2 - 0.01, 0.7), "wood_d")
    if jr.random() < 0.5:    # окошко; в части домов ночью горит свет
        box("h_win", (0.45, 0.06, 0.4), (x - 0.8 + w * 0.3, y - 0.6 - d / 2 - 0.01, h * 0.62), "glow_win" if jr.random() < 0.55 else "dark")
    adobe("h_parapet", (w, 0.2, 0.3), (x - 0.8, y - 0.6 - d / 2 + 0.1, h + 0.15), "adobe_d", bev=0.0, batter=0.0, jit=0.03, rings=())
    if rnd.random() < 0.65:
        w2, d2, h2 = rnd.uniform(2.0, 3.0), rnd.uniform(2.0, 3.0), rnd.uniform(2.0, 2.8)
        adobe("h_annex", (w2, d2, h2), (x + w / 2 - 0.3, y + d / 2 + 0.3, h2 / 2), mat, bev=0.0 if far else 0.09)
        ob_box(x + w / 2 - 0.3, y + d / 2 + 0.3, w2, d2, 0, 0, h2)
    has_yard = rnd.random() < 0.75
    if not far:
        house_life(x - 0.8, y - 0.6, w, d, h, doorx, has_yard)
    if has_yard:   # стенка дворика
        adobe("yard_wall", (w + 2.4, 0.4, 1.6), (x + 0.4, y + d / 2 + 1.6, 0.8), "adobe_d", bev=0.0, batter=0.04, jit=0.03)
        adobe("yard_wall", (0.4, d + 1.6, 1.52), (x + w / 2 + 1.6, y + 0.2, 0.76), "adobe_d", bev=0.0, batter=0.04, jit=0.03)
        ob_box(x + 0.4, y + d / 2 + 1.6, w + 2.4, 0.4, 0, 0, 1.6); ob_box(x + w / 2 + 1.6, y + 0.2, 0.4, d + 1.6, 0, 0, 1.6)
        if rnd.random() < (0.2 if TREES_ON else 0): tree(x + w / 2 + 0.4, y + d / 2 + 0.6, rnd.uniform(0.8, 1.05))
    if rnd.random() < 0.25:
        cyl("tandyr", 0.4, 0.5, (x + 0.8, y + d / 2 + 0.6, 0.25), "pot", 12, True)
    if far:
        # усадьба в посаде: двор за дувалом с воротами на юг и 1–2 фруктовых дерева (сады оазиса; РЕКОНСТРУКЦИЯ).
        # Раньше в посаде стояли голые коробки домов посреди поля
        PW, PD = rnd.uniform(15, 19), rnd.uniform(12, 15)
        cx_, cy_ = x + 1.5, y + 2.0
        dh = rnd.uniform(1.6, 2.0)
        gate = rnd.uniform(-PW / 4, PW / 4)
        for (wx, wy, sx_, sy_) in ((cx_, cy_ + PD / 2, PW, 0.5), (cx_ - PW / 2, cy_, 0.5, PD), (cx_ + PW / 2, cy_, 0.5, PD),
                                   ((cx_ - PW / 2 + gate + cx_ - 1.4) / 2, cy_ - PD / 2, gate + PW / 2 - 1.4, 0.5),
                                   ((cx_ + gate + 1.4 + cx_ + PW / 2) / 2, cy_ - PD / 2, PW / 2 - gate - 1.4, 0.5)):
            if sx_ > 0.3:
                adobe("duval", (sx_, sy_, dh), (wx, wy, dh / 2), "adobe_d", bev=0.0, batter=0.08, jit=0.04, rings=())
        if rnd.random() < 0.6:
            for k in range(rnd.randint(1, 2)):
                tree(cx_ + rnd.uniform(-PW / 2 + 2, PW / 2 - 2), cy_ + PD / 2 - rnd.uniform(1.5, 3.5), rnd.uniform(0.9, 1.15), "elm")


def house_dense(i, x, y):
    """Усадьба на участке 7.6 × 7.6 м почти впритык к соседним: дом у улицы, пристройка в глубине,
    дворик за глухой глинобитной стеной. По раскопкам Саурана и Отрара XIV–XVI вв. кварталы — сплошная застройка
    с внутренними двориками (для 1219 г. — РЕКОНСТРУКЦИЯ). Высота, сторона дома, надстройка-балахана и сдвиг
    участка случайны: ряды одинаковых коробок «по линейке» выглядели неживыми."""
    P = 7.6
    x += rnd.uniform(-0.35, 0.35); y += rnd.uniform(-0.35, 0.35)
    if rnd.random() < 0.06:
        # пустырь: остатки оплывшей стенки и бугор глины — участок, где дом обвалился или не достроен
        for (cx_, cy_), (sx_, sy_) in (((x, y + P / 2 - 0.2), (P * rnd.uniform(0.5, 0.9), 0.4)), ((x + P / 2 - 0.2, y), (0.4, P * rnd.uniform(0.4, 0.8)))):
            hh = rnd.uniform(0.6, 1.4)
            adobe("ruin_wall", (sx_, sy_, hh), (cx_, cy_, hh / 2), "adobe_d", bev=0.08, batter=0.12, jit=0.06, rings=())
            ob_box(cx_, cy_, sx_, sy_, 0, 0, hh)
        sphere("ruin_mound", 2.0, (x - 0.5, y - 0.3, -1.3), "adobe_d", (1.3, 1.0, 0.75))
        return
    sgn = rnd.choice((-1, 1))                          # дом слева или справа на участке
    w, d = rnd.uniform(4.4, 6.0), rnd.uniform(3.6, 4.6)
    h = rnd.uniform(2.4, 3.8)
    mat = rnd.choice(["adobe_a", "adobe_b", "plaster_w", "adobe_a"])
    hx, hy = x + sgn * (-P / 2 + w / 2 + 0.1), y - P / 2 + d / 2 + 0.1
    adobe(f"h{i}", (w, d, h), (hx, hy, h / 2), mat)
    ob_box(hx, hy, w, d, 0, 0, h)
    upper = h < 3.3 and rnd.random() < 0.25
    if upper:   # балахана — лёгкая комната на крыше, в задней части дома
        w3, d3, h3 = w * rnd.uniform(0.4, 0.55), d * 0.55, rnd.uniform(1.9, 2.2)
        ux, uy = hx - sgn * (w - w3) / 2 * 0.8, hy + (d - d3) / 2 - 0.05
        adobe("h_upper", (w3, d3, h3), (ux, uy, h + h3 / 2), rnd.choice(["adobe_a", "plaster_w"]), rings=(0.3,))
        box("h_upper_win", (0.5, 0.06, 0.45), (ux, uy - d3 / 2 - 0.01, h + h3 * 0.55), "glow_win" if jr.random() < 0.5 else "dark")
        adobe("h_upper_parapet", (w3, 0.18, 0.25), (ux, uy - d3 / 2 + 0.09, h + h3 + 0.12), "adobe_d", bev=0.0, batter=0.0, jit=0.03, rings=())
    elif rnd.random() < 0.4: roof_clutter(hx, hy, w, d, h)
    doorx = hx + rnd.uniform(-w / 4, w / 4)
    box("h_door", (0.75, 0.06, 1.4), (doorx, hy - d / 2 - 0.01, 0.7), "wood_d")
    if jr.random() < 0.5:
        box("h_win", (0.45, 0.06, 0.4), (hx + sgn * w * 0.3, hy - d / 2 - 0.01, h * 0.62), "glow_win" if jr.random() < 0.55 else "dark")
    adobe("h_parapet", (w, 0.2, 0.3), (hx, hy - d / 2 + 0.1, h + 0.15), "adobe_d", bev=0.0, batter=0.0, jit=0.03, rings=())
    # пристройка (кладовая, хлев) в глубине участка, со стороны двора
    w2, d2, h2 = rnd.uniform(2.2, 3.2), rnd.uniform(2.2, 2.8), rnd.uniform(2.0, 2.9)
    ax, ay = x + sgn * (P / 2 - w2 / 2 - 0.1), y + P / 2 - d2 / 2 - 0.1
    adobe("h_annex", (w2, d2, h2), (ax, ay, h2 / 2), rnd.choice(["adobe_a", "adobe_b"]))
    ob_box(ax, ay, w2, d2, 0, 0, h2)
    # глухие стены двора по краям участка: соседние участки смыкаются в сплошной квартал
    yh = rnd.uniform(1.8, 2.4)
    wl = [((x, y + P / 2 - 0.2), (P, 0.4)),                                            # задняя
          ((x + sgn * (P / 2 - 0.2), y), (0.4, P))]                                    # боковая (со стороны двора)
    top = hy + d / 2
    if y + P / 2 - top > 0.5:
        L = y + P / 2 - top; wl.append(((x - sgn * (P / 2 - 0.2), top + L / 2), (0.4, L)))   # от дома до задней стены
    # дом стоит со стороны −sgn, двор — со стороны +sgn
    edge = hx + sgn * w / 2
    L = (x + sgn * P / 2 - edge) * sgn
    if L > 0.5:
        wl.append(((edge + sgn * L / 2, y - P / 2 + 0.2), (L, 0.4)))                    # уличная стена двора
    for (cx_, cy_), (sx_, sy_) in wl:
        adobe("yard_wall", (sx_, sy_, yh), (cx_, cy_, yh / 2), "adobe_d", bev=0.0, batter=0.04, jit=0.03, rings=())
        ob_box(cx_, cy_, sx_, sy_, 0, 0, yh)
    house_life(hx, hy, w, d, h, doorx, True)
    if rnd.random() < (0.22 if TREES_ON else 0): tree(x + sgn * 0.6, y + 0.9, rnd.uniform(0.8, 1.05))
    if rnd.random() < 0.3:
        cyl("tandyr", 0.4, 0.5, (x - sgn * 0.6, y + 1.6, 0.25), "pot", 12, True)


def build_town():
    # улица и площадь — утоптанная земля: мощёных улиц на раскопах Отрара и Саурана нет
    box("road_in", (3.4, 66, 0.1), (0, 19, 0.06), "packed")
    box("plaza", (11, 7, 0.1), (0, -8.5, 0.1), "packed")
    # ---------- рынок, бочки, колодец ----------
    def stall(x, y, mat):
        for dx in (-1.0, 1.0):
            for dy in (-0.7, 0.7):
                cyl("stall_post", 0.05, 2.3, (x + dx, y + dy, 1.15), "wood_d", 8)
        plane("stall_awning", (2.5, 1.9), (x, y, 2.38), mat, rot=(math.radians(8), 0, 0))
        box("stall_table", (1.8, 0.8, 0.8), (x, y, 0.4), "wood")
        ob_box(x, y, 2.1, 1.5, 0, 0, 2.3)
        for k in range(4):
            gx, gy, kind = x - 0.7 + k * 0.45, y + rnd.uniform(-0.15, 0.15), rnd.choice(["jug", "cloth", "melon", "jug"])
            if kind == "jug": jug(gx, gy, 0.8, rnd.uniform(0.5, 0.7))
            elif kind == "cloth": cyl("goods_cloth", 0.08, 0.38, (gx, gy, 0.88), rnd.choice(["cloth_r", "cloth_g", "carpet_a"]), 10, rot=(math.pi / 2, 0, rnd.uniform(-0.3, 0.3)))
            else: sphere("goods_melon", 0.12, (gx, gy, 0.92), "melon", (1.7, 1, 1))

    stall(-4.6, -7.0, "canvas_raw"); stall(4.6, -7.0, "cloth_madder"); stall(-4.6, -10.0, "cloth_indigo"); stall(4.6, -10.2, "canvas_raw")   # навесы — холстина и крашеные ткани без полос
    # огни площади и улицы: факелы на столбах, жаровни у ворот изнутри (вид и число — допущение)
    for (tx, ty) in ((-6.6, -3.4), (6.6, -3.4), (-6.6, -12.6), (6.6, -12.6), (-2.6, 6.0), (2.6, 14.0), (-2.6, 22.0), (2.6, 30.0), (-2.6, 38.0)):
        pole_torch(tx, ty)
        ob_c(tx, ty, 0.12, 0, 2.6)
    for bx_ in (-3.6, 3.6):
        brazier(bx_, -12.4)

    def barrel(x, y):
        cyl("barrel", 0.34, 0.9, (x, y, 0.45), "wood", 14, True)
        ob_c(x, y, 0.34, 0, 0.9)
        torus("barrel_band", 0.35, 0.025, (x, y, 0.22), "iron"); torus("barrel_band", 0.35, 0.025, (x, y, 0.68), "iron")

    for (x, y) in ((-3.0, -6.0), (-2.7, -6.45), (3.1, -11.2), (6.4, -5.0), (-6.4, -11.6)):
        barrel(x, y)
    for (x, y) in ((6.2, -11.0), (-6.5, -5.0), (3.4, -5.4)):
        box("crate", (0.7, 0.7, 0.7), (x, y, 0.35), "wood", rot=(0, 0, rnd.uniform(0, 1)))
        ob_c(x, y, 0.45, 0, 1.2)
        box("crate", (0.55, 0.55, 0.55), (x + 0.1, y + 0.05, 0.97), "wood", rot=(0, 0, rnd.uniform(0, 1)))
    # колодец: кольцевой сруб из жжёного кирпича (кирпичные колодцы-кудуки известны по раскопкам Отрара; облик — реконструкция)
    # со сквозным отверстием, тёмный ствол с водой внизу, ворот с рукоятью, верёвка и ведро над отверстием
    WX, WY = 0.0, -1.0
    ring("well", 0.88, 0.6, 0.82, (WX, WY, 0.41), "brick", 28)
    ring("well_cap", 0.94, 0.56, 0.08, (WX, WY, 0.86), "adobe_d", 28)                 # обмазанный верх обода
    ring("well_shaft", 0.6, 0.58, 0.8, (WX, WY, 0.42), "dark", 24)                    # тёмная стенка ствола — глубина
    cyl("well_water", 0.58, 0.02, (WX, WY, 0.06), "water", 24)                        # вода глубоко внизу
    ob_c(WX, WY, 0.95, 0, 3.0)
    for sx in (-1, 1):                                                                # стойки ворота — снаружи сруба
        box("well_post", (0.13, 0.13, 1.85), (WX + sx * 1.02, WY, 0.92), "wood_d")
    cyl("well_roller", 0.08, 2.2, (WX, WY, 1.62), "wood", 12, rot=(0, math.radians(90), 0))
    cyl("well_rope_coil", 0.11, 0.42, (WX - 0.15, WY, 1.62), "rope", 12, rot=(0, math.radians(90), 0))   # намотанная верёвка
    box("well_crank", (0.06, 0.06, 0.38), (WX + 1.16, WY, 1.47), "wood_d")            # рукоять ворота
    cyl("well_crank_h", 0.03, 0.22, (WX + 1.25, WY, 1.3), "wood", 8, rot=(0, math.radians(90), 0))
    # верёвка сходит с ворота отвесно в отверстие; ведро поднято и висит над водой чуть выше обода
    cyl("well_rope", 0.014, 0.42, (WX - 0.15, WY, 1.33), "rope", 6)
    cone("well_bucket", 0.15, 0.18, 0.26, (WX - 0.15, WY, 1.0), "wood_d", 14)
    ring("well_bucket_hoop", 0.185, 0.165, 0.03, (WX - 0.15, WY, 1.1), "iron", 14)
    box("well_bucket_bail", (0.36, 0.02, 0.02), (WX - 0.15, WY, 1.13), "iron")      # дужка ведра
    # арыки вдоль главной улицы (вода в городе — по археологии Отрара были водоводы; вид — допущение)
    for sx in (-2.0, 2.0):
        box("aryk_bank", (0.7, 46, 0.06), (sx, 26, 0.04), "adobe_d")
        box("aryk_water", (0.42, 46, 0.03), (sx, 26, 0.075), "water")
    # деревья у площади
    for (tx, ty) in ((-8.6, -3.2), (8.4, -3.6), (-9.2, -13.0), (9.0, -12.6)):
        tree(tx, ty, 1.0, "elm")
    # баня к западу от площади (РЕКОНСТРУКЦИЯ). В Отраре раскопаны бани XII и XIV вв., в рабаде — две бани XI–XII вв.;
    # их планы в открытых источниках не найдены, поэтому облик — по типу среднеазиатских бань: центральный зал под куполом,
    # малые купола над угловыми комнатами, световые отверстия в сводах, топка с дымоходом снаружи
    bx, by = -14.0, -9.0
    adobe("bath", (5.2, 5.2, 2.7), (bx, by, 1.35), "adobe_b", rings=(0.45, 2.3))
    cyl("bath_drum", 1.75, 0.55, (bx, by, 2.97), "adobe_b", 24, True)
    sphere("bath_dome", 1.75, (bx, by, 3.2), "plaster", (1, 1, 0.72))
    for k in range(6):                                           # световые отверстия в главном куполе
        a_ = k / 6 * math.tau
        sphere("bath_light", 0.14, (bx + math.cos(a_) * 1.0, by + math.sin(a_) * 1.0, 4.3), "adobe_d", (1, 1, 0.6))   # глиняные колпачки над световыми отверстиями
    for sx in (-1, 1):
        for sy in (-1, 1):                                       # малые купола над угловыми помещениями
            sphere("bath_cupola", 0.72, (bx + sx * 1.75, by + sy * 1.75, 2.7), "plaster", (1, 1, 0.62))
            sphere("bath_light", 0.1, (bx + sx * 1.75, by + sy * 1.75, 3.13), "adobe_d", (1, 1, 0.6))
    box("bath_door", (0.06, 1.0, 1.8), (bx + 2.62, by, 0.9), "dark")
    box("bath_door_frame", (0.14, 1.3, 0.2), (bx + 2.64, by, 1.9), "wood_d")
    # топка с западной стороны: невысокая пристройка, устье, дымоход, дрова
    adobe("bath_furnace", (1.2, 2.0, 1.4), (bx - 3.2, by, 0.7), "adobe_d", rings=())
    arch_win("bath_furnace_mouth", bx - 3.82, by, 0.05, 0.6, 0.75, 0.1, math.pi / 2, "soot")
    cyl("bath_chimney", 0.28, 2.6, (bx - 3.0, by + 0.5, 1.3 + 1.0), "adobe_d", 12, True)
    for q in range(6):
        cyl("bath_wood", 0.06, 1.1, (bx - 4.4, by - 0.7 + q * 0.26, 0.07 + (q % 2) * 0.1), "wood_d", 6, rot=(math.pi / 2, 0, 0.1 * q))
    LIGHTS.append([bx - 3.9, by, 0.45, "b"])
    ob_box(bx, by, 5.2, 5.2, 0, 0, 6)
    ob_box(bx - 3.4, by, 2.6, 2.2, 0, 0, 2)


_ko = len(OBST); _lo = len(LIGHTS); _to = len(TREES)
lifted(build_town, PH)
for T_ in TREES[_to:]: T_[2] += PH
for L_ in LIGHTS[_lo:]: L_[2] += PH
for ob in OBST[_ko:]:
    ob["y0"] += PH; ob["y1"] += PH; ob.pop("lift", None)
# ворота: башни-препятствия (проезд между ними свободен)
for sgn in (-1, 1):
    OBST.append({"t": "c", "p": [sgn * 6.4, 14.9], "r": 4.0, "y0": PH - DD, "y1": PH + 13.0})
    # торцы блока ворот по сторонам проезда
    OBST.append({"t": "b", "p": [sgn * 3.0, 14.0], "h": [0.75, 2.4], "a": 0, "y0": PH, "y1": PH + 11.0})

def build_houses():
    global rnd
    rnd0 = rnd
    n = 0
    x = -339.0
    while x <= 341.0:
        y = -8.0
        while y <= 430.0:
            # у каждой клетки свой генератор: правка одних кварталов не сдвигает остальные
            ix, iy = int(round((x + 339) / 4)), int(round((y + 8) / 4))
            rnd = random.Random(ix * 100003 + iy * 7919 + 11)
            d = sdist(OUT, x, y)
            if d < -6:
                dc = sdist(CIT, x, y)
                near = abs(x) < 40 and y < 40
                # главная улица, площадь и бой у ворот цитадели: прежняя редкая застройка — там ходят толпы
                keep_old = abs(x) < 45 and y < 75
                step_ok = near or (int((x + 339) / 4) % 2 == 0 and int((y + 12) / 4) % 2 == 0)
                skip = abs(x) < 3.4 or (abs(x) < 7.4 and -12 <= y <= -5) or (abs(x) < 12 and y < -6) or -14 < dc < 12.5   # откос цитадели — 9 м наружу + полдома: раньше дома застревали в склоне и стене
                if abs(x - 0) < 16 and abs(y - 95) < 13:
                    skip = True
                if abs(x - MOSQUE[0]) < 20 and abs(y - MOSQUE[1]) < 16:   # двор и зал мечети
                    skip = True
                if abs(x + 15.0) < 6 and abs(y + 9.0) < 5:   # баня с топкой у площади
                    skip = True
                if not near and int((y + 12) / 4) % 7 == 6:
                    skip = True
                if not keep_old and int((x + 339) / 4) % 8 == 0:   # проулки с юга на север
                    skip = True
                if not skip and step_ok and (near or rnd.random() < (0.6 if keep_old else 0.9)):
                    px, py = x + rnd.uniform(-0.45, 0.45), y + rnd.uniform(-0.45, 0.45)
                    if not near and not keep_old: px, py = x, y   # участки ровными рядами — стены соседей смыкаются
                    k0 = len(CREATED); ko = len(OBST); lo = len(LIGHTS); to = len(TREES)
                    (house_detail if near else house_simple if keep_old else house_dense)(n, px, py)
                    gz = PH + CH if dc < -2 else PH
                    for L_ in LIGHTS[lo:]: L_[2] += gz
                    for T_ in TREES[to:]: T_[2] += gz
                    for ob in OBST[ko:]:
                        ob["y0"] += gz; ob["y1"] += gz; ob.pop("lift", None)
                    for o in CREATED[k0:]:
                        o.location.z += gz
                    n += 1
            y += 4.0
        x += 4.0
    rnd = rnd0
    print("HOUSES", n)
    # рабад (посад) за пределами рва: условно, к востоку, западу и северу
    m = 0
    for k in range(5000):
        if m >= 650: break
        a = rnd.uniform(0, math.tau); r = rnd.uniform(60, 420)
        cx, cy = 0 + math.cos(a) * (310 + r), 200 + math.sin(a) * (310 + r)
        if cy < 20 and abs(cx) < 320:
            continue
        if sdist(OUT, cx, cy) < 70:
            continue
        if math.hypot(cx - POTTERS[0], cy - POTTERS[1]) < 36:   # место квартала гончаров
            continue
        k0 = len(CREATED); ko = len(OBST); lo = len(LIGHTS); to = len(TREES)
        house_simple(10000 + m, cx, cy); m += 1
        gz = relief(cx, -cy)
        for L_ in LIGHTS[lo:]: L_[2] += gz
        for T_ in TREES[to:]: T_[2] += gz
        for o in CREATED[k0:]:
            o.location.z += gz
        for ob in OBST[ko:]:
            ob["y0"] += gz; ob["y1"] += gz; ob.pop("lift", None)
    print("RABAD", m)

PAL_X, PAL_Y = 0.0, 95.0      # дворец на цитадели (место и облик — допущение)
def build_palace():
    W, D, HH = 18.0, 13.0, 6.0
    adobe("palace", (W, D, HH), (PAL_X, PAL_Y, HH / 2), "plaster_w", bev=0.18, batter=0.08, rings=(0.5, HH - 0.6))
    OBST.append({"t": "b", "p": [PAL_X, -PAL_Y], "h": [W / 2 + 0.3, D / 2 + 0.3], "a": 0, "y0": PH + CH, "y1": PH + CH + HH - 0.5})
    for (sx, sy, lx, ly) in ((W, 0.5, 0, D / 2 - 0.25), (W, 0.5, 0, -D / 2 + 0.25), (0.5, D, W / 2 - 0.25, 0), (0.5, D, -W / 2 + 0.25, 0)):
        box("palace_parapet", (sx, sy, 1.0), (PAL_X + lx, PAL_Y + ly, HH + 0.5), "adobe_a")
    # портал-пештак из жжёного кирпича: два пилона, перемычка, стрельчатая ниша с дверью (облик — РЕКОНСТРУКЦИЯ)
    fy = PAL_Y - D / 2 - 0.55
    for sx in (-1, 1):
        box("palace_pylon", (1.3, 1.1, 7.4), (PAL_X + sx * 2.35, fy, 3.7), "brick")
    box("palace_portal_back", (3.4, 0.3, 6.9), (PAL_X, fy + 0.45, 3.45), "plaster")     # задняя стенка ниши — обмазка: на кирпиче той же фактуры арка не читалась
    spandrel = box("palace_portal_top", (3.4, 1.1, 2.2), (PAL_X, fy, 6.3), "brick")   # перемычка между пилонами
    cutter = _make("cutP", lambda bm: _bm.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=28, radius1=1.7, radius2=1.7, depth=1.6), (PAL_X, fy, 5.2), (math.pi / 2, 0, 0))
    cut(spandrel, cutter)                                                             # полукруглый верх проёма
    box("palace_door", (2.0, 0.2, 3.2), (PAL_X, fy + 0.25, 1.6), "dark")
    box("palace_portal_frame", (6.3, 0.25, 0.3), (PAL_X, fy - 0.6, 7.25), "adobe_d")
    for k in range(5):      # фигурная кладка ромбами над нишей
        box("palace_band", (0.45, 0.12, 0.45), (PAL_X - 1.6 + k * 0.8, fy - 0.58, 6.55), "brick", rot=(0, math.pi / 4, 0))
    # угловые башенки-гульдасты
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl("palace_corner", 0.75, HH + 1.6, (PAL_X + sx * (W / 2), PAL_Y + sy * (D / 2), (HH + 1.6) / 2), "plaster_w", 18, True)
            sphere("palace_corner_top", 0.78, (PAL_X + sx * (W / 2), PAL_Y + sy * (D / 2), HH + 1.6), "plaster", (1, 1, 0.6))
            OBST.append({"t": "c", "p": [PAL_X + sx * (W / 2), -(PAL_Y + sy * (D / 2))], "r": 1.0, "y0": PH + CH, "y1": PH + CH + HH + 2.4})
    box("palace_stair", (2.0, 7.0, 0.4), (PAL_X + W / 2 + 1.2, PAL_Y, 3.0), "adobe_d", rot=(math.radians(40), 0, 0))
    for k in range(5):
        if k == 2: continue   # середина — портал
        arch_win("palace_win", PAL_X - 7 + k * 3.5, PAL_Y - D / 2 - 0.02, 3.2, 1.0, 1.6, 0.12, 0.0, "glow_win")
    # груда кирпичей на крыше
    for k in range(10):
        box("brick_pile", (0.38, 0.2, 0.2), (PAL_X + 4 + rnd.uniform(-0.6, 0.6), PAL_Y - 2 + rnd.uniform(-0.5, 0.5), HH + 0.1 + (k // 4) * 0.2), "adobe_b", rot=(0, 0, rnd.uniform(0, 3)))
lifted(build_palace, PH + CH)

TREES_ON = True
build_houses()


def build_mosque():
    """Соборная мечеть (РЕКОНСТРУКЦИЯ). Опора: руины соборной мечети Отрара — ряды кирпичных баз колонн
    (зал с плоской кровлей на колоннах); мечеть с михрабом золотоордынского времени, раскопки 2026 г.
    Двор с востока, молитвенный зал с запада, михраб — выступ в западной стене (кибла из Отрара — на запад-юго-запад),
    вход-портал с улицы. Размеры, высоты и вид портала — допущение."""
    mx, my, Z = MOSQUE[0], MOSQUE[1], PH
    W, D = 34.0, 24.0                      # по x (восток-запад) и по y
    x0, x1, y0, y1 = mx - W / 2, mx + W / 2, my - D / 2, my + D / 2
    wh, wt = 4.6, 0.9
    # ограда двора и стены зала
    for (cx_, cy_, sx_, sy_) in ((mx, y0 + wt / 2, W, wt), (mx, y1 - wt / 2, W, wt), (x0 + wt / 2, my, wt, D)):
        adobe("mosque_wall", (sx_, sy_, wh), (cx_, cy_, Z + wh / 2), "plaster_w", bev=0.1, batter=0.06, rings=(0.45, wh - 0.5))
        ob_box(cx_, cy_, sx_, sy_, 0, Z, Z + wh)
    # восточная стена с порталом посередине
    gw = 3.0
    for sgn in (-1, 1):
        L = (D - gw) / 2 - 2.2
        cy_ = my + sgn * (gw / 2 + 2.2 + L / 2)
        adobe("mosque_wall", (wt, L, wh), (x1 - wt / 2, cy_, Z + wh / 2), "plaster_w", bev=0.1, batter=0.06, rings=(0.45, wh - 0.5))
        ob_box(x1 - wt / 2, cy_, wt, L, 0, Z, Z + wh)
    # портал-пештак из жжёного кирпича: высокий прямоугольник со стрельчатой нишей
    ph, pw = 8.2, 7.4
    for sgn in (-1, 1):
        box("mosque_pylon", (1.6, 2.2, ph), (x1 - 0.3, my + sgn * (gw / 2 + 1.1), Z + ph / 2), "brick")
        ob_box(x1 - 0.3, my + sgn * (gw / 2 + 1.1), 1.6, 2.2, 0, Z, Z + ph)
    box("mosque_portal_top", (1.6, pw, ph - 5.4), (x1 - 0.3, my, Z + 5.4 + (ph - 5.4) / 2), "brick")
    box("mosque_portal_frame", (0.2, pw + 0.3, 0.35), (x1 + 0.55, my, Z + ph - 0.2), "adobe_d")
    for k in range(7):      # резной поясок из фигурного кирпича над проёмом (облик условный)
        box("mosque_band", (0.12, 0.5, 0.5), (x1 + 0.52, my - 2.4 + k * 0.8, Z + 6.6), "brick", rot=(math.pi / 4, 0, 0))
    # молитвенный зал: западная треть, плоская кровля на рядах колонн, к двору открыт колоннадой
    hx0, hx1, hh = x0 + wt, x0 + 13.0, 5.2
    box("mosque_roof", (hx1 - hx0 + 0.6, D - 2 * wt, 0.45), ((hx0 + hx1) / 2 + 0.3, my, Z + hh + 0.22), "adobe_d")
    adobe("mosque_roof_parapet", (0.35, D - 2 * wt, 0.5), (hx1 + 0.45, my, Z + hh + 0.68), "adobe_d", bev=0.0, batter=0.0, jit=0.02, rings=())
    box("mosque_floor", (hx1 - hx0, D - 2 * wt, 0.12), ((hx0 + hx1) / 2, my, Z + 0.06), "brick")
    nx_, ny_ = 4, 7
    for i in range(nx_):
        for j in range(ny_):
            cx_ = hx0 + 1.6 + i * (hx1 - hx0 - 2.4) / (nx_ - 1)
            cy_ = y0 + wt + 1.6 + j * (D - 2 * wt - 3.2) / (ny_ - 1)
            box("mosque_col_base", (0.95, 0.95, 0.35), (cx_, cy_, Z + 0.175), "brick")         # кирпичная база — как в раскопе
            cyl("mosque_col", 0.26, hh - 0.6, (cx_, cy_, Z + 0.35 + (hh - 0.6) / 2), "wood", 10, True)   # колонна (дерево — допущение)
            box("mosque_col_cap", (0.7, 0.7, 0.25), (cx_, cy_, Z + hh - 0.12), "wood_d")
            ob_c(cx_, cy_, 0.5, Z, Z + hh)
    # михраб: полукруглый выступ снаружи западной стены и ниша внутри
    cyl("mosque_mihrab", 1.4, wh - 0.4, (x0 - 0.2, my, Z + (wh - 0.4) / 2), "plaster_w", 20, True)
    arch_win("mosque_mihrab_niche", x0 + wt + 0.02, my, Z + 0.4, 1.4, 3.0, 0.1, math.pi / 2, "dark")
    ob_c(x0 - 0.2, my, 1.4, Z, Z + wh)
    # двор: утоптанная земля, хауз для омовения в центре
    box("mosque_court", (x1 - hx1 - wt, D - 2 * wt, 0.08), ((hx1 + x1 - wt) / 2, my, Z + 0.04), "packed")
    cx_, cy_ = (hx1 + x1) / 2 + 1.0, my
    box("mosque_hauz_rim", (3.6, 3.6, 0.45), (cx_, cy_, Z + 0.22), "brick")
    box("mosque_hauz_water", (3.0, 3.0, 0.1), (cx_, cy_, Z + 0.4), "water")
    ob_box(cx_, cy_, 3.6, 3.6, 0, Z, Z + 0.6)
    for (tx, ty) in ((cx_ + 4.5, my - 6.5), (cx_ + 4.5, my + 6.5)):
        tree(tx, ty, 1.0, "elm"); TREES[-1][2] += Z
    for dy in (-1.2, 1.2):
        torch(x1 + 0.4, my + dy * 2.6, Z + 3.0, 1, 0)


def build_potters():
    """Квартал гончаров в рабаде. Опора: раскопки Отрара — мастерские с двухкамерными печами-горнами
    и площадками для сушки посуды (дом и печи под навесом; мастерская XV–XVI вв., восстановлена в 2022 г.),
    «квартал керамистов» раскопок 1970-х. Для 1219 г. — РЕКОНСТРУКЦИЯ; число печей и раскладка — допущение."""
    px, py = POTTERS
    Z = relief(px, -py)
    # мастерская с жильём и навес-айван перед ней
    adobe("potter_house", (7.0, 5.0, 3.2), (px - 6, py + 8, Z + 1.6), "adobe_b", rings=(0.45, 2.8))
    ob_box(px - 6, py + 8, 7.0, 5.0, 0, Z, Z + 3.2)
    box("potter_door", (0.8, 0.06, 1.5), (px - 6, py + 5.48, Z + 0.75), "wood_d")
    for (sx, sy) in ((-9.2, 3.0), (-2.8, 3.0), (-9.2, -1.6), (-2.8, -1.6)):
        cyl("potter_post", 0.1, 2.7, (px + sx, py + sy, Z + 1.35), "wood_d", 8)
        ob_c(px + sx, py + sy, 0.12, Z, Z + 2.7)
    box("potter_canopy", (7.0, 5.2, 0.15), (px - 6, py + 0.7, Z + 2.75), "straw")
    # гончарный круг и сырые сосуды под навесом
    cyl("potter_wheel", 0.45, 0.08, (px - 7.5, py + 1.2, Z + 0.55), "wood", 16)
    cyl("potter_wheel_foot", 0.5, 0.06, (px - 7.5, py + 1.2, Z + 0.1), "wood_d", 16)
    cyl("potter_wheel_axle", 0.05, 0.5, (px - 7.5, py + 1.2, Z + 0.32), "wood_d", 6)
    jug(px - 7.5, py + 1.2, Z + 0.59, 0.45)
    # двухкамерные горны: топка внизу (частично в земле), над ней обжиговая камера под куполом
    for k, (kx, ky) in enumerate(((3.0, 2.0), (7.5, 2.4), (5.0, 7.5))):
        cx_, cy_ = px + kx, py + ky
        cyl("kiln_base", 1.6, 1.0, (cx_, cy_, Z + 0.5), "adobe_d", 24, True)               # топочная камера
        cyl("kiln_body", 1.45, 1.1, (cx_, cy_, Z + 1.55), "adobe_d", 24, True)             # обжиговая камера
        sphere("kiln_dome", 1.45, (cx_, cy_, Z + 2.1), "adobe_d", (1, 1, 0.62))
        cyl("kiln_vent", 0.22, 0.1, (cx_, cy_, Z + 3.0), "soot", 10)                       # отверстие в своде — дым
        arch_win("kiln_mouth", cx_ - 1.58, cy_, Z + 0.05, 0.7, 0.85, 0.12, math.pi / 2, "soot")   # устье топки
        box("kiln_soot", (0.05, 1.1, 1.0), (cx_ - 1.62, cy_, Z + 0.75), "soot")
        LIGHTS.append([cx_ - 1.7, cy_, Z + 0.5, "b"])                                           # жар в топке ночью
        ob_c(cx_, cy_, 1.7, Z, Z + 3.0)
        for q in range(5):   # дрова и хворост у устья
            cyl("kiln_wood", 0.06, 1.2, (cx_ - 2.6, cy_ - 0.6 + q * 0.28, Z + 0.07), "wood_d", 6, rot=(math.pi / 2, 0, 0.1 * q))
    # площадка сушки: ряды сырых сосудов (светлая глина) и стопки обожжённых
    for r in range(3):
        for c in range(9):
            sx, sy = px - 10 + c * 0.75, py - 5 - r * 0.8
            (jug_raw if (r + c) % 3 else khum_small)(sx, sy, Z, 0.55 + 0.1 * ((r * 7 + c) % 3))
    for c in range(6):
        jug(px + 2 + c * 0.6, py - 4.0, Z, 0.75)
    # отвал брака — бугор из черепков
    sphere("sherd_heap", 2.2, (px + 11, py - 6, Z - 0.9), "adobe_d", (1.2, 1, 0.55))
    for q in range(30):
        box("sherd", (0.18, 0.12, 0.03), (px + 11 + jr.uniform(-1.8, 1.8), py - 6 + jr.uniform(-1.5, 1.5), Z + 0.35 + jr.uniform(0, 0.25)), "terracotta", rot=(jr.uniform(0, 1), jr.uniform(0, 1), jr.uniform(0, 3)))
    # куча глины для замеса и корыто
    sphere("clay_pile", 1.0, (px - 12, py + 2, Z - 0.2), "adobe_a", (1.3, 1, 0.55))
    box("clay_trough", (1.6, 0.8, 0.4), (px - 12, py - 0.6, Z + 0.2), "wood")
    # ограда двора мастерской
    for (cx_, cy_, sx_, sy_) in ((px, py + 11.5, 30, 0.45), (px - 15, py + 2, 0.45, 19), (px + 15, py + 2, 0.45, 19)):
        adobe("potter_yard", (sx_, sy_, 1.8), (cx_, cy_, Z + 0.9), "adobe_d", bev=0.0, batter=0.04, jit=0.03, rings=())
        ob_box(cx_, cy_, sx_, sy_, 0, Z, Z + 1.8)
    print("POTTERS ground", round(Z, 2), "kilns three:", [(round(px + kx, 1), round(Z + 3.1, 1), round(-(py + ky), 1)) for kx, ky in ((3.0, 2.0), (7.5, 2.4), (5.0, 7.5))])


def khum_small(x, y, z, s=1.0):
    lathe("rawpot", [(r * s * 0.8, h * s * 0.8) for r, h in KHUM], (x, y, z), "rawclay", 12)


def jug_raw(x, y, z, s=1.0):
    lathe("rawjug", [(r * s, h * s) for r, h in JUG], (x, y, z), "rawclay", 12)


build_mosque()
build_potters()

# повозка у подножия склона
for (cx, cy) in ((-8.5, -48.0),):
    gz = ground(cx, cy)
    box("cart_bed", (2.2, 1.2, 0.2), (cx, cy, gz + 0.9), "wood")
    for sy in (-0.6, 0.6):
        cyl("cart_wheel", 0.6, 0.1, (cx, cy + sy, gz + 0.6), "wood_d", 18, rot=(math.pi / 2, 0, 0))
    box("cart_load", (1.6, 0.9, 0.5), (cx, cy, gz + 1.25), "straw")

for ob in OBST: ob.pop("lift", None)   # мечеть и гончары строятся сразу на своей высоте
meta = {
    "note": "Сгенерировано tools/blender/build_otrar_city.py. Координаты three.js: x, z (z = -y Blender).",
    "mound": [[round(x, 2), round(-y, 2)] for x, y in OUT[::2]],
    "citadel": [[round(x, 2), round(-y, 2)] for x, y in CIT[::2]],
    "obstacles": OBST,
    "lights": [[round(x, 2), round(z, 2), round(-y, 2), k] for x, y, z, k in LIGHTS],
    # деревья дворов в координатах three: x, высота земли, z, высота дерева (м), порода
    "trees": [[round(x, 2), round(z, 2), round(-y, 2), round(h, 2), k] for x, y, z, h, k in TREES],
}
with open(os.path.join(os.path.dirname(out_path), "otrar_meta.json"), "w") as f:
    json.dump(meta, f, ensure_ascii=False, separators=(",", ":"))
print("OBSTACLES", len(OBST))
import common
common.AO_BAKE = "noao" not in sys.argv
finalize(out_path, join_all=True, draco=True)
