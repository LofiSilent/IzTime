"""Готовит скачанную модель животного для сайта: убирает лишние части, уменьшает текстуры, сжимает геометрию.
Запуск: Blender --background --python tools/blender/prep_animal.py -- <вход.glb> <выход.glb> <макс. текстура> [имя_меша_убрать ...]
Анимации и скелет сохраняются. Текстуры — WebP, геометрия — Draco.
"""
import sys
import bpy

args = sys.argv[sys.argv.index("--") + 1:]
src, out, maxres = args[0], args[1], int(args[2])
drop = args[3:]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

# лишние части (например, современное седло и подковы у коня)
for o in list(bpy.data.objects):
    nm = (o.name + " " + (o.data.name if o.data else "")).lower()
    if o.type == "MESH" and any(d.lower() in nm for d in drop):
        print("drop", o.name)
        bpy.data.objects.remove(o, do_unlink=True)

# текстуры не больше maxres
for img in bpy.data.images:
    w, h = img.size
    if max(w, h) > maxres:
        k = maxres / max(w, h)
        img.scale(max(1, int(w * k)), max(1, int(h * k)))
        print("scaled", img.name, w, h, "->", img.size[0], img.size[1])

# серые 8-битные картинки (маски) WebP-экспорт не пишет — переводим в обычные RGBA
for img in list(bpy.data.images):
    if img.depth == 8 and img.size[0] > 0:
        new = bpy.data.images.new(img.name + "_rgba", img.size[0], img.size[1], alpha=True)
        new.colorspace_settings.name = img.colorspace_settings.name
        new.pixels[:] = img.pixels[:]
        img.user_remap(new)
        print("rgba", img.name)

bpy.ops.export_scene.gltf(
    filepath=out, export_format="GLB", export_animations=True, export_skins=True,
    export_image_format="WEBP", export_image_quality=86,
    export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
)
print("saved", out)
