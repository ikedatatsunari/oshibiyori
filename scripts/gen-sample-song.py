# 案内で流す見本の曲（assets/guide/sample-song.m4a）を作る。音はすべてここで計算する。外の音源・録音・曲は使わない
import os, subprocess, tempfile, wave
import numpy as np

SR, BPM = 32000, 112
B = 60 / BPM
BARS = 8
N = int(SR * B * 4 * BARS)
out = np.zeros(N + SR * 3)
f = lambda m: 440 * 2 ** ((m - 69) / 12)


def add(t, m, dur, vol, kind):
    n = int(SR * (dur + .5))
    x = np.arange(n) / SR
    w = f(m)
    if kind == 'bell':
        s = sum(a * np.sin(2 * np.pi * w * k * x) * np.exp(-x * d) for k, a, d in ((1, 1, 3.2), (2, .38, 5), (3, .16, 8), (5.4, .05, 14)))
        env = np.minimum(x / .004, 1)
    elif kind == 'pad':
        s = sum(np.sin(2 * np.pi * w * (1 + c) * x + p) + .25 * np.sin(4 * np.pi * w * (1 + c) * x) for c, p in ((-.0018, 0), (.0021, 1.7)))
        env = np.minimum(x / .12, 1) * np.clip((dur + .35 - x) / .35, 0, 1)
    else:  # bass
        s = np.sin(2 * np.pi * w * x) + .3 * np.sin(4 * np.pi * w * x)
        env = np.minimum(x / .008, 1) * np.exp(-x * 2.2) * np.clip((dur + .1 - x) / .1, 0, 1)
    i = int(SR * t)
    out[i:i + n] += (s * env * vol)[:len(out) - i]


def tick(t, vol, hz):
    n = int(SR * .09)
    x = np.arange(n) / SR
    s = np.random.default_rng(int(t * 1000)).normal(size=n)
    s = np.diff(s, prepend=0) if hz else np.sin(2 * np.pi * (48 + 70 * np.exp(-x * 45)) * x) * 2
    i = int(SR * t)
    out[i:i + n] += s * np.exp(-x * (60 if hz else 26)) * vol


CH = [(53, 57, 60, 64), (55, 59, 62, 67), (52, 55, 59, 64), (57, 60, 64, 67)] * 2
ROOT = [41, 43, 40, 45] * 2
# (拍, 音, 長さ)
MEL = [(0, 72, 1), (1, 76, .5), (1.5, 79, 1), (2.5, 77, .5), (3, 76, 1), (4, 74, 1.5), (5.5, 71, .5), (6, 74, 1), (7, 79, 1), (8, 76, 1), (9, 71, .5), (9.5, 72, .5), (10, 74, 1), (11, 76, 1), (12, 72, 2.5),
       (16, 72, .5), (16.5, 76, .5), (17, 81, 1), (18, 79, 1), (19, 76, 1), (20, 79, 1), (21, 74, 1), (22, 83, .5), (22.5, 81, .5), (23, 79, 1), (24, 76, 1.5), (25.5, 79, .5), (26, 84, 1), (27, 83, 1), (28, 81, 3)]
for b in range(BARS):
    t = b * 4 * B
    for m in CH[b]:
        add(t, m, 4 * B, .035, 'pad')
    for k in range(8):
        add(t + k * B / 2, CH[b][(0, 2, 1, 3, 2, 3, 1, 2)[k]] + 12, B / 2, .05, 'bell')
        tick(t + k * B / 2, .018 if k % 2 else .010, 1)
    for k in (0, 1.5, 2, 3.5):
        add(t + k * B, ROOT[b], B * .8, .17, 'bass')
    for k in (0, 2):
        tick(t + k * B, .16, 0)
for t, m, d in MEL:
    add(t * B, m, d * B, .17, 'bell')
# 余韻は頭に重ねて、つなぎ目なくくり返す
tail = out[N:].copy()
out = out[:N]
out[:len(tail)] += tail
out = np.tanh(out / np.abs(out).max() * 1.3) * .72
dst = os.path.join(os.path.dirname(__file__), '..', 'assets', 'guide')
os.makedirs(dst, exist_ok=True)
with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
    with wave.open(tmp.name, 'wb') as w:
        w.setparams((1, 2, SR, N, 'NONE', ''))
        w.writeframes((out * 32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', tmp.name, '-c:a', 'aac', '-b:a', '80k', os.path.join(dst, 'sample-song.m4a')], check=True)
