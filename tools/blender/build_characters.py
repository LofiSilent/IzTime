"""Одевает базовых персонажей Quaternius (CC0) и экспортирует по одному .glb на тип.

Одежда, шлемы и щиты — художественная РЕКОНСТРУКЦИЯ-заглушка, не исторически точная.

Запуск:
  Blender --background --python tools/blender/build_characters.py -- public/models/characters
"""
import sys, os, math, bmesh, bpy
from mathutils import Vector, Matrix

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "characters_out"
os.makedirs(OUT, exist_ok=True)
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
BASE = os.path.join(ROOT, "assets-src/base/Universal Base Characters[Standard]")
BODY_DIR = os.path.join(BASE, "Base Characters/Godot - UE")
TEX_DIR = os.path.join(BASE, "Base Characters/Textures")
HAIR_DIR = os.path.join(BASE, "Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)")


# ---------- материалы ----------
def flat_mat(name, rgb, rough=0.85, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*rgb, 1.0)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    return m


def tex_mat(name, path, size, rough=0.7, alpha=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    b.inputs["Roughness"].default_value = rough
    img = bpy.data.images.load(path)
    img.scale(size, size)
    t = nt.nodes.new("ShaderNodeTexImage")
    t.image = img
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    if alpha:
        nt.links.new(t.outputs["Alpha"], b.inputs["Alpha"])
        m.blend_method = "HASHED" if hasattr(m, "blend_method") else None
    return m


def rgb(h):
    return tuple(((h >> s) & 255) / 255.0 for s in (16, 8, 0))


# ---------- загрузка тела ----------
def load_body(gender):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    name = "Superhero_Male_FullBody.gltf" if gender == "m" else "Superhero_Female_FullBody.gltf"
    bpy.ops.import_scene.gltf(filepath=os.path.join(BODY_DIR, name))
    arm = next(o for o in bpy.data.objects if o.type == "ARMATURE")
    for o in list(bpy.data.objects):
        if o.type == "MESH" and not o.vertex_groups:  # лишняя Icosphere
            bpy.data.objects.remove(o, do_unlink=True)
    body = max((o for o in bpy.data.objects if o.type == "MESH" and o.name.lower().startswith("superhero")),
               key=lambda o: len(o.data.vertices))
    return arm, body


def set_skin(body, gender, tone):
    if gender == "m":
        f = "T_Superhero_Male_Dark.png" if tone == "dark" else "T_Superhero_Male_Ligh.png"
    else:
        f = "T_Superhero_Female_Dark_BaseColor.png" if tone == "dark" else "T_Superhero_Female_Light_BaseColor.png"
    p = os.path.join(TEX_DIR, f)
    body.data.materials.clear()
    body.data.materials.append(tex_mat("skin", p, 1024, 0.75))


# ---------- анализ вершин ----------
def dominant_groups(obj):
    names = {g.index: g.name for g in obj.vertex_groups}
    out = []
    for v in obj.data.vertices:
        best, bw = "root", -1
        for g in v.groups:
            if g.weight > bw:
                best, bw = names[g.group], g.weight
        out.append(best)
    return out


def shell(body, name, pred, offset, material, flare=0.0, smooth=0):
    """Копия части тела, смещённая по нормалям: одежда, которая деформируется вместе с телом."""
    dom = dominant_groups(body)
    me = body.data.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    bm.verts.ensure_lookup_table()
    dom_by_idx = {v.index: dom[v.index] for v in bm.verts}
    drop = [f for f in bm.faces if not all(pred(dom_by_idx[v.index], v.co) for v in f.verts)]
    bmesh.ops.delete(bm, geom=drop, context="FACES")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.normal_update()
    for v in bm.verts:
        v.co += v.normal * offset
        if flare:
            h = max(0.0, 0.95 - v.co.z) / 0.95  # ниже пояса расширяем
            v.co.x *= 1 + flare * h
            v.co.y *= 1 + flare * h
    # сглаживание: ткань не повторяет рельеф мышц (иначе одежда выглядит как голое тело)
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=0.6, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    if smooth:
        bm.normal_update()
        for v in bm.verts:
            v.co += v.normal * (offset * 0.6)
    bm.to_mesh(me)
    bm.free()
    me.materials.clear()
    me.materials.append(material)
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    # копируем группы вершин и привязку
    for g in body.vertex_groups:
        o.vertex_groups.new(name=g.name)
    o.parent = body.parent
    o.matrix_parent_inverse = body.matrix_parent_inverse.copy()
    md = o.modifiers.new("Armature", "ARMATURE")
    md.object = body.parent
    for p in me.polygons:
        p.use_smooth = True
    return o


def rigid_piece(arm, mesh_obj, bone, material):
    """Привязывает целиком к одной кости."""
    mesh_obj.data.materials.clear()
    mesh_obj.data.materials.append(material)
    g = mesh_obj.vertex_groups.new(name=bone)
    g.add([v.index for v in mesh_obj.data.vertices], 1.0, "REPLACE")
    mesh_obj.parent = arm
    mesh_obj.matrix_parent_inverse = arm.matrix_world.inverted()
    md = mesh_obj.modifiers.new("Armature", "ARMATURE")
    md.object = arm
    for p in mesh_obj.data.polygons:
        p.use_smooth = True
    return mesh_obj


def bone_world(arm, bone):
    b = arm.data.bones[bone]
    return arm.matrix_world @ b.head_local, arm.matrix_world @ b.tail_local


def head_info(body, dom):
    zs = [body.data.vertices[i].co.z for i, n in enumerate(dom) if n in ("Head",)]
    xs = [body.data.vertices[i].co.x for i, n in enumerate(dom) if n in ("Head",)]
    ys = [body.data.vertices[i].co.y for i, n in enumerate(dom) if n in ("Head",)]
    return (min(zs), max(zs), (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, max(xs) - min(xs), max(ys) - min(ys))


def add_prim(kind, loc, scale, rot=(0, 0, 0), **kw):
    if kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=14, radius=1, location=loc, **kw)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=24, location=loc, **kw)
    elif kind == "cyl":
        bpy.ops.mesh.primitive_cylinder_add(vertices=28, location=loc, **kw)
    elif kind == "torus":
        bpy.ops.mesh.primitive_torus_add(major_segments=28, minor_segments=10, location=loc, **kw)
    elif kind == "cube":
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc, **kw)
    o = bpy.context.active_object
    o.scale = scale
    o.rotation_euler = rot
    bpy.context.view_layer.update()
    return o


