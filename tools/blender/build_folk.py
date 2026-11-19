"""Горожане и воины Отрара на основе MPFB (MakeHuman для Blender). Все ассеты — CC0.
Каждый тип — отдельная модель с тем же именем, что и у прежней мультяшной (citizen_m, defender, …), поэтому сценарий не меняется.
Ткань светлая, цвет каждой фигуре даёт палитра в src/cast.js (материалы названы по её ключам: tunic, trousers, headcloth, …).
Облик — реконструкция: длинные запашные халаты, платки и тюрбаны горожан, кипчакские шлемы гарнизона,
монгольские шапки с меховой опушкой и шлемы с назатыльником.

Запуск: Blender --background --python tools/blender/build_folk.py -- <папка вывода> <тип> [preview] [export]
"""
import sys, os, math
import bpy, bmesh
import numpy as np
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
OUT, KIND = args[0], args[1]
PREVIEW, EXPORT = "preview" in args, "export" in args
LOD = "lod" in args            # лёгкий вариант для дальних фигур: без глаз, бровей, бород и мелочи, ~3,5 тыс. треугольников
os.makedirs(OUT, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TEX = os.path.join(ROOT, "assets-src", "folk"); GTEX = os.path.join(ROOT, "assets-src", "gayir")
U = os.path.expanduser("~/Library/Application Support/Blender/5.2/extensions/.user/user_default/mpfb/data")
def P(*a): return os.path.join(U, *a)

M_, F_ = 1.0, 0.0
def race(asian): return {"asian": asian, "caucasian": 1 - asian, "african": 0.0}
TYPES = {
    "citizen_m": dict(g=M_, age=0.55, muscle=0.5, weight=0.55, race=race(0.45), skin="middleage_caucasian_male", tint=(0.9, 0.8, 0.7),
                      hair="short02", beard=["rehmanpolanski_beard_viking"], hem="calf", head="headcloth"),
    "citizen_f": dict(g=F_, age=0.45, muscle=0.4, weight=0.5, race=race(0.55), skin="middleage_asian_female", tint=(0.92, 0.84, 0.76),
                      hair=None, beard=[], hem="ankle", head="veil", brow="eyebrow001"),
    "citizen_f2": dict(g=F_, age=0.3, muscle=0.4, weight=0.45, race=race(0.3), skin="young_caucasian_female", tint=(0.88, 0.78, 0.68),
                       hair=None, beard=[], hem="ankle", head="veil", brow="eyebrow001"),
    "porter": dict(g=M_, age=0.35, muscle=0.75, weight=0.5, race=race(0.5), skin="young_asian_male", tint=(0.8, 0.68, 0.58),
                   hair="short04", beard=["rehmanpolanski_beard_viking"], hem="knee", trousers=True, head="headcloth", props=["sack"]),
    "merchant": dict(g=M_, age=0.6, muscle=0.45, weight=0.75, race=race(0.35), skin="middleage_caucasian_male", tint=(0.85, 0.72, 0.6),
                     hair="short02", beard=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], hem="ankle", head="turban", tiraz=True),
    "noble": dict(g=M_, age=0.55, muscle=0.6, weight=0.6, race=race(0.55), skin="middleage_asian_male", tint=(0.86, 0.76, 0.68),
                  hair="short02", beard=["rehmanpolanski_moustache_viking", "rehmanpolanski_beard_viking"], hem="ankle", head="hat_fur",
                  tiraz=True, plaques=True, props=["scabbard"]),
    "elder": dict(g=M_, age=0.95, muscle=0.35, weight=0.45, race=race(0.4), skin="old_caucasian_male", tint=(0.9, 0.82, 0.74),
                  hair="short02", grey=True, beard=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], longbeard=True,
                  hem="ankle", head="turban"),
    "defender": dict(g=M_, age=0.4, muscle=0.7, weight=0.5, race=race(0.5), skin="middleage_asian_male", tint=(0.86, 0.76, 0.68),
                     hair="short02", beard=["rehmanpolanski_beard_viking"], hem="knee", trousers=True, head="helmet", armor="mail_lam",
                     props=["shield", "quiver", "scabbard"]),
    "attacker": dict(g=M_, age=0.35, muscle=0.65, weight=0.5, race=race(0.95), skin="young_asian_male", tint=(0.82, 0.7, 0.58),
                     hair=None, beard=["rehmanpolanski_moustache_viking"], hem="knee", trousers=True, head="hat_fur", props=["quiver", "scabbard"]),
    "attacker_h": dict(g=M_, age=0.45, muscle=0.7, weight=0.55, race=race(0.9), skin="middleage_asian_male", tint=(0.84, 0.72, 0.6),
                       hair=None, beard=["rehmanpolanski_moustache_viking", "rehmanpolanski_beard_viking"], hem="knee", trousers=True, head="mongol_helm",
                       armor="vest", props=["quiver", "scabbard"]),
}
C = TYPES[KIND]

