# ガチャ景品の光の画像（assets/gacha/glow.png・ray.png）を作る。外部の素材は使わず、計算だけで作る。
# 使い方: python3 scripts/gen-gacha-light.py   （Pillow が必要）
# どちらも白い透過PNG。色はアプリで付ける（tintColor）。
import math
import os

from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'gacha')


def glow(n=256):
    """丸い光。中心が白く、外へ溶けて消える"""
    im = Image.new('RGBA', (n, n))
    px = im.load()
    for y in range(n):
        for x in range(n):
            d = math.hypot(x - n / 2 + 0.5, y - n / 2 + 0.5) / (n / 2)
            a = max(0.0, 1 - d) ** 2.0
            px[x, y] = (255, 255, 255, int(a * 255))
    return im


def ray(w=64, h=512):
    """光の筋。上が明るく下へ消え、左右もぼける"""
    im = Image.new('RGBA', (w, h))
    px = im.load()
    for y in range(h):
        v = (1 - y / h) ** 1.6
        for x in range(w):
            u = abs(x - w / 2 + 0.5) / (w / 2)
            a = v * math.exp(-((u * 2.2) ** 2))
            px[x, y] = (255, 255, 255, int(a * 255))
    return im


if __name__ == '__main__':
    glow().save(os.path.join(OUT, 'glow.png'))
    ray().save(os.path.join(OUT, 'ray.png'))
