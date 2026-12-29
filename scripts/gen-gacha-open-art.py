# 3Dの開封演出のカード裏の絵（assets/gacha3d/open-back.png・open-back-bump.png）を作る。
# 外部の素材・フォント・AIは使わず、線の計算だけで描く。使い方: python3 scripts/gen-gacha-open-art.py （Pillow と numpy が必要）
# open-back.png: 箔を押す所が白い透過PNG（色と金属の光はアプリで付ける）。open-back-bump.png: 箔の盛り上がりの向き（法線）
import math
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'gacha3d')
W, H, S = 640, 896, 3
im = Image.new('L', (W * S, H * S), 0)
d = ImageDraw.Draw(im)
CX, CY = W * S / 2, H * S / 2


def line(pts, w, close=False, v=255):
    p = [(x * S, y * S) for x, y in pts]
    if close:
        p += p[:2]
    d.line(p, fill=v, width=max(1, round(w * S)), joint='curve')


def ring(r, w, cx=W / 2, cy=H / 2, v=255):
    line([(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 361)], w, v=v)


def rrect(m, r, w):
    d.rounded_rectangle([m * S, m * S, (W - m) * S, (H - m) * S], radius=r * S, outline=255, width=round(w * S))


def star(cx, cy, r, inner=0.16, n=4, rot=0.0, v=255):
    p = []
    for i in range(n * 2):
        a = rot - math.pi / 2 + i * math.pi / n
        q = r if i % 2 == 0 else r * inner
        p.append(((cx + q * math.cos(a)) * S, (cy + q * math.sin(a)) * S))
    d.polygon(p, fill=v)


# 外の枠（太・細の二重）
rrect(20, 30, 5)
rrect(33, 22, 1.6)
# 真ん中の花のような編み目（ペンライトを振った軌跡のイメージ）
for k, (R, a, n, w) in enumerate([(196, 30, 12, 1.7), (196, 30, 12, 1.7), (150, 22, 10, 1.5), (150, 22, 10, 1.5)]):
    ph = math.pi * (k % 2)
    line([(W / 2 + (R + a * math.cos(n * t + ph)) * math.cos(t), H / 2 + (R + a * math.cos(n * t + ph)) * math.sin(t)) for t in np.linspace(0, 2 * math.pi, 1441)], w)
ring(238, 3)
ring(247, 1.2)
ring(118, 4)
ring(108, 1.3)
for i in range(72):
    a = i * math.pi / 36
    q = 262 if i % 6 == 0 else 255
    line([(W / 2 + 251 * math.cos(a), H / 2 + 251 * math.sin(a)), (W / 2 + q * math.cos(a), H / 2 + q * math.sin(a))], 1.8 if i % 6 == 0 else 1.1)
# 真ん中のしるし: ハートの中に四方へ光る星
hp = []
for t in np.linspace(0, 2 * math.pi, 241):
    x = 16 * math.sin(t) ** 3
    y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
    hp.append((W / 2 + x * 4.5, H / 2 - 2 - y * 4.5))
d.polygon([(x * S, y * S) for x, y in hp], fill=255)
star(W / 2, H / 2 - 6, 44, 0.2, v=0)
star(W / 2, H / 2 - 6, 17, 0.4, 4, math.pi / 4, v=0)
# 上下の扇（客席に広がる光）
for sy in (-1, 1):
    ox, oy = W / 2, H / 2 + sy * (H / 2 - 40)
    for i in range(-9, 10):
        a = i * 0.155
        r0, r1 = 26, 108 - abs(i) * 5.2
        line([(ox + r0 * math.sin(a), oy - sy * r0 * math.cos(a)), (ox + r1 * math.sin(a), oy - sy * r1 * math.cos(a))], 2.2 if i % 3 == 0 else 1.1)
        if i % 3 == 0:
            star(ox + (r1 + 13) * math.sin(a), oy - sy * (r1 + 13) * math.cos(a), 11 if i else 16)
    line([(ox + 20 * math.sin(a), oy - sy * 20 * math.cos(a)) for a in np.linspace(-1.5, 1.5, 60)], 3)
# 角の飾り
for sx in (0, 1):
    for sy in (0, 1):
        cx, cy = (62 if sx == 0 else W - 62), (62 if sy == 0 else H - 62)
        star(cx, cy, 24, 0.22)
        for r, w in ((40, 2.4), (52, 1.2)):
            a0 = {(0, 0): 0, (1, 0): math.pi / 2, (1, 1): math.pi, (0, 1): 1.5 * math.pi}[(sx, sy)]
            line([(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(a0, a0 + math.pi / 2, 40)], w)
# こまかい星くず（決まった場所）
for i in range(90):
    x = 56 + (i * 197) % (W - 112)
    y = 56 + (i * 311) % (H - 112)
    if math.hypot(x - W / 2, y - H / 2) > 276 and 150 < y < H - 150:
        star(x, y, 3 + (i % 4) * 1.6)

mask = im.resize((W, H), Image.LANCZOS)
rgba = Image.new('RGBA', (W, H), (255, 255, 255, 0))
rgba.putalpha(mask)
rgba.save(os.path.join(OUT, 'open-back.png'), optimize=True)
# 盛り上がり: ふちを丸めた高さから向きを出す
h = np.asarray(im.filter(ImageFilter.GaussianBlur(1.4 * S)).resize((W, H), Image.LANCZOS), dtype=float) / 255
gy, gx = np.gradient(h)
k = 5.0
n = np.dstack([-gx * k, gy * k, np.ones_like(h)])
n /= np.linalg.norm(n, axis=2, keepdims=True)
Image.fromarray(((n * 0.5 + 0.5) * 255).round().astype('uint8'), 'RGB').save(os.path.join(OUT, 'open-back-bump.png'), optimize=True)
