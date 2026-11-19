"""Облегчает .glb без пересборки сцены: уменьшает встроенные текстуры и отключает лишние меши.
Скелет, анимации и геометрия остаются байт-в-байт (Blender при пересохранении портил скелет коня).
Запуск: python3 -I tools/glb_slim.py <вход.glb> <выход.glb> <макс. размер текстуры> [часть_имени_меша_убрать ...]
Картинки без прозрачности → JPEG, с прозрачностью → PNG.
"""
import io, json, struct, sys
from PIL import Image

src, out, maxres = sys.argv[1], sys.argv[2], int(sys.argv[3])
drop = [d.lower() for d in sys.argv[4:]]

raw = open(src, 'rb').read()
jlen = struct.unpack('<I', raw[12:16])[0]
gl = json.loads(raw[20:20 + jlen])
boff = 20 + jlen
blen = struct.unpack('<I', raw[boff:boff + 4])[0]
binc = raw[boff + 8:boff + 8 + blen]

# 1) лишние меши: узел перестаёт на них ссылаться
for n in gl['nodes']:
    if 'mesh' in n and any(d in gl['meshes'][n['mesh']].get('name', '').lower() for d in drop):
        print('drop', gl['meshes'][n['mesh']].get('name'))
        del n['mesh']
        n.pop('skin', None)

# 2) новые байты каждого bufferView (картинки заменяются)
views = [binc[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']] for v in gl['bufferViews']]
for img in gl.get('images', []):
    if 'bufferView' not in img:
        continue
    im = Image.open(io.BytesIO(views[img['bufferView']]))
    im.load()
    w, h = im.size
    if max(w, h) > maxres:
        k = maxres / max(w, h)
        im = im.resize((max(1, round(w * k)), max(1, round(h * k))), Image.LANCZOS)
    alpha = im.mode in ('RGBA', 'LA') and im.getchannel('A').getextrema()[0] < 250
    buf = io.BytesIO()
    if alpha:
        im.save(buf, 'PNG', optimize=True); img['mimeType'] = 'image/png'
    else:
        im.convert('RGB').save(buf, 'JPEG', quality=88, optimize=True); img['mimeType'] = 'image/jpeg'
    print('image', img.get('name'), (w, h), '->', im.size, 'png' if alpha else 'jpg', len(views[img['bufferView']]) // 1024, '->', len(buf.getvalue()) // 1024, 'KB')
    views[img['bufferView']] = buf.getvalue()

# 3) собрать буфер заново (с выравниванием по 4 байта)
nb = bytearray()
for i, v in enumerate(gl['bufferViews']):
    while len(nb) % 4: nb.append(0)
    v['byteOffset'] = len(nb); v['byteLength'] = len(views[i]); v['buffer'] = 0
    nb += views[i]
while len(nb) % 4: nb.append(0)
gl['buffers'] = [{'byteLength': len(nb)}]

js = json.dumps(gl, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
total = 12 + 8 + len(js) + 8 + len(nb)
with open(out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, total))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(nb), 0x004E4942)); f.write(nb)
print('saved', out, total // 1024, 'KB')
