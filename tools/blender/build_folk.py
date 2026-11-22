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
                      hair="short02", beard=["rehmanpolanski_beard_viking"], hem="calf", head="turban", tsize=1.45),
    "citizen_f": dict(g=F_, age=0.45, muscle=0.4, weight=0.5, race=race(0.55), skin="middleage_asian_female", tint=(0.92, 0.84, 0.76),
                      hair=None, beard=[], hem="ankle", head="veil", brow="eyebrow001"),
    "citizen_f2": dict(g=F_, age=0.3, muscle=0.4, weight=0.45, race=race(0.3), skin="young_caucasian_female", tint=(0.88, 0.78, 0.68),
                       hair=None, beard=[], hem="ankle", head="veil", brow="eyebrow001"),
    "porter": dict(g=M_, age=0.35, muscle=0.75, weight=0.5, race=race(0.5), skin="young_asian_male", tint=(0.8, 0.68, 0.58),
                   hair="short02", beard=["rehmanpolanski_beard_viking"], hem="knee", trousers=True, head="turban", tsize=1.3, props=["sack"]),   # short04 давал рваные чёрные пятна на висках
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
                     hair=None, beard=["rehmanpolanski_moustache_viking"], hem="knee", trousers=True, head="hat_fur", props=["quiver", "scabbard", "bowcase"]),
    "attacker_h": dict(g=M_, age=0.45, muscle=0.7, weight=0.55, race=race(0.9), skin="middleage_asian_male", tint=(0.84, 0.72, 0.6),
                       hair=None, beard=["rehmanpolanski_moustache_viking", "rehmanpolanski_beard_viking"], hem="knee", trousers=True, head="mongol_helm",
                       armor="vest", props=["quiver", "scabbard", "bowcase"]),
    # ГЕРОИ (облик — реконструкция; прижизненных изображений нет)
    # Карача-хаджиб — придворный чин хорезмшаха: высокий шарбуш с золотой бляхой спереди (как у сановников на керамике
    # и миниатюрах сельджукско-хорезмийского времени), богатый халат с тиразом, пояс с бляхами, сабля
    "karacha": dict(g=M_, age=0.68, muscle=0.55, weight=0.62, race=race(0.55), skin="middleage_asian_male", tint=(0.86, 0.76, 0.68),
                    hair="short02", beard=["rehmanpolanski_beard_viking", "rehmanpolanski_moustache_viking"], hem="ankle", head="sharbush",
                    tiraz=True, plaques=True, props=["scabbard"]),
    # Чагатай и Угэдэй — сыновья Чингиз-хана в походе: доспех до колен с позолотой, шлем с золотым венцом и султаном
    "prince": dict(g=M_, age=0.5, muscle=0.62, weight=0.55, race=race(0.92), skin="middleage_asian_male", tint=(0.86, 0.75, 0.64),
                   hair=None, beard=["rehmanpolanski_moustache_viking", "rehmanpolanski_beard_viking"], hem="knee", trousers=True, head="mongol_helm",
                   armor="vest", plaques=True, cape=True, props=["quiver", "scabbard", "bowcase"]),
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
    mat.use_backface_culling = False      # поверхность без толщины: с изнанки иначе тёмная плита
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
# Кожа под халатом: MakeHuman прячет тело под одеждой не везде, и при ходьбе грудь, плечи и верх рук проступали
# сквозь халат. Прячем туловище и верх рук целиком; открыт только вырез спереди (там рубаха или платок).
_dels = [m for m in body.modifiers if m.type == "MASK"]
for m in _dels: m.show_viewport = False
_dg = bpy.context.evaluated_depsgraph_get(); _ev = body.evaluated_get(_dg); _em = _ev.to_mesh()
_pos = [body.matrix_world @ v.co for v in _em.vertices]; _ev.to_mesh_clear()
for m in _dels: m.show_viewport = True
_elb = min((rig.matrix_world @ rig.data.bones[f"lowerarm_{s_}"].head_local).z for s_ in "lr")
_arm = {body.vertex_groups[n].index for n in ("upperarm_l", "upperarm_r") if n in body.vertex_groups}
_hide = []
for i, q in enumerate(_pos[:len(body.data.vertices)]):
    if not (pel.z - 0.02 < q.z < sh_z + 0.04): continue
    vneck = q.y < 0.0 and abs(q.x) < 0.075 and q.z > sh_z - 0.27
    if vneck: continue
    is_arm = any(g.group in _arm and g.weight > 0.3 for g in body.data.vertices[i].groups)
    if is_arm and q.z < _elb + 0.02: continue                     # предплечья и кисти видны
    if abs(q.x) > 0.16 and not is_arm: continue
    _hide.append(i)