from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService
bpy.ops.wm.read_factory_settings(use_empty=True)

macro = {"gender": C["g"], "age": C["age"], "muscle": C["muscle"], "weight": C["weight"], "proportions": 0.55, "height": 0.5,
         "cupsize": 0.5, "firmness": 0.5, "race": C["race"]}
body = HumanService.create_human(macro_detail_dict=macro, feet_on_ground=True, scale=0.1)
rig = HumanService.add_builtin_rig(body, "game_engine", import_weights=True)
HumanService.set_character_skin(P("skins", C["skin"], C["skin"] + ".mhmat"), body, skin_type="GAMEENGINE")
brow = C.get("brow", "eyebrow010")
assets = [] if LOD else [("Eyes", P("eyes", "low-poly", "low-poly.mhclo")), ("Eyebrows", P("eyebrows", brow, brow + ".mhclo")),
          ("Eyelashes", P("eyelashes", "eyelashes01", "eyelashes01.mhclo"))]
if C.get("hair"): assets.append(("Hair", P("hair", C["hair"], C["hair"] + ".mhclo")))
for typ, path in assets:
    try: HumanService.add_mhclo_asset(path, body, asset_type=typ, subdiv_levels=0, material_type="MAKESKIN")
    except Exception as e: print("asset fail", typ, e)
for name in ([] if LOD else C["beard"]) + ["mindfront_kimono"]:
    try: HumanService.add_mhclo_asset(P("clothes", name, name + ".mhclo"), body, asset_type="Clothes", subdiv_levels=0, material_type="MAKESKIN")
    except Exception as e: print("asset fail", name, e)

def images_of(o, srgb=True):
    for m in o.data.materials:
        for n in (m.node_tree.nodes if m and m.use_nodes else []):
            if n.type == "TEX_IMAGE" and n.image and (not srgb or n.image.colorspace_settings.name == "sRGB"): yield m, n
def tint_image(img, mul, grey=False):
    px = np.array(img.pixels[:], dtype=np.float32).reshape(-1, 4)
    if grey:
        l = px[:, :3].mean(1, keepdims=True); px[:, :3] = 0.35 + 0.6 * l       # седина
    px[:, :3] *= np.array(mul, dtype=np.float32); np.clip(px, 0, 1, out=px)
    img.pixels[:] = px.ravel(); img.update()
for m, n in images_of(body):
    if "skin" in (n.image.name + m.name).lower(): tint_image(n.image, C["tint"])
body.data.materials[0].name = "skin"                 # палитра в игре даёт фигурам разный оттенок кожи
objs = [o for o in bpy.data.objects if o.type == "MESH"]
hair = next((o for o in objs if C.get("hair") and C["hair"] in o.name), None)
if hair:
    for m, n in images_of(hair):
        tint_image(n.image, (0.9, 0.9, 0.9) if C.get("grey") else (0.55, 0.5, 0.46), grey=C.get("grey", False))
        m.name = "hair"
for o in objs:
    if "low-poly" in o.name:
        for m, n in images_of(o, srgb=False): n.image = bpy.data.images.load(P("eyes", "materials", "brown_eye.png"))
    if any(k in o.name for k in ("beard", "moustache")):
        for m, n in images_of(o):
            if not n.image.get("t"): tint_image(n.image, (0.95, 0.95, 0.95) if C.get("grey") else (0.38, 0.33, 0.3), grey=C.get("grey", False)); n.image["t"] = 1
        if "viking" in o.name and "beard" in o.name and not C.get("longbeard"):
            zs = [v.co.z for v in o.data.vertices]; top = max(zs); chin = top - (top - min(zs)) * 0.45
            for v in o.data.vertices:
                if v.co.z < chin: v.co.z = chin + (v.co.z - chin) * 0.5

# ---------- помощники ----------
def joint(name):
    """Центр сустава по итоговой форме тела (с учётом возраста, пола, полноты)."""
    vg = body.vertex_groups.get(name); idx = vg.index
    masks = [m for m in body.modifiers if m.type == "MASK"]
    for m in masks: m.show_viewport = False                        # иначе номера вершин не совпадают
    dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); em = ev.to_mesh()
    pts = [body.matrix_world @ em.vertices[v.index].co for v in body.data.vertices if any(g.group == idx for g in v.groups)]
    ev.to_mesh_clear()
    for m in masks: m.show_viewport = True
    return sum(pts, Vector()) / len(pts)
