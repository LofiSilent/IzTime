"""Реконструкция Отрара для сцены (художественное допущение) -> public/models/otrar_city.glb.

Опора (docs/sources.md, docs/refs.md):
  * аэрофото Отырар-тобе (Wikimedia Commons, CC BY 4.0): холм округлый, с крутыми краями;
    восстановленные ворота стоят на краю холма, город - на плато за стеной;
  * размеры из вторичных источников: холм ~20 га, ров 10-15 м, цитадель внутри холма;
  * ворота - по фото современной музейной реконструкции (не свидетельство облика 1219 г.).
ДОПУЩЕНИЯ: высота плато в 1219 г. (сегодняшние 18 м включают более поздние слои; взято 4 м),
высота стен, форма башен, контур холма, место цитадели, планировка улиц, вид домов.

Запуск: Blender --background --python tools/blender/build_otrar_city.py -- public/models/otrar_city.glb
Координаты Blender: x вправо, y на север (three z = -y). Ворота в южной стене на y = -14.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

out_path = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "otrar_city.glb"

PH = 4.0            # высота плато (ДОПУЩЕНИЕ)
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

def ground(x, y):
    d = sdist(OUT, x, y)
    if d > 0: return prof(d)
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
bpy.ops.mesh.primitive_circle_add(vertices=96, radius=1800, fill_type="NGON", location=(0, 0, -0.03))
reg(bpy.context.active_object, "ground", "plain")
fan("plateau", OUT, -2.0, PH, "packed")
band("berm_in", OUT, -2.0, PH, 2.5, PH, "packed")
band("ditch_in", OUT, 2.5, PH, 3.0, PH - DD, "adobe_d")
band("ditch_floor", OUT, 3.0, PH - DD, 12.0, PH - DD, "packed")
band("ditch_out", OUT, 12.0, PH - DD, 12.5, PH, "adobe_d")
band("berm_out", OUT, 12.5, PH, 14.0, PH, "ground")
band("glacis", OUT, 14.0, PH, 60.0, 0.0, "ground")
# цитадель: возвышение с крутым откосом и стеной
band("cit_slope", CIT, 0.0, PH + CH, 9.0, PH, "adobe_d")
fan("cit_top", CIT, 0.0, PH + CH, "packed")

# ---------- стены и башни по контуру ----------
def merlon(x, y, z, ang=0.0, plain=False):
    box("merlon", (0.9, 0.9, 1.0), (x, y, z + 0.5), "brick", rot=(0, 0, ang))
    if not plain:
        o = cone("merlon_tip", 0.64, 0.0, 0.6, (x, y, z + 1.3), "brick", 4)
        o.rotation_euler = (0, 0, ang + math.radians(45))


def wall_ring(poly, base, height, thick, skip=None, step_tower=42.0, mat="adobe_a", tower_r=3.0, tower_from=None):
    acc = 0.0
    for i in range(len(poly)):
        (x0, y0), (x1, y1) = poly[i], poly[(i + 1) % len(poly)]
        mx, my = (x0 + x1) / 2, (y0 + y1) / 2
        if skip and skip(mx, my):
            continue
        L = math.hypot(x1 - x0, y1 - y0); ang = math.atan2(y1 - y0, x1 - x0)
        box("wall", (L + 0.25, thick, height), (mx, my, base + height / 2), mat, rot=(0, 0, ang))
        box("wall_cornice", (L + 0.25, thick + 0.3, 0.3), (mx, my, base + height - 0.15), "adobe_d", rot=(0, 0, ang))
        acc += L
        if acc >= step_tower:
            acc = 0.0
            tb = tower_from if tower_from is not None else base
            th = base + height + 3.0 - tb
            cyl("tower", tower_r, th, (mx, my, tb + th / 2), mat, 24, True)
            cyl("tower_cap", tower_r + 0.2, 0.4, (mx, my, tb + th + 0.2), "adobe_d", 24, True)
            for k in range(12):
                a = k / 12 * math.tau
                merlon(mx + math.cos(a) * tower_r, my + math.sin(a) * tower_r, tb + th + 0.4, a + math.pi / 2, plain=True)

near_gate = lambda x, y: abs(x) < 10.5 and y < 0
wall_ring(OUT, PH - DD, H + DD, T, skip=near_gate, tower_from=PH - DD)
# зубцы с остроконечным верхом у ворот, далее простые
for i, (x, y) in enumerate(OUT):
    if near_gate(x, y) or i % 1:
        continue
    j = (i + 1) % len(OUT); ang = math.atan2(OUT[j][1] - y, OUT[j][0] - x)
    if abs(x) < 70 and y < 10:
        merlon(x, y, PH + H, ang)
    elif i % 2 == 0:
        box("merlon", (0.9, 0.95, 0.8), (x, y, PH + H + 0.4), "adobe_a", rot=(0, 0, ang))
wall_ring(CIT, PH + CH, 6.0, 2.4, step_tower=36.0, tower_r=2.6)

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

    blk = box("gate_block", (2 * BLK + 0.8, 4.4, GH), (0, -14, GH / 2), "brick")
    cut(blk, pointed_cutter("cutA", GW, 2.4, -14, 6.0))
    # лицевая плита с более широкой аркой (ступенчатый портал)
    plate = box("gate_plate", (2 * BLK + 0.8, 0.5, GH), (0, -16.45, GH / 2), "brick")
    cut(plate, pointed_cutter("cutB", GW + 1.6, 2.2, -16.45, 1.5))
    box("gate_band", (2 * BLK + 0.8, 4.5, 0.4), (0, -14, 7.6), "adobe_d")
    box("gate_band", (2 * BLK + 0.8, 4.5, 0.4), (0, -14, GH - 0.2), "adobe_d")
    # нишевые окна над аркой
    for k in (-1, 0, 1):
        box("gate_win", (0.42, 0.3, 1.0), (k * 1.3, -16.4, 7.0), "dark")
    # зубцы блока и арочные проёмы под ними
    for i in range(-6, 7):
        merlon(i * 1.0 * 0.95, -16.0, GH, 0.0)
        merlon(i * 0.95, -12.0, GH, 0.0)
    for k in (-2, -1, 0, 1, 2):
        box("gate_open", (0.8, 0.3, 1.2), (k * 1.25, -16.4, GH - 1.2), "dark")

    for sgn, nm in ((-1, "l"), (1, "r")):
        tx, ty = sgn * 6.4, -14.9
        cyl(f"gate_base_{nm}", 4.1, DD + 1.3, (tx, ty, (1.3 - DD) / 2), "brick", 32, True)
        cyl(f"gate_tower_{nm}", 3.6, TH + DD, (tx, ty, (TH - DD) / 2), "brick", 36, True)
        cyl(f"gate_tower_cap_{nm}", 3.85, 0.5, (tx, ty, TH + 0.25), "brick", 36, True)
        cyl(f"gate_tower_band_{nm}", 3.7, 0.35, (tx, ty, TH - 2.2), "adobe_d", 36, True)
        for k in range(16):
            a = k / 16 * math.tau
            merlon(tx + math.cos(a) * 3.65, ty + math.sin(a) * 3.65, TH + 0.5, a + math.pi / 2)
        # арочные проёмы в парапете и крестообразные бойницы
        for k in range(8):
            a = math.radians(200 + k * 17) if sgn < 0 else math.radians(-20 + k * 17)
            px, py = tx + math.cos(a) * 3.62, ty + math.sin(a) * 3.62
            if py > -14.0:
                continue
            box("tw_arch", (0.8, 0.5, 1.4), (px, py, TH - 1.1), "dark", rot=(0, 0, a + math.pi / 2))
        for (z, da) in ((9.6, -90), (5.6, -60), (5.6, -120), (2.6, -90)):
            a = math.radians(da)
            px, py = tx + math.cos(a) * 3.6, ty + math.sin(a) * 3.6
            box("slit_v", (0.22, 0.4, 0.8), (px, py, z), "dark", rot=(0, 0, a + math.pi / 2))
            box("slit_h", (0.55, 0.4, 0.16), (px, py, z + 0.25), "dark", rot=(0, 0, a + math.pi / 2))
        # выносная балка у верха башни
        box("beam", (4.4, 0.32, 0.32), (tx + sgn * 5.2, ty - 0.3, TH - 0.8), "wood_d", rot=(0, math.radians(sgn * -6), 0))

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

# ---------- подъездная дорога по склону ----------
for k in range(0, 40):
    y0 = -27.0 - k * 4.0; y1 = y0 - 4.0
    z0 = ground(0, y0); z1 = ground(0, y1)
    ang = math.atan2(z0 - z1, 4.0)
    box("road_out", (6.0, 4.15, 0.12), (0, (y0 + y1) / 2, (z0 + z1) / 2 + 0.02), "packed", rot=(ang, 0, 0))

# ---------- город на плато ----------
def house_detail(i, x, y):
    w, d = rnd.uniform(2.4, 3.4), rnd.uniform(2.4, 3.4)
    two = rnd.random() < 0.3
    h = rnd.uniform(3.4, 4.0) if two else rnd.uniform(1.9, 2.8)
    wall = rnd.choice(["adobe_a", "adobe_b", "plaster_w", "plaster"]) if not two else rnd.choice(["plaster_w", "adobe_b"])
    box(f"house_{i}", (w, d, h), (x, y, h / 2), wall)
    pt = 0.18
    for (sx, sy, lx, ly) in ((w, pt, 0, d / 2 - pt / 2), (w, pt, 0, -d / 2 + pt / 2), (pt, d, w / 2 - pt / 2, 0), (pt, d, -w / 2 + pt / 2, 0)):
        box("parapet", (sx, sy, 0.3), (x + lx, y + ly, h + 0.15), "adobe_d")
    s = -1 if x > 0 else 1
    box("door", (0.06, 0.75, 1.4), (x + s * (w / 2 + 0.01), y, 0.7), "wood_d")
    if two:
        box("door_up", (0.06, 0.6, 0.9), (x + s * (w / 2 + 0.01), y + rnd.uniform(-0.6, 0.6), 2.7), "dark")
        box("balcony", (0.7, 1.4, 0.1), (x + s * (w / 2 + 0.35), y, 2.4), "wood")
    for k in (-1, 1):
        box("win", (d * 0.18, 0.05, 0.5), (x + k * w * 0.22, y + d / 2 + 0.01, h * 0.62), "dark")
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
        box("ayvan_mat", (1.2, d * 0.7, 0.04), (x + s_ * (w / 2 + 0.7), y, 0.03), "awn_b")
    if rnd.random() < 0.4:   # кувшины-хумы у входа
        s_ = -1 if x > 0 else 1
        for k in range(rnd.randint(1, 3)):
            sphere("khum", 0.28, (x + s_ * (w / 2 + 0.35), y + 0.9 + k * 0.5, 0.32), "pot", (1, 1, 1.25))

def house_simple(i, x, y):
    # усадьба: дом, пристройка и стенка дворика (по фото раскопов — плотные кварталы с двориками)
    w, d = rnd.uniform(3.6, 5.6), rnd.uniform(3.4, 5.2)
    h = rnd.uniform(2.4, 3.4)
    mat = rnd.choice(["adobe_a", "adobe_b", "plaster_w"])
    box(f"h{i}", (w, d, h), (x - 0.8, y - 0.6, h / 2), mat)
    box("h_parapet", (w, 0.2, 0.3), (x - 0.8, y - 0.6 - d / 2 + 0.1, h + 0.15), "adobe_d")
    if rnd.random() < 0.65:
        w2, d2, h2 = rnd.uniform(2.0, 3.0), rnd.uniform(2.0, 3.0), rnd.uniform(2.0, 2.8)
        box("h_annex", (w2, d2, h2), (x + w / 2 - 0.3, y + d / 2 + 0.3, h2 / 2), mat)
    if rnd.random() < 0.75:   # стенка дворика
        box("yard_wall", (w + 2.4, 0.4, 1.6), (x + 0.4, y + d / 2 + 1.6, 0.8), "adobe_d")
        box("yard_wall", (0.4, d + 1.6, 1.6), (x + w / 2 + 1.6, y + 0.2, 0.8), "adobe_d")
    if rnd.random() < 0.25:
        cyl("tandyr", 0.4, 0.5, (x + 0.8, y + d / 2 + 0.6, 0.25), "pot", 12, True)


def build_town():
    box("road_in", (3.4, 66, 0.1), (0, 19, 0.06), "cobble")
    box("plaza", (11, 7, 0.1), (0, -8.5, 0.07), "cobble")
    # ---------- рынок, бочки, колодец ----------
    def stall(x, y, mat):
        for dx in (-1.0, 1.0):
            for dy in (-0.7, 0.7):
                cyl("stall_post", 0.05, 2.3, (x + dx, y + dy, 1.15), "wood_d", 8)
        plane("stall_awning", (2.5, 1.9), (x, y, 2.38), mat, rot=(math.radians(8), 0, 0))
        box("stall_table", (1.8, 0.8, 0.8), (x, y, 0.4), "wood")
        for k in range(4):
            sphere("goods", 0.17, (x - 0.7 + k * 0.45, y + rnd.uniform(-0.15, 0.15), 0.98), rnd.choice(["pot", "rope", "cloth_r", "cloth_g"]), (1, 1, 0.9))

    stall(-4.6, -7.0, "awn_a"); stall(4.6, -7.0, "awn_b"); stall(-4.6, -10.0, "awn_b"); stall(4.6, -10.2, "awn_a")

    def barrel(x, y):
        cyl("barrel", 0.34, 0.9, (x, y, 0.45), "wood", 14, True)
        torus("barrel_band", 0.35, 0.025, (x, y, 0.22), "iron"); torus("barrel_band", 0.35, 0.025, (x, y, 0.68), "iron")

    for (x, y) in ((-3.0, -6.0), (-2.7, -6.45), (3.1, -11.2), (6.4, -5.0), (-6.4, -11.6)):
        barrel(x, y)
    for (x, y) in ((6.2, -11.0), (-6.5, -5.0), (3.4, -5.4)):
        box("crate", (0.7, 0.7, 0.7), (x, y, 0.35), "wood", rot=(0, 0, rnd.uniform(0, 1)))
        box("crate", (0.55, 0.55, 0.55), (x + 0.1, y + 0.05, 0.97), "wood", rot=(0, 0, rnd.uniform(0, 1)))
    cyl("well", 0.9, 0.9, (0, -1.0, 0.45), "adobe_d", 20, True)
    cyl("well_water", 0.72, 0.05, (0, -1.0, 0.8), "dark", 20)
    for sx in (-1, 1):
        cyl("well_post", 0.06, 2.0, (sx * 0.8, -1.0, 1.9), "wood_d", 8)
    box("well_beam", (1.8, 0.1, 0.1), (0, -1.0, 2.9), "wood_d")


lifted(build_town, PH)

def build_houses():
    n = 0
    x = -339.0
    while x <= 341.0:
        y = -8.0
        while y <= 430.0:
            d = sdist(OUT, x, y)
            if d < -6:
                dc = sdist(CIT, x, y)
                near = abs(x) < 40 and y < 40
                step_ok = near or (int((x + 339) / 4) % 2 == 0 and int((y + 12) / 4) % 2 == 0)
                skip = abs(x) < 3.4 or (abs(x) < 7.4 and -12 <= y <= -5) or (abs(x) < 12 and y < -6) or -14 < dc < 4
                if abs(x - 0) < 16 and abs(y - 95) < 13:
                    skip = True
                if not near and int((y + 12) / 4) % 7 == 6:
                    skip = True
                if not skip and step_ok and (near or rnd.random() < 0.6):
                    px, py = x + rnd.uniform(-0.45, 0.45), y + rnd.uniform(-0.45, 0.45)
                    k0 = len(CREATED)
                    (house_detail if near else house_simple)(n, px, py)
                    gz = PH + CH if dc < -2 else PH
                    for o in CREATED[k0:]:
                        o.location.z += gz
                    n += 1
            y += 4.0
        x += 4.0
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
        house_simple(10000 + m, cx, cy); m += 1
    print("RABAD", m)

PAL_X, PAL_Y = 0.0, 95.0      # дворец на цитадели (место и облик — допущение)
def build_palace():
    W, D, HH = 18.0, 13.0, 6.0
    box("palace", (W, D, HH), (PAL_X, PAL_Y, HH / 2), "plaster_w")
    for (sx, sy, lx, ly) in ((W, 0.5, 0, D / 2 - 0.25), (W, 0.5, 0, -D / 2 + 0.25), (0.5, D, W / 2 - 0.25, 0), (0.5, D, -W / 2 + 0.25, 0)):
        box("palace_parapet", (sx, sy, 1.0), (PAL_X + lx, PAL_Y + ly, HH + 0.5), "adobe_a")
    box("palace_iwan", (5.0, 1.0, 7.0), (PAL_X, PAL_Y - D / 2 - 0.4, 3.5), "plaster")
    box("palace_door", (2.2, 0.3, 3.4), (PAL_X, PAL_Y - D / 2 - 0.95, 1.7), "dark")
    box("palace_stair", (2.0, 7.0, 0.4), (PAL_X + W / 2 + 1.2, PAL_Y, 3.0), "adobe_d", rot=(math.radians(40), 0, 0))
    for k in range(5):
        box("palace_win", (1.0, 0.2, 1.3), (PAL_X - 7 + k * 3.5, PAL_Y - D / 2 - 0.05, 3.8), "dark")
    # груда кирпичей на крыше
    for k in range(10):
        box("brick_pile", (0.38, 0.2, 0.2), (PAL_X + 4 + rnd.uniform(-0.6, 0.6), PAL_Y - 2 + rnd.uniform(-0.5, 0.5), HH + 0.1 + (k // 4) * 0.2), "adobe_b", rot=(0, 0, rnd.uniform(0, 3)))
lifted(build_palace, PH + CH)

build_houses()

# повозка у подножия склона
for (cx, cy) in ((-8.5, -48.0),):
    gz = ground(cx, cy)
    box("cart_bed", (2.2, 1.2, 0.2), (cx, cy, gz + 0.9), "wood")
    for sy in (-0.6, 0.6):
        cyl("cart_wheel", 0.6, 0.1, (cx, cy + sy, gz + 0.6), "wood_d", 18, rot=(math.pi / 2, 0, 0))
    box("cart_load", (1.6, 0.9, 0.5), (cx, cy, gz + 1.25), "straw")

finalize(out_path, join_all=True)
