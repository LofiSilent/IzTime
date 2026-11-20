"""Гайр-хан (Иналчук): реалистичный персонаж на основе MPFB (MakeHuman для Blender, CC0).
Облик — РЕКОНСТРУКЦИЯ по листу образа: кипчак около 40–45 лет, крепкий, широкие скулы, складка века, косы, опущенные усы.
Портретов Гайр-хана не сохранилось.

Запуск (нужно установленное дополнение MPFB и пакеты MakeHuman в его папке данных):
  Blender --background --python tools/blender/build_gayir.py -- <папка вывода> [preview]
"""
import sys, os, math
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else ["gayir_out"]
EYEBROWS = "eyebrow010"; HAIR = "short02"
# варианты сравниваются из командной строки: beard=…, hair=…
kv = dict(a.split("=", 1) for a in args if "=" in a)
HAIR = kv.get("hair", "ponytail01" if "roof" in args else HAIR)
WAR = "war" in args            # боевой облик: шлем с личиной, бармица, пластинчатый панцирь
ROOF = "roof" in args          # финал на крыше: без шапки, косы, кафтан в пыли и копоти
EXTRA = [x for x in kv.get("extra", "rehmanpolanski_moustache_viking,rehmanpolanski_beard_viking,mindfront_kimono").split(",") if x]
OUT = args[0]; PREVIEW = "preview" in args
os.makedirs(OUT, exist_ok=True)

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

bpy.ops.wm.read_factory_settings(use_empty=True)

# ---------- тело: мужчина ~45 лет, крепкий, степной тип (смесь «азиатского» и «европеоидного» макросов MakeHuman) ----------
macro = {"gender": 1.0, "age": 0.72, "muscle": 0.68, "weight": 0.56, "proportions": 0.6, "height": 0.48,
         "cupsize": 0.5, "firmness": 0.5, "race": {"asian": 0.62, "caucasian": 0.38, "african": 0.0}}
body = HumanService.create_human(macro_detail_dict=macro, feet_on_ground=True, scale=0.1)

# ---------- лицо: широкие скулы, складка века, прямой нос, тяжёлый подбородок, опущенные углы рта ----------
FACE = {
    "l-cheek-bones-incr": 0.55, "r-cheek-bones-incr": 0.55,
    "l-cheek-volume-decr": 0.25, "r-cheek-volume-decr": 0.25,
    "l-eye-epicanthus-in": 0.45, "r-eye-epicanthus-in": 0.45,
    "l-eye-eyefold-down": 0.35, "r-eye-eyefold-down": 0.35,
    "l-eye-height2-decr": 0.25, "r-eye-height2-decr": 0.25,
    "nose-hump-incr": 0.15, "nose-width1-incr": 0.2, "nose-scale-depth-decr": 0.15,
    "chin-width-incr": 0.35, "chin-prominent-incr": 0.2,
    "head-square": 0.35, "head-scale-horiz-incr": 0.15,
    "mouth-angles-down": 0.3, "eyebrows-trans-down": 0.25,
    "neck-scale-horiz-incr": 0.3,
    "head-age-incr": 0.9,          # морщины и опущенные ткани лица — возраст около 45
}
for name, w in FACE.items():
    try:
        TargetService.load_target(body, TargetService.target_full_path(name), weight=w, name=name)
    except Exception as e:
        print("target fail", name, e)

# ---------- скелет «game engine»: имена костей как у нашей библиотеки анимаций (pelvis, spine_01, thigh_l …) ----------
rig = HumanService.add_builtin_rig(body, "game_engine", import_weights=True)
print("RIG", rig.name if rig else None, len(rig.data.bones) if rig else 0)

# ---------- кожа, глаза, брови, ресницы, волосы (пакеты MakeHuman, CC0) ----------
U = os.path.expanduser("~/Library/Application Support/Blender/5.2/extensions/.user/user_default/mpfb/data")
def P(*a): return os.path.join(U, *a)
HumanService.set_character_skin(P("skins", "middleage_asian_male", "middleage_asian_male.mhmat"), body, skin_type="GAMEENGINE")
for typ, path in (("Eyes", P("eyes", "high-poly", "high-poly.mhclo")),
                  ("Eyebrows", P("eyebrows", EYEBROWS, EYEBROWS + ".mhclo")),
                  ("Eyelashes", P("eyelashes", "eyelashes01", "eyelashes01.mhclo")),
                  ("Hair", P("hair", HAIR, HAIR + ".mhclo"))):
    try:
        o = HumanService.add_mhclo_asset(path, body, asset_type=typ, subdiv_levels=0, material_type="MAKESKIN")
        print("ASSET", typ, o.name if o else None)
    except Exception as e:
        print("asset fail", typ, e)

