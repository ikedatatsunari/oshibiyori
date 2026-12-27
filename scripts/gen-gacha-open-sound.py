# 3Dの開封演出の効果音（assets/gacha/open-*.wav）を合成する。録音・素材集・AIは使わず、計算だけで作る。
# 使い方: python3 scripts/gen-gacha-open-sound.py （numpy が必要）
import os
import wave

import numpy as np

SR = 32000
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'gacha')
rng = np.random.default_rng(7)
T = lambda s: np.arange(int(SR * s)) / SR
noise = lambda s: rng.standard_normal(int(SR * s))


def band(x, lo, hi):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    m = 1 / (1 + (lo / np.maximum(f, 1)) ** 6) / (1 + (f / hi) ** 6)
    return np.fft.irfft(np.fft.rfft(x) * m, len(x))


def hall(x, sec=1.6, wet=0.35, tail=0.9):
    """広い会場の響き"""
    n = noise(sec) * np.exp(-T(sec) * 4.2 / sec)
    n = band(n, 180, 6500)
    n /= np.sqrt((n**2).sum())
    y = np.concatenate([x, np.zeros(int(SR * tail))])
    size = len(y) + len(n)
    r = np.fft.irfft(np.fft.rfft(y, size) * np.fft.rfft(n, size), size)[: len(y)]
    return y + wet * r


def bell(f, s, bright=1.0):
    t = T(s)
    return sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * k) for m, a, k in ((1, 1, 3.2), (2.01, 0.45 * bright, 5), (3.03, 0.22 * bright, 7.5), (5.4, 0.1 * bright, 12)))


def put(buf, x, at, g=1.0):
    i = int(SR * at)
    n = min(len(x), len(buf) - i)
    buf[i : i + n] += x[:n] * g


def save(name, x, peak=0.85):
    x = x / np.abs(x).max() * peak
    k = int(SR * 0.06)
    x[-k:] *= np.linspace(1, 0, k)
    with wave.open(os.path.join(OUT, f'open-{name}.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((x * 32767).astype('<i2').tobytes())
    print(name, round(len(x) / SR, 2), 's')


# ためる: 低いうなりと、上がっていく風の音（2.7秒。早くはじけるときは破裂音が上に重なる）
t = T(2.7)
k = t / 2.7
sweep = np.cumsum(70 + 160 * k**2) / SR * 2 * np.pi
low = np.sin(sweep) * 0.5 + np.sin(sweep * 1.5) * 0.25 + np.sin(sweep * 2.01) * 0.2
air = sum(band(noise(2.7), lo, lo * 1.6) * np.exp(-(((k - c) / 0.2) ** 2)) for lo, c in ((400, 0.1), (900, 0.35), (1800, 0.6), (3400, 0.85), (5200, 1.05)))
air /= np.abs(air).max()
save('rise', (low * (0.25 + 0.75 * k) + air * 0.7 * k) * np.minimum(1, t * 6), 0.7)

# 光の色が上がる: 明るい和音が1つ
b = np.zeros(int(SR * 0.9))
for i, f in enumerate((587.3, 880, 1174.7, 1760)):
    put(b, bell(f, 0.8, 0.8), 0.018 * i, 0.8 - 0.12 * i)
save('step', hall(b, 1.0, 0.4, 0.4), 0.7)

# 暗転: 吸いこまれて、心臓の音が2つ
b = np.zeros(int(SR * 1.0))
s = band(noise(0.3), 500, 3000) * np.linspace(0, 1, int(SR * 0.3)) ** 3
put(b, s / np.abs(s).max(), 0, 0.35)
for at, g in ((0.32, 1), (0.5, 0.7)):
    tt = T(0.35)
    put(b, np.sin(2 * np.pi * (46 * tt + 9 * (1 - np.exp(-tt * 22)) / 22 * 6)) * np.exp(-tt * 11), at, g)
save('hush', b, 0.8)

# はじける: 低い衝撃と、広い響き
tt = T(1.3)
boom = np.sin(2 * np.pi * (42 * tt + 110 * (1 - np.exp(-tt * 16)) / 16)) * np.exp(-tt * 3.6)
crack = band(noise(1.3), 900, 9000) * np.exp(-tt * 16)
crack /= np.abs(crack).max()
wash = band(noise(1.3), 2500, 11000) * np.exp(-tt * 3.2)
wash /= np.abs(wash).max()
save('boom', hall(np.tanh(boom * 1.6) + crack * 0.5 + wash * 0.22, 2.0, 0.5, 1.0), 0.92)

# 銀テープ: 空気の抜ける音と、薄い金属がこすれるきらきら
b = np.zeros(int(SR * 1.7))
pop = band(noise(0.25), 250, 2600) * np.exp(-T(0.25) * 22)
put(b, pop / np.abs(pop).max(), 0, 0.9)
put(b, pop / np.abs(pop).max(), 0.045, 0.6)
for i in range(120):
    at = 0.08 + 1.35 * rng.random() ** 1.5
    f = 4200 + 6500 * rng.random()
    tt = T(0.05)
    put(b, np.sin(2 * np.pi * f * tt) * np.exp(-tt * 90), at, 0.11 * (1 - at / 1.7))
save('tape', hall(b, 1.0, 0.3, 0.3), 0.6)

# カードが返る: 布を切るような短い風
tt = T(0.42)
w = sum(band(noise(0.42), lo, lo * 2) * np.exp(-(((tt - c) / 0.07) ** 2)) for lo, c in ((500, 0.1), (1100, 0.19), (2400, 0.28)))
save('turn', w, 0.55)

# 表が見えた: 上へ開くきらめき
b = np.zeros(int(SR * 1.5))
for i, f in enumerate((1046.5, 1318.5, 1568, 2093, 2637, 3136)):
    put(b, bell(f, 1.1, 0.6), 0.045 * i, 0.75 - 0.07 * i)
save('shine', hall(b, 1.4, 0.45, 0.6), 0.7)

# URだけ: 会場に広がる和音（ニ長調で、明るく持ち上がる）
b = np.zeros(int(SR * 3.4))
for at, fs, dur in ((0, (146.8, 220, 293.7, 370, 440), 1.3), (0.85, (196, 293.7, 392, 493.9, 587.3), 1.3), (1.75, (220, 293.7, 440, 587.3, 740, 880), 1.6)):
    tt = T(dur)
    env = np.minimum(1, tt * 9) * np.exp(-np.maximum(0, tt - dur * 0.55) * 4)
    for f in fs:
        v = sum(np.sin(2 * np.pi * f * m * (1 + c) * tt + c * 900) / m**1.5 for m in (1, 2, 3, 4) for c in (-0.0022, 0.0017))
        put(b, v * env, at, 0.16)
for i, f in enumerate((1174.7, 1480, 1760, 2349, 1760, 2349, 2960, 3520)):
    put(b, bell(f, 0.9, 0.6), 1.75 + 0.07 * i, 0.3)
save('ur', hall(b, 2.0, 0.45, 0.2), 0.85)
