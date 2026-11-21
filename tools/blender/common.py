"""Общий код сборки сцен в Blender: процедурные текстуры, материалы, примитивы, UV, экспорт."""
import sys, os, math, random
import numpy as np
import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, ".cache")
os.makedirs(CACHE, exist_ok=True)
rnd = random.Random(11)
jr = random.Random(77)   # отдельный генератор для неровностей стен: раскладка города от него не зависит
rng = np.random.default_rng(11)

bpy.ops.wm.read_factory_settings(use_empty=True)

# =====================================================================
# Процедурные текстуры (numpy) -> PNG -> материалы
# =====================================================================
def tile_noise(n, cells):
    g = rng.random((cells, cells))
    xs = np.linspace(0, cells, n, endpoint=False)
    i0 = xs.astype(int); f = xs - i0; f = f * f * (3 - 2 * f); i1 = (i0 + 1) % cells
    a = g[np.ix_(i0, i0)]; b = g[np.ix_(i0, i1)]; c = g[np.ix_(i1, i0)]; d = g[np.ix_(i1, i1)]
    fx = f[None, :]; fy = f[:, None]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy


def fbm(n, octaves=5, base=4):
    out = np.zeros((n, n)); amp = 1.0; tot = 0
    for o in range(octaves):
        out += amp * tile_noise(n, base * 2 ** o); tot += amp; amp *= 0.5
    out /= tot
    return (out - out.min()) / (out.max() - out.min() + 1e-9)


def cellular(n, cells):
    pts = rng.random((cells, cells, 2))
    ys, xs = np.mgrid[0:n, 0:n] / n * cells
    d1 = np.full((n, n), 9.0); d2 = np.full((n, n), 9.0)
    ci, cj = np.floor(ys).astype(int), np.floor(xs).astype(int)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            gy = (ci + dy); gx = (cj + dx)
            p = pts[gy % cells, gx % cells]
            py = gy + p[..., 0]; px = gx + p[..., 1]
            d = np.hypot(ys - py, xs - px)
            m = d < d1
            d2 = np.where(m, d1, np.minimum(d2, d)); d1 = np.where(m, d, d1)
    return d1, d2


def col(h):
    return np.array([((h >> s) & 255) / 255.0 for s in (16, 8, 0)])


def shade(base, k):
    return np.clip(base[None, None, :] * k[..., None], 0, 1)


