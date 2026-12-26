# マイホームの3Dの部屋に貼る絵（床の板・寄木・家具の木目・壁紙・じゅうたん・窓の外）を作る。
# 外部の素材・フォント・AIは使わず、計算だけで描く。乱数の種を決めてあるので、何度実行しても同じ絵になる。
# 使い方: python3 scripts/gen-room3d-textures.py  （numpy と Pillow が要る。assets/room3d/ に書き出す）
import os

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "assets", "room3d")
os.makedirs(OUT, exist_ok=True)


def noise(rng, h, w, cy, cx):
    """継ぎ目のないなめらかなノイズ（0..1）。cy, cx は縦横のます目の数"""
    g = rng.random((cy, cx))
    y = np.arange(h) * cy / h
    x = np.arange(w) * cx / w
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = y - y0, x - x0
    fy, fx = (fy * fy * (3 - 2 * fy))[:, None], (fx * fx * (3 - 2 * fx))[None, :]
    a, b = g[y0 % cy][:, x0 % cx], g[y0 % cy][:, (x0 + 1) % cx]
    c, d = g[(y0 + 1) % cy][:, x0 % cx], g[(y0 + 1) % cy][:, (x0 + 1) % cx]
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy


def grain(rng, h, w, rings=9, bend=2.2):
    """木目（木の向きは横）。0..1 で、明るいほど木の地の色"""
    warp = noise(rng, h, w, 6, 3) * 0.7 + noise(rng, h, w, 14, 5) * 0.3
    v = np.arange(h)[:, None] / h
    line = 0.5 + 0.5 * np.sin((v * rings + warp * bend) * 2 * np.pi)
    fiber = noise(rng, h, w, h // 2, 10) * 0.6 + noise(rng, h, w, h // 3, 34) * 0.4
    return 0.84 + 0.10 * line**1.6 - 0.12 * (1 - fiber) ** 2 + 0.06 * (noise(rng, h, w, 3, 4) - 0.5)


def save(name, arr, q=86):
    a = np.clip(arr, 0, 1)
    if a.ndim == 2:
        a = np.repeat(a[:, :, None], 3, 2)
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, name), quality=q, optimize=True)


def floor_plank():
    """細長い板の床。木の向きは横、8段。明るさだけの絵で、床の色はアプリで付ける"""
    rng = np.random.default_rng(11)
    n, rows = 1024, 8
    rh = n // rows
    out = np.zeros((n, n))
    for r in range(rows):
        shift = int(rng.integers(0, n))
        row = np.zeros((rh, n))
        cuts = np.sort(np.array([0, n * 0.46 + rng.integers(-60, 60)])).astype(int)
        for k in range(2):
            a, b = cuts[k], cuts[k + 1] if k < 1 else n
            g = grain(rng, rh, n, rings=int(rng.integers(2, 5)))[:, : b - a]
            piece = g * (0.86 + 0.16 * rng.random())
            d = np.minimum(np.arange(b - a), np.arange(b - a)[::-1])[None, :]
            piece = piece * np.clip(0.45 + d / 5.0, 0, 1)
            row[:, a:b] = piece
        d = np.minimum(np.arange(rh), np.arange(rh)[::-1])[:, None]
        row = row * np.clip(0.45 + d / 4.0, 0, 1) + 0.05 * np.exp(-(((d - 6) / 2.5) ** 2))
        out[r * rh : (r + 1) * rh] = np.roll(row, shift, 1)
    save("floor-plank.jpg", out)