MOUTH = joint("joint-mouth")
def bone_seg(name):
    b = rig.data.bones[name]; return rig.matrix_world @ b.head_local, rig.matrix_world @ b.tail_local
def nearest_on_seg(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / ab.length_squared)); return a + ab * t, t
def flat(name, rgb, rough=0.7, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    return m
def tex_mat(name, path, rough=0.9, metal=0.0):
    m = bpy.data.materials.get(name)
    if m: return m
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = bpy.data.images.load(path)
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"]); b.inputs["Roughness"].default_value = rough; b.inputs["Metallic"].default_value = metal
    return m
def rigged(o, bone_weights):
    for bn, w in bone_weights.items():
        vg = o.vertex_groups.new(name=bn); vg.add([v.index for v in o.data.vertices], w, "REPLACE")
    o.parent = rig; a = o.modifiers.new("arm", "ARMATURE"); a.object = rig
def skin_patch(name, keep, push, mat):
    dels = [m for m in body.modifiers if m.type == "MASK" and m.name.startswith("Delete.")]
    for m in dels: m.show_viewport = False                          # кожа и под одеждой (штаны, сапоги)
    dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    for m in dels: m.show_viewport = True
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.matrix_world = body.matrix_world.copy()
    for vg in body.vertex_groups: o.vertex_groups.new(name=vg.name)
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(o.matrix_world @ v.co, v.normal)], context="VERTS")
    for v in bm.verts: v.co += v.normal * push
    bm.to_mesh(me); bm.free(); me.materials.clear(); me.materials.append(mat)
    o.modifiers.clear(); arm = o.modifiers.new("arm", "ARMATURE"); arm.object = rig; o.parent = rig
    return o
def cloth_patch(src, name, keep, push, mat):
    dg = bpy.context.evaluated_depsgraph_get(); ev = src.evaluated_get(dg)
    me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); o.matrix_world = src.matrix_world.copy()
    for vg in src.vertex_groups: o.vertex_groups.new(name=vg.name)
    bm = bmesh.new(); bm.from_mesh(me); bm.normal_update()
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not keep(o.matrix_world @ v.co)], context="VERTS")
    for v in bm.verts: v.co += v.normal * push
    bm.to_mesh(me); bm.free(); me.materials.clear(); me.materials.append(mat)
    o.parent = rig; a = o.modifiers.new("arm", "ARMATURE"); a.object = rig
    return o
def lathe(name, prof, cx, cy, rx, ry, z0, mat, N=40):
    bm_ = bmesh.new(); uvl = bm_.loops.layers.uv.new("UV"); rings = []
    for f, z in prof:
        rings.append([bm_.verts.new((cx + math.cos(2 * math.pi * i / N) * rx * f, cy + math.sin(2 * math.pi * i / N) * ry * f, z0 + z)) for i in range(N)])
    for k in range(len(rings) - 1):
        for i in range(N):
            j = (i + 1) % N; fc = bm_.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
            for lp, (u, v) in zip(fc.loops, ((i / N, k / len(prof)), ((i + 1) / N, k / len(prof)), ((i + 1) / N, (k + 1) / len(prof)), (i / N, (k + 1) / len(prof)))): lp[uvl].uv = (u * 3, v)
    me = bpy.data.meshes.new(name); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat)
    for p_ in me.polygons: p_.use_smooth = True
    rigged(o, {"head": 1.0}); return o
def curtain(name, cx, cy, rx, ry, z0, depth, flare, mat, arc=260, M=36, rows=5):
    bm_ = bmesh.new(); uvl = bm_.loops.layers.uv.new("UV"); grid = []
    for r_ in range(rows + 1):
        t = r_ / rows
        grid.append([bm_.verts.new((cx + math.cos(a) * rx * (1.04 + flare * t), cy - math.sin(a) * ry * (1.04 + flare * 0.9 * t), z0 - depth * t))
                     for a in (math.radians(-arc / 2 + arc * i / M) - math.pi / 2 for i in range(M + 1))])
    for r_ in range(rows):
        for i in range(M):
            fc = bm_.faces.new((grid[r_][i], grid[r_][i + 1], grid[r_ + 1][i + 1], grid[r_ + 1][i]))
            for lp, (u, v) in zip(fc.loops, ((i / M, r_ / rows), ((i + 1) / M, r_ / rows), ((i + 1) / M, (r_ + 1) / rows), (i / M, (r_ + 1) / rows))): lp[uvl].uv = (u * 4, v)
    me = bpy.data.meshes.new(name); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat)
    for p_ in me.polygons: p_.use_smooth = True
    rigged(o, {"head": 0.7, "neck_01": 0.3}); return o