def tex_adobe(n, base):
    b = fbm(n, 6)
    img = shade(col(base), 0.72 + 0.5 * b)
    rows, cols = n // 64, n // 128
    ys, xs = np.mgrid[0:n, 0:n]
    r = ys // 64
    off = (r % 2) * 64
    cx = ((xs + off) // 128) % cols
    tone = (rng.random((rows, cols)) - 0.5) * 0.16
    img = img * (1 + tone[r % rows, cx][..., None])
    mortar = ((ys % 64) < 3) | (((xs + off) % 128) < 3)
    img = np.where(mortar[..., None], img * 0.78, img)
    img *= (0.94 + 0.12 * rng.random((n, n)))[..., None]
    return img


def tex_plaster(n, base):
    b = fbm(n, 6); c = fbm(n, 4, 8)
    img = shade(col(base), 0.8 + 0.3 * b)
    crack = (c > 0.62) & (c < 0.64)
    img = np.where(crack[..., None], img * 0.7, img)
    return img * (0.95 + 0.1 * rng.random((n, n)))[..., None]


def tex_ground(n):
    a = fbm(n, 6); b = fbm(n, 5, 3)
    dry = col(0xb09a68); dirt = col(0x8d7650); grass = col(0x7f8b4c)
    img = dry[None, None, :] * (0.85 + 0.25 * a[..., None])
    g = np.clip((b - 0.5) * 4, 0, 1)[..., None]
    img = img * (1 - g) + grass[None, None, :] * (0.8 + 0.35 * a[..., None]) * g
    d = np.clip((fbm(n, 4, 6) - 0.62) * 5, 0, 1)[..., None]
    img = img * (1 - d * 0.6) + dirt[None, None, :] * d * 0.6
    return np.clip(img * (0.93 + 0.14 * rng.random((n, n)))[..., None], 0, 1)


def tex_packed(n):
    a = fbm(n, 6)
    img = shade(col(0xa68d5e), 0.8 + 0.35 * a)
    peb = rng.random((n, n)) > 0.992
    img = np.where(peb[..., None], img * 0.6, img)
    return img


def tex_cobble(n):
    d1, d2 = cellular(n, 10)
    edge = (d2 - d1)
    stone = fbm(n, 5)
    base = shade(col(0xb5a07a), 0.7 + 0.45 * stone)
    var = (rng.random((n, n)) * 0.0)  # заглушка
    img = np.where((edge < 0.07)[..., None], col(0x4a3d2c)[None, None, :], base * (0.85 + 0.3 * np.clip(d1, 0, 1)[..., None]))
    return img


def tex_wood(n, base):
    w = fbm(n, 5, 2)
    ys, xs = np.mgrid[0:n, 0:n]
    grain = 0.5 + 0.5 * np.sin(xs / n * 90 + w * 14)
    img = shade(col(base), 0.65 + 0.4 * grain * (0.6 + 0.4 * w))
    plank = (xs % 64) < 3
    return np.where(plank[..., None], img * 0.55, img)


def tex_tile(n):
    ys, xs = np.mgrid[0:n, 0:n]
    base = col(0x1f6f93); light = col(0xe9e2cf); dark = col(0x0f3f5c)
    img = np.broadcast_to(base, (n, n, 3)).copy()
    a = ((xs + ys) % 48) < 4; b = ((xs - ys) % 48) < 4
    img = np.where((a | b)[..., None], light[None, None, :], img)
    sq = ((xs % 48) < 3) | ((ys % 48) < 3)
    img = np.where(sq[..., None], dark[None, None, :], img)
    return img * (0.9 + 0.2 * fbm(n, 5))[..., None]


def tex_stripes(n, c1, c2):
    ys, xs = np.mgrid[0:n, 0:n]
    m = ((xs // 64) % 2) == 0
    img = np.where(m[..., None], col(c1)[None, None, :], col(c2)[None, None, :])
    return img * (0.9 + 0.2 * fbm(n, 5))[..., None]


def tex_straw(n):
    ys, xs = np.mgrid[0:n, 0:n]
    f = fbm(n, 6)
    fib = 0.5 + 0.5 * np.sin(ys / n * 160 + f * 9)
    return shade(col(0xc9a85a), 0.65 + 0.5 * fib * (0.5 + 0.5 * f))


def tex_roofclay(n):
    ys, xs = np.mgrid[0:n, 0:n]
    f = fbm(n, 5)
    ridge = 0.5 + 0.5 * np.sin(xs / n * 60)
    return shade(col(0x7a4a32), 0.7 + 0.4 * ridge * (0.6 + 0.4 * f))


def tex_brick(n, base=0xe6b184):
    """Кладка обожжённого кирпича (ориентир: фото музейной реконструкции ворот Отрара) с рядами торцов брёвен."""
    ys, xs = np.mgrid[0:n, 0:n]
    rows = 26
    rh = n / rows
    row = (ys // rh).astype(int)
    bw = rh * 2.6
    off = np.where(row % 2 == 0, 0.0, bw / 2)
    colm = ((xs + off) // bw).astype(int)
    k = rng.random((rows + 1, int(n / bw) + 3))
    tone = 0.82 + 0.3 * k[row, colm % k.shape[1]]
    img = shade(col(base), tone * (0.9 + 0.2 * fbm(n, 5)))
    my = (ys % rh) < 2.2
    mx = ((xs + off) % bw) < 2.4
    img = np.where((my | mx)[..., None], col(0xd9c19a)[None, None, :] * 0.95, img)
    # круглые торцы брёвен: тёмные точки по сетке
    for r in range(2, rows, 7):
        for j in range(2):
            cx = (j * n / 2 + (n / 4 if (r // 7) % 2 else 0)) % n
            cy = r * rh
            m = (xs - cx) ** 2 + (ys - cy) ** 2 < 11
            img = np.where(m[..., None], col(0x6b4a30)[None, None, :], img)
    return img


def save_img(name, arr):
    n = arr.shape[0]
    img = bpy.data.images.new(name, n, n, alpha=False)
    rgba = np.concatenate([np.clip(arr, 0, 1), np.ones((n, n, 1))], axis=2)
    img.pixels.foreach_set(rgba.astype(np.float32).ravel())
    p = os.path.join(CACHE, name + ".png")
    img.filepath_raw = p
    img.file_format = "PNG"
    img.save()
    return img


MATS = {}
TILE = {}  # размер тайла текстуры в метрах (для UV)


def tmat(name, arr, rough=0.9, tile=3.0, metal=0.0, cull=True):
    img = save_img(name, arr)
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = img
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    m.use_backface_culling = cull
    MATS[name] = m
    TILE[name] = tile
    return m


def cmat(name, hexcol, rough=0.85, metal=0.0, cull=True):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    # цвет задан как на экране (sRGB), а Blender ждёт линейный: без перевода однотонные материалы выходили бледными
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in col(hexcol)]
    b.inputs["Base Color"].default_value = (*lin, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    m.use_backface_culling = cull
    MATS[name] = m
    TILE[name] = None
    return m


N = 512
tmat("adobe_a", tex_adobe(N, 0xb89466), 0.95, 3.0)
tmat("adobe_b", tex_adobe(N, 0xa57d52), 0.95, 3.0)
tmat("adobe_d", tex_adobe(N, 0x8f6b45), 0.95, 3.0)
tmat("brick", tex_brick(1024), 0.9, 2.0)
tmat("plaster", tex_plaster(N, 0xe6d9bb), 0.9, 3.5)
tmat("plaster_w", tex_plaster(N, 0xd8c39a), 0.9, 3.5)
tmat("ground", tex_ground(1024), 1.0, 9.0)
tmat("packed", tex_packed(N), 1.0, 4.0)
tmat("cobble", tex_cobble(N), 0.95, 3.0)
tmat("wood", tex_wood(N, 0x6b4a2b), 0.8, 2.0)
tmat("wood_d", tex_wood(N, 0x3f2b19), 0.8, 2.0)
tmat("tile", tex_tile(N), 0.45, 2.0)
tmat("straw", tex_straw(N), 1.0, 2.5)
tmat("clay_roof", tex_roofclay(N), 0.9, 2.0)
tmat("awn_a", tex_stripes(N, 0xe9dfc6, 0xb04a35), 1.0, 2.0, cull=False)
tmat("awn_b", tex_stripes(N, 0xe9dfc6, 0x2f6f8c), 1.0, 2.0, cull=False)
cmat("iron", 0x2b2b2e, 0.5, 0.7)
cmat("dark", 0x1b1511, 1.0)
cmat("glow_win", 0x1b1511, 1.0)      # окно, в котором ночью горит светильник (свечение включает игра)
cmat("flame", 0xffb050, 1.0)         # пламя факела или жаровни
cmat("gold", 0xd0a33e, 0.35, 0.9)
cmat("shrub", 0x6e7a3d, 1.0)
cmat("shrub2", 0x8a8a4a, 1.0)
cmat("rock", 0x8b8272, 1.0)
cmat("cloth_g", 0x2e7d5a, 1.0, cull=False)
cmat("cloth_r", 0xa63c2b, 1.0, cull=False)
cmat("pot", 0x9a5b3a, 0.8)
cmat("rope", 0xb69a64, 1.0)

# =====================================================================
# Помощники по геометрии
# =====================================================================
root = bpy.data.objects.new("otrar_city", None)
bpy.context.collection.objects.link(root)
UVMODE = {}


CREATED = []


def reg(o, mat, name, uv="box"):
    CREATED.append(o)
    o.name = name
    o.data.materials.clear()
    o.data.materials.append(MATS[mat])
    o.parent = root
    UVMODE[o.name] = uv
    return o


# Примитивы создаются напрямую через данные (bmesh), без bpy.ops: операторы обновляют всю сцену
# на каждом вызове и при десятках тысяч деталей сборка замедлялась до часов.
import bmesh as _bm


def _make(name, build, loc, rot=(0, 0, 0), scale=(1, 1, 1), smooth=False):
    bm = _bm.new()
    build(bm)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.location = loc
    o.rotation_euler = rot
    o.scale = scale
    return o


def box(name, size, loc, mat, rot=(0, 0, 0)):
    o = _make(name, lambda bm: _bm.ops.create_cube(bm, size=1.0), loc, rot, size)
    return reg(o, mat, name)


def adobe(name, size, loc, mat, rot=(0, 0, 0), bev=0.09, batter=0.03, jit=0.02, rings=(0.45,)):
    """Глинобитный объём, а не идеальный ящик: скруглённые углы, стены чуть сужаются кверху,
    поверхность неровная (ручная кладка и обмазка). Пояса вершин у основания нужны для запечённой тени."""
    w, d, h = size

    def build(bm):
        _bm.ops.create_cube(bm, size=1.0)
        for v in bm.verts: v.co.x *= w; v.co.y *= d; v.co.z *= h
        vert = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > h * 0.5]
        b = min(bev, w * 0.25, d * 0.25)
        if b > 0.01: _bm.ops.bevel(bm, geom=vert, offset=b, segments=1, affect="EDGES", profile=0.5)
        for zr in rings:
            if zr < h - 0.1:
                _bm.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, -h / 2 + zr), plane_no=(0, 0, 1))
        bottom = [f for f in bm.faces if f.normal.z < -0.9]
        _bm.ops.delete(bm, geom=bottom, context="FACES_ONLY")
        for v in bm.verts:
            t = (v.co.z + h / 2) / h
            if abs(v.co.x) > 1e-4: v.co.x -= math.copysign(batter * t, v.co.x)
            if abs(v.co.y) > 1e-4: v.co.y -= math.copysign(batter * t, v.co.y)
            if t > 0.02:
                v.co.x += (jr.random() - 0.5) * jit; v.co.y += (jr.random() - 0.5) * jit
            # верх не трогаем: на плоской крыше лежат ковры и снопы — неровная крыша их «съедала» (мерцание)
    o = _make(name, build, loc, rot)
    return reg(o, mat, name)


def cyl(name, r, h, loc, mat, verts=24, smooth=False, rot=(0, 0, 0)):
    o = _make(name, lambda bm: _bm.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r, radius2=r, depth=h), loc, rot, smooth=smooth)
    return reg(o, mat, name, "cyl")


def ring(name, r_out, r_in, h, loc, mat, verts=24, smooth=True):
    """Полое кольцо (сруб колодца, обод): наружная и внутренняя стенки, верх и низ — сквозное отверстие."""
    def build(bm):
        import math as _m
        ob, ot, ib, it = [], [], [], []
        for k in range(verts):
            a = 2 * _m.pi * k / verts
            c, s = _m.cos(a), _m.sin(a)
            ob.append(bm.verts.new((r_out * c, r_out * s, -h / 2))); ot.append(bm.verts.new((r_out * c, r_out * s, h / 2)))
            ib.append(bm.verts.new((r_in * c, r_in * s, -h / 2))); it.append(bm.verts.new((r_in * c, r_in * s, h / 2)))
        for k in range(verts):
            n = (k + 1) % verts
            bm.faces.new((ob[k], ob[n], ot[n], ot[k]))      # наружу
            bm.faces.new((ib[n], ib[k], it[k], it[n]))      # внутрь
            bm.faces.new((ot[k], ot[n], it[n], it[k]))      # верх
            bm.faces.new((ob[n], ob[k], ib[k], ib[n]))      # низ
        bm.normal_update()
    o = _make(name, build, loc, smooth=smooth)
    return reg(o, mat, name, "cyl")


def cone(name, r1, r2, h, loc, mat, verts=24, smooth=False):
    o = _make(name, lambda bm: _bm.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=verts, radius1=r1, radius2=r2, depth=h), loc, smooth=smooth)
    return reg(o, mat, name, "cyl")


def sphere(name, r, loc, mat, scale=(1, 1, 1)):
    o = _make(name, lambda bm: _bm.ops.create_uvsphere(bm, u_segments=20, v_segments=12, radius=r), loc, scale=scale, smooth=True)
    return reg(o, mat, name, "cyl")


def torus(name, R, r, loc, mat, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=32, minor_segments=10, location=loc)
    o = bpy.context.active_object
    o.scale = scale
    for p in o.data.polygons: p.use_smooth = True
    return reg(o, mat, name, "cyl")


def plane(name, size, loc, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.scale = (size[0], size[1], 1)
    return reg(o, mat, name)


def cut(target, cutter):
    bpy.context.view_layer.objects.active = target
    m = target.modifiers.new("cut", "BOOLEAN")
    m.operation = "DIFFERENCE"; m.object = cutter; m.solver = "EXACT"
    bpy.ops.object.modifier_apply(modifier=m.name)
    bpy.data.objects.remove(cutter, do_unlink=True)




def apply_uv(o):
    mat = o.data.materials[0].name if o.data.materials else None
    tile = TILE.get(mat)
    me = o.data
    if tile is None:
        return
    uv = me.uv_layers[0] if me.uv_layers else me.uv_layers.new(name="UVMap")
    mw = o.matrix_world
    nm = mw.to_3x3().inverted().transposed()
    mode = UVMODE.get(o.name, "box")
    cx, cy = mw.translation.x, mw.translation.y
    grain = None
    if mat and mat.startswith("wood") and me.vertices:
        # длинная ось всей детали в мире; для каждой проекции — какая из двух координат UV идёт вдоль неё
        ws = [mw @ v.co for v in me.vertices]
        ext = [max(w[k] for w in ws) - min(w[k] for w in ws) for k in range(3)]
        L = max(range(3), key=lambda k: ext[k])
        pairs = {0: (1, 2), 1: (0, 2), 2: (0, 1)}
        grain = {a: (pairs[a].index(L) if L in pairs[a] else None) for a in range(3)}
    for p in me.polygons:
        n = (nm @ p.normal).normalized()
        ax = max(range(3), key=lambda i: abs(n[i]))
        pts = [mw @ me.vertices[me.loops[li].vertex_index].co for li in p.loop_indices]
        if mode == "cyl" and ax != 2:
            angs = [math.atan2(v.y - cy, v.x - cx) for v in pts]
            if max(angs) - min(angs) > math.pi:
                angs = [a + math.tau if a < 0 else a for a in angs]
            for li, v, a in zip(p.loop_indices, pts, angs):
                rr = max(0.5, math.hypot(v.x - cx, v.y - cy))
                uv.data[li].uv = (a * rr / tile, v.z / tile)
        else:
            cs = [(v.y, v.z) if ax == 0 else (v.x, v.z) if ax == 1 else (v.x, v.y) for v in pts]
            if grain is not None:
                # волокна фото дерева идут по V: на горизонтальной балке они ложились поперёк бруса
                # и давали частые полосы («штрихкод»). Направляем V вдоль длинной стороны детали
                ex = [max(c[k] for c in cs) - min(c[k] for c in cs) for k in (0, 1)]
                long_axis = grain[ax]
                if long_axis == 0 or (long_axis is None and ex[0] > ex[1]):
                    cs = [(c[1], c[0]) for c in cs]
            for li, c in zip(p.loop_indices, cs):
                uv.data[li].uv = (c[0] / tile, c[1] / tile)





AO_BAKE = False
AO_MATS = {"adobe_a", "adobe_b", "adobe_d", "plaster", "plaster_w", "brick"}   # мостовая и утоптанная земля — большие плоские куски: свет по углам считается неверно


def bake_ao(meshes, distance=2.2, samples=96, floor=0.12):
    """Запечённый свет неба с отражениями (рассеянное освещение) в цвета вершин.
    Небо — ровное белое, солнца нет: Cycles считает, сколько света неба и отражённого от песка и стен доходит до каждой точки.
    В тени получается тёплый подсвет от земли, в углах и проулках — темнее. В браузере этим цветом гасится только
    рассеянный свет (небо, отражения), прямое солнце — живое и меняется со временем суток."""
    import time
    t0 = time.time()
    scn = bpy.context.scene
    scn.render.engine = "CYCLES"; scn.cycles.samples = samples
    scn.cycles.max_bounces = 4; scn.cycles.diffuse_bounces = 3
    try:
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"; prefs.get_devices()
        for dv in prefs.devices: dv.use = True
        scn.cycles.device = "GPU"
    except Exception as e:
        print("GI: GPU unavailable", e)
    w = scn.world or bpy.data.worlds.new("w"); scn.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (1, 1, 1, 1); bg.inputs[1].default_value = 1.0
    for l in [o for o in bpy.data.objects if o.type == "LIGHT"]: l.hide_render = True
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        ca = o.data.color_attributes.get("AO") or o.data.color_attributes.new("AO", "BYTE_COLOR", "POINT")
        o.data.color_attributes.active_color = ca
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"DIRECT", "INDIRECT"}, target="VERTEX_COLORS")
    for o in meshes:   # не в ноль: свет в тени остаётся; 24 уровня на канал — файл сжимается
        ca = o.data.color_attributes["AO"]
        vals = [0.0] * (len(ca.data) * 4); ca.data.foreach_get("color", vals)
        for k in range(0, len(vals), 4):
            for c in range(3):
                v = min(1.0, vals[k + c] * 1.05)
                vals[k + c] = floor + (1 - floor) * round(v * 23) / 23
            vals[k + 3] = 1.0
        ca.data.foreach_set("color", vals)
    print("GI baked", len(meshes), "objects in", round(time.time() - t0, 1), "s")


def finalize(out_path, join_all=True, draco=False):
    """UV, объединение (по материалу или по группе 'имя/деталь'), экспорт."""
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for o in meshes:
        apply_uv(o)
    if join_all:
        # Трансформации запекаются в вершины: иначе объединённый меш наследует растянутый масштаб первой детали,
        # и при сжатии Draco точность по одной из осей падает до метров (колодец становился «ящиком»).
        from mathutils import Matrix
        for o in meshes:
            if o.data.users > 1:
                o.data = o.data.copy()
            o.data.transform(o.matrix_world)
            o.parent = None
            o.matrix_world = Matrix.Identity(4)
    groups = {}
    for o in meshes:
        key = o.data.materials[0].name if join_all else o.name.split("/")[0]
        groups.setdefault(key, []).append(o)
    out = []
    if join_all:
        # Склейка через bmesh, а не bpy.ops.object.join: join (и удаление объектов) растёт квадратично от числа
        # деталей — на городе из 60 тысяч деталей это было ~37 минут из 46. Сетки уже в мировых координатах,
        # у группы один материал, поэтому детали просто дописываются в одну сетку. Исходные детали не удаляются
        # (тоже квадратично), а скрываются от запекания; в файл уходят только склеенные объекты.
        for key, objs in groups.items():
            bm = _bm.new()
            for o in objs:
                bm.from_mesh(o.data)
            me = bpy.data.meshes.new("mesh_" + key)
            bm.to_mesh(me); bm.free()
            me.materials.append(objs[0].data.materials[0])
            j = bpy.data.objects.new("mesh_" + key, me)
            bpy.context.collection.objects.link(j)
            out.append(j)
        for o in meshes:
            o.hide_render = True
    for key, objs in ([] if join_all else groups.items()):
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        bpy.ops.object.join()
        j = bpy.context.active_object
        j.name = key
        out.append(j)
        if not join_all:
            j.parent = None
            # начало координат объекта = точка (0,0,0) из описания предмета, без лишнего поворота
            bpy.ops.object.select_all(action="DESELECT"); j.select_set(True)
            bpy.context.view_layer.objects.active = j
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if not join_all:
        bpy.data.objects.remove(root, do_unlink=True)
    if AO_BAKE:   # только архитектура: на мелких деталях тень не видна, а цвет вершин раздувал файл
        bake_ao([o for o in out if o.data.materials and o.data.materials[0].name in AO_MATS])
    bpy.ops.object.select_all(action="DESELECT")
    for o in out:
        o.select_set(True)
    extra = dict(export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=7,
                 export_draco_position_quantization=20, export_draco_normal_quantization=10,   # 14 бит на километровую сцену давали шаг 3,5 см: мелкие зазоры исчезали, поверхности сливались и мерцали
                 export_draco_texcoord_quantization=16) if draco else {}   # 12 бит на весь город — шаг ~15 см: дерево шло полосами «штрихкодом»; 16 бит — ~1 см, полос нет, файл меньше, чем при 18
    if AO_BAKE:
        extra["export_vertex_color"] = "ACTIVE"
        if draco: extra["export_draco_color_quantization"] = 6     # серая тень: 64 уровней хватает, файл в разы меньше
    bpy.ops.export_scene.gltf(filepath=out_path, export_format="GLB", export_apply=True, use_selection=True,
                              export_image_format="JPEG", export_jpeg_quality=82, **extra)
    print("EXPORTED", out_path, os.path.getsize(out_path) // 1024, "KB;", len(groups), "objects")
