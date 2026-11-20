"""Пластинчатый доспех монгольского воина по миниатюрам альбомов Дица (XIV в.): светлые стальные пластинки
рядами, ряды связаны цветными шнурами (синие и красные), пластинки внахлёст, у каждой — отверстия под шнур.
Текстура бесшовная, ложится на выкройку халата (UV кимоно MakeHuman).
Запуск: python3 tools/textures/lamellar_tex.py <выход.png>
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

out = sys.argv[1]
N = 1024
ROW, COLW = 64, 32                     # высота ряда и ширина пластинки (16 рядов, 32 пластинки в ряду)
rng = np.random.default_rng(11)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
row = (yy // ROW).astype(int)
shift = (row % 2) * (COLW / 2)        # ряды со сдвигом на полпластинки
lx = (xx + shift) % COLW              # координаты внутри пластинки
ly = yy % ROW
col = ((xx + shift) // COLW).astype(int)

# пластинка: скруглённый верх, к низу темнее (нижний край уходит под следующий ряд)
edge = np.minimum(lx, COLW - 1 - lx)
plate = (edge > 0.8) & (ly > 1) & (ly < ROW - 9)
R = 7.0                                   # скруглённые верхние углы пластинки
cxr = np.where(lx < COLW / 2, R, COLW - 1 - R)
corner = (ly < R + 1) & ((lx < R) | (lx > COLW - 1 - R)) & ((lx - cxr) ** 2 + (ly - R - 1) ** 2 > R * R)
plate &= ~corner
shade = 1.0 - 0.28 * (ly / ROW) + 0.12 * np.exp(-((lx - COLW * 0.35) ** 2) / 40)   # выпуклость: блик слева
var = rng.random((N // ROW + 1, N // COLW + 2)).astype(np.float32)
pv = var[np.clip(row, 0, var.shape[0] - 1), np.clip(col, 0, var.shape[1] - 1)]
steel = np.array((0.74, 0.77, 0.8), np.float32)
grain = ndimage.gaussian_filter(rng.random((N, N)).astype(np.float32), 1.2)
img = np.zeros((N, N, 3), np.float32) + np.array((0.12, 0.11, 0.1), np.float32)   # щели между пластинками
p = (shade * (0.9 + 0.12 * pv) * (0.95 + 0.1 * grain))[..., None] * steel
img = np.where(plate[..., None], p, img)

# шнуры: горизонтальная обвязка в низу ряда, по рядам чередуются синий и красный
lace_col = np.where((row % 2 == 0)[..., None], np.array((0.22, 0.32, 0.55), np.float32), np.array((0.58, 0.16, 0.12), np.float32))
lace_band = (ly >= ROW - 9) & (ly <= ROW - 1)
stitch = (((xx + yy) % 8) < 5)                                             # плетёный шнур — косые стежки
lace = lace_band & stitch
img = np.where(lace[..., None], lace_col * (0.85 + 0.2 * grain[..., None]), img)
# отверстия под шнур в верхней части пластинки
holes = ((lx - COLW / 2) ** 2 + (ly - 16) ** 2 < 4) | ((lx - COLW / 2) ** 2 + (ly - 26) ** 2 < 4)
img = np.where((holes & plate)[..., None], img * 0.35, img)

img = ndimage.gaussian_filter(img, (0.6, 0.6, 0))
Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(out)
print("lamellar ->", out)