def prim(kind, loc, scale, rot=(0, 0, 0), **kw):
    {"sphere": lambda: bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=loc, **kw),
     "cyl": lambda: bpy.ops.mesh.primitive_cylinder_add(vertices=20, location=loc, **kw),
     "cone": lambda: bpy.ops.mesh.primitive_cone_add(vertices=20, location=loc, **kw),
     "torus": lambda: bpy.ops.mesh.primitive_torus_add(location=loc, major_segments=32, minor_segments=8, **kw),
     "cube": lambda: bpy.ops.mesh.primitive_cube_add(size=1, location=loc, **kw)}[kind]()
    o = bpy.context.active_object; o.scale = scale; o.rotation_euler = rot
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True); bpy.ops.object.shade_smooth(); return o
def piece(o, bone, mat):
    o.data.materials.clear(); o.data.materials.append(mat); rigged(o, {bone: 1.0}); return o

LINEN = os.path.join(TEX, "linen_col.png")
LEATHER = flat("boots", (0.09, 0.06, 0.04), 0.55)

# ---------- халат из кимоно: узкие рукава, нужная длина, своя ткань ----------
kim = next(o for o in bpy.data.objects if o.type == "MESH" and "kimono" in o.name)
gi = {g.index: g.name for g in kim.vertex_groups}
for v in kim.data.vertices:
    w = {gi[g.group]: g.weight for g in v.groups if g.group in gi}
    for s in "lr":
        if w.get(f"upperarm_{s}", 0) + w.get(f"lowerarm_{s}", 0) + w.get(f"hand_{s}", 0) < 0.5: continue
        p = kim.matrix_world @ v.co
        (q1, _), (q2, _) = nearest_on_seg(p, *bone_seg(f"upperarm_{s}")), nearest_on_seg(p, *bone_seg(f"lowerarm_{s}"))
        q = q1 if (p - q1).length < (p - q2).length else q2
        lim = 0.08 if q is q1 else 0.06
        d = p - q
        if d.length > lim: v.co = kim.matrix_world.inverted() @ (q + d.normalized() * (lim + (d.length - lim) * 0.12))
HEM = {"knee": 0.5, "calf": 0.32, "ankle": -1}[C["hem"]]
if HEM > 0:
    bm = bmesh.new(); bm.from_mesh(kim.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if (kim.matrix_world @ v.co).z < HEM], context="VERTS"); bm.to_mesh(kim.data); bm.free()
    # MPFB прячет тело под одеждой; ниже нового подола ноги должны быть видны
    dgv = body.vertex_groups.get("Delete." + kim.name.replace("Human", "")) or next((g for g in body.vertex_groups if g.name.startswith("Delete.") and "kimono" in g.name), None)
    if dgv:
        masks = [m for m in body.modifiers if m.type == "MASK"]
        for m in masks: m.show_viewport = False
        dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); em = ev.to_mesh()
        low = [v.index for v in em.vertices if (body.matrix_world @ v.co).z < HEM + 0.06]
        ev.to_mesh_clear()
        for m in masks: m.show_viewport = True
        dgv.remove(low); print("LEGS shown", len(low))
# стопы тела прячем: их закрывает сапог (иначе пальцы проступают сквозь кожу сапога)
feetg = body.vertex_groups.new(name="Delete.feet")
feetg.add([v.index for v in body.data.vertices if (body.matrix_world @ v.co).z < 0.12 and not any(
    body.vertex_groups[g.group].name.startswith("helper") for g in v.groups)], 1.0, "REPLACE")
mk = body.modifiers.new("Delete.feet", "MASK"); mk.vertex_group = "Delete.feet"; mk.invert_vertex_group = True
while body.modifiers[-1].name == "Delete.feet" and body.modifiers.find("Delete.feet") > 1:
    body.modifiers.move(body.modifiers.find("Delete.feet"), 1)
for m, n in images_of(kim): n.image = bpy.data.images.load(os.path.join(TEX, "robe_col.png"))
for m in kim.data.materials:
    m.name = "tunic"; b = m.node_tree.nodes.get("Principled BSDF")
    if b: b.inputs["Roughness"].default_value = 0.85