def import_hair(arm, files, material):
    out = []
    for f in files:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(HAIR_DIR, f))
        new = set(bpy.data.objects) - before
        for o in new:
            if o.type == "MESH":
                o.parent = arm
                o.matrix_parent_inverse = arm.matrix_world.inverted()
                for m in list(o.modifiers):
                    o.modifiers.remove(m)
                md = o.modifiers.new("Armature", "ARMATURE")
                md.object = arm
                o.data.materials.clear()
                o.data.materials.append(material)
                out.append(o)
        for o in new:
            if o.type == "ARMATURE":
                bpy.data.objects.remove(o, do_unlink=True)
    return out


# ---------- предикаты участков тела ----------
TORSO = ("pelvis", "spine_01", "spine_02", "spine_03", "clavicle_l", "clavicle_r")
UPARM = ("upperarm_l", "upperarm_r")
LOARM = ("lowerarm_l", "lowerarm_r")
THIGH = ("thigh_l", "thigh_r")
CALF = ("calf_l", "calf_r")
FOOT = ("foot_l", "foot_r", "ball_l", "ball_r", "ball_leaf_l", "ball_leaf_r")


def tunic_pred(hem_z, sleeves):
    def p(n, co):
        if n in TORSO:
            return True
        if n in THIGH + CALF:
            return co.z > hem_z
        if n in UPARM:
            return sleeves in ("short", "long")
        if n in LOARM:
            return sleeves == "long"
        return False
    return p


def trousers_pred(n, co):
    return (n in THIGH or n in CALF or n == "pelvis") and co.z < 1.0


