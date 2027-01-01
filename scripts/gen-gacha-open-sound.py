# 3Dの開封演出の効果音（assets/gacha/open-*.wav）を合成する。録音・素材集・AIは使わず、計算だけで作る。
# 使い方: python3 scripts/gen-gacha-open-sound.py （numpy と node が必要）
# 時刻は src/lib/gacha/open-show.ts・open-ten.ts の表から読む。表を変えたら、作り直す（test/open-sound.test.ts が見張る）
import json
import os
import subprocess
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


# 部品: 名前 → (音, 山が頭から何秒後にあるか)
PART = {}


def keep(name, x, peak, top):
    x = x / np.abs(x).max() * peak
    k = int(SR * 0.06)
    x[-k:] *= np.linspace(1, 0, k)
    PART[name] = (x, top)


def write(name, x):
    with wave.open(os.path.join(OUT, f'open-{name}.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())
    print(name, round(len(x) / SR, 2), 's')


def rise(sec, step=0):
    """ためる: 低いうなりと、上がっていく風の音。ちょうど sec で盛り上がりきって、すっと引く。step: 何区切り目か（高く、強くなっていく）"""
    t = T(sec)
    k = t / sec
    f = 1.26**step
    sweep = np.cumsum((70 + 110 * k**2) * f) / SR * 2 * np.pi
    low = np.sin(sweep) * 0.5 + np.sin(sweep * 1.5) * 0.25 + np.sin(sweep * 2.01) * 0.2
    air = sum(band(noise(sec), lo * f, lo * f * 1.6)[: len(t)] * np.exp(-(((k - c) / 0.2) ** 2)) for lo, c in ((400, 0.1), (900, 0.35), (1800, 0.6), (3200, 0.85), (4200, 1.05)))
    air /= np.abs(air).max()
    x = (low * (0.15 + 0.85 * k**1.5) + air * 0.75 * k**1.5) * np.minimum(1, t * 6)
    x = x / np.abs(x).max() * 0.7
    n = int(SR * 0.07)
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n))
    return x


# 光の色が上がる: 明るい和音が1つ
b = np.zeros(int(SR * 0.9))
for i, f in enumerate((587.3, 880, 1174.7, 1760)):
    put(b, bell(f, 0.8, 0.8), 0.018 * i, 0.8 - 0.12 * i)
keep('step', hall(b, 1.0, 0.4, 0.4), 0.7, 0.03)

# 暗転: 明かりが落ちて、音が遠のく（暗転より先に鳴って、URだと分からないようにする）
b = band(noise(0.45), 300, 2200) * np.linspace(1, 0, int(SR * 0.45)) ** 3 * np.minimum(1, T(0.45) * 200)
keep('hush', b, 0.35, 0)

# 息を吸う音: 区切りの瞬間へ向かってふくらみ、そこで切れる
b = band(noise(0.26), 1200, 5200) * np.linspace(0, 1, int(SR * 0.26)) ** 2.5
n = int(SR * 0.012)
b[-n:] *= np.linspace(1, 0, n)
x = b / np.abs(b).max()
PART['inhale'] = (x, 0.26)

# 心臓の音
tt = T(0.35)
# iPhoneのスピーカーでも聞こえるよう、ひずませて倍音を足し、胸をたたくような低い雑音を重ねる
tone = np.tanh(2.6 * np.sin(2 * np.pi * (58 * tt + 90 * (1 - np.exp(-tt * 30)) / 30))) * np.exp(-tt * 13)
thud = band(noise(0.35), 130, 520) * np.exp(-tt * 26)
keep('beat', tone * 0.7 + thud / np.abs(thud).max() * 0.6, 0.62, 0.015)

# はじける: 低い衝撃と、広い響き
tt = T(1.3)
boom = np.sin(2 * np.pi * (42 * tt + 110 * (1 - np.exp(-tt * 16)) / 16)) * np.exp(-tt * 3.6)
crack = band(noise(1.3), 900, 9000) * np.exp(-tt * 16)
crack /= np.abs(crack).max()
wash = band(noise(1.3), 2500, 11000) * np.exp(-tt * 3.2)
wash /= np.abs(wash).max()
keep('boom', hall(np.tanh(boom * 1.6) + crack * 0.5 + wash * 0.22, 2.0, 0.5, 1.0), 0.92, 0.005)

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
keep('tape', hall(b, 1.0, 0.3, 0.3), 0.6, 0)

# カードが返る: 布を切るような短い風
def turn(top, wide):
    tt = T(top + wide * 3)
    n = len(tt) / SR
    return sum(band(noise(n), lo, lo * 2)[: len(tt)] * np.exp(-(((tt - top - d * wide) / wide) ** 2)) * g for lo, d, g in ((500, -0.7, 0.8), (1100, 0, 1), (2400, 0.6, 0.8)))


