"""Вырезать из GLB только нужные анимации и скелет (без сетки манекена), не прогоняя через Blender.
Раньше клипы UAL2 пересобирались в Blender 5 через дорожки NLA, и кривые терялись: в файле оставалась
одна исходная поза (Т-поза) — бойцы в схватках на миг разводили руки. Здесь данные клипов копируются как есть.
Запуск: python3 tools/blender/strip_glb_anims.py <исходный UAL2_Standard.glb> <выход.glb> Имя1 Имя2 …
"""
import json, struct, sys

src, out, keep = sys.argv[1], sys.argv[2], set(sys.argv[3:])
f = open(src, 'rb').read()
jl = struct.unpack('<I', f[12:16])[0]
j = json.loads(f[20:20 + jl])
binoff = 20 + jl + 8
bin_ = f[binoff:binoff + struct.unpack('<I', f[20 + jl:24 + jl])[0]]

anims = [a for a in j['animations'] if a['name'] in keep]
missing = keep - {a['name'] for a in anims}
if missing: print('нет в исходнике:', sorted(missing))

amap, accs, views, blob = {}, [], [], bytearray()
def take(i):
    if i in amap: return amap[i]
    a = dict(j['accessors'][i]); bv = j['bufferViews'][a['bufferView']]
    start = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    comp = {5126: 4, 5123: 2, 5125: 4, 5121: 1}[a['componentType']]
    ncomp = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    stride = bv.get('byteStride', comp * ncomp)
    data = b''.join(bin_[start + k * stride:start + k * stride + comp * ncomp] for k in range(a['count']))
    while len(blob) % 4: blob.append(0)
    views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)}); blob.extend(data)
    a['bufferView'] = len(views) - 1; a.pop('byteOffset', None)
    accs.append(a); amap[i] = len(accs) - 1; return amap[i]
for a in anims:
    for s in a['samplers']: s['input'] = take(s['input']); s['output'] = take(s['output'])

nodes = []
for n in j['nodes']:
    n = dict(n); n.pop('mesh', None); n.pop('skin', None); nodes.append(n)
g = {'asset': j['asset'], 'scene': j.get('scene', 0), 'scenes': j['scenes'], 'nodes': nodes, 'animations': anims,
     'accessors': accs, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
js = json.dumps(g, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
while len(blob) % 4: blob.append(0)
total = 12 + 8 + len(js) + 8 + len(blob)
with open(out, 'wb') as o:
    o.write(struct.pack('<III', 0x46546C67, 2, total))
    o.write(struct.pack('<II', len(js), 0x4E4F534A)); o.write(js)
    o.write(struct.pack('<II', len(blob), 0x004E4942)); o.write(bytes(blob))
print('анимаций', len(anims), 'байт', total)
