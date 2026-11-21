"""Ткань кафтана Гайр-хана по выкройке халата-кимоно (MakeHuman, CC0): детали — шёлк индиго с медальонами
«тон в тон» (как у среднеазиатских тканей XII–XIII вв.), узкие полосы ворота — марена с золотым геометрическим узором,
по нижнему краю каждой детали — мареновая кайма.
Запуск: python3 tools/textures/kaftan_tex.py <F_Kimono_COL.png> <выход.png> [base=r,g,b] [band=r,g,b] [only]
  base — цвет шёлка, band — цвет каймы и ворота (0…1), only — только ткань кафтана, без войлока, меха и доспеха
  (так делаются халаты других героев: Угэдэй, Чагатай, Карача).
"""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage

src, out = sys.argv[1], sys.argv[2]
OPT = dict(a.split("=", 1) for a in sys.argv[3:] if "=" in a)
ONLY = "only" in sys.argv[3:]
def rgb(key, dflt): return np.array([float(x) for x in OPT[key].split(",")], np.float32) if key in OPT else np.array(dflt, np.float32)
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
indigo = rgb("base", (0.07, 0.1, 0.24))
silk = indigo[None, None, :] * (weave * (1 + 0.06 * noise))[..., None] * (1 + 0.28 * roundel)[..., None]

# марена с золотым узором (ромбы и точки) — для полос
madder = rgb("band", (0.46, 0.11, 0.08))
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
if ONLY: sys.exit(0)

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

# ---- боевой облик: пластинчатый доспех (ламеллы на ремешках), кольчуга, сталь шлема ----
S2 = 1024
yy2, xx2 = np.mgrid[0:S2, 0:S2].astype(np.float32)
pw, ph = 32.0, 64.0                                   # пластина: ширина и высота в пикселях
row = np.floor(yy2 / ph); colx = (xx2 + (row % 2) * pw / 2) % pw   # ряды со сдвигом в полпластины
py = yy2 % ph
plate_edge = np.minimum(np.minimum(colx, pw - colx), np.minimum(py, ph - py))
shade = np.clip(plate_edge / 5.0, 0, 1)            # края пластин темнее (зазоры)
holes = (((colx - pw / 2) ** 2 + (py - 10) ** 2) < 5) | (((colx - pw / 2) ** 2 + (py - ph + 10) ** 2) < 5)
lace = (np.abs(py - ph + 6) < 3) & ((xx2 % 8) < 4)  # кожаная шнуровка между рядами
rust = tileable_noise(S2, 6, 9)
iron = np.array((0.36, 0.35, 0.33), np.float32)[None, None, :] * (0.55 + 0.45 * shade)[..., None] * (1 + 0.12 * rust)[..., None]
iron[holes] = (0.05, 0.04, 0.03)
iron[lace] = (0.24, 0.13, 0.07)
Image.fromarray((np.clip(iron, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d, 'lamellar_col.png'))
# кольчуга: мелкие кольца
rr = np.sqrt(((xx2 % 8) - 4) ** 2 + ((yy2 + (np.floor(xx2 / 8) % 2) * 4) % 8 - 4) ** 2)
ringm = np.clip(1 - np.abs(rr - 2.6) / 1.2, 0, 1)
mail = np.array((0.46, 0.45, 0.43), np.float32)[None, None, :] * (0.42 + 0.58 * ringm)[..., None] * (1 + 0.1 * rust)[..., None]
Image.fromarray((np.clip(mail, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d, 'mail_col.png'))
# сталь шлема: полировка с потёртостями и лёгкой ржавчиной
st = tileable_noise(S2, 2, 12); st2 = tileable_noise(S2, 20, 13)
steel = np.array((0.55, 0.55, 0.56), np.float32)[None, None, :] * (1 + 0.05 * st + 0.08 * st2)[..., None]
rmask = np.clip((tileable_noise(S2, 4, 14) - 2.0) * 0.6, 0, 0.7)[..., None]
steel = steel * (1 - rmask) + np.array((0.35, 0.2, 0.12), np.float32) * rmask
Image.fromarray((np.clip(steel, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d, 'steel_col.png'))
print('saved lamellar, mail, steel')

# ---- финал на крыше: тот же кафтан после дней осады — пыль, сажа, выгоревшие пятна ----
k = np.asarray(Image.open(out).convert('RGB')).astype(np.float32) / 255
KH, KW, _ = k.shape
rd = np.random.default_rng(21)
def nz(sig, seed):
    r = np.random.default_rng(seed).random((KH, KW)).astype(np.float32)
    g = ndimage.gaussian_filter(r, sig); return (g - g.mean()) / (g.std() + 1e-6)
blot = np.clip(0.12 + 0.07 * nz(30, 31) + 0.05 * nz(6, 32), 0, 0.35)           # пыльные разводы
speck = (np.random.default_rng(33).random((KH, KW)) > 0.985).astype(np.float32) * 0.15
lab_y = np.zeros((KH, KW), np.float32)                                              # к низу каждой детали пыли больше
for kk in range(1, n + 1):
    m = lab == kk
    ys, _ = np.nonzero(m)
    if len(ys) < 50: continue
    lab_y[m] = (yy[m] - ys.min()) / max(1, ys.max() - ys.min())
dust_amt = np.clip(blot + 0.45 * lab_y ** 3 + speck, 0, 0.6)[..., None]
dust = np.array((0.52, 0.45, 0.36), np.float32)
soot = np.clip(0.12 * nz(25, 34) - 0.08, 0, 0.18)[..., None]                         # пятна копоти
d = k * (1 - dust_amt) + dust * dust_amt
d = d * (1 - soot)
gray = d.mean(-1, keepdims=True); d = gray + (d - gray) * 0.85                      # выгоревшая ткань
Image.fromarray((np.clip(d, 0, 1) * 255).astype(np.uint8)).save(os.path.join(d_ := os.path.dirname(out), 'kaftan_dusty_col.png'))
print('saved dusty kaftan')