# ---------- кожа степняка: темнее и теплее, обветренная (правим саму текстуру — так она уйдёт и в .glb) ----------
import numpy as np
def tint_image(img, mul):
    px = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)
    px[:, :3] *= np.array(mul, dtype=np.float32); np.clip(px, 0, 1, out=px)
    img.pixels[:] = px.ravel(); img.update()
for m in body.data.materials:
    for n in (m.node_tree.nodes if m and m.use_nodes else []):
        if n.type == "TEX_IMAGE" and n.image and "skin" in (n.image.name + m.name).lower() and n.image.colorspace_settings.name == "sRGB":
            tint_image(n.image, (0.86, 0.76, 0.68)); print("SKIN TINT", n.image.name)
# волосы тёмные, с первой сединой (у текстуры пакета — пепельный цвет)
for o in bpy.data.objects:
    if o.type == "MESH" and HAIR in o.name:
        for m in o.data.materials:
            for n in (m.node_tree.nodes if m and m.use_nodes else []):
                if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name == "sRGB":
                    tint_image(n.image, (0.22, 0.19, 0.17) if ROOF else (0.42, 0.36, 0.32)); print("HAIR TINT")
# карие глаза
for o in bpy.data.objects:
    if o.type == "MESH" and "high-poly" in o.name:
        for m in o.data.materials:
            for n in (m.node_tree.nodes if m and m.use_nodes else []):
                if n.type == "TEX_IMAGE" and n.image:
                    n.image = bpy.data.images.load(P("eyes", "materials", "brown_eye.png")); print("EYES brown")

# ---------- борода и усы: два слоя «пряди» поверх кожи подбородка, щёк и верхней губы ----------
# Берём участок самой кожи (копию тела с теми же весами костей — борода двигается с челюстью), отодвигаем по нормали
# и кладём текстуру прядей с прозрачностью. Плюс опущенные концы усов — как у кипчакских каменных изваяний.
import bmesh
def joint(name):
    vg = body.vertex_groups.get(name); idx = vg.index
    pts = [body.matrix_world @ v.co for v in body.data.vertices if any(g.group == idx for g in v.groups)]
    return sum(pts, Vector()) / len(pts)