def boots_pred(n, co):
    return n in FOOT or (n in CALF and co.z < 0.38)


# ---------- описание типов персонажей ----------
OUTFITS = {
    "citizen_m": dict(g="m", tone="light", hair=["Hair_SimpleParted.gltf", "Eyebrows_Regular.gltf"], hair_rgb=0x2b1d12,
                      tunic=(0xd9c9a3, 0.0, "calf", "long"), trousers=0x8a7a5c, boots=0x4a3524, belt=0x6b4a2b,
                      extras=["headcloth"], headcloth=0xb8472f),
    "citizen_f": dict(g="f", tone="light", hair=["Hair_Long.gltf", "Eyebrows_Female.gltf"], hair_rgb=0x1f140c,
                      tunic=(0x2f7a8c, 0.14, "ankle", "long"), trousers=None, boots=0x3a2a1c, belt=0xc79a42,
                      extras=["scarf"], scarf=0xd9c9a3),
    "defender": dict(g="m", tone="light", hair=["Hair_Buzzed.gltf", "Eyebrows_Regular.gltf", "Hair_Beard.gltf"], hair_rgb=0x2b1d12,
                     tunic=(0x4d6fa8, 0.0, "knee", "long"), trousers=0x3a3d4a, boots=0x2b2118, belt=0x2b2118,
                     extras=["helmet", "shield", "scabbard"], helmet=0x8b8f96, shield=0xb0452f),
    "attacker": dict(g="m", tone="dark", hair=["Hair_Buns.gltf", "Eyebrows_Regular.gltf"], hair_rgb=0x120d0a,
                     tunic=(0x8c2f2a, 0.06, "knee", "long"), trousers=0x3b2a22, boots=0x1c1410, belt=0xc79a42,
                     extras=["fur_hat", "scabbard"], fur=0x6b4c32),
    "merchant": dict(g="m", tone="dark", hair=["Hair_SimpleParted.gltf", "Eyebrows_Regular.gltf", "Hair_Beard.gltf"], hair_rgb=0x1a120c,
                     tunic=(0x2d7a5a, 0.12, "calf", "long"), trousers=0x6b5a3c, boots=0x3a2a1c, belt=0xc79a42,
                     extras=["turban"], turban=0xe9dfc6),
    "porter": dict(g="m", tone="dark", hair=["Hair_Buzzed.gltf", "Eyebrows_Regular.gltf"], hair_rgb=0x1a120c,
                   tunic=(0x9c8a62, 0.0, "knee", "short"), trousers=0x6b5a3c, boots=0x3a2a1c, belt=0x8a7448,
                   extras=["sack", "headcloth"], headcloth=0xcdbf9d),
    "noble": dict(g="m", tone="light", hair=["Hair_SimpleParted.gltf", "Eyebrows_Regular.gltf", "Hair_Beard.gltf"], hair_rgb=0x241810,
                  tunic=(0x6a2c5a, 0.12, "ankle", "long"), trousers=0x3a2a2a, boots=0x1c1410, belt=0xd0a33e,
                  extras=["tall_hat"], hat=0x7a2d3a),
    "attacker_h": dict(g="m", tone="light", hair=["Hair_Buzzed.gltf", "Eyebrows_Regular.gltf"], hair_rgb=0x1a120c,
                       tunic=(0x5a3b2a, 0.05, "knee", "long"), trousers=0x2b2118, boots=0x1c1410, belt=0x2b2118,
                       vest=0x6b6f76, extras=["conical_helm", "scabbard"], helm=0x7d8189),
    "elder": dict(g="m", tone="light", hair=["Hair_SimpleParted.gltf", "Eyebrows_Regular.gltf", "Hair_Beard.gltf"], hair_rgb=0xcfcfcf,
                  tunic=(0x3d5a7a, 0.14, "ankle", "long"), trousers=None, boots=0x3a2a1c, belt=0x6b4a2b,
                  extras=["headcloth"], headcloth=0xe9dfc6),
    "citizen_f2": dict(g="f", tone="dark", hair=["Hair_Buns.gltf", "Eyebrows_Female.gltf"], hair_rgb=0x120d0a,
                       tunic=(0xa3472f, 0.18, "ankle", "long"), trousers=None, boots=0x3a2a1c, belt=0xc79a42,
                       extras=["scarf"], scarf=0xe9dfc6),
}
HEM = {"knee": 0.50, "calf": 0.30, "ankle": 0.14}