_tg = body.vertex_groups.new(name="Delete.torso"); _tg.add(_hide, 1.0, "REPLACE")
_mk = body.modifiers.new("Delete.torso", "MASK"); _mk.vertex_group = "Delete.torso"; _mk.invert_vertex_group = True
while body.modifiers.find("Delete.torso") > 1: body.modifiers.move(body.modifiers.find("Delete.torso"), body.modifiers.find("Delete.torso") - 1)
print("TORSO skin hidden", len(_hide))
# нижняя рубаха под халатом: в вырезе запаха видна ткань, а не голая грудь (у женщин её закрывает покрывало)
if C.get("armor") != "vest":                                       # и у женщин: в вырезе халата под покрывалом видна грудь
    # рубаха — только клин выреза и вплотную к телу: шире и толще — она проступала сквозь халат белыми пятнами у ворота и на плечах
    us = skin_patch("undershirt", lambda p, n: p.y < 0.03 and sh_z - (0.28 if C["g"] > 0.5 else 0.2) < p.z < sh_z + 0.05 and abs(p.x) < (0.08 if C["g"] > 0.5 else 0.06) and n.y < -0.15,
                    0.0025,
                    tex_mat("shirt", LINEN, 0.9))
    bm = bmesh.new(); bm.from_mesh(us.data)                          # ровный край вместо «зубцов»
    bnd = [v for v in bm.verts if v.is_boundary]
    for _ in range(12): bmesh.ops.smooth_vert(bm, verts=bnd, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(us.data); bm.free()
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
# центр — середина между крайними точками, а не среднее: на лице вершин в разы больше, чем на затылке,
# и среднее уезжало к лицу — шапки, тюрбаны и шлемы сидели сдвинутыми вперёд и нависали над лбом козырьком
cx = (max(p.x for p in ring_pts) + min(p.x for p in ring_pts)) / 2; cy = (max(p.y for p in ring_pts) + min(p.y for p in ring_pts)) / 2
rx = max(abs(p.x - cx) for p in ring_pts) + 0.014; ry = max(abs(p.y - cy) for p in ring_pts) + 0.014
crown_h = top - band_z + 0.02
H = C["head"]
covered = H in ("headcloth", "turban", "hat_fur", "helmet", "mongol_helm", "sharbush")
if H == "headcloth":         # небольшая намотанная чалма-дастар с концом, свисающим за спину (вместо плоской «шапочки»)
    T = tex_mat("headcloth", LINEN, 0.95)
    bm_ = bmesh.new(); uvl = bm_.loops.layers.uv.new("UV"); ROWS, SEG = 22, 56; grid = []
    for jj in range(ROWS):
        v = jj / (ROWS - 1); z = band_z - 0.015 + v * crown_h * 1.3
        dome = math.cos(min(1.0, max(0.0, (v - 0.5) / 0.5)) * math.pi / 2) ** 0.6
        row = []
        for ii in range(SEG):
            th = 2 * math.pi * ii / SEG
            wrap = 0.08 * max(0.0, math.sin(2 * math.pi * v * 3.0 + th)) ** 0.6 - 0.02
            f_ = (1.06 + 0.12 * math.sin(math.pi * min(v, 0.75) / 0.75) + wrap * min(1.0, (1 - v) * 1.6)) * dome
            row.append(bm_.verts.new((cx + math.cos(th) * rx * f_, cy + math.sin(th) * ry * f_, z)))
        grid.append(row)
    for jj in range(ROWS - 1):
        for ii in range(SEG):
            k2 = (ii + 1) % SEG; fc = bm_.faces.new((grid[jj][ii], grid[jj][k2], grid[jj + 1][k2], grid[jj + 1][ii]))
            for lp, (uu, vv) in zip(fc.loops, ((ii / SEG, jj / ROWS), ((ii + 1) / SEG, jj / ROWS), ((ii + 1) / SEG, (jj + 1) / ROWS), (ii / SEG, (jj + 1) / ROWS))): lp[uvl].uv = (uu * 4, vv * 2)
    tp = bm_.verts.new((cx, cy, band_z - 0.015 + crown_h * 1.3 + 0.003))
    for ii in range(SEG): bm_.faces.new((grid[-1][ii], grid[-1][(ii + 1) % SEG], tp))
    me = bpy.data.meshes.new("headcloth"); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new("headcloth", me); bpy.context.collection.objects.link(o); me.materials.append(T)
    for p_ in me.polygons: p_.use_smooth = True
    rigged(o, {"head": 1.0})
    # конец ткани за спиной
    bm_ = bmesh.new(); W2 = 0.07; L2 = 0.24
    pts = [Vector((cx + 0.02, cy + ry * 1.05 + 0.01 * u, band_z + 0.01 - L2 * u)) for u in [k / 5 for k in range(6)]]
    vs = [(bm_.verts.new(p + Vector((-W2 / 2 * (1 - 0.3 * k / 5), 0, 0))), bm_.verts.new(p + Vector((W2 / 2 * (1 - 0.3 * k / 5), 0, 0)))) for k, p in enumerate(pts)]
    for k in range(5): bm_.faces.new((vs[k][0], vs[k][1], vs[k + 1][1], vs[k + 1][0]))
    me = bpy.data.meshes.new("headcloth_tail"); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new("headcloth_tail", me); bpy.context.collection.objects.link(o); me.materials.append(T)
    rigged(o, {"head": 0.4, "neck_01": 0.6})
elif H == "turban":          # тюрбан: одна полоса ткани, намотанная по спирали; витки наползают друг на друга
    T = tex_mat("turban", LINEN, 0.95)
    bm_ = bmesh.new(); uvl = bm_.loops.layers.uv.new("UV"); ROWS, SEG = 28, 56; grid = []
    for j in range(ROWS):
        v = j / (ROWS - 1)
        z = band_z - 0.02 + v * crown_h * C.get("tsize", 1.95)
        dome = math.cos(min(1.0, max(0.0, (v - 0.55) / 0.45)) * math.pi / 2) ** 0.55   # округлый верх, без плоской «крышки»
        row = []
        for i in range(SEG):
            th = 2 * math.pi * i / SEG
            # два слоя витков под углом друг к другу — так ложится намотанная полоса ткани
            wrap = 0.075 * max(math.sin(2 * math.pi * v * 3.2 + th), math.sin(2 * math.pi * v * 3.2 - th * 0.8 + 1.7) * 0.85)
            fold = 0.01 * math.sin(th * 9 + v * 13)
            f_ = (1.01 + 0.08 * math.sin(math.pi * min(v, 0.85) / 0.85) + (wrap * 0.8 + fold) * min(1.0, (1 - v) * 2.2)) * dome   # плотно по голове
            row.append(bm_.verts.new((cx + math.cos(th) * rx * f_, cy + math.sin(th) * ry * f_, z)))
        grid.append(row)
    for j in range(ROWS - 1):
        for i in range(SEG):
            k = (i + 1) % SEG
            fc = bm_.faces.new((grid[j][i], grid[j][k], grid[j + 1][k], grid[j + 1][i]))
            for lp, (uu, vv) in zip(fc.loops, ((i / SEG, j / ROWS), ((i + 1) / SEG, j / ROWS), ((i + 1) / SEG, (j + 1) / ROWS), (i / SEG, (j + 1) / ROWS))): lp[uvl].uv = (uu * 4, vv * 3)
    top = bm_.verts.new((cx, cy, band_z - 0.02 + crown_h * C.get("tsize", 1.95) + 0.004))
    for i in range(SEG): bm_.faces.new((grid[-1][i], grid[-1][(i + 1) % SEG], top))
    me = bpy.data.meshes.new("turban"); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new("turban", me); bpy.context.collection.objects.link(o); me.materials.append(T)
    for p_ in me.polygons: p_.use_smooth = True
    rigged(o, {"head": 1.0})
elif H == "hat_fur" and KIND == "noble":   # знать: высокий войлочный колпак с отворотом
    FELT = tex_mat("hat", os.path.join(GTEX, "felt_col.png"), 0.95)
    lathe("hat", [(1.0, 0.0), (1.0, crown_h * 0.35), (0.96, crown_h * 0.8), (0.82, crown_h * 1.2), (0.55, crown_h * 1.45), (0.2, crown_h * 1.55), (0.0, crown_h * 1.57)],
          cx, cy, rx * 0.99, ry * 0.99, band_z, FELT)
    lathe("hat_brim", [(1.0, -0.004), (1.07, 0.0), (1.12, 0.03), (1.12, 0.055), (1.06, 0.06)], cx, cy, rx * 0.99, ry * 0.99, band_z, tex_mat("fur", os.path.join(GTEX, "fur_col.png"), 1.0))
elif H == "hat_fur":         # монгольская шапка по миниатюрам: округлая тулья с шариком наверху, поля загнуты вверх
    FELT = tex_mat("hat", os.path.join(GTEX, "felt_col.png"), 0.95)
    lathe("hat", [(1.0, 0.0), (1.0, crown_h * 0.3), (0.95, crown_h * 0.7), (0.78, crown_h * 1.0), (0.48, crown_h * 1.15), (0.0, crown_h * 1.2)],
          cx, cy, rx * 0.99, ry * 0.99, band_z, FELT)
    lathe("hat_brim", [(1.0, -0.006), (1.1, 0.0), (1.16, 0.03), (1.15, 0.05), (1.08, 0.052)], cx, cy, rx * 0.99, ry * 0.99, band_z, tex_mat("fur", os.path.join(GTEX, "fur_col.png"), 1.0))
    o = prim("sphere", (cx, cy, band_z + crown_h * 1.2 + 0.012), (0.014, 0.014, 0.014)); piece(o, "head", flat("helm_band", (0.55, 0.42, 0.2), 0.35, 0.85))
    # волосы петлями за ушами (как у монголов на миниатюрах)
    HAIR = flat("hair", (0.05, 0.04, 0.035), 0.6)
    for sx in (-1, 1):     # коса, сложенная петлёй за ухом: гладкий жгут с перехватами, как на миниатюрах
        c0 = Vector((cx + sx * rx * 0.93, cy + ry * 0.55, band_z - 0.085))
        bm_ = bmesh.new(); prev = None; first = None; M = 28
        for k in range(M + 1):
            t = 2 * math.pi * k / M
            c = c0 + Vector((sx * 0.004 * math.cos(t), 0.022 * math.sin(t), 0.03 * math.cos(t)))
            tg = Vector((-sx * 0.004 * math.sin(t), 0.022 * math.cos(t), -0.03 * math.sin(t))).normalized()
            n1 = tg.cross(Vector((1, 0, 0))).normalized(); n2 = tg.cross(n1).normalized()
            r = 0.0075 * (0.85 + 0.15 * math.cos(t * 7))                 # перехваты плетения
            ring = [bm_.verts.new(c + (n1 * math.cos(a) + n2 * math.sin(a)) * r) for a in [2 * math.pi * q / 6 for q in range(6)]]
            if prev:
                for q in range(6): bm_.faces.new((prev[q], prev[(q + 1) % 6], ring[(q + 1) % 6], ring[q]))
            prev = ring
        me = bpy.data.meshes.new("hair_loop"); bm_.to_mesh(me); bm_.free()
        o = bpy.data.objects.new("hair_loop", me); bpy.context.collection.objects.link(o); me.materials.append(HAIR)
        for p_ in me.polygons: p_.use_smooth = True
        rigged(o, {"head": 1.0})
elif H == "sharbush":       # шарбуш: высокая шапка с меховой опушкой, спереди — треугольная золотая бляха
    FELT = tex_mat("hat", os.path.join(GTEX, "felt_col.png"), 0.95)
    lathe("hat", [(1.0, 0.0), (1.0, crown_h * 0.4), (0.98, crown_h * 0.9), (0.92, crown_h * 1.45), (0.8, crown_h * 1.85), (0.55, crown_h * 2.05), (0.0, crown_h * 2.12)],
          cx, cy, rx * 1.0, ry * 1.0, band_z, FELT)
    lathe("hat_brim", [(1.0, -0.006), (1.09, 0.0), (1.12, 0.03), (1.1, 0.055), (1.03, 0.06)], cx, cy, rx, ry, band_z, tex_mat("fur", os.path.join(GTEX, "fur_col.png"), 1.0))
    GOLDP = flat("plaque", (0.8, 0.62, 0.25), 0.3, 0.9)
    fy = cy - ry * 1.02                                                  # перёд шапки (лицо смотрит в −Y)
    bm_ = bmesh.new(); tri = [bm_.verts.new(v) for v in ((cx - 0.045, fy - 0.004, band_z + 0.05), (cx + 0.045, fy - 0.004, band_z + 0.05), (cx, fy + 0.012, band_z + crown_h * 1.6))]
    bm_.faces.new(tri); me = bpy.data.meshes.new("sharbush_plate"); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new("sharbush_plate", me); bpy.context.collection.objects.link(o); me.materials.append(GOLDP)
    o.modifiers.new("solid", "SOLIDIFY").thickness = 0.004
    rigged(o, {"head": 1.0})
    o = prim("sphere", (cx, fy - 0.006, band_z + crown_h * 0.9), (0.012, 0.006, 0.012)); piece(o, "head", flat("gem", (0.5, 0.05, 0.08), 0.2, 0.2))
elif H == "helmet":          # кипчакский сфероконический шлем со шпилем и кольчужная бармица
    ST = tex_mat("helmet", os.path.join(GTEX, "steel_col.png"), 0.35, 0.8)
    # по размеру головы: обод плотно над бровями, бармица короткая и почти без раструба (раньше — «ведро» до плеч)
    hh = crown_h * 1.15 + 0.04      # высота шлема от головы: прежний был на 2–3 см шире и выше головы
    lathe("helmet", [(1.0, -0.005), (1.0, 0.02), (0.96, hh * 0.25), (0.86, hh * 0.45), (0.68, hh * 0.62), (0.45, hh * 0.76), (0.24, hh * 0.88), (0.1, hh * 0.95), (0.0, hh)],
          cx, cy, rx * 0.97, ry * 0.97, band_z, ST)
    lathe("helm_spike", [(1.0, 0.0), (0.6, 0.02), (0.2, 0.05), (0.0, 0.07)], cx, cy, 0.01, 0.01, band_z + hh - 0.006, ST)
    # бармица и назатыльник — мягкая кольчуга: сужаются к шее, а не висят от края шлема плитой
    curtain("aventail", cx, cy, rx * 0.96, ry * 0.96, band_z - 0.004, 0.09, -0.1, tex_mat("mail", os.path.join(GTEX, "mail_col.png"), 0.55, 0.45), arc=245)   # закрывает бока головы (уши под кольчугой)
    # коса из-под шлема по спине (как на кипчакских изваяниях)
    HAIR = flat("hair", (0.05, 0.04, 0.035), 0.6)
    nk = rig.matrix_world @ rig.data.bones["neck_01"].head_local
    # жгут с перехватами плетения (раньше — цепочка шариков, похожая на бусы)
    pts = [Vector((cx, cy + ry * 0.95 + 0.01 * k / 2, band_z - 0.06 - 0.016 * k)) for k in range(19)]
    bm_ = bmesh.new(); NS = 8; rings_ = []
    for k, c in enumerate(pts):
        r = (0.014 - 0.006 * k / 18) * (1 + 0.2 * abs(math.sin(k * 1.9)))
        rings_.append([bm_.verts.new(c + Vector((math.cos(2 * math.pi * i / NS) * r, math.sin(2 * math.pi * i / NS) * r * 0.8, 0))) for i in range(NS)])
    for k in range(len(rings_) - 1):
        for i in range(NS): bm_.faces.new((rings_[k][i], rings_[k][(i + 1) % NS], rings_[k + 1][(i + 1) % NS], rings_[k + 1][i]))
    bm_.faces.new(rings_[-1]); bmesh.ops.recalc_face_normals(bm_, faces=bm_.faces)
    me = bpy.data.meshes.new("braid"); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new("braid", me); bpy.context.collection.objects.link(o); me.materials.append(HAIR)
    for p_ in me.polygons: p_.use_smooth = True
    vh = o.vertex_groups.new(name="head"); vn = o.vertex_groups.new(name="neck_01"); vs = o.vertex_groups.new(name="spine_03")
    for k in range(len(rings_)):
        t = k / (len(rings_) - 1); idx = [k * NS + i for i in range(NS)]
        wh = max(0.0, 1 - t * 4); ws = max(0.0, min(1.0, (t - 0.35) / 0.4)); wn = max(0.0, 1 - wh - ws)
        if wh: vh.add(idx, wh, "REPLACE")
        if wn: vn.add(idx, wn, "REPLACE")
        if ws: vs.add(idx, ws, "REPLACE")
    o.parent = rig; a_ = o.modifiers.new("arm", "ARMATURE"); a_.object = rig
elif H == "mongol_helm":     # по миниатюрам альбомов Дица: округлая чаша с венцом, шпиль с красным султаном, бармица до плеч
    ST = tex_mat("helm", os.path.join(GTEX, "steel_col.png"), 0.4, 0.75)
    hh = crown_h * 0.9 + 0.03                                        # высота чаши над венцом — по голове, без «пули»
    lathe("helm", [(1.0, -0.006), (1.0, 0.022), (0.985, 0.05), (0.95, hh * 0.45), (0.86, hh * 0.65), (0.7, hh * 0.82), (0.48, hh * 0.94), (0.22, hh * 0.99), (0.0, hh)],
          cx, cy, rx * 0.99, ry * 0.99, band_z, ST)
    lathe("helm_band", [(1.015, -0.009), (1.03, -0.002), (1.03, 0.02), (1.015, 0.028)], cx, cy, rx * 0.99, ry * 0.99, band_z, flat("helm_band", (0.55, 0.42, 0.2), 0.35, 0.85))
    tip = band_z + hh
    lathe("helm_spike", [(1.0, 0.0), (0.8, 0.01), (0.4, 0.028), (0.15, 0.048), (0.0, 0.06)], cx, cy, 0.014, 0.014, tip - 0.006, ST)
    # султан: пучок красного конского волоса из шпиля, отходит назад и свисает (раньше — конус, висевший над шлемом)
    PLM = flat("tassel", (0.45, 0.06, 0.05), 1.0)
    base = Vector((cx, cy, tip + 0.05))
    bm_ = bmesh.new()
    for k in range(30):                                              # пряди: вверх из втулки, затем дугой назад и вниз
        a = 2 * math.pi * k / 30 + 0.3 * math.sin(k * 2.3); spread = Vector((math.sin(a) * 0.55, math.cos(a) * 0.4, 0))
        L = 0.1 + 0.05 * ((k * 7) % 5) / 4
        prev = None
        for j in range(7):
            u = j / 6
            c = base + Vector((0, 0, 0.03 * math.sin(u * math.pi * 0.8))) + (Vector((0, 1, 0)) * 0.8 + spread) * L * u + Vector((0, 0, -L * 0.75 * u * u))
            r = 0.0065 * (1 - 0.75 * u) + 0.002
            ring = [bm_.verts.new(c + Vector((math.cos(t) * r, 0, math.sin(t) * r))) for t in (0, 2.1, 4.2)]
            if prev:
                for q in range(3): bm_.faces.new((prev[q], prev[(q + 1) % 3], ring[(q + 1) % 3], ring[q]))
            prev = ring
    me = bpy.data.meshes.new("plume"); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new("plume", me); bpy.context.collection.objects.link(o); me.materials.append(PLM)
    for p_ in me.polygons: p_.use_smooth = True
    rigged(o, {"head": 1.0})
    curtain("neckguard", cx, cy, rx * 0.98, ry * 0.98, band_z - 0.004, 0.12, -0.12, tex_mat("helm_rim", os.path.join(GTEX, "mail_col.png"), 0.7, 0.15), arc=240, rows=4)
elif H == "veil":            # платок-палантин по образцу обычного: ткань натянута вокруг головы и тела, а не повторяет кожу
    # На голове — по форме головы с запасом под волосы, у лица — овальное окно (лоб до бровей, щёки и подбородок закрыты),
    # от ушей к плечам ткань расходится конусом, ниже плеч свободно висит поверх халата мягкими вертикальными складками.
    # Размеры каждого уровня берутся по самой фигуре (с запасом), поэтому халат и грудь сквозь ткань не проступают.
    SC = flat("scarf", (0.85, 0.82, 0.74), 0.85); SC.use_backface_culling = False
    dels = [m for m in body.modifiers if m.type == "MASK"]
    for m in dels: m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get(); evb = body.evaluated_get(dg); emb = evb.to_mesh()
    allp = [body.matrix_world @ v.co for v in emb.vertices]; evb.to_mesh_clear()
    for m in dels: m.show_viewport = True
    evk = kim.evaluated_get(dg); emk = evk.to_mesh(); kimp = [kim.matrix_world @ v.co for v in emk.vertices]; evk.to_mesh_clear()   # халат толще кожи
    head_top = max(p.z for p in hv)
    chin_z = eye.z - 0.13; brow_z = eye.z + 0.03; ear_z = eye.z - 0.03
    bot_z = sh_z - 0.3                                                    # сзади платок длиннее (до лопаток и ниже)
    front_bot = sh_z - 0.17                                               # спереди — до середины груди: руки остаются снаружи
    def extents(z, torso):
        pts = [p for p in ((allp + kimp) if torso else hv) if abs(p.z - z) < 0.012 and (not torso or abs(p.x) < 0.19)]
        if not pts: return None
        if torso:                                   # ширина — вместе с верхом рукавов (палантин закрывает и плечи, и верх рук)
            wide = [p for p in kimp if abs(p.z - z) < 0.015 and abs(p.x) < 0.36]   # накидка поверх рук целиком
            xs = [p.x for p in (wide or pts)]
            return (min(xs), max(xs), min(p.y for p in pts), max(p.y for p in pts))
        return (min(p.x for p in pts), max(p.x for p in pts), min(p.y for p in pts), max(p.y for p in pts))
    he_ = extents(band_z, False)
    HEAD_EXT = (he_[0] - 0.016, he_[1] + 0.016, he_[2] - 0.014, he_[3] + 0.026)   # запас: волосы под тканью, узел на затылке
    NZ, NA = 46, 64
    zs = [head_top + 0.006 - (head_top + 0.006 - bot_z) * (k / (NZ - 1)) ** 1.15 for k in range(NZ)]   # верхнее кольцо — не точка (без вмятины)
    sh_ext = extents(sh_z - 0.01, True)
    rings = []; prev = None
    for z in zs:
        if z >= ear_z:                                                    # голова: купол над эллипсом головы (с запасом под волосы)
            hx0, hx1, hy0, hy1 = HEAD_EXT
            dome_h = head_top + 0.01 - band_z
            k_ = 1.0 if z <= band_z else math.sqrt(max(0.0, 1 - ((z - band_z) / dome_h) ** 2))
            hcx, hcy = (hx0 + hx1) / 2, (hy0 + hy1) / 2
            ext = (hcx - (hcx - hx0) * k_, hcx + (hx1 - hcx) * k_, hcy - (hcy - hy0) * k_, hcy + (hy1 - hcy) * k_)
        elif z >= sh_z - 0.01:                                            # от ушей к плечам — конус (шея не облегается)
            t = (ear_z - z) / max(0.02, ear_z - (sh_z - 0.01)); t = t ** 1.9          # вогнуто: вдоль шеи, расходится у плеч
            se = (sh_ext[0] - 0.03, sh_ext[1] + 0.03, sh_ext[2] - 0.022, sh_ext[3] + 0.045)   # поверх верха рукавов (как у палантина)
            ext = tuple(he_ * (1 - t) + se_ * t for he_, se_ in zip(hext, se))   # hext — эллипс головы на уровне ушей
        else:                                                             # ниже плеч: висит поверх халата, не уже, чем на плечах
            e = extents(z, True) or prev
            se = rings[-1][1]
            ext = (min(e[0] - 0.035, se[0]), max(e[1] + 0.035, se[1]), min(e[2] - 0.018, se[2] + 0.003), max(e[3] + 0.022, se[3] - 0.004))   # поверх рук и халата, с отступом
        if z >= ear_z: hext = ext
        prev = ext; rings.append((z, ext))
    # размеры по высоте сглажены: ткань не повторяет каждую выпуклость фигуры (иначе — горизонтальные «ступени»)
    for _ in range(6):
        sm = [r for r in rings]
        for k in range(1, len(rings) - 1):
            if rings[k][0] < ear_z:
                sm[k] = (rings[k][0], tuple((a + 2 * b + c) / 4 for a, b, c in zip(rings[k - 1][1], rings[k][1], rings[k + 1][1])))
        rings = sm
    def hem_cf(cf):                                                       # высота нижнего края: cf = 1 спереди, −1 сзади
        # спереди посередине ниже, по бокам короче, сзади длиннее; переход — по квадрату (у боков край почти горизонтален),
        # иначе сбоку торчали два острых угла, а длинная спинка была видна ребром серой полоской
        # спереди у рук край не выше прежнего (иначе рукав на шаге протыкал кромку)
        return sh_z - 0.14 - (0.115 * cf ** 1.3 if cf > 0 else 0.15 * cf * cf)
    def hem_z(co):                                                        # то же по точке (для участков халата под платком)
        dxy = Vector((co.x - cx, co.y - cy, 0)); r_ = dxy.length or 1.0
        return hem_cf(-(co.y - cy) / r_)
    RZ0 = [r_[0] for r_ in rings]
    def ring_ext(z):                                                      # эллипс на любой высоте — между соседними кольцами
        if z >= RZ0[0]: return rings[0][1]
        if z <= RZ0[-1]: return rings[-1][1]
        for k in range(len(RZ0) - 1):
            if RZ0[k] >= z >= RZ0[k + 1]:
                t = (RZ0[k] - z) / max(1e-6, RZ0[k] - RZ0[k + 1])
                return tuple(a * (1 - t) + b * t for a, b in zip(rings[k][1], rings[k + 1][1]))
    # Сетка: выше плеч — общие кольца, ниже — у каждого столбца свои ML уровней от плеч ровно до линии края.
    # Раньше край получался удалением целых клеток сетки: он шёл ступеньками между кольцами разной ширины и
    # сбоку читался как пила, а там, где край резко опускается к длинной спинке, торчала серая щепка изнанки.
    z_split = sh_z - 0.06; ML = 12
    zs_up = [z for z in RZ0 if z > z_split + 0.004] + [z_split]
    bm_ = bmesh.new(); grid = []
    zc, hz = (brow_z + chin_z) / 2, (brow_z - chin_z) / 2
    nexp = 2.0                                                            # мягкий овал, без углов на плечах
    dirs = []
    for i in range(NA):
        a = 2 * math.pi * i / NA - math.pi / 2                             # i=0 — спереди (лицо смотрит в −Y)
        c, s_ = math.cos(a), math.sin(a)
        px = math.copysign(abs(c) ** (2 / nexp), c); py = math.copysign(abs(s_) ** (2 / nexp), s_)
        dirs.append((a, px, py, hem_cf(-py / (math.hypot(px, py) or 1.0))))
    nrows = len(zs_up) + ML
    for k in range(nrows):
        row = []
        for i, (a, px, py, hz_i) in enumerate(dirs):
            z = zs_up[k] if k < len(zs_up) else z_split - (z_split - hz_i) * ((k - len(zs_up) + 1) / ML)
            x0, x1, y0, y1 = ring_ext(z)
            cxk, cyk = (x0 + x1) / 2, (y0 + y1) / 2; ax, ay = (x1 - x0) / 2, (y1 - y0) / 2
            tf = max(0.0, min(1.0, (chin_z - 0.01 - z) / 0.16))            # складки — от подбородка вниз
            # складки неровные, как у настоящей ткани: две волны разной частоты, глубина растёт книзу
            dg_ = (chin_z - z) * 16                                          # складки идут наискосок от головы к плечам
            fold = 1 + tf * (0.065 * (0.5 + 0.5 * math.sin(a * 7 + 0.7 + dg_)) ** 1.5 + 0.04 * (0.5 + 0.5 * math.sin(a * 13 + 2.1 - dg_ * 0.6)) ** 2) * (0.7 + 0.3 * math.sin(a * 3 + 1.3))
            row.append(bm_.verts.new((cxk + ax * px * fold, cyk + ay * py * fold, z)))
        grid.append(row)
    def in_face(v):                                                       # окно для лица — овал спереди
        q = v.co
        return q.y < cy and chin_z < q.z < brow_z and ((q.x - cx) / (rx * 0.72)) ** 2 + ((q.z - zc) / hz) ** 2 < 1.0
    for k in range(len(grid) - 1):
        for i in range(NA):
            j = (i + 1) % NA; quad = (grid[k][i], grid[k][j], grid[k + 1][j], grid[k + 1][i])
            if sum(in_face(v) for v in quad) >= 2: continue
            bm_.faces.new(quad)
    top = bm_.verts.new((cx, cy + 0.005, head_top + 0.01))
    for i in range(NA): bm_.faces.new((grid[0][i], grid[0][(i + 1) % NA], top))
    bmesh.ops.delete(bm_, geom=[v for v in bm_.verts if not v.link_faces], context="VERTS")
    bmesh.ops.recalc_face_normals(bm_, faces=bm_.faces)
    bnd = [v for v in bm_.verts if v.is_boundary and v.co.z > chin_z - 0.02]
    for _ in range(10): bmesh.ops.smooth_vert(bm_, verts=bnd, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)   # ровный овал у лица
    me = bpy.data.meshes.new("scarf"); bm_.to_mesh(me); bm_.free()
    cp = bpy.data.objects.new("scarf", me); bpy.context.collection.objects.link(cp); me.materials.append(SC)
    for p_ in me.polygons: p_.use_smooth = True
    # (симуляция ткани проверена: тонкая оболочка халата пропускает ткань, она проваливается или сбивается комом —
    #  поэтому форма строится, а не симулируется)
    sim = me
    # Веса костей: платок двигается так же, как халат под ним — ниже подбородка веса берутся от ближайших точек халата
    # (все кости, включая руки) и сглаживаются по поверхности платка; голова и лицо — к голове. Тогда при любом движении
    # платок и халат смещаются одинаково и не проходят друг сквозь друга (раньше рукав резал край платка при махе руки).
    from mathutils import kdtree
    for g in list(cp.vertex_groups): cp.vertex_groups.remove(g)
    kgi = {g.index: g.name for g in kim.vertex_groups}
    kd = kdtree.KDTree(len(kimp))
    for i, co in enumerate(kimp): kd.insert(co, i)
    kd.balance()
    W = []
    for v in sim.vertices:
        q = cp.matrix_world @ v.co
        acc = {}
        if q.z > chin_z + 0.01: acc = {"head": 1.0}
        else:
            for co, i, d in kd.find_n(q, 10):
                if i >= len(kim.data.vertices): continue
                for g in kim.data.vertices[i].groups:
                    n = kgi.get(g.group)
                    if n and not n.startswith(("Delete", "helper", "joint")): acc[n] = acc.get(n, 0.0) + g.weight / (d + 0.02)
            blend = max(0.0, min(1.0, (q.z - (chin_z - 0.07)) / 0.08))        # от подбородка к шее — плавно с головой
            tot = sum(acc.values()) or 1.0
            acc = {n: w / tot * (1 - blend) for n, w in acc.items()}
            if blend > 0: acc["head"] = acc.get("head", 0) + blend
        W.append(acc)
    # сглаживание весов по соседям (без рывков и «крыльев»)
    nbr = [[] for _ in sim.vertices]
    for e in sim.edges: a_, b_ = e.vertices; nbr[a_].append(b_); nbr[b_].append(a_)
    for _ in range(8):
        W2 = []
        for i, w in enumerate(W):
            if (cp.matrix_world @ sim.vertices[i].co).z > chin_z + 0.01 or not nbr[i]: W2.append(w); continue
            acc = {n: x * 0.5 for n, x in w.items()}
            for j in nbr[i]:
                for n, x in W[j].items(): acc[n] = acc.get(n, 0) + x * 0.5 / len(nbr[i])
            W2.append(acc)
        W = W2
    vg = {}
    for i, w in enumerate(W):
        tot = sum(w.values()) or 1.0
        for n, x in w.items():
            if x / tot < 0.01: continue
            if n not in vg: vg[n] = cp.vertex_groups.new(name=n)
            vg[n].add([i], x / tot, "REPLACE")
    cp.parent = rig; arm_ = cp.modifiers.new("arm", "ARMATURE"); arm_.object = rig
    sol = cp.modifiers.new("thick", "SOLIDIFY"); sol.thickness = 0.004; sol.offset = 1.0
    while cp.modifiers[0].name != "thick": cp.modifiers.move(cp.modifiers.find("thick"), 0)
    # Под платком халат и рубаха не видны — убираем их участки, закрытые платком с запасом 4 см от его края:
    # иначе при ходьбе плечи и спина халата проходили сквозь ткань платка. Рукава (веса рук) не трогаем.
    RZ = [r_[0] for r_ in rings]
    def ring_at(z):                                                       # эллипс накидки на высоте z
        k = min(range(len(RZ)), key=lambda i: abs(RZ[i] - z)); return rings[k][1]
    def hidden_under(co, groups_of):
        # всё, что внутри накидки глубже 3 см от её края (по её форме), — и туловище, и верх рукавов: платок двигается
        # вместе с халатом, поэтому скрытое остаётся под тканью и не прокалывает её при движении рук
        if not (hem_z(co) + 0.03 < co.z < ear_z): return False
        x0, x1, y0, y1 = ring_at(co.z)
        ax_, ay_ = (x1 - x0) / 2 - 0.03, (y1 - y0) / 2 - 0.03
        if ax_ <= 0 or ay_ <= 0: return False
        return ((co.x - (x0 + x1) / 2) / ax_) ** 2 + ((co.y - (y0 + y1) / 2) / ay_) ** 2 < 1.0
    for ob in [kim] + [o for o in bpy.data.objects if o.name.startswith("undershirt")]:
        gi_ = {g.index: g.name for g in ob.vertex_groups}
        bmh = bmesh.new(); bmh.from_mesh(ob.data); dl = bmh.verts.layers.deform.active
        gone = [v for v in bmh.verts if hidden_under(ob.matrix_world @ v.co, {gi_.get(k, ""): w for k, w in (v[dl].items() if dl else [])})]
        bmesh.ops.delete(bmh, geom=gone, context="VERTS"); bmh.to_mesh(ob.data); bmh.free()
        print("HIDDEN under scarf", ob.name, len(gone))
if covered and hair:
    # Готовая причёска MakeHuman — полупрозрачные пряди: под убором её сжатые края рвались на чёрные клочья.
    # Вместо неё — коротко стриженный край волос: затылок и виски под убором (уши и лицо не трогаем).
    old = bpy.data.materials.get("hair")
    if old: old.name = "hair_mh"                                       # материал прядей с прозрачностью больше не нужен
    HC = flat("hair", (0.24, 0.24, 0.23) if C.get("grey") else (0.06, 0.05, 0.04), 0.8)   # седина — серая, не белое пятно   # имя «hair» — его цвет задаёт палитра в игре
    bpy.data.objects.remove(hair, do_unlink=True); hair = None
    for o in bpy.data.objects:                                         # коса из-под шлема и петли кос — тем же цветом волос
        if o.type == "MESH":
            for k_, m_ in enumerate(o.data.materials):
                if m_ is old: o.data.materials[k_] = HC
    ear_x = rx - 0.03                       # дальше от середины — ухо
    def crop(p, n):
        if p.z > band_z + 0.004: return False                                     # под убором не видно
        dx = abs(p.x - cx)
        if dx > ear_x and eye.z - 0.065 < p.z < eye.z + 0.03 and cy - 0.035 < p.y < cy + 0.05: return False   # ухо
        nape = p.y > cy + 0.035 and p.z > eye.z - 0.095                             # затылок до шеи (за ухом не торчит пластиной)
        temple = dx > rx * 0.7 and p.y > cy - ry * 0.45 and p.z > eye.z + 0.005    # виски над ушами
        return nape or temple
    # Стриженый край волос отдельной оболочкой читался как пластина за ухом. Мужчины Средней Азии под чалмой
    # и шапкой обычно брили голову — под убором оставляем бритый затылок (crop и HC — только для косы/петель)
if H in ("helmet", "mongol_helm"):
    # уши под бармицей и назатыльником: кольчуга их закрывает, иначе ухо выходило за край
    # координаты — итоговой формы тела (после подгонки MakeHuman под возраст и комплекцию), маски на время выключены
    dels = [m for m in body.modifiers if m.type == "MASK"]
    for m in dels: m.show_viewport = False
    dg = bpy.context.evaluated_depsgraph_get(); ev = body.evaluated_get(dg); em = ev.to_mesh()
    pos = [body.matrix_world @ v.co for v in em.vertices]; ev.to_mesh_clear()
    for m in dels: m.show_viewport = True
    ears = body.vertex_groups.new(name="Delete.ears")
    ears.add([i for i, q in enumerate(pos) if i < len(body.data.vertices) and abs(q.x - cx) > rx - 0.03 and eye.z - 0.07 < q.z < eye.z + 0.035
              and cy - 0.04 < q.y < cy + 0.06], 1.0, "REPLACE")
    print("EARS hidden", len(ears.id_data.data.vertices) and sum(1 for v in body.data.vertices if any(g.group == ears.index for g in v.groups)))
    mk = body.modifiers.new("Delete.ears", "MASK"); mk.vertex_group = "Delete.ears"; mk.invert_vertex_group = True
    while body.modifiers.find("Delete.ears") > 1: body.modifiers.move(body.modifiers.find("Delete.ears"), body.modifiers.find("Delete.ears") - 1)

# ---------- доспех ----------
if C.get("armor"):
    name = "vest" if C["armor"] == "vest" else "lamellar"
    LAM = tex_mat(name, os.path.join(GTEX, "mongol_lamellar_col.png" if C["armor"] == "vest" else "lamellar_col.png"), 0.45, 0.6)
    # монгольский доспех (по миниатюрам) — пластинчатый халат до колен; кипчакский — короткий, до бёдер
    lo = 0.52 if C["armor"] == "vest" else pel.z - 0.16
    wd = 0.34 if C["armor"] == "vest" else 0.24
    cl = cloth_patch(kim, "cuirass", lambda p: lo < p.z < sh_z + 0.03 and abs(p.x) < wd, 0.014, LAM)
    ri = {g.index: g.name for g in cl.vertex_groups}
    bm_ = bmesh.new(); bm_.from_mesh(cl.data); dl = bm_.verts.layers.deform.active
    drop = [v for v in bm_.verts if dl and sum(w for g2, w in v[dl].items() if ri.get(g2, "").startswith(("upperarm", "lowerarm", "hand"))) > 0.35]
    bmesh.ops.delete(bm_, geom=drop, context="VERTS"); bm_.to_mesh(cl.data); bm_.free()
    if C["armor"] == "vest":   # доспех застёгнут: под вырезом халата — пластины, а не голая грудь
        skin_patch("chestguard", lambda p, n: p.y < 0.02 and sh_z - 0.3 < p.z < sh_z + 0.02 and abs(p.x) < 0.13 and n.y < -0.2, 0.03, LAM)

if C.get("cape"):            # знак сана: шёлковый плащ на плечах и спине, до колен, поверх доспеха
    neck = rig.matrix_world @ rig.data.bones["neck_01"].head_local
    def capef(p, n):
        if p.z > neck.z + 0.02 or p.z < 0.5: return False
        if p.y > 0.0: return abs(p.x) < 0.3                                         # спина
        return p.z > sh_z - 0.08 and abs(p.x) > 0.06 and abs(p.x) < 0.3              # плечи спереди
    cp = skin_patch("cape", capef, 0.075, tex_mat("cape", os.path.join(GTEX, "kaftan_col.png"), 0.6))
    bm = bmesh.new(); bm.from_mesh(cp.data)
    for _ in range(4): bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bnd = [v for v in bm.verts if v.is_boundary]
    for _ in range(10): bmesh.ops.smooth_vert(bm, verts=bnd, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(cp.data); bm.free()
    for p_ in cp.data.polygons: p_.use_smooth = True

# ---------- снаряжение: формы по миниатюрам и находкам ----------
LEATH = flat("gear_leather", (0.22, 0.13, 0.07), 0.6)
DLEATH = flat("gear_dark", (0.1, 0.07, 0.05), 0.55)
FIT = flat("gear_fit", (0.6, 0.46, 0.2), 0.35, 0.85)
STEEL = flat("gear_steel", (0.55, 0.56, 0.58), 0.3, 0.9)
WOOD = flat("gear_wood", (0.36, 0.23, 0.12), 0.7)
FEATH = flat("fletch", (0.22, 0.2, 0.18), 0.9)
def sweep(name, pts, wid, thk, side_ref, mat, weights):
    """Брусок переменного сечения вдоль ломаной (ножны, клинок, налучье). wid/thk — функции от доли длины."""
    bm_ = bmesh.new(); rings = []; n = len(pts)
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]).normalized()
        sv = t.cross(side_ref).normalized(); uv_ = sv.cross(t).normalized()
        u = i / (n - 1); w, h = wid(u) / 2, thk(u) / 2
        rings.append([bm_.verts.new(p + sv * a + uv_ * b) for a, b in ((w, h), (-w, h), (-w, -h), (w, -h))])
    for k in range(n - 1):
        for q in range(4): bm_.faces.new((rings[k][q], rings[k][(q + 1) % 4], rings[k + 1][(q + 1) % 4], rings[k + 1][q]))
    bm_.faces.new(rings[0][::-1]); bm_.faces.new(rings[-1])
    me = bpy.data.meshes.new(name); bm_.to_mesh(me); bm_.free()
    o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); me.materials.append(mat)
    for p_ in me.polygons: p_.use_smooth = True
    rigged(o, weights); return o