def floor_herringbone():
    """ヘリンボーン（矢羽根）の寄木。明るさだけの絵"""
    rng = np.random.default_rng(23)
    n = 1024
    # 45度に組む前の、縦横の板の並び（幅1・長さ4の板）。模様は 8x8 ますでくり返す
    u = 8
    yy, xx = np.mgrid[0:n, 0:n] / n * u
    tone = rng.random((u, u * 2)) * 0.13 + 0.89
    g1 = grain(rng, n, n, rings=26)
    g2 = grain(rng, n, n, rings=26).T
    ix, iy = np.floor(xx).astype(int), np.floor(yy).astype(int)
    k = (ix - iy) % 8
    horiz = k < 4
    # 横の板: 同じ行で k=0..3 が1枚。縦の板: 同じ列で k=4..7 が1枚
    along = np.where(horiz, k + xx - ix, (7 - k) + yy - iy)
    across = np.where(horiz, yy - iy, xx - ix)
    ident = np.where(horiz, iy % u, u + ix % u)
    start = np.where(horiz, (ix - k) % u, (iy - (7 - k)) % u)
    t = tone[start, ident]
    base = np.where(horiz, g1, g2) * t
    d = np.minimum(np.minimum(across, 1 - across), np.minimum(along, 4 - along)) * n / u
    out = base * np.clip(0.42 + d / 5.0, 0, 1) + 0.05 * np.exp(-(((d - 7) / 2.5) ** 2))
    save("floor-herringbone.jpg", out)


def wood():
    """家具の木目（継ぎ目なし）。明るさだけの絵"""
    save("wood.jpg", grain(np.random.default_rng(5), 512, 512, rings=12, bend=0.9) + 0.03)


def heart_mask(size, s):
    y, x = np.mgrid[0:size, 0:size] / size * 2 - 1
    x, y = x / s, -y / s + 0.12
    f = (x * x + y * y - 0.42) ** 3 - x * x * y**3 * 1.35
    return Image.fromarray((np.clip(0.5 - f * 60, 0, 1) * 255).astype(np.uint8))