MOUTH, JAW = joint("joint-mouth"), joint("joint-jaw")
def strand_image(name, w=512, h=512, seed=1, dark=(0.07, 0.05, 0.04), grey=0.18):
    rng = np.random.default_rng(seed)
    a = np.zeros((h, w), np.float32); c = np.zeros((h, w, 3), np.float32)
    for _ in range(2600):   # отдельные волоски: короткие слегка изогнутые штрихи сверху вниз
        x0, y0, L = rng.uniform(0, w), rng.uniform(0, h), rng.uniform(18, 60)
        bend = rng.uniform(-6, 6); g = rng.random() < grey; col = np.array((0.55, 0.52, 0.5) if g else dark) * rng.uniform(0.8, 1.2)
        for t in np.linspace(0, 1, int(L)):
            x, y = int(x0 + bend * t * t) % w, int(y0 + L * t) % h
            a[y, x] = max(a[y, x], 0.95 * (1 - 0.6 * t)); c[y, x] = col
    def blur(x):  # лёгкое размытие 3×3 — волоски не «пиксельные»
        return sum(np.roll(np.roll(x, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1)) / 9.0
    a = np.clip(blur(a) * 2.2, 0, 1)
    for k in range(3): c[..., k] = blur(c[..., k]) * 2.2
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.pixels[:] = np.dstack([np.clip(c, 0, 1), a[..., None]]).astype(np.float32)[::-1].ravel()
    img.pack(); return img
def hair_mat(name, img):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"]); nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
    b.inputs["Roughness"].default_value = 0.65
    m.blend_method = "HASHED" if hasattr(m, "blend_method") else None
    return m
def skin_patch(name, keep, push):
    """Копия участка кожи (со скелетными весами), сдвинутая наружу на push метров."""
    dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    o.matrix_world = body.matrix_world.copy()
    for vg in body.vertex_groups: o.vertex_groups.new(name=vg.name)
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    drop = [v for v in bm.verts if not keep(o.matrix_world @ v.co, v.normal)]
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    for v in bm.verts: v.co += v.normal * push
    bm.to_mesh(me); bm.free()
    o.modifiers.clear(); arm = o.modifiers.new("arm", "ARMATURE"); arm.object = rig; o.parent = rig
    return o
# борода, усы, косы, кафтан — готовые ассеты сообщества MakeHuman (CC0 / CC BY), «одеваются» по форме тела
for name in EXTRA:
    path = P("clothes", name, name + ".mhclo")
    if not os.path.exists(path):
        path = P("hair", name, name + ".mhclo")
    try:
        o = HumanService.add_mhclo_asset(path, body, asset_type="Clothes", subdiv_levels=0, material_type="MAKESKIN")
        print("ASSET", name, o.name if o else None)
    except Exception as e:
        print("asset fail", name, e)
print("BEARD done")

# борода темнее (тёмно-русая с сединой) и короче — до верха груди, а не «викинговская» лопата
for o in bpy.data.objects:
    if o.type != "MESH" or not any(k in o.name for k in ("beard", "moustache")): continue
    for m in o.data.materials:
        for n in (m.node_tree.nodes if m and m.use_nodes else []):
            if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name == "sRGB" and not n.image.get("tinted"):
                tint_image(n.image, (0.38, 0.33, 0.3)); n.image["tinted"] = 1
    if "beard" in o.name:
        zs = [v.co.z for v in o.data.vertices]; top = max(zs); chin = top - (top - min(zs)) * 0.45
        for v in o.data.vertices:
            if v.co.z < chin: v.co.z = chin + (v.co.z - chin) * 0.5
    print("BEARD tweak", o.name)

# ================= КАФТАН ГАЙР-ХАНА (из халата-кимоно, CC0) =================
# Крой: длинный запашной кафтан с узкими рукавами (у тюркской знати XIII в.), ткань — шёлк индиго,
# кайма и ворот — марена, на плечах полосы тираза (золотое шитьё), кожаный пояс с серебряными бляхами,
# высокие сапоги, шапка с меховой оторочкой. Всё — реконструкция по листу образа.
kim = next((o for o in bpy.data.objects if o.type == "MESH" and "kimono" in o.name), None)
def bone_seg(name):
    b = rig.data.bones[name]; return rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local
def nearest_on_seg(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared)); return a + ab * t, t
if kim:
    # 1) узкие рукава: точки рукава подтягиваем к оси руки, оставляя запас под ткань
    gi = {g.index: g.name for g in kim.vertex_groups}
    segs = {s: bone_seg(n) for s in "lr" for n in (f"lowerarm_{s}",)}
    segs_u = {s: bone_seg(f"upperarm_{s}") for s in "lr"}
    for v in kim.data.vertices:
        w = {gi[g.group]: g.weight for g in v.groups if g.group in gi}
        for s in "lr":
            arm = w.get(f"upperarm_{s}", 0) + w.get(f"lowerarm_{s}", 0) + w.get(f"hand_{s}", 0)
            if arm < 0.5: continue
            p = kim.matrix_world @ v.co
            (q1, t1), (q2, t2) = nearest_on_seg(p, *segs_u[s]), nearest_on_seg(p, *segs[s])
            q = q1 if (p - q1).length < (p - q2).length else q2
            lim = 0.085 if q is q1 else 0.065            # у плеча свободнее, к запястью уже
            d = p - q
            if d.length > lim:
                p2 = q + d.normalized() * (lim + (d.length - lim) * 0.12)
                v.co = kim.matrix_world.inverted() @ p2
    # 2) ткань: свой шёлк по выкройке халата (tools/textures/kaftan_tex.py)
    TEX = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), "assets-src", "gayir")
    for m in kim.data.materials:
        for n in (m.node_tree.nodes if m and m.use_nodes else []):
            if n.type == "TEX_IMAGE" and n.image and n.image.colorspace_settings.name == "sRGB":
                n.image = bpy.data.images.load(os.path.join(TEX, "kaftan_dusty_col.png" if ROOF else "kaftan_col.png")); print("KAFTAN texture")
        b = m.node_tree.nodes.get("Principled BSDF") if m and m.use_nodes else None
        if b:
            b.inputs["Roughness"].default_value = 0.58                   # шёлк: мягкий блеск
            if "Sheen Weight" in b.inputs: b.inputs["Sheen Weight"].default_value = 0.4