pel = rig.matrix_world @ rig.data.bones["spine_01"].head_local
sh_z = (rig.matrix_world @ rig.data.bones["clavicle_l"].head_local).z
cloth_patch(kim, "belt", lambda p: pel.z - 0.01 < p.z < pel.z + 0.05 and abs(p.x) < 0.25, 0.004, flat("belt", (0.24, 0.15, 0.08), 0.7))
BOOT_Z = 0.44 if HEM > 0 else 0.17                       # под длинным халатом голенища не видны и пробивали бы ткань
bt = skin_patch("boots_m", lambda p, n: p.z < BOOT_Z, 0.009, LEATHER)
# сапог, а не нога: стопу заменяем гладкой выпуклой оболочкой (носок без пальцев)
for side, sx in (("l", 1), ("r", -1)):
    fx = (rig.matrix_world @ rig.data.bones[f"foot_{side}"].head_local).x
    pts = [bt.matrix_world @ v.co for v in bt.data.vertices if (bt.matrix_world @ v.co).z < 0.11 and (v.co.x - 0) * (fx) > 0]
    bm = bmesh.new()
    for p in pts: bm.verts.new(p)
    bmesh.ops.convex_hull(bm, input=bm.verts)
    me = bpy.data.meshes.new(f"boot_foot_{side}"); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new(f"boot_foot_{side}", me); bpy.context.collection.objects.link(o); me.materials.append(LEATHER)
    for p_ in me.polygons: p_.use_smooth = True
    rigged(o, {f"foot_{side}": 1.0})
bm = bmesh.new(); bm.from_mesh(bt.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if (bt.matrix_world @ v.co).z < 0.09], context="VERTS"); bm.to_mesh(bt.data); bm.free()
if C.get("trousers"):
    skin_patch("trousers", lambda p, n: 0.4 < p.z < pel.z + 0.02 and abs(p.x) < 0.2, 0.012, tex_mat("trousers", LINEN, 0.9))
if C.get("tiraz"):
    GOLD = flat("tiraz", (0.62, 0.45, 0.16), 0.4, 0.6)
    for s in "lr":
        ua, ub = bone_seg(f"upperarm_{s}")
        cloth_patch(kim, f"tiraz_{s}", lambda p, ua=ua, ub=ub: (lambda q: 0.4 < q[1] < 0.52 and (p - q[0]).length < 0.11)(nearest_on_seg(p, ua, ub)), 0.003, GOLD)
if C.get("plaques"):
    PL = flat("plaque", (0.8, 0.62, 0.25), 0.3, 0.9)
    for k in range(8):
        a = math.radians(-150 + k * 300 / 7)
        o = prim("cube", (0, 0, 0), (0.026, 0.006, 0.03), rot=(0, 0, a))
        o.location = pel + Vector((math.sin(a) * 0.17, -math.cos(a) * 0.13, 0.02)); bpy.ops.object.transform_apply(location=True)
        piece(o, "pelvis", PL)

# ---------- голова: размеры по самой модели ----------
dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); em = ev.to_mesh()
hidx = body.vertex_groups["head"].index
hv = [body.matrix_world @ v.co for v in em.vertices if any(g.group == hidx and g.weight > 0.5 for g in v.groups)]
ev.to_mesh_clear()
eye = joint("joint-l-eye"); top = max(p.z for p in hv)
band_z = eye.z + 0.045
ring_pts = [p for p in hv if abs(p.z - band_z) < 0.01] or [p for p in hv if abs(p.z - band_z) < 0.03]
cx = sum(p.x for p in ring_pts) / len(ring_pts); cy = sum(p.y for p in ring_pts) / len(ring_pts)
rx = max(abs(p.x - cx) for p in ring_pts) + 0.014; ry = max(abs(p.y - cy) for p in ring_pts) + 0.014
crown_h = top - band_z + 0.02
H = C["head"]
covered = H in ("headcloth", "turban", "hat_fur", "helmet", "mongol_helm")
if H == "headcloth":         # тюбетейка-платок: невысокий купол по голове
    lathe("headcloth", [(1.0, -0.005), (1.0, 0.02), (0.95, crown_h * 0.45), (0.8, crown_h * 0.75), (0.5, crown_h * 0.95), (0.0, crown_h * 1.02)],
          cx, cy, rx, ry, band_z, tex_mat("headcloth", LINEN, 0.95))