def wallpaper():
    """壁紙。細いしまと、小さなハートと四つ葉のきらめきが交互に並ぶ。明るさだけの絵（ほとんど白で、壁の色を変えない）"""
    n, S = 512, 4
    im = Image.new("L", (n * S, n * S), 236)
    d = ImageDraw.Draw(im)
    for i in range(8):  # しま
        x = i * n * S // 8
        d.rectangle([x, 0, x + n * S // 16, n * S], fill=243)
        d.line([x, 0, x, n * S], fill=252, width=S)
        d.line([x + n * S // 16, 0, x + n * S // 16, n * S], fill=226, width=S)
    hm = heart_mask(44 * S, 0.8)
    for i in range(4):
        for j in range(4):
            cx, cy = (i + 0.5) * n * S / 4 - 0, (j + (0.25 if i % 2 else 0.75)) * n * S / 4
            if (i + j) % 2 == 0:
                im.paste(255, (int(cx - 22 * S), int(cy - 22 * S)), hm)
            else:
                r, w = 17 * S, 4.2 * S
                for a in (0, 1):
                    p = [(cx, cy - r), (cx + w, cy), (cx, cy + r), (cx - w, cy)] if a == 0 else [(cx - r, cy), (cx, cy - w), (cx + r, cy), (cx, cy + w)]
                    d.polygon(p, fill=255)
    save("wallpaper.jpg", np.asarray(im.resize((n, n), Image.LANCZOS)) / 255.0, 90)


def rug():
    """丸いじゅうたん。毛足のむら、ふちの帯、内側の輪とハート。明るさだけの絵"""
    rng = np.random.default_rng(31)
    n = 768
    y, x = np.mgrid[0:n, 0:n] / n * 2 - 1
    r, th = np.hypot(x, y), np.arctan2(y, x)
    pile = 0.55 * noise(rng, n, n, 190, 190) + 0.3 * noise(rng, n, n, 90, 90) + 0.15 * noise(rng, n, n, 22, 22)
    a = np.full((n, n), 0.62)
    a = np.where(r > 0.90, 0.95, a)  # ふちの帯
    a = np.where((r > 0.845) & (r < 0.865), 0.95, a)
    a = np.where((r > 0.52) & (r < 0.545), 0.86, a)
    a = np.where(r < 0.52, 0.70, a)
    im = Image.fromarray((a * 255).astype(np.uint8))
    m = heart_mask(92, 0.82)
    for i in range(16):
        t = i / 16 * 2 * np.pi
        cx, cy = n / 2 + np.sin(t) * 0.695 * n / 2, n / 2 - np.cos(t) * 0.695 * n / 2
        h = m.rotate(-np.degrees(t), resample=Image.BICUBIC)
        if i % 2:
            h = h.resize((46, 46), Image.LANCZOS)
        im.paste(236, (int(cx - h.width / 2), int(cy - h.height / 2)), h)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.6))) / 255.0
    swirl = 0.03 * np.sin(th * 60 + r * 40)
    save("rug.jpg", a * (0.72 + 0.42 * pile + swirl))


def sky(night):
    """窓の外。夜は星と月と街の明かり、昼は青空と雲と街なみ"""
    rng = np.random.default_rng(47 if night else 53)
    w, h, S = 512, 384, 2
    W, H = w * S, h * S
    v = np.linspace(0, 1, H)[:, None, None]
    stops = [(0, (12, 18, 58)), (0.55, (46, 44, 122)), (0.85, (146, 84, 158)), (1, (236, 140, 150))] if night else [(0, (74, 158, 236)), (0.6, (164, 216, 250)), (1, (255, 236, 224))]
    ts = [s[0] for s in stops]
    a = np.concatenate([np.interp(v, ts, [s[1][c] for s in stops]) for c in range(3)], 2)
    a = np.repeat(a, W, 1)
    yy, xx = np.mgrid[0:H, 0:W].astype(float)
    if night:
        for _ in range(130):
            x, y, s = rng.random() * W, rng.random() ** 1.4 * H * 0.7, 0.5 + rng.random() ** 3 * 2.2
            x0, x1, y0, y1 = int(max(0, x - 9)), int(min(W, x + 9)), int(max(0, y - 9)), int(min(H, y + 9))
            a[y0:y1, x0:x1] += (np.exp(-((xx[y0:y1, x0:x1] - x) ** 2 + (yy[y0:y1, x0:x1] - y) ** 2) / (2 * s * s)) * 230)[:, :, None]
        mx, my, mr = W * 0.70, H * 0.24, H * 0.085
        dist = np.hypot(xx - mx, yy - my)
        a += (np.exp(-((dist / (mr * 2.6)) ** 2)) * 70)[:, :, None] * np.array([1, 0.95, 0.85])
        disc = np.clip(mr - dist, 0, 1.5) / 1.5
        cut = np.clip(np.hypot(xx - mx - mr * 0.5, yy - my + mr * 0.25) - mr * 0.86, 0, 1.5) / 1.5
        k = (disc * cut)[:, :, None]
        a = a * (1 - k) + np.array([255, 246, 214]) * k
    else:
        cl = sum(noise(rng, H, W, c, c * 2) * k for c, k in ((3, 0.5), (7, 0.28), (15, 0.14), (31, 0.08)))
        k = (np.clip((cl - 0.52) * 4.2, 0, 1) * np.clip(1.25 - yy / H * 1.1, 0, 1))[:, :, None]
        a = a * (1 - k * 0.92) + np.array([255, 255, 255]) * k * 0.92
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    for layer in range(3):  # 街なみ（奥ほど空の色に近い）
        d = ImageDraw.Draw(im)
        col = [(92, 66, 140), (52, 42, 104), (24, 24, 66)][layer] if night else [(176, 206, 232), (142, 184, 220), (112, 160, 204)][layer]
        x = -20
        while x < W:
            bw = int(rng.integers(34, 90) * (0.8 + layer * 0.25))
            bh = int(rng.integers(50, 150) * (1.15 - layer * 0.22))
            top = H - bh - (2 - layer) * 26
            d.rectangle([x, top, x + bw, H], fill=col)
            if rng.random() < 0.3:
                d.rectangle([x + bw // 2 - 2, top - 26, x + bw // 2 + 1, top], fill=col)
            if night:
                for wy in range(top + 9, H, 15):
                    for wx in range(x + 7, x + bw - 7, 12):
                        if rng.random() < 0.4:
                            d.rectangle([wx, wy, wx + 5, wy + 7], fill=[(255, 214, 140), (255, 236, 190), (150, 200, 255)][int(rng.integers(0, 3))])
            x += bw + int(rng.integers(0, 8))
    im.resize((w, h), Image.LANCZOS).save(os.path.join(OUT, "view-night.jpg" if night else "view-day.jpg"), quality=88, optimize=True)


if __name__ == "__main__":
    floor_plank()
    floor_herringbone()
    wood()
    wallpaper()
    rug()
    sky(True)
    sky(False)
