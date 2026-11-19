"""Ткань кафтана Гайр-хана по выкройке халата-кимоно (MakeHuman, CC0): детали — шёлк индиго с медальонами
«тон в тон» (как у среднеазиатских тканей XII–XIII вв.), узкие полосы ворота — марена с золотым геометрическим узором,
по нижнему краю каждой детали — мареновая кайма.
Запуск: python3 tools/textures/kaftan_tex.py <F_Kimono_COL.png> <выход.png>
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
H, W, _ = im.shape
bg = (im[..., 0] > 0.8) & (im[..., 2] < 0.15)          # оранжевый фон выкройки
lab, n = ndimage.label(~bg)
rng = np.random.default_rng(5)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

# шёлк: мелкое переплетение + мягкие волны блеска + медальоны «тон в тон»
weave = 0.92 + 0.08 * (np.sin(xx * 1.9) * np.sin(yy * 1.7))
noise = ndimage.gaussian_filter(rng.random((H, W)).astype(np.float32), 6)
noise = (noise - noise.mean()) / (noise.std() + 1e-6)
period = 150.0
cx = (xx % period) - period / 2; cy = (yy % period) - period / 2
r = np.sqrt(cx ** 2 + cy ** 2)
roundel = ((np.abs(r - 52) < 4) | (np.abs(r - 44) < 2) | ((r < 30) & (np.abs(np.sin(np.arctan2(cy, cx) * 4)) > 0.85))).astype(np.float32)
roundel = ndimage.gaussian_filter(roundel, 1.0)
indigo = np.array((0.07, 0.1, 0.24), np.float32)
silk = indigo[None, None, :] * (weave * (1 + 0.06 * noise))[..., None] * (1 + 0.28 * roundel)[..., None]

# марена с золотым узором (ромбы и точки) — для полос
madder = np.array((0.46, 0.11, 0.08), np.float32)
gold = np.array((0.72, 0.53, 0.2), np.float32)
dia = ((np.abs((xx % 36) - 18) + np.abs((yy % 36) - 18)) < 9) & ((np.abs((xx % 36) - 18) + np.abs((yy % 36) - 18)) > 6)
dots = ((xx % 36 - 18) ** 2 + (yy % 36 - 18) ** 2) < 6
pat = ndimage.gaussian_filter((dia | dots).astype(np.float32), 0.8)
band = madder[None, None, :] * (1 + 0.05 * noise)[..., None] * (1 - pat[..., None]) + gold[None, None, :] * pat[..., None]

outimg = im.copy()
for k in range(1, n + 1):
    m = lab == k
    ys, xs = np.nonzero(m)
    if len(ys) < 50: continue
    h, w = ys.max() - ys.min() + 1, xs.max() - xs.min() + 1
    thin = min(h, w) / max(h, w) < 0.12                 # длинные узкие детали — ворот и обшивка
    if thin:
        outimg[m] = band[m]
    else:
        outimg[m] = silk[m]
        # мареновая кайма с золотой нитью по нижнему краю детали (подол, край рукава)
        hem = m & (yy > ys.max() - max(10, h * 0.045))
        outimg[hem] = band[hem]
        line = m & (np.abs(yy - (ys.max() - max(10, h * 0.045))) < 2.5)
        outimg[line] = gold
outimg[bg] = indigo                                     # фон за выкройкой — тот же цвет (без швов на мипмапах)
Image.fromarray((np.clip(outimg, 0, 1) * 255).astype(np.uint8)).save(out)
print('saved', out, n, 'pieces')

# ---- войлок шапки и мех отворота (бесшовные, 1024) ----
def tileable_noise(size, sigma, seed):
    r = np.random.default_rng(seed).random((size, size)).astype(np.float32)
    n = ndimage.gaussian_filter(r, sigma, mode='wrap'); return (n - n.mean()) / (n.std() + 1e-6)
import os
d = os.path.dirname(out)
S = 1024
f1, f2 = tileable_noise(S, 1.2, 1), tileable_noise(S, 8, 2)
felt = np.array((0.34, 0.08, 0.06), np.float32)[None, None, :] * (1 + 0.10 * f1 + 0.08 * f2)[..., None]
Image.fromarray((np.clip(felt, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d, 'felt_col.png'))
# мех: вытянутые по вертикали пряди (размытие только по одной оси) + тёмный подшёрсток
r = np.random.default_rng(3).random((S, S)).astype(np.float32)
streak = ndimage.gaussian_filter(r, (14, 0.8), mode='wrap'); streak = (streak - streak.mean()) / (streak.std() + 1e-6)
base = np.array((0.30, 0.21, 0.13), np.float32); tip = np.array((0.52, 0.42, 0.30), np.float32)
k = np.clip(0.5 + 0.35 * streak, 0, 1)[..., None]
fur = base[None, None, :] * (1 - k) + tip[None, None, :] * k
Image.fromarray((np.clip(fur, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d, 'fur_col.png'))
print('saved felt and fur')