elif H == "turban":          # тюрбан: одна полоса ткани, намотанная по спирали; витки наползают друг на друга
    T = tex_mat("turban", LINEN, 0.95)
    bm_ = bmesh.new(); uvl = bm_.loops.layers.uv.new("UV"); ROWS, SEG = 28, 56; grid = []
    for j in range(ROWS):
        v = j / (ROWS - 1)
        z = band_z - 0.02 + v * crown_h * 1.7
        dome = math.cos(min(1.0, max(0.0, (v - 0.55) / 0.45)) * math.pi / 2) ** 0.55   # округлый верх, без плоской «крышки»
        row = []
        for i in range(SEG):
            th = 2 * math.pi * i / SEG
            # два слоя витков под углом друг к другу — так ложится намотанная полоса ткани
            wrap = 0.075 * max(math.sin(2 * math.pi * v * 3.2 + th), math.sin(2 * math.pi * v * 3.2 - th * 0.8 + 1.7) * 0.85)
            fold = 0.01 * math.sin(th * 9 + v * 13)
            f_ = (1.06 + 0.2 * math.sin(math.pi * min(v, 0.85) / 0.85) + (wrap + fold) * min(1.0, (1 - v) * 2.2)) * dome
            row.append(bm_.verts.new((cx + math.cos(th) * rx * f_, cy + math.sin(th) * ry * f_, z)))
        grid.append(row)
    for j in range(ROWS - 1):
        for i in range(SEG):
            k = (i + 1) % SEG
            fc = bm_.faces.new((grid[j][i], grid[j][k], grid[j + 1][k], grid[j + 1][i]))
            for lp, (uu, vv) in zip(fc.loops, ((i / SEG, j / ROWS), ((i + 1) / SEG, j / ROWS), ((i + 1) / SEG, (j + 1) / ROWS), (i / SEG, (j + 1) / ROWS))): lp[uvl].uv = (uu * 4, vv * 3)
    top = bm_.verts.new((cx, cy, band_z - 0.02 + crown_h * 1.7 + 0.004))
    for i in range(SEG): bm_.faces.new((grid[-1][i], grid[-1][(i + 1) % SEG], top))
    me = bpy.data.meshes.new("turban"); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new("turban", me); bpy.context.collection.objects.link(o); me.materials.append(T)
    for p_ in me.polygons: p_.use_smooth = True
    rigged(o, {"head": 1.0})
elif H == "hat_fur":         # войлочная шапка с меховой опушкой (знать — выше; монголы — купол пониже)
    hgt = 1.25 if KIND == "noble" else 0.95
    lathe("hat", [(1.0, 0.0), (1.0, crown_h * 0.3), (0.95, crown_h * 0.75 * hgt), (0.7, crown_h * 1.05 * hgt), (0.35, crown_h * 1.22 * hgt), (0.0, crown_h * 1.26 * hgt)],
          cx, cy, rx * 0.99, ry * 0.99, band_z, tex_mat("hat", os.path.join(GTEX, "felt_col.png"), 0.95))
    o = prim("torus", (cx, cy, band_z + 0.008), (rx * 1.02, ry * 1.02, 1.3), major_radius=1.0, minor_radius=0.02)
    piece(o, "head", tex_mat("fur", os.path.join(GTEX, "fur_col.png"), 1.0))
    if KIND != "noble":      # науши
        for sx in (-1, 1):
            o = prim("sphere", (cx + sx * rx * 0.98, cy + ry * 0.05, band_z - 0.05), (0.014, 0.026, 0.04))
            piece(o, "head", bpy.data.materials["fur"])
elif H == "helmet":          # кипчакский сфероконический шлем со шпилем и кольчужная бармица
    ST = tex_mat("helmet", os.path.join(GTEX, "steel_col.png"), 0.35, 0.8)
    # по размеру головы: обод плотно над бровями, бармица короткая и почти без раструба (раньше — «ведро» до плеч)
    lathe("helmet", [(1.0, -0.005), (1.0, 0.02), (0.95, 0.05), (0.84, 0.085), (0.65, 0.12), (0.42, 0.15), (0.2, 0.18), (0.08, 0.21), (0.04, 0.25), (0.0, 0.28)],
          cx, cy, rx, ry, band_z, ST)
    curtain("aventail", cx, cy, rx * 0.97, ry * 0.97, band_z - 0.004, 0.1, 0.16, tex_mat("mail", os.path.join(GTEX, "mail_col.png"), 0.55, 0.45), arc=220)
elif H == "mongol_helm":     # монгольский шлем: низкий купол, красная кисть, пластинчатый назатыльник
    ST = tex_mat("helm", os.path.join(GTEX, "steel_col.png"), 0.4, 0.75)
    lathe("helm", [(1.0, -0.005), (1.0, 0.025), (0.94, 0.07), (0.82, 0.11), (0.6, 0.145), (0.32, 0.17), (0.12, 0.185), (0.04, 0.2), (0.0, 0.205)],
          cx, cy, rx, ry, band_z, ST)
    o = prim("cone", (cx, cy, band_z + 0.25), (0.022, 0.022, 0.05), radius1=1, radius2=0.1, depth=1)
    piece(o, "head", flat("tassel", (0.6, 0.1, 0.08), 0.9))
    curtain("neckguard", cx, cy, rx * 0.97, ry * 0.97, band_z - 0.003, 0.09, 0.15, tex_mat("helm_rim", os.path.join(GTEX, "lamellar_col.png"), 0.6, 0.4), arc=200, rows=3)