def flat(name, rgb, rough=0.7, metal=0.0):
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    return m
def rigged(o, bone_weights):
    """Привязать объект к костям: bone_weights — {имя кости: вес} для всех вершин."""
    for bn, w in bone_weights.items():
        vg = o.vertex_groups.new(name=bn); vg.add([v.index for v in o.data.vertices], w, "REPLACE")
    o.parent = rig; a = o.modifiers.new("arm", "ARMATURE"); a.object = rig
def ring(name, center, r, height, mat, segs=40, axis=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=segs, radius=r, depth=height, location=center)
    o = bpy.context.active_object; o.name = name; o.data.materials.append(mat)
    if axis is not None: o.rotation_euler = axis.to_track_quat("Z", "Y").to_euler(); bpy.ops.object.transform_apply(rotation=True)
    bpy.ops.object.shade_smooth(); return o

def tex_mat(name, file, rough=0.9):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(os.path.join(TEX, file))
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = rough
    return m
GOLD = flat("tiraz_gold", (0.62, 0.45, 0.16), 0.35, 0.8)
SILVER = flat("belt_silver", (0.75, 0.74, 0.72), 0.3, 1.0)
LEATHER = flat("leather", (0.16, 0.1, 0.06), 0.6)
FUR = tex_mat("fur", "fur_col.png", 0.95)
FELT = tex_mat("felt", "felt_col.png", 0.95)

def cloth_patch(src, name, keep, push, mat):
    """Полоса, повторяющая складки ткани: копия участка меша src (с весами костей), чуть приподнятая над тканью."""
    dg = bpy.context.evaluated_depsgraph_get(); ev = src.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.matrix_world = src.matrix_world.copy()
    for vg in src.vertex_groups: o.vertex_groups.new(name=vg.name)
    bm = bmesh.new(); bm.from_mesh(me)
    drop = [v for v in bm.verts if not keep(o.matrix_world @ v.co)]
    bmesh.ops.delete(bm, geom=drop, context="VERTS")
    for v in bm.verts: v.co += v.normal * push
    bm.to_mesh(me); bm.free()
    me.materials.clear(); me.materials.append(mat)
    o.parent = rig; a = o.modifiers.new("arm", "ARMATURE"); a.object = rig
    return o
# 3) тираз: широкая золотая полоса на каждом рукаве ниже плеча
if kim:
    for s_ in "lr":
        ua, ub = bone_seg(f"upperarm_{s_}")
        def on_band(p, ua=ua, ub=ub):
            q, t = nearest_on_seg(p, ua, ub); return 0.42 < t < 0.56 and (p - q).length < 0.11
        cloth_patch(kim, f"tiraz_{s_}", on_band, 0.003, GOLD)