keep('turn', turn(0.2, 0.07), 0.55, 0.2)

# 並んだカードが、自分の場所に収まる
tt = T(0.09)
keep('deal', band(noise(0.09), 700, 3600) * np.exp(-tt * 70) + np.sin(2 * np.pi * 210 * tt) * np.exp(-tt * 60) * 0.12, 0.5, 0.004)

# 表が見えた: 上へ開くきらめき
b = np.zeros(int(SR * 1.5))
for i, f in enumerate((1046.5, 1318.5, 1568, 2093, 2637, 3136)):
    put(b, bell(f, 1.1, 0.6), 0.045 * i, 0.75 - 0.07 * i)
keep('shine', hall(b, 1.4, 0.45, 0.6), 0.7, 0)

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
keep('ur', hall(b, 2.0, 0.45, 0.2), 0.85, 0)

# ───────── 時間割のとおりに並べて、1本の曲にする ─────────
TABLE = json.loads(
    subprocess.check_output(
        [
            'node', '--input-type=module', '-e',
            """
import { cuesOf, showOf, swellsOf } from './src/lib/gacha/open-show.ts';
import { bigFlow, planTen, tenCues } from './src/lib/gacha/open-ten.ts';
const ten = (best) => planTen([0, 0, 0, 0, 0, 0, 0, 0, 0, best]);
const song = (show, cues) => ({ swells: swellsOf(show), cues: cues.filter((c) => c.sound) });
console.log(JSON.stringify({
  ...Object.fromEntries([0, 1, 2, 3].map((r) => [`one-${r}`, song(showOf(r), cuesOf(showOf(r)))])),
  ...Object.fromEntries([2, 3].map((r) => [`ten-${r}`, song(ten(r).show, tenCues(ten(r)))])),
  tease: bigFlow(2, false),
  brisk: bigFlow(2, true),
}));
""",
        ],
        cwd=os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'),
        stderr=subprocess.DEVNULL,
    )
)
FLOWS = {'open-tease': TABLE.pop('tease'), 'open-tease-brisk': TABLE.pop('brisk')}
# 同じ区切りの音は、どの曲でも同じ物を使う（音の違いで先に分からないように）
SWELLS = {}


def swell(sec, step):
    key = (round(sec, 3), step)
    if key not in SWELLS:
        SWELLS[key] = rise(sec, step)
    return SWELLS[key]


for name, song in TABLE.items():
    at = [(swell(w['to'] - w['from'], i), w['from'], 0.42 + 0.12 * i + (0.12 if name.startswith('ten') else 0)) for i, w in enumerate(song['swells'])]
    for c in song['cues']:
        x, top = PART[c['sound']]
        at.append((x, max(0, c['at'] - top), c['volume']))
    b = np.zeros(int(SR * max(s + len(x) / SR for x, s, _ in at)) + 1)
    for x, s, g in at:
        put(b, x, s, g)
    # 重なって大きくなりすぎた所だけ、やわらかく抑える
    write(name, np.where(np.abs(b) > 0.7, np.sign(b) * (0.7 + 0.28 * np.tanh((np.abs(b) - 0.7) / 0.28)), b))

# めくった時に鳴らす物（いつ押されるか決まっていないので、曲には入れない）
x = turn(0.08, 0.035)
write('turn', x / np.abs(x).max() * 0.55)
write('shine', PART['shine'][0])

# 「すべてめくる」: 10枚が35ミリ秒ずつずれて流れるようにめくれる。山は最初の1枚が真横を向く0.16秒後から
b = np.zeros(int(SR * 0.85))
for i in range(10):
    x = turn(0.08, 0.03 + 0.001 * i)
    put(b, x / np.abs(x).max(), 0.08 + 0.035 * i, 0.55 + 0.05 * i)
write('sweep', b / np.abs(b).max() * 0.6)

# 手前に大きく出たカードの溜め: 風が引いて、鼓動が速くなり、静けさの中で1つだけ鳴る
for name, f in FLOWS.items():
    b = np.zeros(int(SR * (f['hold'] + 0.5)))
    put(b, rise(f['hold'] - 0.15, 1), 0.15, 0.6)
    for i, at in enumerate(f['beats']):
        x, top = PART['beat']
        put(b, x, at - top, 1.0 if i == len(f['beats']) - 1 else 0.7)
    write(name.removeprefix('open-'), b)

# 金から虹へ変わる音: 明るい和音が上へ開く
b = np.zeros(int(SR * 1.0))
for i, f in enumerate((880, 1174.7, 1480, 1760, 2349)):
    put(b, bell(f, 0.9, 0.8), 0.03 * i, 0.8 - 0.1 * i)
b = hall(b, 1.0, 0.4, 0.4)
write('rise', b / np.abs(b).max() * 0.7)
