# Нарезка звуков для İzTime из записей BigSoundBank (CC0): моно 48 кГц, короткие — по пику, петли — с перекрёстным переходом.
# Запуск: python3 tools/audio/cut_sfx.py <папка с WAV исходников BigSoundBank> <папка вывода>, затем
#   afconvert -f m4af -d aac -b 64000 <файл>.wav public/audio/sfx/<файл>.m4a
# Исходники (номера на bigsoundbank.com, CC0): 0105 0128 0129 0284 0548 0549 0573 0610 0611 0806 0863 0987 1549
#   1796 2338 2361 2516 2580 2728 3216 3515 — в репозиторий не кладутся.
import sys, numpy as np, os
from scipy.io import wavfile
from scipy.signal import butter, sosfiltfilt, resample_poly
SRC, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
SR = 48000
def load(n):
    sr, x = wavfile.read(os.path.join(SRC, n + '.wav')); x = x.astype(np.float32) / 32768
    if x.ndim > 1: x = x.mean(1)
    if sr != SR: x = resample_poly(x, SR // 100, sr // 100).astype(np.float32)
    return x
def seg(x, a, b): return x[int(a * SR):int(b * SR)].copy()
def fades(x, fi=0.005, fo=0.05):
    n1, n2 = int(fi * SR), int(fo * SR)
    if n1: x[:n1] *= np.linspace(0, 1, n1)
    if n2: x[-n2:] *= np.linspace(1, 0, n2)
    return x
def peak(x, db=-1.0): return x / (np.abs(x).max() + 1e-9) * 10 ** (db / 20)
def rms(x, db=-20.0): return x / (np.sqrt((x ** 2).mean()) + 1e-9) * 10 ** (db / 20)
def loop(x, xf):
    n = int(xf * SR); head, tail = x[:n], x[-n:]
    w = np.linspace(0, 1, n)
    body = x[n:-n].copy() if len(x) > 2 * n else x[n:]
    return np.concatenate([body, tail * (1 - w) + head * w]).astype(np.float32)
def lp(x, f, order=4): return sosfiltfilt(butter(order, f, 'low', fs=SR, output='sos'), x).astype(np.float32)
def hp(x, f, order=2): return sosfiltfilt(butter(order, f, 'high', fs=SR, output='sos'), x).astype(np.float32)
def save(name, x):
    x = np.clip(x, -1, 1); wavfile.write(os.path.join(OUT, name + '.wav'), SR, (x * 32767).astype(np.int16)); print(name, round(len(x) / SR, 2), 's')
# гул толпы без разборчивых слов: три куска одной записи внахлёст, верх срезан
def walla(x, starts, dur, cut):
    m = sum(seg(x, s, s + dur) for s in starts) / len(starts)
    m = hp(lp(m, cut), 120)
    return rms(loop(m, 2.0), -22)
# короткие
save('clash1', peak(fades(seg(load('0129'), 0, 0.9))))
save('clash2', peak(fades(seg(load('2580'), 0.26, 1.3))))
save('swish', peak(fades(seg(load('0128'), 0.04, 0.5)), -3))
save('whoosh', peak(fades(seg(load('1796'), 0.12, 0.9)), -3))
h = load('0105'); save('hit1', peak(fades(seg(h, 0.72, 1.36)))); save('hit2', peak(fades(seg(h, 1.38, 2.2))))
p = load('0806'); save('hit3', peak(fades(seg(p, 0.04, 0.6)))); save('hit4', peak(fades(seg(p, 1.06, 1.62))))
save('pain', peak(fades(load('2361'), 0.002, 0.08), -2))
save('bow', peak(fades(seg(load('0549'), 0.08, 0.9))))
a = load('0548'); save('arrowhit1', peak(fades(seg(a, 0.12, 0.72)))); save('arrowhit2', peak(fades(seg(a, 1.58, 2.2))))
save('arrowfly', peak(fades(seg(load('0573'), 1.36, 2.4), 0.02, 0.2), -4))
save('neigh1', peak(fades(seg(load('0863'), 0.1, 3.0), 0.01, 0.3), -2))
save('neigh2', peak(fades(load('0284'), 0.01, 0.2), -2))
save('donkey', peak(fades(seg(load('1549'), 1.0, 8.0), 0.02, 0.4), -2))
save('drum', peak(fades(seg(load('2338'), 0, 2.5), 0.002, 0.4)))
# петли
save('gallop', rms(loop(seg(load('0611'), 0.4, 12.6), 0.25), -18))
save('trot', rms(loop(seg(load('0610'), 0.1, 13.6), 0.25), -18))
save('steps', rms(loop(hp(seg(load('3216'), 0.1, 20.1), 80), 0.4), -22))
save('cart', rms(loop(hp(seg(load('2516'), 1.0, 21.0), 90), 0.6), -22))
save('fire', rms(loop(seg(load('0987'), 4.0, 34.0), 1.5), -24))
save('crowd', walla(load('3515'), [3, 38, 72], 34, 1300))
save('market', walla(load('2728'), [12, 74, 136], 42, 1500))