# 4) пояс: кожаный ремень по ткани на талии и серебряные бляхи на нём
pel = rig.matrix_world @ rig.data.bones["spine_01"].head_local
if kim:
    belt = cloth_patch(kim, "belt", lambda p: pel.z - 0.01 < p.z < pel.z + 0.045 and abs(p.x) < 0.25, 0.004, LEATHER)
    bverts = [belt.matrix_world @ v.co for v in belt.data.vertices]
    front = sorted([p for p in bverts if p.y < pel.y - 0.04], key=lambda p: p.x)
    for k, p in enumerate(front[:: max(1, len(front) // 9)][:9]):
        bpy.ops.mesh.primitive_cube_add(size=1, location=p + Vector((0, -0.005, 0.0))); pl = bpy.context.active_object; pl.name = f"plaque_{k}"
        pl.scale = (0.026, 0.006, 0.03); bpy.ops.object.transform_apply(scale=True)
        pl.data.materials.append(SILVER); rigged(pl, {"spine_01": 0.6, "pelvis": 0.4})

# 5) высокие сапоги: оболочка голени и стопы
def boot_zone(p, n):
    return p.z < 0.47
boots = skin_patch("boots", boot_zone, 0.006)
boots.data.materials.clear(); boots.data.materials.append(LEATHER)

# 6) шапка по форме черепа: меховой отворот ложится на лоб над бровями, тулья обхватывает голову
dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); em = ev.to_mesh()
hidx = body.vertex_groups["head"].index
hv = [body.matrix_world @ v.co for v in em.vertices if any(g.group == hidx and g.weight > 0.5 for g in v.groups)]
ev.to_mesh_clear()
eye = joint("joint-l-eye"); top = max(p.z for p in hv)
band_z = eye.z + 0.045
ring_pts = [p for p in hv if abs(p.z - band_z) < 0.01]
cx = sum(p.x for p in ring_pts) / len(ring_pts); cy = sum(p.y for p in ring_pts) / len(ring_pts)
rx = max(abs(p.x - cx) for p in ring_pts) + 0.014; ry = max(abs(p.y - cy) for p in ring_pts) + 0.014
crown_h = top - band_z + 0.085
if WAR:
    # ---- шлем кипчакского типа: высокая чаша со шпилем (по шлему XIII в. из коллекции, фото Silar, CC BY-SA — только ориентир) ----
    STEEL = tex_mat("steel", "steel_col.png", 0.32); STEEL.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.85
    MAIL = tex_mat("mail", "mail_col.png", 0.55); MAIL.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.45
    LAM = tex_mat("lamellar", "lamellar_col.png", 0.5); LAM.node_tree.nodes["Principled BSDF"].inputs["Metallic"].default_value = 0.55
    prof = [(1.06, -0.01), (1.06, 0.03), (1.02, 0.07), (0.93, 0.11), (0.76, 0.15), (0.52, 0.185), (0.28, 0.215), (0.13, 0.245),
            (0.07, 0.30), (0.045, 0.37), (0.02, 0.42), (0.0, 0.44)]
    bm_ = bmesh.new(); uvl_ = bm_.loops.layers.uv.new("UV"); N = 56; rings = []
    for k, (f, z) in enumerate(prof):
        rings.append([bm_.verts.new((cx + math.cos(2 * math.pi * i / N) * rx * f, cy + math.sin(2 * math.pi * i / N) * ry * f, band_z + z)) for i in range(N)])
    for k in range(len(rings) - 1):
        for i in range(N):
            j = (i + 1) % N; fc = bm_.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
            for lp, (u, v) in zip(fc.loops, ((i / N, k / 11), ((i + 1) / N, k / 11), ((i + 1) / N, (k + 1) / 11), (i / N, (k + 1) / 11))): lp[uvl_].uv = (u * 3, v)
    hm = bpy.data.meshes.new("helmet"); bm_.to_mesh(hm); bm_.free()
    helm = bpy.data.objects.new("helmet", hm); bpy.context.collection.objects.link(helm); hm.materials.append(STEEL)
    for p_ in hm.polygons: p_.use_smooth = True
    # золотой обод по краю чаши
    bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.008, major_segments=96, minor_segments=8, location=(cx, cy, band_z + 0.005))
    rim = bpy.context.active_object; rim.name = "helmet_rim"
    for v in rim.data.vertices:
        d = Vector((v.co.x, v.co.y, 0)); u = d.normalized(); v.co = Vector((u.x * rx * 1.07, u.y * ry * 1.07, 0)) + (d - u) + Vector((0, 0, v.co.z))
    rim.data.materials.append(GOLD); bpy.ops.object.shade_smooth()
    # личина: стальная маска по форме самого лица, поднята на петле вверх на чашу шлема
    # личина: литая стальная маска (брови, нос, щели глаз), поднята на петле и лежит на лбу чаши
    from mathutils import Matrix
    fz = [p for p in hv if abs(p.x - cx) < 0.07 and MOUTH.z - 0.05 < p.z < band_z]
    front_y = min(p.y for p in fz)                       # кончик носа
    zb, zt = MOUTH.z - 0.055, band_z - 0.004
    bm_ = bmesh.new(); uvl_ = bm_.loops.layers.uv.new("UV"); NU, NV = 64, 60; G = []
    def mask_pt(u, v):
        z = zb + (zt - zb) * v
        half = 0.068 * (0.78 + 0.22 * min(1.0, v * 1.6))           # к подбородку уже
        x = cx + u * half
        y = front_y + 0.03 + u * u * 0.05                            # скруглена к щекам
        nose = math.exp(-(u / 0.17) ** 2) * max(0.0, min(1.0, (v - 0.22) / 0.12)) * max(0.0, min(1.0, (0.78 - v) / 0.1))
        brow = math.exp(-((v - 0.8) / 0.05) ** 2) * (1 - 0.6 * math.exp(-(u / 0.12) ** 2))
        lips = math.exp(-((v - 0.12) / 0.05) ** 2) * math.exp(-(u / 0.4) ** 2)
        return Vector((x, y - 0.022 * nose - 0.006 * brow - 0.005 * lips, z))
    for j in range(NV + 1):
        G.append([bm_.verts.new(mask_pt(-1 + 2 * i / NU, j / NV)) for i in range(NU + 1)])
    for j in range(NV):
        for i in range(NU):
            uc, vc = -1 + 2 * (i + 0.5) / NU, (j + 0.5) / NV
            brow_band = vc > 0.84 - 0.1 * uc * uc and abs(uc) < 0.85                      # надбровные дуги под ободом
            nasal = abs(uc) < 0.08 and 0.4 < vc                                           # наносник от обода
            if not (brow_band or nasal): continue
            fc = bm_.faces.new((G[j][i], G[j][i + 1], G[j + 1][i + 1], G[j + 1][i]))
            for lp, (uu, vv) in zip(fc.loops, ((i / NU, j / NV), ((i + 1) / NU, j / NV), ((i + 1) / NU, (j + 1) / NV), (i / NU, (j + 1) / NV))): lp[uvl_].uv = (uu, vv)
    bmesh.ops.recalc_face_normals(bm_, faces=bm_.faces)
    mm = bpy.data.meshes.new("helmet_mask"); bm_.to_mesh(mm); bm_.free()
    mask = bpy.data.objects.new("helmet_mask", mm); bpy.context.collection.objects.link(mask); mm.materials.append(STEEL)
    # прижать к лицу: каждую точку ставим на 6 мм перед кожей в этом месте
    import numpy as _np
    HV = _np.array([(p.x, p.y, p.z) for p in hv])
    for v in mask.data.vertices:
        near = HV[(_np.abs(HV[:, 0] - v.co.x) < 0.007) & (_np.abs(HV[:, 2] - v.co.z) < 0.007)]
        if len(near): v.co.y = float(near[:, 1].min()) - 0.006 - (0.004 if v.co.y > front_y + 0.03 + 0.0005 else 0.0)
    bm_ = bmesh.new(); bm_.from_mesh(mask.data)                       # выгладить неровности прижатия
    for _ in range(8): bmesh.ops.smooth_vert(bm_, verts=bm_.verts, factor=0.6, use_axis_x=False, use_axis_y=True, use_axis_z=False)
    bnd = [v for v in bm_.verts if v.is_boundary]
    for _ in range(4): bmesh.ops.smooth_vert(bm_, verts=bnd, factor=0.5, use_axis_x=True, use_axis_y=False, use_axis_z=True)
    bm_.to_mesh(mask.data); bm_.free()
    mask.data.materials.clear(); mask.data.materials.append(GOLD)    # золочёные надбровья, как на находках XIII в.
    sol = mask.modifiers.new("sol", "SOLIDIFY"); sol.thickness = 0.003; sol.offset = 0
    bpy.context.view_layer.objects.active = mask; bpy.ops.object.modifier_apply(modifier="sol")
    for p_ in mask.data.polygons: p_.use_smooth = True
    # бармица: кольчужная завеса от края шлема до плеч, спереди открыта для лица
    bm_ = bmesh.new(); uvl_ = bm_.loops.layers.uv.new("UV"); M = 40; rows = 6; grid = []
    for r_ in range(rows + 1):
        t = r_ / rows; row_ = []
        for i in range(M + 1):
            a_ = math.radians(-130 + 260 * i / M) - math.pi / 2       # дуга сзади и по бокам (лицо смотрит в −Y)
            row_.append(bm_.verts.new((cx + math.cos(a_) * rx * (1.04 + 0.5 * t), cy + math.sin(a_) * ry * (1.04 + 0.45 * t) * -1, band_z - 0.005 - 0.17 * t)))
        grid.append(row_)
    for r_ in range(rows):
        for i in range(M):
            fc = bm_.faces.new((grid[r_][i], grid[r_][i + 1], grid[r_ + 1][i + 1], grid[r_ + 1][i]))
            for lp, (u, v) in zip(fc.loops, ((i / M, r_ / rows), ((i + 1) / M, r_ / rows), ((i + 1) / M, (r_ + 1) / rows), (i / M, (r_ + 1) / rows))): lp[uvl_].uv = (u * 4, v)
    am = bpy.data.meshes.new("aventail"); bm_.to_mesh(am); bm_.free()
    aven = bpy.data.objects.new("aventail", am); bpy.context.collection.objects.link(aven); am.materials.append(MAIL)
    for p_ in am.polygons: p_.use_smooth = True
    for o in (helm, rim, mask): rigged(o, {"head": 1.0})
    rigged(aven, {"head": 0.7, "neck_01": 0.3})
    # пластинчатый панцирь поверх кафтана и наплечники
    if kim:
        gi_ = {g.index: g.name for g in kim.vertex_groups}
        sh_z = (rig.matrix_world @ rig.data.bones["clavicle_l"].head_local).z
        def torso(p, kv_=None):
            return pel.z - 0.16 < p.z < sh_z + 0.03 and abs(p.x) < 0.2
        cl = cloth_patch(kim, "cuirass", torso, 0.014, LAM)
        # из панциря убираем точки рукавов (их веса — у костей рук)
        ri = {g.index: g.name for g in cl.vertex_groups}
        bm_ = bmesh.new(); bm_.from_mesh(cl.data); dl = bm_.verts.layers.deform.active
        drop = [v for v in bm_.verts if dl and sum(w for gi2, w in v[dl].items() if ri.get(gi2, "").startswith(("upperarm", "lowerarm", "hand"))) > 0.35]
        bmesh.ops.delete(bm_, geom=drop, context="VERTS"); bm_.to_mesh(cl.data); bm_.free()
        for s_ in "lr":
            ua, ub = bone_seg(f"upperarm_{s_}")
            def pauldron(p, ua=ua, ub=ub):
                q, t = nearest_on_seg(p, ua, ub); return t < 0.42 and (p - q).length < 0.13
            cloth_patch(kim, f"pauldron_{s_}", pauldron, 0.02, LAM)
elif not ROOF:
    # тулья: купол (верх сферы), слегка неровный — войлок валяный, не точёный
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=1.0, location=(cx, cy, band_z))
    cap = bpy.context.active_object; cap.name = "hat_crown"
    bm_ = bmesh.new(); bm_.from_mesh(cap.data)
    bmesh.ops.delete(bm_, geom=[v for v in bm_.verts if v.co.z < -0.02], context="VERTS"); bm_.to_mesh(cap.data); bm_.free()
    rngh = np.random.default_rng(11)
    for v in cap.data.vertices:
        jit = 1 + 0.025 * math.sin(v.co.x * 9 + 1) * math.cos(v.co.y * 7) + 0.01 * rngh.standard_normal()
        v.co = Vector((v.co.x * rx * 0.99 * jit, v.co.y * ry * 0.99 * jit, v.co.z * crown_h * (1.05 if v.co.z > 0.9 else 1.0)))
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.uv.sphere_project(); bpy.ops.object.mode_set(mode="OBJECT")
    cap.data.materials.append(FELT); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.019, major_segments=96, minor_segments=16, location=(cx, cy, band_z + 0.006))
    brim = bpy.context.active_object; brim.name = "hat_fur"
    for v in brim.data.vertices:                       # эллипс по голове, толщина меха постоянная
        d = Vector((v.co.x, v.co.y, 0)); r = d.length; u = d.normalized() if r > 0 else d
        core = Vector((u.x * rx, u.y * ry, 0)); off = (d - u) * (1.0 + 0.35 * rngh.random())     # мех неровный, ворс торчит
        v.co = core + off + Vector((0, 0, v.co.z * (1 + 0.3 * rngh.random())))
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.uv.cylinder_project(); bpy.ops.object.mode_set(mode="OBJECT")
    brim.data.materials.append(FUR); bpy.ops.object.shade_smooth()
    for o in (cap, brim): rigged(o, {"head": 1.0})