elif H == "veil":            # покрывало: платок по голове и накидка до плеч, лицо открыто
    SC = tex_mat("scarf", LINEN, 0.95)
    lathe("scarf", [(1.04, 0.0), (1.05, crown_h * 0.35), (0.96, crown_h * 0.68), (0.78, crown_h * 0.9), (0.5, crown_h * 1.02), (0.22, crown_h * 1.06), (0.0, crown_h * 1.07)],
          cx, cy + 0.008, rx, ry, band_z, SC)
    # по бокам и сзади платок спускается к шее, обрамляя лицо (почти отвесно, не конусом)
    neck = rig.matrix_world @ rig.data.bones["neck_01"].head_local
    curtain("scarf_side", cx, cy + 0.01, rx * 1.02, ry * 1.04, band_z + 0.005, band_z - neck.z + 0.03, -0.12, SC, arc=250, M=40, rows=5)
    # накидка лежит на плечах и верхе груди и спины: повторяет тело (веса костей кожи), поверх халата
    def cape(p, n):
        d = Vector((p.x - neck.x, p.y - neck.y, 0)).length
        if p.y < neck.y - 0.04 and p.z < sh_z - 0.07: return False          # спереди — только до верха груди
        return sh_z - 0.17 < p.z < neck.z + 0.04 and d < 0.25 - max(0.0, sh_z - p.z) * 0.35
    cp = skin_patch("scarf_cape", cape, 0.045, SC)
    bm = bmesh.new(); bm.from_mesh(cp.data)
    for _ in range(6): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bnd = [v for v in bm.verts if v.is_boundary]
    for _ in range(10): bmesh.ops.smooth_vert(bm, verts=bnd, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    for v in bnd: v.co.z -= 0.012                                          # край ткани чуть свисает
    bm.to_mesh(cp.data); bm.free()
    for p_ in cp.data.polygons: p_.use_smooth = True
if covered and hair:         # волосы под головным убором
    for v in hair.data.vertices:
        p = hair.matrix_world @ v.co
        if p.z > band_z - 0.01:
            v.co = hair.matrix_world.inverted() @ Vector((cx + (p.x - cx) * 0.85, cy + (p.y - cy) * 0.85, min(p.z, band_z + crown_h * 0.6)))

# ---------- доспех ----------
if C.get("armor"):
    name = "vest" if C["armor"] == "vest" else "lamellar"
    LAM = tex_mat(name, os.path.join(GTEX, "lamellar_col.png"), 0.5, 0.5)
    cl = cloth_patch(kim, "cuirass", lambda p: pel.z - 0.16 < p.z < sh_z + 0.03 and abs(p.x) < 0.2, 0.014, LAM)
    ri = {g.index: g.name for g in cl.vertex_groups}
    bm_ = bmesh.new(); bm_.from_mesh(cl.data); dl = bm_.verts.layers.deform.active
    drop = [v for v in bm_.verts if dl and sum(w for g2, w in v[dl].items() if ri.get(g2, "").startswith(("upperarm", "lowerarm", "hand"))) > 0.35]
    bmesh.ops.delete(bm_, geom=drop, context="VERTS"); bm_.to_mesh(cl.data); bm_.free()

# ---------- снаряжение ----------
for pr in C.get("props", []):
    pp = rig.matrix_world @ rig.data.bones["pelvis"].head_local
    if pr == "shield":       # круглый щит на левом предплечье
        a, b = bone_seg("lowerarm_l"); mid = (a + b) / 2
        o = prim("cyl", (mid.x + 0.06, mid.y, mid.z), (0.27, 0.27, 0.03), rot=(0, math.radians(90), 0), radius=1, depth=1)
        for v in o.data.vertices:  # слегка выпуклый
            d = Vector((0, v.co.y, v.co.z)).length; v.co.x += 0.04 * (1 - min(1, d / 0.27) ** 2) * (1 if v.co.x > 0 else 0)
        piece(o, "lowerarm_l", flat("shield", (0.7, 0.3, 0.2), 0.7))
        o = prim("sphere", (mid.x + 0.11, mid.y, mid.z), (0.03, 0.06, 0.06)); piece(o, "lowerarm_l", flat("boss", (0.75, 0.6, 0.3), 0.35, 0.85))
    elif pr == "quiver":     # колчан на правом боку
        o = prim("cube", (pp.x - 0.22, pp.y + 0.12, pp.z - 0.02), (0.07, 0.1, 0.42), rot=(math.radians(-14), 0, math.radians(8)))
        piece(o, "pelvis", flat("quiver", (0.35, 0.22, 0.13), 0.7))
        for k in range(4):
            o = prim("cyl", (pp.x - 0.22 + (k - 1.5) * 0.02, pp.y + 0.1, pp.z + 0.25), (0.006, 0.006, 0.12), radius=1, depth=1)
            piece(o, "pelvis", flat("fletch", (0.9, 0.87, 0.78), 0.9))
    elif pr == "scabbard":   # сабля в ножнах на левом боку
        o = prim("cube", (pp.x + 0.2, pp.y + 0.02, pp.z - 0.12), (0.03, 0.035, 0.75), rot=(0, math.radians(-12), 0))
        piece(o, "pelvis", flat("scabbard", (0.17, 0.11, 0.07), 0.6))
    elif pr == "sack":       # мешок на спине
        s3 = rig.matrix_world @ rig.data.bones["spine_03"].head_local
        o = prim("sphere", (s3.x, s3.y + 0.24, s3.z - 0.05), (0.26, 0.17, 0.3)); piece(o, "spine_03", flat("sack", (0.72, 0.62, 0.42), 1.0))
print("BUILT", KIND)

if PREVIEW:
    scn = bpy.context.scene; scn.render.engine = "BLENDER_EEVEE"; scn.render.resolution_x, scn.render.resolution_y = 600, 900
    w = bpy.data.worlds.new("w"); scn.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.55, 0.6, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN")); scn.collection.objects.link(sun)
    sun.data.energy = 3.5; sun.rotation_euler = (math.radians(50), 0, math.radians(30))
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); scn.collection.objects.link(cam); scn.camera = cam
    def shot(name, loc, look, lens):
        cam.location = loc; cam.data.lens = lens; cam.rotation_euler = (Vector(look) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
        scn.render.filepath = os.path.join(OUT, name + ".png"); bpy.ops.render.render(write_still=True)
    shot("hero", (1.25, -2.9, 1.3), (0, 0, 0.95), 50)
    shot("portrait", (0.4, -1.15, 1.65), (0, 0, 1.5), 85)
    shot("back", (-1.0, 2.6, 1.3), (0, 0, 0.95), 50)

if EXPORT:
    for o in bpy.data.objects:
        if o.type == "MESH" and o.data.shape_keys:
            TargetService.bake_targets(o)
            if o.data.shape_keys:
                for kb in list(o.data.shape_keys.key_blocks): o.shape_key_remove(kb)
    # бюджет как у прежних моделей толпы (~26 тыс. треугольников): тело и халат упрощаем
    def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
    if LOD:   # мелочь вдали не видна
        for o in [o for o in bpy.data.objects if o.type == "MESH" and any(k in o.name for k in ("fletch", "plaque", "tiraz", "Cylinder", "Sphere") if k)]:
            if any(m and m.name in ("fletch", "plaque", "tiraz", "boss", "tassel") for m in o.data.materials): bpy.data.objects.remove(o, do_unlink=True)
        # маски MPFB применяем до объединения (иначе они срезали бы одежду)
        bpy.context.view_layer.objects.active = body
        for m in [m for m in body.modifiers if m.type == "MASK"]: bpy.ops.object.modifier_apply(modifier=m.name)
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    total = sum(tris(o) for o in meshes); budget = 3500 if LOD else 24000
    if total > budget:
        big = [o for o in meshes if tris(o) > (200 if LOD else 3000)]; rest = total - sum(tris(o) for o in big)
        ratio = max(0.04 if LOD else 0.2, (budget - rest) / max(1, sum(tris(o) for o in big)))
        for o in big:
            d = o.modifiers.new("dec", "DECIMATE"); d.ratio = ratio
            while o.modifiers[0].name != "dec": bpy.ops.object.modifier_move_up({"object": o}, modifier="dec") if False else o.modifiers.move(o.modifiers.find("dec"), 0)
            bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier="dec")
        print("DECIMATE", total, "->", sum(tris(o) for o in meshes), "ratio", round(ratio, 2))
    for b in rig.data.bones:
        if b.name == "head": b.name = "Head"
        if b.name == "Root": b.name = "root"
    for o in bpy.data.objects:
        for vg in getattr(o, "vertex_groups", []):
            if vg.name == "head": vg.name = "Head"
            if vg.name == "Root": vg.name = "root"
    rig.name = "Armature"
    if LOD:   # одним куском: меньше вызовов отрисовки; фактуры маленькие — вдали деталей не разглядеть
        bpy.ops.object.select_all(action="DESELECT")
        for o in bpy.data.objects:
            if o.type == "MESH": o.select_set(True)
        bpy.context.view_layer.objects.active = body; bpy.ops.object.join()
        for img in bpy.data.images:
            if img.size[0] > 256: img.scale(256, 256)
        print("LOD tris", tris(body), "materials", len(body.data.materials))
    out = os.path.join(OUT, KIND + ("_lod.glb" if LOD else ".glb"))
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_skins=True, export_animations=False, export_morph=False,
                              export_image_format="WEBP", export_image_quality=82,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
    print("EXPORTED", out, os.path.getsize(out))
print("DONE")
