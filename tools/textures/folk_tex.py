"""Ткань халатов горожан и воинов по выкройке халата-кимоно (MakeHuman, CC0).
Ткань светлая (небелёный лён/хлопок): цвет каждой фигуре задаёт игра (палитра в src/cast.js умножается на текстуру),
поэтому в текстуре только фактура — переплетение, лёгкие пятна, тёмная обшивка ворота и каймы по подолу.
Запуск: python3 tools/textures/folk_tex.py <F_Kimono_COL.png> <папка вывода>
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage

src, outdir = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert('RGB')).astype(np.float32) / 255
H, W, _ = im.shape
bg = (im[..., 0] > 0.8) & (im[..., 2] < 0.15)
lab, n = ndimage.label(~bg)
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
rng = np.random.default_rng(8)
noise = ndimage.gaussian_filter(rng.random((H, W)).astype(np.float32), 5); noise = (noise - noise.mean()) / (noise.std() + 1e-6)
big = ndimage.gaussian_filter(rng.random((H, W)).astype(np.float32), 40); big = (big - big.mean()) / (big.std() + 1e-6)
weave = 0.9 + 0.1 * (np.sin(xx * 2.1) * np.sin(yy * 1.9))
cloth = np.array((0.88, 0.85, 0.79), np.float32)[None, None, :] * (weave * (1 + 0.04 * noise + 0.05 * big))[..., None]
# обшивка: тот же краситель, но плотнее (темнее) и с простым узором «ёлочкой»
herring = ((((xx + np.abs((yy % 16) - 8)) % 12) < 5)).astype(np.float32)
trim = np.array((0.55, 0.5, 0.44), np.float32)[None, None, :] * (1 - 0.18 * herring)[..., None]
out = im.copy()
for k in range(1, n + 1):
    m = lab == k
    ys, xs = np.nonzero(m)
    if len(ys) < 50: continue
    h, w = ys.max() - ys.min() + 1, xs.max() - xs.min() + 1
    if min(h, w) / max(h, w) < 0.12:
        out[m] = trim[m]
    else:
        out[m] = cloth[m]          # без каймы по краю детали: у боковых деталей она ложилась пятнами
out[bg] = cloth[bg]
Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8)).save(os.path.join(outdir, 'robe_col.png'))
# ровная светлая ткань для штанов, платков, тюрбанов (бесшовная)
S = 512
r = np.random.default_rng(9).random((S, S)).astype(np.float32)
f = ndimage.gaussian_filter(r, 1.0, mode='wrap'); f = (f - f.mean()) / (f.std() + 1e-6)
y2, x2 = np.mgrid[0:S, 0:S].astype(np.float32)
lin = np.array((0.9, 0.88, 0.83), np.float32)[None, None, :] * (0.93 + 0.05 * np.sin(x2 * 2.3) * np.sin(y2 * 2.1) + 0.03 * f)[..., None]
Image.fromarray((np.clip(lin, 0, 1) * 255).astype(np.uint8)).save(os.path.join(outdir, 'linen_col.png'))
print('saved robe_col, linen_col')