# волосы, которые выше отворота, уходят под шапку
hair = next((o for o in bpy.data.objects if o.type == "MESH" and HAIR in o.name), None)
if hair and not ROOF:
    for v in hair.data.vertices:
        p = hair.matrix_world @ v.co
        if p.z > band_z:
            q = Vector((cx + (p.x - cx) * 0.9, cy + (p.y - cy) * 0.9, p.z)); v.co = hair.matrix_world.inverted() @ q
print("COSTUME done")

if PREVIEW:
    scn = bpy.context.scene
    scn.render.engine = "BLENDER_EEVEE"
    scn.render.resolution_x, scn.render.resolution_y = 900, 1200
    world = bpy.data.worlds.new("w"); scn.world = world; world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.55, 0.6, 1); world.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); scn.collection.objects.link(sun)
    sun.data.energy = 3.5; sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scn.collection.objects.link(cam); scn.camera = cam
    def shot(name, loc, look, lens):
        cam.location = loc; cam.data.lens = lens
        d = Vector(look) - Vector(loc); cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        scn.render.filepath = os.path.join(OUT, name + ".png"); bpy.ops.render.render(write_still=True)
    shot("body", (0, -4.2, 1.0), (0, 0, 0.9), 50)
    shot("hero", (1.25, -2.9, 1.45), (0, 0, 1.0), 55)
    shot("portrait", (0.45, -1.25, 1.7), (0, 0, 1.55), 85)
    shot("face", (0.14, -0.95, 1.66), (0, 0, 1.6), 70)
    shot("face_side", (-0.85, -0.45, 1.66), (0, 0, 1.6), 70)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "gayir.blend"))

