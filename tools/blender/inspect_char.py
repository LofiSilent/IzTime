import bpy, sys
bpy.ops.wm.read_factory_settings(use_empty=True)
base="/Users/lucky/Documents/ChatGPT/IzTime/assets-src/base/Universal Base Characters[Standard]/Base Characters/Godot - UE/"
bpy.ops.import_scene.gltf(filepath=base+"Superhero_Male_FullBody.gltf")
for o in bpy.data.objects:
    print("OBJ", o.name, o.type, tuple(round(v,2) for v in o.dimensions), "parent", o.parent.name if o.parent else None)
    if o.type=="MESH":
        print("  verts", len(o.data.vertices), "groups", len(o.vertex_groups), "mats", [m.name for m in o.data.materials])
        print("  groups sample", [g.name for g in o.vertex_groups][:70])
