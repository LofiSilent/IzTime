"""Реквизит осадного лагеря и города (палатки, лестницы, мантелеты, костры и т.д.).
Всё — художественная реконструкция-заглушка. Каждый предмет — отдельный объект в .glb,
имя объекта = имя предмета; начало координат у основания.

Запуск: Blender --background --python tools/blender/build_props.py -- public/models/props.glb
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

out_path = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "props.glb"


def emat(name, hexcol, strength=3.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*col(hexcol), 1)
    b.inputs["Emission Color"].default_value = (*col(hexcol), 1)
    b.inputs["Emission Strength"].default_value = strength
    MATS[name] = m
    TILE[name] = None
    return m


emat("ember", 0xff7a1a, 4.0)
emat("flame", 0xffc23a, 6.0)
cmat("felt", 0xcdbf9d, 1.0)
cmat("felt_d", 0x8d7a58, 1.0)
cmat("canvas", 0xd8cfb4, 1.0, cull=False)
cmat("sack", 0xb99d6a, 1.0)
cmat("sack2", 0x8e7448, 1.0)
cmat("charcoal", 0x1b1612, 1.0)
cmat("rope2", 0x9b8352, 1.0)

cmat("terracotta", 0xa86f4c, 0.85)


def lathe(name, prof, loc, mat, segs=14, rot=(0, 0, 0), scale=(1, 1, 1)):
    """Тело вращения по профилю [(радиус, высота)] снизу вверх — мешки и кувшины (как в build_otrar_city.py)."""
    import bmesh
    def build(bm):
        rings = []
        for r, z in prof:
            rings.append([bm.verts.new((0, 0, z))] if r < 1e-4 else [bm.verts.new((math.cos(a) * r, math.sin(a) * r, z)) for a in (k / segs * math.tau for k in range(segs))])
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


from common import _make
SACK = [(0, 0), (0.24, 0.01), (0.31, 0.12), (0.32, 0.36), (0.27, 0.52), (0.12, 0.62), (0.06, 0.66), (0.09, 0.71), (0.11, 0.76), (0, 0.78)]
JUG = [(0, 0), (0.15, 0), (0.24, 0.1), (0.38, 0.38), (0.42, 0.55), (0.38, 0.75), (0.24, 0.9), (0.15, 0.95), (0.15, 1.0), (0.19, 1.02), (0.17, 1.06), (0, 1.0)]


def sack_at(name, x, y, z, s, mat, yaw=0.0, lying=False):
    """Мешок с перевязанной горловиной; стоящий или уложенный на бок (на телеге)."""
    rot = (math.pi / 2 * 0.92, 0, yaw) if lying else (0, 0, yaw)
    return lathe(name, [(r * s, h * s) for r, h in SACK], (x, y, z), mat, 12, rot=rot, scale=(1.0, 0.85, 0.9))


# ---------- палатки ----------
def tent_round(g, felt="felt", band="felt_d", r=2.4):
    cyl(f"{g}/wall", r, 1.5, (0, 0, 0.75), felt, 20, True)
    sphere(f"{g}/roof", r + 0.05, (0, 0, 1.45), felt, (1, 1, 0.5))
    torus(f"{g}/band", r, 0.06, (0, 0, 1.4), band)
    torus(f"{g}/band2", r + 0.1, 0.05, (0, 0, 0.45), band)
    box(f"{g}/door", (0.9, 0.12, 1.2), (0, -r + 0.02, 0.6), "dark")


tent_round("tent_a")
tent_round("tent_b", "plaster_w", "felt_d", 2.0)


def tent_ridge(g):
    L, W, Hh = 3.6, 2.6, 2.0
    for sx in (-1, 1):
        sl = math.atan2(Hh, W / 2)
        plane(f"{g}/slope", (L, math.hypot(W / 2, Hh)), (sx * W / 4, 0, Hh / 2), "canvas",
              rot=(0, sx * -(math.pi / 2 - sl) * -1 * 0 + (-sx * sl) * -1 * 0 + sx * (math.pi / 2 - sl) * 0, 0))
    # простой каркас: две стойки, конёк и скаты как наклонные плоскости
    for sx in (-1, 1):
        cyl(f"{g}/post", 0.05, Hh, (0, sx * (L / 2), Hh / 2), "wood_d", 8)
    cyl(f"{g}/ridge", 0.05, L, (0, 0, Hh), "wood_d", 8, rot=(math.pi / 2, 0, 0))


# ---------- осадные принадлежности ----------
def ladder(g, length=5.4):
    for sx in (-0.34, 0.34):
        box(f"{g}/rail", (0.07, 0.07, length), (sx, 0, length / 2), "wood")
    n = int(length / 0.45)
    for i in range(1, n):
        box(f"{g}/rung", (0.68, 0.05, 0.05), (0, 0, i * length / n), "wood_d")


ladder("ladder")


def mantlet(g):
    box(f"{g}/panel", (1.7, 0.12, 1.9), (0, 0, 1.1), "wood")
    for z in (0.5, 1.1, 1.7):
        box(f"{g}/strap", (1.72, 0.14, 0.1), (0, 0, z), "iron")
    for sx in (-0.7, 0.7):
        box(f"{g}/leg", (0.1, 0.9, 0.1), (sx, 0.4, 0.45), "wood_d", rot=(math.radians(-30), 0, 0))
    cyl(f"{g}/boss", 0.18, 0.08, (0, -0.1, 1.2), "gold", 14, rot=(math.pi / 2, 0, 0))


mantlet("mantlet")


def campfire(g):
    cyl(f"{g}/ash", 1.05, 0.04, (0, 0, 0.02), "charcoal", 20)
    for i in range(9):
        a = i / 9 * math.tau
        sphere(f"{g}/stone", 0.2, (math.cos(a) * 0.95, math.sin(a) * 0.95, 0.12), "rock", (1, 1, 0.7))
    for i in range(4):
        a = i / 4 * math.pi + 0.3
        cyl(f"{g}/log", 0.09, 1.2, (0, 0, 0.2), "wood_d", 10, rot=(math.pi / 2, math.radians(18), a))
    sphere(f"{g}/coals", 0.45, (0, 0, 0.22), "ember", (1, 1, 0.45))


campfire("campfire")


def brazier(g):
    for k in range(3):
        a = k / 3 * math.tau
        cyl(f"{g}/leg", 0.04, 1.0, (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.5), "iron", 8,
            rot=(math.sin(a) * 0.25, -math.cos(a) * 0.25, 0))
    cyl(f"{g}/bowl", 0.42, 0.28, (0, 0, 1.05), "iron", 18, True)
    sphere(f"{g}/coals", 0.36, (0, 0, 1.15), "ember", (1, 1, 0.5))


brazier("brazier")


def torch(g):
    cyl(f"{g}/stick", 0.04, 1.1, (0, 0, 0.55), "wood_d", 8)
    cone(f"{g}/head", 0.09, 0.05, 0.22, (0, 0, 1.2), "ember", 8)


torch("torch")


def cart(g):
    box(f"{g}/bed", (2.4, 1.3, 0.16), (0, 0, 0.95), "wood")
    for sx in (-1.2, 1.2):
        box(f"{g}/side", (0.08, 1.3, 0.4), (sx, 0, 1.2), "wood_d")
    for sy in (-0.7, 0.7):
        cyl(f"{g}/wheel", 0.62, 0.1, (0, sy, 0.62), "wood_d", 18, rot=(0, math.pi / 2, 0) if False else (math.pi / 2, 0, math.pi / 2))
    for i in range(5):      # мешки уложены на бок поперёк телеги
        sack_at(f"{g}/sack", -0.8 + i * 0.4, (i % 2 - 0.5) * 0.3 + 0.35, 1.25, 0.95, "sack" if i % 2 else "sack2", yaw=math.pi / 2 + (i % 2) * 0.2, lying=True)
    cyl(f"{g}/shaft", 0.05, 2.4, (1.9, 0, 0.8), "wood_d", 8, rot=(0, math.pi / 2, 0))


cart("cart")


def sacks(g):
    # три мешка стоят, четвёртый лежит сверху
    for i, (x, y) in enumerate(((0, 0), (0.62, 0.1), (0.3, 0.6))):
        sack_at(f"{g}/s", x, y, 0.0, 0.95 + 0.08 * i, "sack" if i % 2 else "sack2", yaw=i * 1.3)
    sack_at(f"{g}/s", 0.3, -0.05, 0.62, 0.85, "sack", yaw=0.4, lying=True)


sacks("sacks")


def crates(g):
    box(f"{g}/a", (0.8, 0.8, 0.8), (0, 0, 0.4), "wood")
    box(f"{g}/b", (0.7, 0.7, 0.7), (0.9, 0.1, 0.35), "wood_d")
    box(f"{g}/c", (0.6, 0.6, 0.6), (0.4, 0.05, 1.1), "wood")


crates("crates")


def stakes(g):
    for i in range(7):
        x = (i - 3) * 0.55
        box(f"{g}/post", (0.14, 0.14, 1.6), (x, 0, 0.8), "wood_d", rot=(math.radians(-12), 0, 0))
        cone(f"{g}/tip", 0.1, 0.0, 0.4, (x, -0.12, 1.75), "wood", 6)
    box(f"{g}/rail", (3.6, 0.1, 0.1), (0, 0.0, 0.8), "rope2")


stakes("stakes")


def banner_pole(g):
    cyl(f"{g}/pole", 0.06, 5.0, (0, 0, 2.5), "wood_d", 8)
    box(f"{g}/arm", (1.2, 0.06, 0.06), (0.6, 0, 4.7), "wood_d")
    sphere(f"{g}/tip", 0.12, (0, 0, 5.1), "gold")




def hay(g):
    cone(f"{g}/c", 1.5, 0.1, 2.4, (0, 0, 1.2), "straw", 14, True)




def pot_set(g):
    for i, (x, y, s) in enumerate(((0, 0, 0.75), (0.62, 0.15, 0.6), (-0.5, 0.35, 0.55))):   # кувшины формы хумов Отрара
        lathe(f"{g}/p", [(r * s, h * s) for r, h in JUG], (x, y, 0), "terracotta", 16)


pot_set("pots")

finalize(out_path, join_all=False)