# ---------- выгрузка для игры: gayir.glb ----------
if "export" in args:
    bpy.ops.object.mode_set(mode="OBJECT") if bpy.context.object and bpy.context.object.mode != "OBJECT" else None
    # формы тела и одежды «запекаем» — в браузере они не нужны
    for o in bpy.data.objects:
        if o.type == "MESH" and o.data.shape_keys:
            TargetService.bake_targets(o)
            if o.data.shape_keys:
                for kb in list(o.data.shape_keys.key_blocks): o.shape_key_remove(kb)
    # моргание и губы (формы MakeHuman, CC0): в игре Гайр-хан моргает и шевелит губами, когда говорит
    import bmesh, bl_ext.user_default.mpfb as _mp
    TROOT = os.path.join(os.path.dirname(_mp.__file__), "data", "targets", "expression", "units", "asian")
    body.shape_key_add(name="Basis")
    def mixkey(name, parts):
        ks = [TargetService.load_target(body, os.path.join(TROOT, rel), weight=w, name="t_" + rel) for rel, w in parts]
        body.shape_key_add(name=name, from_mix=True)
        for k in ks: body.shape_key_remove(k)
        body.data.shape_keys.key_blocks[name].value = 0.0
    mixkey("blink", [("eye-left-closure.target.gz", 1.0), ("eye-right-closure.target.gz", 1.0)])
    mixkey("mouth", [("mouth-open.target.gz", 0.55)])
    masks = [m for m in body.modifiers if m.type == "MASK"]; gone = set()
    for m in masks:
        vg = body.vertex_groups.get(m.vertex_group)
        if not vg: continue
        inside = {v.index for v in body.data.vertices if any(g.group == vg.index and g.weight > 0.5 for g in v.groups)}
        gone |= inside if m.invert_vertex_group else {v.index for v in body.data.vertices} - inside
    for m in masks: body.modifiers.remove(m)
    bm = bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.verts[i] for i in gone], context="VERTS"); bm.to_mesh(body.data); bm.free()
    for o in [o for o in bpy.data.objects if o.type == "MESH" and o is not body and any(k in o.name.lower() for k in ("eyebrow", "eyelash", "beard", "moustache"))]:
        sd = o.modifiers.new("sd", "SURFACE_DEFORM"); sd.target = body
        while o.modifiers[0].name != "sd": o.modifiers.move(o.modifiers.find("sd"), 0)
        with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.surfacedeform_bind(modifier="sd")
        if not o.data.shape_keys: o.shape_key_add(name="Basis")
        for kn in ("blink", "mouth"):
            body.data.shape_keys.key_blocks[kn].value = 1.0
            with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply_as_shapekey(keep_modifier=True, modifier="sd")
            o.data.shape_keys.key_blocks[-1].name = kn
            body.data.shape_keys.key_blocks[kn].value = 0.0
        o.modifiers.remove(o.modifiers["sd"])
    print("FACE keys: blink, mouth")
    # имена костей как у нашей библиотеки анимаций (Head, root)
    for b in rig.data.bones:
        if b.name == "head": b.name = "Head"
        if b.name == "Root": b.name = "root"
    for o in bpy.data.objects:
        for vg in getattr(o, "vertex_groups", []):
            if vg.name == "head": vg.name = "Head"
            if vg.name == "Root": vg.name = "root"
    rig.name = "Armature"
    out_glb = os.path.join(OUT, "gayir_war.glb" if WAR else "gayir_roof.glb" if ROOF else "gayir.glb")
    bpy.ops.export_scene.gltf(filepath=out_glb, export_format="GLB", export_apply=True, export_skins=True,
                              export_animations=False, export_morph=True, export_morph_normal=False, export_image_format="WEBP", export_image_quality=85,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
    print("EXPORTED", out_glb, os.path.getsize(out_glb))
print("DONE")