def rod(name, a, b, r, mat, weights, r2=None):
    d = b - a; o = prim("cyl", (a + b) / 2, (r, r, d.length), rot=Vector((0, 0, 1)).rotation_difference(d.normalized()).to_euler(), radius=1, depth=1)
    if r2 is not None:   # сужение к концу
        for v in o.data.vertices:
            if v.co.dot(d) > 0: v.co = v.co * 1.0
    o.data.materials.clear(); o.data.materials.append(mat); rigged(o, weights); return o
HIPW = lambda s_: {"pelvis": 0.65, f"thigh_{s_}": 0.35}
for pr in C.get("props", []):
    pp = rig.matrix_world @ rig.data.bones["pelvis"].head_local
    if pr == "shield":       # круглый щит на левом предплечье
        a, b = bone_seg("lowerarm_l"); mid = (a + b) / 2
        o = prim("cyl", (mid.x + 0.06, mid.y, mid.z), (0.27, 0.27, 0.03), rot=(0, math.radians(90), 0), radius=1, depth=1)
        for v in o.data.vertices:  # слегка выпуклый
            d = Vector((0, v.co.y, v.co.z)).length; v.co.x += 0.04 * (1 - min(1, d / 0.27) ** 2) * (1 if v.co.x > 0 else 0)
        piece(o, "lowerarm_l", flat("shield", (0.7, 0.3, 0.2), 0.7))
        o = prim("sphere", (mid.x + 0.11, mid.y, mid.z), (0.03, 0.06, 0.06)); piece(o, "lowerarm_l", flat("boss", (0.75, 0.6, 0.3), 0.35, 0.85))
    elif pr == "quiver":     # колчан на правом бедре: открытый сверху, стрелы оперением вверх
        base = Vector((pp.x - 0.21, pp.y + 0.05, pp.z - 0.42)); top_ = base + Vector((0.02, 0.1, 0.5))
        ax = (top_ - base).normalized()
        sweep("quiver", [base + ax * (0.5 * k / 6) for k in range(7)], lambda u: 0.075 + 0.035 * u, lambda u: 0.05 + 0.02 * u, Vector((1, 0, 0)), LEATH, HIPW("r"))
        sweep("quiver_rim", [top_ - ax * 0.02, top_ + ax * 0.006], lambda u: 0.118, lambda u: 0.076, Vector((1, 0, 0)), FIT, HIPW("r"))
        for k in range(7):
            off = Vector(((k % 3 - 1) * 0.022, ((k // 3) - 1) * 0.016, 0))
            a0 = top_ + off - ax * 0.05; a1 = top_ + off + ax * 0.15
            rod("arrow", a0, a1, 0.0035, WOOD, HIPW("r"))
            for fk in range(2):   # оперение: две тёмные лопасти крест-накрест
                o = prim("cube", a1 - ax * 0.045, (0.0015 if fk else 0.016, 0.016 if fk else 0.0015, 0.07), rot=Vector((0, 0, 1)).rotation_difference(ax).to_euler())
                piece(o, "pelvis", FEATH)
    elif pr == "scabbard":   # изогнутая сабля в ножнах на левом боку, рукоять вперёд-вверх
        st = Vector((pp.x + 0.2, pp.y - 0.05, pp.z + 0.02))
        down = Vector((0.05, 0.3, -1)).normalized(); bend = Vector((0, 1, 0.3)).normalized()
        pts = [st + down * (0.74 * k / 10) + bend * (0.06 * (k / 10) ** 2) for k in range(11)]
        sweep("scabbard", pts, lambda u: 0.042 - 0.012 * u, lambda u: 0.019, Vector((1, 0, 0)), DLEATH, HIPW("l"))
        for u in (0.05, 0.35, 0.97): sweep("scab_fit", [pts[int(u * 10)] - down * 0.012, pts[int(u * 10)] + down * 0.012], lambda q: 0.047, lambda q: 0.024, Vector((1, 0, 0)), FIT, HIPW("l"))
        g0 = st - down * 0.012; g1 = g0 - down * 0.12 + Vector((0, -0.02, 0))
        sweep("sabre_guard", [g0 - Vector((0, 0, 0.004)), g0 + Vector((0, 0, 0.004))], lambda q: 0.075, lambda q: 0.03, Vector((1, 0, 0)), FIT, HIPW("l"))
        rod("sabre_grip", g0, g1, 0.013, DLEATH, HIPW("l"))
        o = prim("sphere", g1, (0.017, 0.017, 0.017)); piece(o, "pelvis", FIT)
    elif pr == "bowcase":    # налучье (саадак) на левом бедре по миниатюрам: задний край прямой, передний выгнут по луку,
        # сверху торчит верхнее плечо лука с загнутым «рогом»
        top_ = Vector((pp.x + 0.225, pp.y + 0.08, pp.z - 0.02)); ax = Vector((0.03, 0.34, -1)).normalized()
        fwd = Vector((0, -1, 0.34)).normalized()                       # к переднему краю (перпендикуляр оси в боковой плоскости)
        Lc, K = 0.6, 14
        wfun = lambda u: 0.05 + 0.2 * math.sin(math.pi * min(1.0, 0.15 + u * 1.15)) ** 0.8 * (1 - u * 0.75)
        wmax = 0.25
        pts = [top_ + ax * (Lc * k / K) + fwd * (wfun(k / K) / 2 - 0.03) for k in range(K + 1)]   # задний край — прямая линия оси
        CASE = flat("gear_case", (0.42, 0.18, 0.1), 0.6)
        sweep("bowcase", pts, wfun, lambda u: 0.034 - 0.014 * u, Vector((1, 0, 0)), CASE, HIPW("l"))
        # окантовка по переднему краю
        sweep("bowcase_trim", [p + fwd * (wfun(k / K) / 2) for k, p in enumerate(pts)], lambda u: 0.012, lambda u: 0.038 - 0.014 * u, Vector((1, 0, 0)), FIT, HIPW("l"))
        for k in range(3):
            o = prim("sphere", pts[2 + k * 4] + Vector((0.02, 0, 0)), (0.006, 0.016, 0.016)); piece(o, "pelvis", FIT)
        # плечо лука: из горловины вверх-назад, на конце загнутый вперёд «рог»
        b0 = top_ + fwd * 0.07
        limb = [b0 + Vector((0, 0.03 * u, 0.3 * u)) + Vector((0, 0.06 * u * u, 0)) for u in [k / 6 for k in range(7)]]
        ear = [limb[-1] + Vector((0, -0.05 * u, 0.06 * u - 0.02 * u * u)) for u in [k / 4 for k in range(1, 5)]]
        sweep("bow_limb", limb + ear, lambda u: 0.022 - 0.01 * u, lambda u: 0.016 - 0.006 * u, Vector((1, 0, 0)), flat("gear_bow", (0.3, 0.17, 0.08), 0.55), HIPW("l"))
    elif pr == "sack":       # мешок на спине: пузатый, перехвачен у горловины верёвкой
        s3 = rig.matrix_world @ rig.data.bones["spine_03"].head_local
        SK = tex_mat("sack", LINEN, 0.95)
        prof = [(0.0, -0.22), (0.55, -0.2), (0.85, -0.12), (1.0, 0.0), (0.95, 0.1), (0.7, 0.17), (0.35, 0.21), (0.28, 0.23), (0.45, 0.27), (0.0, 0.29)]
        o = lathe("sack", [(f_, z_) for f_, z_ in prof], s3.x, s3.y + 0.21, 0.19, 0.13, s3.z - 0.02, SK, N=24)
        o.vertex_groups.clear(); rigged(o, {"spine_03": 1.0})
        rod("sack_rope", Vector((s3.x - 0.12, s3.y + 0.05, s3.z + 0.18)), Vector((s3.x + 0.12, s3.y + 0.05, s3.z + 0.18)), 0.008, LEATH, {"spine_03": 1.0})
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
    # ---------- лицо: разные черты, моргание, губы (формы MakeHuman, CC0) ----------
    # В каждой модели — три формы лица (нос, скулы, подбородок, разрез глаз) и формы «моргнуть» и «открыть рот».
    # В игре каждая фигура получает свою смесь форм — двух одинаковых лиц нет; глаза моргают, говорящий шевелит губами.
    FACE = not LOD and C.get("faces", True)
    if FACE:
        import bl_ext.user_default.mpfb as _mp
        TROOT = os.path.join(os.path.dirname(_mp.__file__), "data", "targets")
        eth = "asian" if C["race"]["asian"] >= 0.5 else "caucasian"
        def mixkey(name, parts):
            ks = []
            for rel, w in parts:
                k = TargetService.load_target(body, os.path.join(TROOT, rel), weight=w, name="t_" + os.path.basename(rel)); ks.append(k)
            body.shape_key_add(name=name, from_mix=True)
            for k in ks: body.shape_key_remove(k)
            body.data.shape_keys.key_blocks[name].value = 0.0
        if not body.data.shape_keys: body.shape_key_add(name="Basis")
        mixkey("face_a", [("nose/nose-hump-incr.target.gz", 0.7), ("nose/nose-scale-horiz-incr.target.gz", 0.5), ("chin/chin-width-incr.target.gz", 0.6),
                          ("head/head-square.target.gz", 0.5), ("cheek/l-cheek-bones-incr.target.gz", 0.6), ("cheek/r-cheek-bones-incr.target.gz", 0.6)])
        mixkey("face_b", [("nose/nose-scale-vert-incr.target.gz", 0.6), ("nose/nose-point-down.target.gz", 0.5), ("chin/chin-prominent-incr.target.gz", 0.6),
                          ("head/head-oval.target.gz", 0.6), ("cheek/l-cheek-volume-decr.target.gz", 0.6), ("cheek/r-cheek-volume-decr.target.gz", 0.6)])
        mixkey("face_c", [("nose/nose-flaring-incr.target.gz", 0.7), ("nose/nose-scale-depth-decr.target.gz", 0.5), ("chin/chin-height-decr.target.gz", 0.5),
                          ("head/head-round.target.gz", 0.6), ("head/head-fat-incr.target.gz", 0.4), ("eyes/l-eye-height2-decr.target.gz", 0.5), ("eyes/r-eye-height2-decr.target.gz", 0.5)])
        mixkey("blink", [(f"expression/units/{eth}/eye-left-closure.target.gz", 1.0), (f"expression/units/{eth}/eye-right-closure.target.gz", 1.0)])
        mixkey("mouth", [(f"expression/units/{eth}/mouth-open.target.gz", 0.55)])
        FACE_KEYS = ["face_a", "face_b", "face_c", "blink", "mouth"]
        # скрытое под одеждой тело (маски MPFB) удаляем вершинами: с формами модификаторы применить нельзя
        masks = [m for m in body.modifiers if m.type == "MASK"]
        gone = set()
        for m in masks:
            vg = body.vertex_groups.get(m.vertex_group)
            if not vg: continue
            inside = {v.index for v in body.data.vertices if any(g.group == vg.index and g.weight > 0.5 for g in v.groups)}
            # маска с «инверсией» прячет свою группу; без инверсии — оставляет только её (так MPFB прячет вспомогательную сетку)
            gone |= inside if m.invert_vertex_group else {v.index for v in body.data.vertices} - inside
        for m in masks: body.modifiers.remove(m)
        bm = bmesh.new(); bm.from_mesh(body.data)
        bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in gone], context="VERTS"); bm.to_mesh(body.data); bm.free()
        print("FACE keys on body; removed hidden verts", len(gone))
        # брови, ресницы, борода и усы повторяют лицо: формы переносим привязкой к поверхности тела
        for o in [o for o in bpy.data.objects if o.type == "MESH" and o is not body and any(k in o.name.lower() for k in ("eyebrow", "eyelash", "beard", "moustache"))]:
            bpy.context.view_layer.objects.active = o
            sd = o.modifiers.new("sd", "SURFACE_DEFORM"); sd.target = body
            while o.modifiers[0].name != "sd": o.modifiers.move(o.modifiers.find("sd"), 0)
            with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.surfacedeform_bind(modifier="sd")
            if not o.data.shape_keys: o.shape_key_add(name="Basis")
            for kn in FACE_KEYS:
                body.data.shape_keys.key_blocks[kn].value = 1.0
                with bpy.context.temp_override(object=o, active_object=o): bpy.ops.object.modifier_apply_as_shapekey(keep_modifier=True, modifier="sd")
                o.data.shape_keys.key_blocks[-1].name = kn
                body.data.shape_keys.key_blocks[kn].value = 0.0
            o.modifiers.remove(o.modifiers["sd"])
            print("FACE keys ->", o.name)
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
        big = [o for o in meshes if tris(o) > (200 if LOD else 3000) and not o.data.shape_keys]; rest = total - sum(tris(o) for o in big)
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
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", export_apply=True, export_skins=True, export_animations=False, export_morph=not LOD, export_morph_normal=False,
                              export_image_format="WEBP", export_image_quality=82,
                              export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6)
    print("EXPORTED", out, os.path.getsize(out))
print("DONE")