def build(key, cfg):
    arm, body = load_body(cfg["g"])
    set_skin(body, cfg["g"], cfg["tone"])
    dom = dominant_groups(body)
    h0, h1, hx, hy, hw, hd = head_info(body, dom)

    color, flare, hem, sleeves = cfg["tunic"]
    tunic_mat = flat_mat("tunic", rgb(color), 0.9)
    # верх одежды — оболочка по телу (до бёдер), свободнее прежнего: ткань не облегает мышцы
    shell(body, "tunic", tunic_pred(0.9, sleeves), 0.032, tunic_mat, 0.0, smooth=5)
    # подол — единая «юбка» халата от пояса до края, а не две штанины: так одежда читается как халат/чапан
    wx = max([abs(v.co.x) for i, v in enumerate(body.data.vertices) if dom[i] in TORSO and 0.97 < v.co.z < 1.05] or [0.15]) + 0.045
    wy = max([abs(v.co.y) for i, v in enumerate(body.data.vertices) if dom[i] in TORSO and 0.97 < v.co.z < 1.05] or [0.12]) + 0.045
    z_top, z_hem = 1.03, HEM[hem]
    spread = {"knee": 1.5, "calf": 1.75, "ankle": 2.0}[hem] + flare
    bm = bmesh.new()
    RINGS, SEG = 7, 28
    rings = []
    for r in range(RINGS):
        k = r / (RINGS - 1)
        z = z_top + (z_hem - z_top) * k
        f = 1 + (spread - 1) * (k ** 0.8)
        ring = []
        for sgm in range(SEG):
            a = 2 * math.pi * sgm / SEG
            # лёгкие складки к низу
            fold = 1 + 0.035 * k * math.sin(a * 7)
            ring.append(bm.verts.new((math.cos(a) * wx * f * fold, math.sin(a) * wy * f * fold * 1.08, z)))
        rings.append(ring)
    for r in range(RINGS - 1):
        for sgm in range(SEG):
            n = (sgm + 1) % SEG
            bm.faces.new((rings[r][sgm], rings[r][n], rings[r + 1][n], rings[r + 1][sgm]))
    me = bpy.data.meshes.new("skirt")
    bm.to_mesh(me); bm.free()
    skirt = bpy.data.objects.new("skirt", me)
    bpy.context.collection.objects.link(skirt)
    me.materials.append(tunic_mat)
    gp, gl, gr = (skirt.vertex_groups.new(name=n) for n in ("pelvis", "thigh_l", "thigh_r"))
    for v in me.vertices:
        k = (z_top - v.co.z) / (z_top - z_hem)
        w_leg = 0.6 * k
        sl = min(1.0, max(0.0, 0.5 + v.co.x / 0.24))
        gp.add([v.index], 1 - w_leg, "REPLACE")
        if w_leg * sl > 0.001: gl.add([v.index], w_leg * sl, "REPLACE")
        if w_leg * (1 - sl) > 0.001: gr.add([v.index], w_leg * (1 - sl), "REPLACE")
    skirt.parent = arm
    skirt.matrix_parent_inverse = arm.matrix_world.inverted()
    md = skirt.modifiers.new("Armature", "ARMATURE"); md.object = arm
    for pl in me.polygons: pl.use_smooth = True
    if cfg["trousers"] is not None:
        shell(body, "trousers", trousers_pred, 0.014, flat_mat("trousers", rgb(cfg["trousers"]), 0.9), smooth=3)
    if cfg.get("vest"):
        shell(body, "vest", lambda n, co: n in TORSO and co.z > 0.85, 0.042, flat_mat("vest", rgb(cfg["vest"]), 0.7, 0.35), smooth=6)
    shell(body, "boots", boots_pred, 0.014, flat_mat("boots", rgb(cfg["boots"]), 0.7))

    # пояс
    p, _ = bone_world(arm, "spine_01")
    belt = add_prim("torus", (p.x, p.y, p.z + 0.02), (0.205, 0.17, 1), radius=1.0) if False else None
    # пояс-кушак плотно по талии поверх халата (раньше висел «обручем»)
    bpy.ops.mesh.primitive_torus_add(major_radius=1.0, minor_radius=0.075, major_segments=32, minor_segments=8,
                                     location=(0, 0, z_top - 0.01))
    belt = bpy.context.active_object
    belt.scale = (wx * 0.96, wy * 1.02, 0.42)
    rigid_piece(arm, belt, "pelvis", flat_mat("belt", rgb(cfg["belt"]), 0.6))

    # волосы
    import_hair(arm, cfg["hair"], flat_mat("hair", rgb(cfg["hair_rgb"]), 0.55))

    top = h1
    hr = max(hw, hd) / 2
    cz = (h0 + h1) / 2
    for ex in cfg["extras"]:
        if ex == "helmet":
            o = add_prim("sphere", (hx, hy - hd * 0.04, top - hr * 0.2), (hr * 1.06, hr * 1.08, hr * 0.78))
            rigid_piece(arm, o, "Head", flat_mat("helmet", rgb(cfg["helmet"]), 0.5, 0.45))
            o2 = add_prim("cone", (hx, hy, top + hr * 0.55), (hr * 0.12, hr * 0.12, hr * 0.7), radius1=1, radius2=0, depth=1)
            rigid_piece(arm, o2, "Head", flat_mat("helmet_tip", rgb(0xc79a42), 0.4, 0.8))
        elif ex == "fur_hat":
            o = add_prim("cone", (hx, hy - hd * 0.04, top + hr * 0.35), (hr * 1.0, hr * 1.05, hr * 1.0), radius1=1, radius2=0.45, depth=1)
            rigid_piece(arm, o, "Head", flat_mat("hat", rgb(cfg["tunic"][0]), 0.9))
            t = add_prim("torus", (hx, hy - hd * 0.04, top - hr * 0.15), (1, 1.05, 0.7), major_radius=hr * 1.02, minor_radius=hr * 0.26)
            rigid_piece(arm, t, "Head", flat_mat("fur", rgb(cfg["fur"]), 1.0))
        elif ex == "turban":
            o = add_prim("sphere", (hx, hy - hd * 0.06, top - hr * 0.05), (hr * 1.08, hr * 1.1, hr * 0.62))
            rigid_piece(arm, o, "Head", flat_mat("turban", rgb(cfg["turban"]), 0.95))
            t = add_prim("torus", (hx, hy - hd * 0.06, top - hr * 0.3), (1, 1.05, 0.8), major_radius=hr * 0.98, minor_radius=hr * 0.22)
            rigid_piece(arm, t, "Head", flat_mat("turban2", rgb(cfg["turban"]), 0.95))
        elif ex == "headcloth":
            o = add_prim("sphere", (hx, hy - hd * 0.08, top - hr * 0.12), (hr * 1.04, hr * 1.08, hr * 0.62))
            rigid_piece(arm, o, "Head", flat_mat("headcloth", rgb(cfg["headcloth"]), 0.95))
        elif ex == "scarf":
            o = add_prim("sphere", (hx, hy - hd * 0.12, top - hr * 0.25), (hr * 1.06, hr * 1.12, hr * 0.85))
            rigid_piece(arm, o, "Head", flat_mat("scarf", rgb(cfg["scarf"]), 0.95))
        elif ex == "shield":
            lw, lt = bone_world(arm, "lowerarm_l")
            mid = (lw + lt) / 2
            o = add_prim("cyl", (mid.x, mid.y - 0.14, mid.z), (0.27, 0.27, 0.035), rot=(math.radians(90), 0, 0), radius=1, depth=1)
            rigid_piece(arm, o, "lowerarm_l", flat_mat("shield", rgb(cfg["shield"]), 0.7))
            b = add_prim("sphere", (mid.x, mid.y - 0.175, mid.z), (0.07, 0.04, 0.07))
            rigid_piece(arm, b, "lowerarm_l", flat_mat("boss", rgb(0xc79a42), 0.4, 0.8))
        elif ex == "sack":
            sp, _ = bone_world(arm, "spine_03")
            o = add_prim("sphere", (sp.x, sp.y + 0.26, sp.z - 0.05), (0.3, 0.22, 0.34))
            rigid_piece(arm, o, "spine_03", flat_mat("sack", rgb(0xb99d6a), 1.0))
            r = add_prim("torus", (sp.x, sp.y + 0.26, sp.z + 0.2), (1, 1, 1), major_radius=0.12, minor_radius=0.025)
            rigid_piece(arm, r, "spine_03", flat_mat("rope", rgb(0x6b4a2b), 1.0))
        elif ex == "tall_hat":
            o = add_prim("sphere", (hx, hy - hd * 0.05, top - hr * 0.02), (hr * 1.02, hr * 1.06, hr * 0.92))
            rigid_piece(arm, o, "Head", flat_mat("hat", rgb(cfg["hat"]), 0.85))
            t = add_prim("torus", (hx, hy - hd * 0.05, top - hr * 0.3), (1, 1.05, 1.0), major_radius=hr * 1.0, minor_radius=hr * 0.24)
            rigid_piece(arm, t, "Head", flat_mat("hat_brim", rgb(0x4a3524), 1.0))
            f = add_prim("sphere", (hx, hy - hd * 0.05, top + hr * 0.92), (hr * 0.13, hr * 0.13, hr * 0.13))
            rigid_piece(arm, f, "Head", flat_mat("hat_top", rgb(0xd0a33e), 0.4, 0.8))
        elif ex == "conical_helm":
            o = add_prim("sphere", (hx, hy, top - hr * 0.15), (hr * 1.07, hr * 1.1, hr * 0.95))
            rigid_piece(arm, o, "Head", flat_mat("helm", rgb(cfg["helm"]), 0.45, 0.7))
            sp = add_prim("cone", (hx, hy, top + hr * 0.82), (hr * 0.16, hr * 0.16, hr * 0.55), radius1=1, radius2=0.05, depth=1)
            rigid_piece(arm, sp, "Head", flat_mat("helm_rim", rgb(0xc79a42), 0.4, 0.8))
            av = add_prim("torus", (hx, hy, top - hr * 0.5), (1, 1.04, 0.8), major_radius=hr * 1.04, minor_radius=hr * 0.1)
            rigid_piece(arm, av, "Head", flat_mat("helm_rim", rgb(0x6b5a3a), 0.6, 0.5))
            t = add_prim("torus", (hx, hy - hd * 0.04, top - hr * 0.3), (1, 1.05, 1), major_radius=hr * 1.0, minor_radius=hr * 0.12)
            rigid_piece(arm, t, "Head", flat_mat("helm_rim", rgb(0xc79a42), 0.4, 0.8))
        elif ex == "scabbard":
            pp, _ = bone_world(arm, "pelvis")
            o = add_prim("cube", (pp.x + 0.2, pp.y + 0.02, pp.z - 0.12), (0.035, 0.035, 0.75), rot=(0, math.radians(-12), 0))
            rigid_piece(arm, o, "pelvis", flat_mat("scabbard", rgb(0x2b1d12), 0.6))

    # экспорт
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    for o in bpy.data.objects:
        if o.type == "MESH":
            o.select_set(True)
    bpy.context.view_layer.objects.active = arm
    out = os.path.join(OUT, f"{key}.glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True,
                              export_animations=False, export_skins=True, export_apply=False,
                              export_image_format="JPEG", export_jpeg_quality=85)
    print("EXPORTED", out, os.path.getsize(out) // 1024, "KB")


only = [a for a in sys.argv[sys.argv.index("--") + 2:]] if "--" in sys.argv else []
for k, c in OUTFITS.items():
    if only and k not in only:
        continue
    build(k, c)
