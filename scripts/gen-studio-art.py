"""「画像を作る」の背景・エフェクト・テンプレートの素材を、計算だけで描く（外部の素材・フォント・AIは使わない）。
使い方: python3 scripts/gen-studio-art.py [名前 ...]   （numpy と Pillow が必要。乱数の種は固定なので毎回同じ絵になる）
色をアプリで付けるもの（推し色）は、白か黒の半透明だけで描く。"""
import math, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'studio')
W, H = 1080, 1440


# ───────── 道具 ─────────
def rng(k):
    return np.random.default_rng(1000 + k)


def up(a, w, h):
    return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((w, h), Image.BICUBIC))


def noise(w, h, cell, k, oct=4, gain=0.5):
    """なめらかな雑音 0〜1"""
    r, out, amp, tot = rng(k), np.zeros((h, w), np.float32), 1.0, 0.0
    for o in range(oct):
        c = max(1.0, cell / 2 ** o)
        out += amp * up(r.random((max(4, int(h / c) + 3), max(4, int(w / c) + 3))), w, h)
        tot += amp
        amp *= gain
    out /= tot
    lo, hi = np.percentile(out, [0.5, 99.5])
    return np.clip((out - lo) / (hi - lo), 0, 1)


def grid(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return x, y


def blur(a, r):
    if a.ndim == 3:
        return np.dstack([blur(a[..., i], r) for i in range(a.shape[2])])
    lo, hi = float(a.min()), float(a.max())
    if hi - lo < 1e-6:
        return a
    # 大きいぼかしは縮めてからかける（速さのため）
    f = max(1, int(r / 6))
    im = Image.fromarray(a.astype(np.float32), 'F')
    if f > 1:
        im = im.resize((max(1, a.shape[1] // f), max(1, a.shape[0] // f)), Image.BOX)
    b = np.asarray(im).astype(np.float32)
    s = r / f
    n = int(s * 3) + 1
    k = np.exp(-(np.arange(-n, n + 1) ** 2) / (2 * s * s))
    k /= k.sum()
    p = np.pad(b, n, mode='edge')
    p = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 1, p)
    p = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), 0, p)
    return up(p, a.shape[1], a.shape[0])


def hexc(s):
    s = s.lstrip('#')
    return np.array([int(s[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255


def ramp(t, stops):
    """t(0〜1) を色の並びに"""
    pos = [p for p, _ in stops]
    col = np.array([hexc(c) for _, c in stops])
    return np.dstack([np.interp(t, pos, col[:, i]) for i in range(3)]).astype(np.float32)


def mix(a, b, t):
    if np.ndim(t) == 2:
        t = t[..., None]
    return a * (1 - t) + b * t


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def save(name, rgb, a=None, q=86, aq=88):
    rgb8 = (np.clip(rgb, 0, 1) * 255 + 0.5).astype(np.uint8)
    if a is None:
        im = Image.fromarray(rgb8, 'RGB')
        im.save(f'{OUT}/{name}.webp', quality=q, method=6)
    else:
        im = Image.fromarray(np.dstack([rgb8, (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)]), 'RGBA')
        im.save(f'{OUT}/{name}.webp', quality=q, alpha_quality=aq, method=6)
    print(name, im.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')


def save_shade(name, light, dark, q=60, aq=35):
    """推し色の上に重ねる絵。light=白の濃さ、dark=黒の濃さ（どちらも0〜1）"""
    light, dark = np.clip(light, 0, 1), np.clip(dark, 0, 1)
    a = light + dark * (1 - light)
    v = np.where(a > 1e-4, light / np.maximum(a, 1e-4), 1)
    save(name, np.dstack([v, v, v]), a, q, aq)


def draw_mask(w, h, fn, ss=3):
    im = Image.new('L', (w * ss, h * ss), 0)
    fn(ImageDraw.Draw(im), ss)
    return np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255


def glow_disc(cx, cy, r, x, y):
    return np.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r)))


def star(x, y, cx, cy, s, rot=0.0, thin=0.03):
    """十字に光る星"""
    dx, dy = x - cx, y - cy
    c, si = math.cos(rot), math.sin(rot)
    u, v = (dx * c + dy * si) / s, (-dx * si + dy * c) / s
    a = np.exp(-np.abs(u) * 5) * np.exp(-(v / thin) ** 2 * np.exp(np.abs(u) * 3))
    b = np.exp(-np.abs(v) * 5) * np.exp(-(u / thin) ** 2 * np.exp(np.abs(v) * 3))
    return np.clip(a + b + 1.2 * np.exp(-(u * u + v * v) * 260) + 0.35 * np.exp(-(u * u + v * v) * 40), 0, 1)


def add_star(img, cx, cy, s, rot=0.0, amp=1.0, thin=0.03):
    h, w = img.shape
    x0, x1, y0, y1 = [int(max(0, v)) for v in (cx - s, cx + s, cy - s, cy + s)]
    x1, y1 = min(w, x1), min(h, y1)
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    p = img[y0:y1, x0:x1]
    img[y0:y1, x0:x1] = np.maximum(p, amp * star(xx, yy, cx, cy, s, rot, thin))


# ───────── 背景 ─────────
def bg_gingham():
    x, y = grid(W, H)
    c = W / 12
    fx, fy = noise(W, H, 520, 1, 3), noise(W, H, 520, 2, 3)
    X, Y = x + (fx - .5) * 46, y + (fy - .5) * 46
    sq = lambda t: smooth(-.06, .06, np.sin(t * math.pi / c))
    vx, vy = sq(X), sq(Y)
    weave = .5 + .5 * np.sin(X * math.pi / 1.7) * np.sin(Y * math.pi / 1.7)
    twill = .5 + .5 * np.sin((X + Y) * math.pi / 3.2)
    light = .80 - .33 * vx - .33 * vy
    light = light + (weave - .5) * .10 + (twill - .5) * .06 * (vx + vy - 2 * vx * vy) * 2
    fold = noise(W, H, 620, 3, 2)
    gy, gx = np.gradient(blur(fold, 26))
    sh = (gx + gy) * 260
    save_shade('bg-gingham', np.clip(light, .06, .92) + np.clip(sh, 0, .22), np.clip(-sh, 0, .28) * .8 + .04 * noise(W, H, 6, 4, 2), 70, 60)


def bg_note():
    x, y = grid(W, H)
    fib = noise(W, H, 5, 11, 3) * .5 + noise(W, H, 260, 12, 4) * .5
    base = mix(hexc('#FFFCF3'), hexc('#F7EFDD'), fib * .75)
    line = lambda t, p, wd: np.exp(-((((t + p / 2) % p) - p / 2) / wd) ** 2)
    p = W / 27
    g = np.maximum(line(x, p, 1.0), line(y, p, 1.0)) * (.55 + .45 * noise(W, H, 40, 13, 3))
    base = mix(base, hexc('#8FB6CF'), g * .62)
    g5 = np.maximum(line(x, p * 9, 1.3), line(y, p * 9, 1.3))
    base = mix(base, hexc('#6E9CBC'), g5 * .30)
    # とじ穴（左）と、めくれた右下のかげ
    for i in range(10):
        cy = H * (i + .5) / 10
        d = np.hypot(x - W * .045, y - cy)
        base = mix(base, hexc('#B9AD95'), smooth(26, 14, np.hypot(x - W * .045 - 3, y - cy - 5)) * .55)
        base = mix(base, hexc('#6B5F4E'), smooth(17, 15, d))
    base *= (1 - .06 * smooth(.35, 1.0, (x / W) * .6 + (y / H) * .6))[..., None]
    base = mix(base, hexc('#FFFFFF'), .35 * np.exp(-((x / W - .25) ** 2 + (y / H - .12) ** 2) * 5))
    save('bg-note', base)


def bg_marble():
    x, y = grid(W, H)
    a = noise(W, H, 420, 21, 5)
    b = noise(W, H, 420, 22, 5)
    c = noise(W, H, 300, 23, 5)
    t = (x * .55 + y) / H * 3.2 + (a - .5) * 3.6 + (b - .5) * 1.6
    band = .5 + .5 * np.sin(t * math.pi)
    base = ramp(band, [(0, '#F7D9E6'), (.3, '#FFF7FA'), (.55, '#E3DDF6'), (.8, '#CFE6F5'), (1, '#FFF1E6')])
    vein = np.exp(-np.abs(np.sin(t * 2 * math.pi + (c - .5) * 5)) * 15) * smooth(.30, .60, c)
    base = mix(base, hexc('#B7A6D8'), np.exp(-np.abs(np.sin(t * 2 * math.pi + (c - .5) * 5)) * 7) * .22)
    gold = ramp(noise(W, H, 26, 24, 3), [(0, '#8C5E16'), (.35, '#D8A740'), (.6, '#FFF0B8'), (1, '#B07A20')])
    base = mix(base, gold, np.clip(vein * 1.35, 0, 1))
    dust = (rng(25).random((H, W)) > .9988).astype(np.float32)
    dust = np.clip(blur(dust, 1.3) * 9, 0, 1) * smooth(.5, .8, c)
    base = mix(base, hexc('#E3B84E'), dust)
    gy, gx = np.gradient(blur(band, 5))
    base += (np.clip((gx - gy) * 3, -.02, .03))[..., None]
    save('bg-marble', base, q=84)


def bg_lace():
    ss = 2
    w, h = W * ss, H * ss
    im = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)
    # チュール（六角の網）
    p = 30
    for j in range(-1, int(h / (p * .866)) + 2):
        for i in range(-1, w // p + 2):
            cx, cy = i * p + (p / 2 if j % 2 else 0), j * p * .866
            pts = [(cx + p * .56 * math.cos(math.radians(60 * k + 30)), cy + p * .56 * math.sin(math.radians(60 * k + 30))) for k in range(7)]
            d.line(pts, fill=66, width=2)

    def flower(cx, cy, r, n=6, rot=0.):
        for k in range(n):
            a = rot + 2 * math.pi * k / n
            px, py = cx + math.cos(a) * r * .56, cy + math.sin(a) * r * .56
            pts = []
            for t in np.linspace(0, 2 * math.pi, 40):
                u, v = math.cos(t) * r * .44, math.sin(t) * r * .28 * (1 + .25 * math.cos(t))
                pts.append((px + u * math.cos(a) - v * math.sin(a), py + u * math.sin(a) + v * math.cos(a)))
            d.polygon(pts, fill=205)
            d.line(pts + pts[:2], fill=255, width=max(3, int(r * .055)))
            for q in (.35, .6, .85):
                d.line([(cx + math.cos(a) * r * q, cy + math.sin(a) * r * q), (cx + math.cos(a + .12) * r * (q + .1), cy + math.sin(a + .12) * r * (q + .1))], fill=120, width=3)
        for k in range(n * 2):
            a = rot + math.pi * k / n
            d.ellipse([cx + math.cos(a) * r * .22 - r * .04, cy + math.sin(a) * r * .22 - r * .04, cx + math.cos(a) * r * .22 + r * .04, cy + math.sin(a) * r * .22 + r * .04], fill=255)
        d.ellipse([cx - r * .15, cy - r * .15, cx + r * .15, cy + r * .15], fill=255)
        d.ellipse([cx - r * .07, cy - r * .07, cx + r * .07, cy + r * .07], fill=70)

    def leaf(x0, y0, a, l):
        pts = [(x0 + math.cos(a) * l * t - math.sin(a) * s * l * .2 * math.sin(math.pi * t), y0 + math.sin(a) * l * t + math.cos(a) * s * l * .2 * math.sin(math.pi * t)) for s, ts in ((1, np.linspace(0, 1, 16)), (-1, np.linspace(1, 0, 16))) for t in ts]
        d.polygon(pts, fill=190)
        d.line(pts + pts[:1], fill=250, width=4)
        d.line([(x0, y0), (x0 + math.cos(a) * l, y0 + math.sin(a) * l)], fill=110, width=3)

    # 小花の散らし
    for j in range(7):
        for i in range(5):
            cx, cy = (i + (.5 if j % 2 else 0)) * w / 4.5, (j + .2) * h / 6
            if .2 * h < cy < .8 * h or True:
                flower(cx, cy, 46, 5, .3)
                leaf(cx + 40, cy + 34, .8, 56)
                leaf(cx - 40, cy + 34, 2.3, 56)
    # 上下のふちの大きなレース（スカラップ）
    n = 6
    sw = w / n
    for side in (0, 1):
        f = (lambda y: y) if side == 0 else (lambda y: h - y)
        band = sw * .92
        lay = Image.new('L', (w, h), 0)
        e = ImageDraw.Draw(lay)
        lo, hi = sorted((f(-10), f(band * .55)))
        e.rectangle([0, lo, w, hi], fill=160)
        for i in range(-1, n + 1):
            cx, cy = (i + .5) * sw, f(band * .55)
            e.ellipse([cx - sw * .52, cy - sw * .52, cx + sw * .52, cy + sw * .52], fill=160)
        im.paste(150, (0, 0), lay.point(lambda v: 255 if v else 0))
        for i in range(-1, n + 1):
            cx, cy = (i + .5) * sw, f(band * .55)
            a0 = 0 if side == 0 else math.pi
            for r, wd, fl in ((.52, 9, 255), (.46, 5, 40), (.43, 5, 255)):
                d.arc([cx - sw * r, cy - sw * r, cx + sw * r, cy + sw * r], math.degrees(a0), math.degrees(a0) + 180, fill=fl, width=wd)
            for k in range(13):
                a = a0 + math.pi * k / 12
                for q, rr, fl in ((.555, .032, 255), (.485, .017, 20)):
                    px, py = cx + math.cos(a) * sw * q, cy + math.sin(a) * sw * q
                    d.ellipse([px - sw * rr, py - sw * rr, px + sw * rr, py + sw * rr], fill=fl)
            flower(cx, f(band * .60), sw * .28, 8, .2)
            for s in (-1, 1):
                leaf(cx + s * sw * .5, f(band * .16), (math.pi / 2 if side == 0 else -math.pi / 2) - s * .55, sw * .34)
                flower(cx + s * sw * .5, f(band * .16), sw * .12, 5)
        for q, wd in ((.03, 7), (.075, 4)):
            d.line([(0, f(band * q)), (w, f(band * q))], fill=255, width=wd)
        for i in range(int(w / 34)):
            px, py = i * 34 + 17, f(band * .053)
            d.ellipse([px - 6, py - 6, px + 6, py + 6], fill=20)
    m = np.asarray(im.resize((W, H), Image.LANCZOS)).astype(np.float32) / 255
    th = noise(W, H, 4, 31, 2)
    sh = np.roll(np.roll(blur(m, 5), 7, 0), 4, 1)
    fold = noise(W, H, 600, 32, 2)
    light = m * (.86 + .14 * th)
    save_shade('bg-lace', np.clip(light, 0, .97) + .16 * smooth(.5, 1, fold) * (1 - m), np.clip(sh - m * .6, 0, 1) * .34 + .10 * smooth(.5, 0, fold), 70, 72)


def bg_sunset():
    x, y = grid(W, H)
    hz = H * .60
    t = y / hz
    sky = ramp(np.clip(t, 0, 1), [(0, '#3A2F78'), (.28, '#8A4E9E'), (.52, '#E8729A'), (.74, '#FF9F7D'), (.92, '#FFD08A'), (1, '#FFE9B0')])
    # 雲: 横に長い雑音。下側が夕日で光る
    n = up(noise(W // 3, H // 3, 90, 41, 5)[::1, ::1], W, H)
    X = np.clip((x * .34 + 100), 0, W - 1).astype(int)
    Y = np.clip(y * 1.5, 0, H - 1).astype(int)
    cl = noise(W, H, 300, 42, 6, .55)[Y, X]
    dens = smooth(.52, .82, cl) * smooth(0, .12, t) * smooth(1.0, .82, t)
    edge = np.clip(dens - np.roll(dens, -12, 0), 0, 1)
    ccol = ramp(np.clip(t, 0, 1), [(0, '#5B4390'), (.45, '#B45C9C'), (.8, '#E57F86'), (1, '#F7A66E')])
    sky = mix(sky, ccol, dens * .72)
    sky = mix(sky, hexc('#FFE2B8'), np.clip(edge * 2.6, 0, .75))
    sx, sy = W * .5, hz - 84
    r = np.hypot(x - sx, y - sy)
    sky += (np.exp(-r / 250)[..., None] * hexc('#FFB86B') * .55 + np.exp(-r / 90)[..., None] * hexc('#FFF0C0') * .55)
    sky = mix(sky, hexc('#FFFBEA'), smooth(66, 60, r))
    # 遠くの島
    ridge = hz - 26 * noise(W, 8, 200, 43, 4)[0] * smooth(.5, .0, np.abs(np.arange(W) / W - .1)) * 2.6
    ridge2 = hz - 60 * noise(W, 8, 260, 44, 4)[0] * smooth(.35, .0, np.abs(np.arange(W) / W - 1.0)) * 1.4
    sky = mix(sky, hexc('#A65A8E'), smooth(-2, 2, y - np.minimum(ridge, ridge2)) * .8)
    # 海: 奥ほど細かい波。夕日の光の道
    d = np.clip((y - hz) / (H - hz), 1e-3, 1)
    persp = 1 / (d + .035)
    U, V = (x - W / 2) * persp * .11, persp * 46
    big = noise(1400, 1400, 60, 45, 5)
    wv = big[(V * 9).astype(int) % 1400, (U * .9 + 700).astype(int) % 1400]
    wv2 = big[(V * 23 + 300).astype(int) % 1400, (U * 2.3 + 200).astype(int) % 1400]
    wave = (wv + wv2) / 2
    sea = ramp(d, [(0, '#F8A97E'), (.12, '#D9738E'), (.45, '#7B4A93'), (1, '#33255F')])
    sea = mix(sea, hexc('#FFB994'), smooth(.55, .75, wave) * (.45 - .25 * d))
    sea = mix(sea, hexc('#2A1E55'), smooth(.45, .25, wave) * .38)
    path = np.exp(-((x - sx) / (54 + 250 * d)) ** 2)
    sea = mix(sea, hexc('#FFF0C4'), np.clip(path * smooth(.46, .62, wave) * (1.05 - .55 * d), 0, 1))
    img = np.where((y > hz)[..., None], sea, sky)
    img = mix(img, hexc('#FFE3B0'), np.exp(-((y - hz) / 7) ** 2) * .55)
    st = np.zeros((H, W), np.float32)
    r = rng(46)
    for _ in range(46):
        add_star(st, r.random() * W, r.random() * H * .2, 5 + r.random() * 12, 0, .4 + r.random() * .5)
    for _ in range(26):
        yy = hz + 30 + r.random() ** 1.3 * (H - hz)
        add_star(st, sx + r.normal() * (60 + (yy - hz) * .5), yy, 12 + r.random() * 26, 0, .9)
    img = mix(img, hexc('#FFFFFF'), st)
    img += (rng(47).random((H, W, 1)) - .5) * .014
    save('bg-sunset', img, q=84)


def bg_city():
    x, y = grid(W, H)
    img = ramp(y / H, [(0, '#070B1F'), (.45, '#141B45'), (.72, '#2B2358'), (1, '#0B0A1E')]).copy()
    r = rng(51)
    cols = ['#FFB45C', '#FF7A59', '#FFD98A', '#6FC3FF', '#FF7AB8', '#B99BFF', '#7DF0D0', '#FFF0D0']
    far = np.zeros((H, W, 3), np.float32)
    # 奥: 小さな窓明かり
    for i in range(420):
        cx, cy = r.random() * W, H * (.40 + .32 * abs(r.normal()) * .55)
        s = 4 + r.random() * 9
        x0, x1, y0, y1 = int(max(0, cx - s - 2)), int(min(W, cx + s + 2)), int(max(0, cy - s - 2)), int(min(H, cy + s + 2))
        if x1 <= x0 or y1 <= y0:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        far[y0:y1, x0:x1] += (smooth(s, s - 2, np.hypot(xx - cx, yy - cy)) * (.25 + .5 * r.random()))[..., None] * hexc(cols[r.integers(8)])
    img = 1 - (1 - img) * (1 - np.clip(far * .8, 0, .95))
    # 手前: 大きな玉ボケ（ふちが明るい多角形に近い丸）
    for i in range(74):
        s = 26 + 92 * r.random() ** 1.7
        cx, cy = r.random() * W, H * (.18 + .8 * r.beta(2.2, 1.7))
        x0, x1, y0, y1 = int(max(0, cx - s - 4)), int(min(W, cx + s + 4)), int(max(0, cy - s - 4)), int(min(H, cy + s + 4))
        if x1 <= x0 or y1 <= y0:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
        dx, dy = xx - cx, yy - cy
        ang = np.arctan2(dy, dx)
        rad = np.hypot(dx, dy) / (1 - .008 * (1 - np.cos(ang * 8)))
        body = smooth(s, s - 5, rad) * (.44 + .22 * (rad / s) ** 3) + np.exp(-((rad - s + 6) / 4.5) ** 2) * .16
        a = (.20 + .45 * r.random()) * (1.0 if s < 70 else .72)
        c = hexc(cols[r.integers(8)])
        p = img[y0:y1, x0:x1]
        img[y0:y1, x0:x1] = 1 - (1 - p) * (1 - np.clip(body * a, 0, 1)[..., None] * c)
    # ぬれた地面ににじむ光
    low = blur(img, 40)
    refl = low[::-1]
    k = smooth(.80, 1, y / H)
    img = mix(img, refl * .8 + .02, k * .55)
    img += (np.exp(-((y / H - .62) / .16) ** 2) * .10)[..., None] * hexc('#FF9A6B')
    save('bg-city', img, q=84)


def bg_satin():
    w, h = 900, 1200
    x, y = grid(w, h)
    X, Y = x / w, y / w
    a, b = noise(w, h, 760, 61, 2, .35), noise(w, h, 700, 62, 2, .35)
    u = X * .95 + Y * 1.25 + (a - .5) * .62
    f = np.sin(u * 8.2 + (b - .5) * 3.4) * .55 + np.sin(u * 15.1 + 1.3 + (a - .5) * 4) * .17 + np.sin(u * 3.6 + b * 2.4) * .5
    f = blur(f, 7)
    gy, gx = np.gradient(f * 66)
    n = np.dstack([-gx, -gy, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array([-.45, -.62, .64])
    L /= np.linalg.norm(L)
    dif = n @ L
    hv = L + np.array([0, 0, 1])
    hv /= np.linalg.norm(hv)
    sp = np.clip(n @ hv, 0, 1)
    light = np.clip(sp ** 26 * .74 + sp ** 7 * .22, 0, .92)
    dark = np.clip(.66 - dif, 0, 1) ** 1.25 * .86
    wv = .5 + .5 * np.sin((x + y) * 1.6)
    light *= .94 + .06 * wv
    save_shade('bg-satin', light, dark, 80, 92)


def bg_glitter():
    w, h = 1080, 1440
    r = rng(71)
    x, y = grid(w, h)
    dens = np.clip(.10 + 1.05 * smooth(.25, 1.05, y / h + (noise(w, h, 300, 72, 4) - .5) * .5), 0, 1)
    light, dark = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    for size, k, amp in ((5, 0, .55), (8, 1, .8), (13, 2, 1.0)):
        gh, gw = h // size + 1, w // size + 1
        v = r.random((gh, gw)) ** (2.2 if size < 8 else 3.2)
        on = r.random((gh, gw))
        V = np.kron(v, np.ones((size, size)))[:h, :w]
        O = np.kron(on, np.ones((size, size)))[:h, :w]
        cxx, cyy = (x % size) - size / 2, (y % size) - size / 2
        sh = smooth(size * .52, size * .30, np.maximum(np.abs(cxx) * .9 + np.abs(cyy) * .45, np.abs(cyy)))
        thr = dens * (1.15 if size < 8 else .5 if size < 13 else .16)
        m = sh * (O < thr)
        light = np.maximum(light, m * V * amp)
        dark = np.maximum(dark, m * (1 - V) * .34 * (1 - light))
    st = np.zeros((h, w), np.float32)
    for _ in range(120):
        cy = h * (1 - r.random() ** 2.1 * .95)
        add_star(st, r.random() * w, cy, 14 + r.random() ** 2.5 * 76, 0, .75 + r.random() * .25)
    base = .30 * np.exp(-(((x / w - .5) / .6) ** 2 + ((y / h - .25) / .35) ** 2))
    save_shade('bg-glitter', np.maximum(np.clip(light + base * .8, 0, 1), st), dark + .18 * smooth(.55, 1, y / h) * (1 - st), 60, 66)


def bg_aurora():
    x, y = grid(W, H)
    hz = H * .70
    sky = ramp(np.clip(y / hz, 0, 1), [(0, '#050A24'), (.5, '#0A1B45'), (1, '#12405E')])
    r = rng(81)
    st = np.zeros((H, W), np.float32)
    pts = r.random((900, 3))
    ix, iy = (pts[:, 0] * (W - 1)).astype(int), (pts[:, 1] * hz * .95).astype(int)
    st[iy, ix] = .25 + pts[:, 2] * .75
    st = np.clip(blur(st, .8) * 3, 0, 1)
    for _ in range(26):
        add_star(st, r.random() * W, r.random() * hz * .7, 12 + r.random() * 24)
    sky = mix(sky, hexc('#EAF4FF'), st)
    # オーロラ: たてに伸びる光のカーテン
    for k, (base, amp, col1, col2, op) in enumerate((( .52, .10, '#3CF5A8', '#3E7BFF', .95), (.40, .13, '#52F0D0', '#A65CFF', .85), (.28, .09, '#7CFFB0', '#FF6FC8', .55))):
        n1 = noise(W, 8, 330, 82 + k, 3)[0]
        n2 = noise(W, 8, 46, 92 + k, 3)[0]
        n3 = noise(W, 8, 12, 97 + k, 2)[0]
        foot = hz * (base + (n1 - .5) * 2 * amp + .05 * math.sin(k) + (np.arange(W) / W - .5) * (-.16 if k % 2 else .2))
        up_ = (foot[None, :] - y) / (hz * (.30 + .16 * n2)[None, :])
        inten = np.where(up_ > 0, np.exp(-up_ * 2.3) * smooth(0, .045, up_), np.exp(up_ * 60) * 0)
        inten = inten * (.35 + .65 * n2)[None, :] * (.75 + .25 * n3)[None, :] * (.4 + .6 * noise(W, 8, 420, 87 + k, 2)[0])[None, :]
        c = mix(np.broadcast_to(hexc(col1), (H, W, 3)), hexc(col2), np.clip(up_ * .95, 0, 1))
        a = np.clip(inten * op * 1.35, 0, 1)[..., None]
        sky = 1 - (1 - sky) * (1 - a * c)
        gl = blur(inten.astype(np.float32), 34)[..., None]
        sky = 1 - (1 - sky) * (1 - np.clip(gl * .5, 0, 1) * hexc(col1))
    # 山と、水面の映り込み
    def ridge(k, cell, base, amp):
        return hz - H * (base + amp * noise(W, 8, cell, k, 6, .52)[0])
    m1, m2 = ridge(101, 420, .015, .13), ridge(102, 260, -.002, .055)
    land = sky.copy()
    sn = noise(W, H, 40, 103, 5)
    s1 = smooth(-1.5, 1.5, y - m1[None, :])
    snow = smooth(.45, .62, sn + .5 * np.exp(-(y - m1[None, :]) / 46) - .25)
    land = mix(land, mix(np.broadcast_to(hexc('#0C1B3A'), (H, W, 3)), hexc('#8FC7D8'), snow * .55), s1)
    land = mix(land, hexc('#06112A'), smooth(-1.5, 1.5, y - m2[None, :]))
    Yr = np.clip(2 * hz - y + (noise(W, H, 26, 104, 3) - .5) * 26 * np.clip((y - hz) / 120, 0, 1.6), 0, H - 1).astype(int)
    Xr = np.clip(x + (noise(W, H, 18, 105, 2) - .5) * 14, 0, W - 1).astype(int)
    water = land[Yr, Xr] * .74 + hexc('#04102A') * .2
    rip = noise(900, 900, 40, 106, 4)
    d = np.clip((y - hz) / (H - hz), 0, 1)
    pr = 1 / (d + .05)
    rp = rip[(pr * 260).astype(int) % 900, ((x - W / 2) * pr * .16 + 450).astype(int) % 900]
    water += (smooth(.6, .85, rp) * .12)[..., None] * hexc('#9BFFE0')
    img = np.where((y > hz)[..., None], water, land)
    img = mix(img, hexc('#BFFFE6'), np.exp(-((y - hz) / 3) ** 2) * .28)
    save('bg-aurora', img, q=85)


def bg_stained():
    """ステンドグラス: バラ窓と放射の色ガラス。鉛の線と、ガラスのむら・光"""
    x, y = grid(W, H)
    cx, cy = W / 2, H * .40
    R = np.hypot(x - cx, y - cy)
    A = np.arctan2(y - cy, x - cx)
    lead = np.zeros((H, W), np.float32)
    cid = np.zeros((H, W), np.int32)

    def line(dist, wd):
        nonlocal lead
        lead = np.maximum(lead, smooth(wd + 1.6, wd - 1.0, np.abs(dist)))
    R0, R1, R2, R3 = 78, 210, 330, 455
    # 中心の花 / 花びらの輪 / 菱形の輪 / 外の放射
    n1, n2, n3 = 12, 24, 24
    a1 = ((A / (2 * math.pi) * n1) % 1)
    petal = R0 + (R1 - R0) * (.62 + .38 * np.sqrt(np.clip(1 - (2 * a1 - 1) ** 2, 0, 1)))
    a2 = ((A / (2 * math.pi) * n1 + .5) % 1)
    arch = R1 + (R2 - R1) * (.45 + .55 * np.sqrt(np.clip(1 - (2 * a2 - 1) ** 2, 0, 1)))
    s1, s2, s3 = [(np.floor((A / (2 * math.pi) % 1) * n + o) % n).astype(int) for n, o in ((n1, 0), (n1, .5), (n3, 0))]
    z = np.select([R < R0, R < petal, R < arch, R < R2, R < R3], [0, 1, 2, 3, 4], 5)
    ray = (np.floor((A / (2 * math.pi) % 1) * 24 + .5) % 24).astype(int)
    ring = np.floor((R - R3) / 175 + .25 * (ray % 2)).astype(int).clip(0, 9)
    cid = np.select([z == 0, z == 1, z == 2, z == 3, z == 4], [np.zeros_like(s1), 1 + s1, 20 + s2, 40 + s1, 60 + s3], 100 + ray + ring * 24)
    ang = lambda n, o=0.: (((A / (2 * math.pi) * n + o) % 1) - .5)
    dl = lambda n, o=0.: (.5 - np.abs(ang(n, o))) * 2 * math.pi / n * R
    line(R - R0, 4)
    line((R - petal) * .8, 4)
    line((R - arch) * .8, 4)
    line(R - R2, 6)
    line(R - R3, 9)
    lead = np.maximum(lead, smooth(5, 3, dl(n1)) * ((R > R0) & (R < petal)))
    lead = np.maximum(lead, smooth(5, 3, dl(n1, .5)) * ((R > petal - 2) & (R < arch)))
    lead = np.maximum(lead, smooth(5, 3, dl(n1)) * ((R > arch) & (R < R2)))
    lead = np.maximum(lead, smooth(5, 3, dl(n3)) * ((R > R2) & (R < R3)))
    lead = np.maximum(lead, smooth(6, 4, dl(24, .5)) * (R > R3))
    rr = (R - R3) / 175 + .25 * (ray % 2)
    lead = np.maximum(lead, smooth(6, 4, np.abs(rr - np.round(rr)) * 175) * (R > R3 + 20))
    # 輪の中の丸いガラス
    for k in range(n3):
        a = 2 * math.pi * (k + .5) / n3
        rc = (R2 + R3) / 2
        d = np.hypot(x - cx - math.cos(a) * rc, y - cy - math.sin(a) * rc)
        cid = np.where(d < 38, 900 + k, cid)
        lead = np.maximum(np.where(d < 34, 0, lead), smooth(7, 5, np.abs(d - 38)))
    pal = [hexc(c) for c in ('#FF3F6C', '#FF8A3D', '#FFC933', '#35C98A', '#1FA8E0', '#3A5BE0', '#8B48E0', '#E046B4')]
    r = rng(111)
    look = np.zeros((1400, 3), np.float32)
    for i in range(1400):
        if i == 0:
            c = hexc('#FFE27A')
        elif i < 20:
            c = pal[[0, 7][i % 2]]
        elif i < 40:
            c = pal[[4, 5][i % 2]]
        elif i < 60:
            c = pal[2]
        elif i < 100:
            c = pal[[6, 5][i % 2]] * .85
        elif i >= 900:
            c = pal[[2, 0, 3, 7][i % 4]]
        else:
            c = pal[(i * 5 + (i - 100) // 24 * 3) % 8] * (.72 + .28 * r.random())
        look[i] = np.clip(c * (.86 + .24 * r.random()), 0, 1)
    glass = look[cid.clip(0, 1399)]
    tex = noise(W, H, 60, 112, 5)
    gy, gx = np.gradient(blur(noise(W, H, 26, 113, 3), 3))
    glass = glass * (.62 + .62 * tex)[..., None] + (np.clip((gx - gy) * 9, -.10, .22))[..., None]
    # 後ろからの日の光（左上から強く）
    sun = np.exp(-(((x - W * .32) / 620) ** 2 + ((y - H * .20) / 620) ** 2))
    glass = 1 - (1 - np.clip(glass, 0, 1)) * (1 - (sun * .46)[..., None] * hexc('#FFF3C8'))
    glass *= (1 - .42 * smooth(520, 1050, R))[..., None]
    # ガラスは鉛の近くで少し暗い
    near = np.clip(blur(lead, 9) * 1.5, 0, 1) * (1 - lead)
    glass *= (1 - .45 * near)[..., None]
    ly, lx = np.gradient(blur(lead, 1.6))
    metal = np.clip(.16 + (-(lx + ly)) * 1.6, .03, .62)[..., None] * hexc('#D8DCE8')
    img = mix(glass, metal, lead)
    beam = np.clip(np.sin((x * .9 - y * .55) / 150 + noise(W, H, 500, 114, 2) * 3), 0, 1) ** 3 * sun
    img = 1 - (1 - img) * (1 - (beam * .20)[..., None] * hexc('#FFF6DA'))
    bl = blur(np.clip(img - .72, 0, 1), 16)
    img = 1 - (1 - np.clip(img, 0, 1)) * (1 - np.clip(bl * 1.3, 0, 1))
    save('bg-stained', img, q=86)


# ───────── エフェクト ─────────
def fx_bubble():
    s = 360
    x, y = grid(s, s)
    c = s / 2
    R = c - 8
    d = np.hypot(x - c, y - c) / R
    a = np.arctan2(y - c, x - c)
    film = d ** 5 * 9 + np.sin(a * 2 + .6) * 1.2 + np.sin(a * 3 - 1) * .7 + noise(s, s, 160, 201, 3) * 2.4
    col = np.dstack([.62 + .38 * np.cos(film + p) for p in (0, 2.1, 4.2)])
    rim = np.exp(-((d - .965) / .03) ** 2) * .85 + smooth(.55, 1, d) ** 2.4 * .52
    al = rim * smooth(1.0, .985, d) + .05 * (d < 1)
    hl = np.exp(-(((x - c * .62) / 40) ** 2 + ((y - c * .50) / 22) ** 2) ** 1.4)
    win = smooth(.80, .77, d) * smooth(.66, .70, d) * smooth(.62, .3, np.abs(np.mod(a + math.pi * .75 + math.pi, 2 * math.pi) - math.pi))
    win2 = smooth(.88, .85, d) * smooth(.78, .82, d) * smooth(.4, .1, np.abs(np.mod(a - math.pi * .25 + math.pi, 2 * math.pi) - math.pi)) * .7
    w = np.clip(hl + win * .85 + win2, 0, 1)
    save('fx-bubble', mix(col, hexc('#FFFFFF'), w), np.clip(al + w, 0, 1), q=88)


def petal_mask(s, ss=4):
    half = [(.5, .975), (.35, .86), (.17, .62), (.115, .38), (.19, .16), (.33, .06), (.44, .085), (.5, .20)]

    def f(d, k):
        S = s * k
        p = np.array([half[0]] + half + [half[-1]])
        out = []
        for i in range(1, len(p) - 2):
            a, b, c, e = p[i - 1], p[i], p[i + 1], p[i + 2]
            for t in np.linspace(0, 1, 12, endpoint=False):
                out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (-a + 3 * b - 3 * c + e) * t ** 3))
        out.append(p[-1])
        d.polygon([(x * S, y * S) for x, y in out] + [((1 - x) * S, y * S) for x, y in reversed(out)], fill=255)
    return draw_mask(s, s, f, ss)


def fx_petal():
    s = 256
    x, y = grid(s, s)
    m = petal_mask(s)
    u, v = x / s, y / s
    col = ramp(np.clip((v - .08) / .88, 0, 1), [(0, '#FFE9F1'), (.4, '#FFD2E2'), (.8, '#FF9FC0'), (1, '#F2709F')])
    ang = np.arctan2(u - .5, 1.02 - v)
    vein = np.exp(-np.abs(np.sin(ang * 21)) * 7) * smooth(.98, .25, v) * .35
    col = mix(col, hexc('#F58BB0'), vein * .8)
    curl = np.exp(-((u - .30 - .1 * v) / .09) ** 2)
    col = mix(col, hexc('#FFFFFF'), curl * .55)
    col *= (1 - .20 * smooth(.62, .88, u) * smooth(.9, .3, np.abs(v - .5) * 2))[..., None]
    save('fx-petal', col, m * .97, q=88)


def fx_feather():
    w, h = 300, 620
    r = rng(221)
    ss = 3
    im = Image.new('LA', (w * ss, h * ss), (255, 0))
    d = ImageDraw.Draw(im)
    spine = lambda t: (.5 * w + 46 * math.sin(t * 2.2 - .5) - 12, h * (.965 - .93 * t))
    for i in range(520):
        t = .16 + .83 * i / 520
        px, py = spine(t)
        ln = 118 * math.sin(math.pi * min(1, (t - .10) / .93) ** .62) ** .8 + 5
        if t < .27:
            ln *= .7 + .5 * r.random()
        for sd in (-1, 1):
            gap = .0 if r.random() > .02 else .35
            L = ln * (1 - gap * r.random()) * (.95 + .08 * r.random()) * (1 if sd > 0 else .82)
            pts = []
            for k in range(9):
                q = k / 8
                droop = .55 + .5 * (1 - t)
                if t < .27:
                    droop = -.1 + r.random() * .5
                pts.append(((px + sd * L * q * (.93 - .15 * q)) * ss, (py - L * q * (1.02 - droop * .55) + L * droop * q * q * .42) * ss))
            tone = int(226 + 29 * r.random()) - (16 if sd < 0 else 0)
            d.line(pts, fill=(tone, 205 if t > .27 else 120), width=3)
    pts = [spine(t) for t in np.linspace(0, .98, 60)]
    for k in range(59):
        d.line([(pts[k][0] * ss, pts[k][1] * ss), (pts[k + 1][0] * ss, pts[k + 1][1] * ss)], fill=(206, 255), width=max(2, int((6 - 5 * k / 59) * ss * .7)))
    im = im.resize((w, h), Image.LANCZOS)
    g = np.asarray(im).astype(np.float32) / 255
    x, y = grid(w, h)
    v = g[..., 0]
    col = np.dstack([v * .985, v * .985 + .004, np.clip(v + .02, 0, 1)])
    col *= (1 - .13 * smooth(.45, 1, y / h))[..., None]
    save('fx-feather', col, np.clip(g[..., 1] * 1.02, 0, 1), q=88)


def fx_butterfly():
    """金の蝶。左右対称の羽を曲線で描き、脈とふちを彫る"""
    s, ss = 420, 3
    S = s * ss
    fw = [(0, 0), (.10, -.20), (.26, -.40), (.44, -.46), (.485, -.36), (.45, -.20), (.40, -.06), (.28, .035), (.12, .05)]
    hw = [(0, .01), (.13, .05), (.28, .045), (.385, .12), (.37, .24), (.30, .30), (.27, .43), (.225, .455), (.20, .33), (.10, .24), (.03, .10)]

    def spl(p):
        p = np.array(p, np.float64)
        n = len(p)
        out = []
        for i in range(n):
            a, b, c, e = p[i - 1], p[i], p[(i + 1) % n], p[(i + 2) % n]
            for t in np.linspace(0, 1, 14, endpoint=False):
                out.append(.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - e) * t * t + (-a + 3 * b - 3 * c + e) * t ** 3))
        return np.array(out)
    m, ln, cell = [Image.new('L', (S, S), 0) for _ in range(3)]
    dm, dl, dc = ImageDraw.Draw(m), ImageDraw.Draw(ln), ImageDraw.Draw(cell)
    cx, cy = .5, .5
    P = lambda q, sd: ((cx + sd * q[0]) * S, (cy + q[1]) * S)
    for sd in (-1, 1):
        for wing, tips in ((hw, [(.385, .12), (.37, .24), (.30, .30), (.25, .42), (.14, .27)]), (fw, [(.40, -.45), (.47, -.38), (.46, -.26), (.42, -.14), (.36, -.02), (.25, .03)])):
            c = spl(wing)
            pts = [P(q, sd) for q in c]
            dm.polygon(pts, fill=255)
            root = np.array(wing[0]) + np.array([.02, 0])
            disc = np.array([.20, -.19]) if wing is fw else np.array([.17, .13])
            for tp in tips:
                tp = np.array(tp)
                mid = (disc + tp) / 2 + np.array([.012, .012])
                q = [root * (1 - t) ** 2 + 2 * t * (1 - t) * (disc * .9) + tp * t * t for t in np.linspace(0, 1, 24)] if False else [disc * (1 - t) ** 2 + 2 * t * (1 - t) * mid + tp * t * t for t in np.linspace(0, 1, 24)]
                dl.line([P(z, sd) for z in [root] + q], fill=255, width=int(S * .0065))
            dl.line(pts + pts[:2], fill=255, width=int(S * .016))
            inn = [np.array(z) * .91 + disc * .09 for z in c]
            for i in range(0, len(inn), 5):
                q = P(inn[i], sd)
                if np.hypot(*inn[i]) > .20:
                    rr = S * .0075
                    dc.ellipse([q[0] - rr, q[1] - rr, q[0] + rr, q[1] + rr], fill=255)
    toA = lambda im: np.asarray(im.resize((s, s), Image.LANCZOS)).astype(np.float32) / 255
    M, LN, C = toA(m), toA(ln), toA(cell)
    x, y = grid(s, s)
    rx, ry = np.abs(x / s - .5), y / s - .5
    rad = np.hypot(rx, ry)
    gold = ramp(np.clip(.5 + .5 * np.sin(rad * 17 - rx * 8 + noise(s, s, 90, 231, 3) * 2.2), 0, 1), [(0, '#C98A1C'), (.45, '#F6CB5A'), (.8, '#FFF1B4'), (1, '#FFFBE4')])
    line = ramp(np.clip(.5 + .5 * np.sin((x + y) / 22), 0, 1), [(0, '#7A4A08'), (.5, '#C98F24'), (1, '#FFE9A0')])
    col = mix(gold, line, np.clip(LN * 1.1, 0, 1))
    col = mix(col, hexc('#FFFFFF'), C * .9)
    body = np.exp(-((x / s - .5) / .016) ** 2) * smooth(-.17, -.13, ry) * smooth(.24, .16, ry)
    col = mix(col, hexc('#8A5710'), np.clip(body, 0, 1))
    al = np.clip(M * (.80 + .20 * LN), 0, 1)
    ant = draw_mask(s, s, lambda d, k: [d.line([((.5 + sd * (.006 + .11 * t ** 1.5)) * s * k, (.36 - .20 * t + .03 * t * t) * s * k) for t in np.linspace(0, 1, 24)], fill=255, width=int(4 * k * .7)) for sd in (-1, 1)] + [d.ellipse([(.5 + sd * .116 - .010) * s * k, .185 * s * k, (.5 + sd * .116 + .010) * s * k, .205 * s * k], fill=255) for sd in (-1, 1)])
    col = mix(col, hexc('#C98F24'), ant * (1 - M))
    al = np.maximum(al, np.maximum(np.clip(body, 0, 1), ant))
    save('fx-butterfly', col, al, q=88)


def fx_bokeh():
    s = 256
    x, y = grid(s, s)
    d = np.hypot(x - s / 2, y - s / 2) / (s / 2 - 4)
    save('fx-bokeh', np.ones((s, s, 3)), smooth(1, .95, d) * (.50 + .28 * d ** 3) + np.exp(-((d - .95) / .025) ** 2) * .20, q=80)


def fx_komorebi():
    """木もれ日: 葉の影と、すき間から落ちるやわらかい光"""
    w, h = 900, 1200
    r = rng(241)
    im = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)

    def leaf(cx, cy, a, l, wd):
        pts = []
        for sd, ts in ((1, np.linspace(0, 1, 14)), (-1, np.linspace(1, 0, 14))):
            for t in ts:
                v = sd * wd * math.sin(math.pi * t ** .85)
                pts.append((cx + math.cos(a) * l * t - math.sin(a) * v, cy + math.sin(a) * l * t + math.cos(a) * v))
        d.polygon(pts, fill=255)
    for b in range(13):
        px, py, a = r.random() * w * 1.1 - 60, -60 + r.random() * h * .32, .35 + r.random() * 1.5
        if b % 3 == 0:
            px, py = w + 40, r.random() * h * .7
            a = 2.3 + r.random() * .7
        if b % 4 == 1:
            px, py = -40, h * (.35 + r.random() * .6)
            a = -.4 + r.random() * .6
        for k in range(17):
            nx, ny = px + math.cos(a) * 30, py + math.sin(a) * 30
            d.line([(px, py), (nx, ny)], fill=255, width=6)
            for sd in (-1, 1):
                leaf(nx, ny, a + sd * (.65 + r.random() * .4), 62 + r.random() * 44, 14 + r.random() * 9)
            px, py = nx, ny
            a += (r.random() - .5) * .36
    m = np.asarray(im).astype(np.float32) / 255
    near, far = blur(m, 6), blur(np.roll(np.roll(m, 60, 0), -40, 1), 17)
    sh = np.clip(near * .62 + far * .42, 0, 1)
    x, y = grid(w, h)
    c = np.exp(-(((x / w - .5) / .30) ** 2 + ((y / h - .50) / .26) ** 2))
    dark = sh * .24 * (1 - .9 * c)
    beam = np.clip(np.sin((x * .8 + y * .38) / 62 + noise(w, h, 300, 242, 2) * 2), 0, 1) ** 2 * smooth(1.25, 0, x / w * .55 + y / h)
    warm = np.clip((1 - sh) * (.30 * smooth(1.1, 0, x / w * .5 + y / h) + .10) + beam * .22, 0, 1) * (1 - .6 * c)
    a = warm + dark * (1 - warm)
    k = (warm / np.maximum(a, 1e-4))
    save('fx-komorebi', mix(np.broadcast_to(hexc('#0E2A1E'), (h, w, 3)), hexc('#FFF6CF'), k), a, q=78)


def fx_prism():
    """プリズム: 斜めに走る虹の光と、六角の光の玉"""
    w, h = 900, 1200
    x, y = grid(w, h)
    col, al = np.zeros((h, w, 3), np.float32), np.zeros((h, w), np.float32)

    def spec(t):
        return np.dstack([np.clip(1.6 - np.abs(t - p) * 4.2, 0, 1) for p in (.16, .48, .82)]) * .68 + .32
    for (px, py, ang, wd, ln, op) in ((.08, .10, .62, 120, 1500, .78), (1.02, .30, 2.55, 74, 900, .50), (.0, .92, -.42, 90, 1000, .60)):
        c, s = math.cos(ang), math.sin(ang)
        dx, dy = x - px * w, y - py * h
        u, v = dx * c + dy * s, -dx * s + dy * c
        curve = v + (u / 900) ** 2 * 60 + (noise(w, h, 420, 251, 2) - .5) * 40
        t = curve / wd + .5
        m = smooth(0, .16, t) * smooth(1, .84, t) * smooth(ln, ln * .15, np.abs(u)) * (.62 + .38 * noise(w, h, 210, 252, 3))
        m = m * op
        sp = spec(np.clip(t, 0, 1))
        col = col * (1 - m[..., None]) + sp * m[..., None]
        al = al + m * (1 - al)
    for i in range(9):
        t = i / 8
        cx, cy, s0 = w * (.06 + .92 * t), h * (.13 + .72 * t), [22, 54, 16, 84, 28, 40, 100, 20, 62][i]
        a = np.arctan2(y - cy, x - cx)
        rr = np.hypot(x - cx, y - cy) * np.cos((a % (math.pi / 3)) - math.pi / 6) / math.cos(math.pi / 6) * 1.0
        m = (smooth(s0, s0 - 5, rr) * .20 + np.exp(-((rr - s0 + 4) / 4) ** 2) * .30) * (.35 if .35 < t < .65 else 1)
        c = hexc(['#9BE8FF', '#FFC2E8', '#FFF2B0', '#C9B6FF', '#B8FFD9'][i % 5])
        col = col * (1 - m[..., None]) + c * m[..., None]
        al = al + m * (1 - al)
    al *= 1 - .74 * np.exp(-(((x / w - .5) / .28) ** 2 + ((y / h - .42) / .24) ** 2))  # 顔のあたりは薄く
    save('fx-prism', np.clip(col / np.maximum(al, 1e-3)[..., None], 0, 1), al * .92, q=80)


def fx_leak():
    """フィルムの光: 感光したオレンジの光、ほこりときず、四すみの暗がり"""
    w, h = 900, 1200
    x, y = grid(w, h)
    X, Y = x / w, y / h
    n = noise(w, h, 420, 261, 3)
    e = np.exp(-(X + (n - .5) * .24) * 6.2) * (.55 + .7 * np.exp(-((Y - .28) / .26) ** 2))
    f = np.exp(-(1.02 - X + (n - .5) * .3) * 7) * np.exp(-((Y - .82) / .22) ** 2) * 1.15
    t = np.clip(e + f, 0, 1)
    streak = np.exp(-((Y - .17 - (n - .5) * .04) / .035) ** 2) * smooth(1, .1, X) * .30
    t = np.clip(t + streak, 0, 1)
    col = ramp(t, [(0, '#E0203A'), (.25, '#FF4A2E'), (.55, '#FF9A3C'), (.8, '#FFE08A'), (1, '#FFFDEB')])
    al = smooth(.03, .75, t) * .95
    vig = smooth(.62, 1.22, np.hypot((X - .5) * 1.25, (Y - .5) * 1.12) * 1.55) * .46
    r = rng(262)
    im = Image.new('L', (w * 2, h * 2), 0)
    d = ImageDraw.Draw(im)
    for _ in range(95):
        px, py, s = r.random() * w * 2, r.random() * h * 2, 1 + r.random() * 3.4
        d.ellipse([px - s, py - s, px + s, py + s], fill=int(90 + 150 * r.random()))
    for _ in range(15):
        px, py, a = r.random() * w * 2, r.random() * h * 2, r.random() * 6.3
        pts = [(px, py)]
        for _ in range(12):
            a += (r.random() - .5) * 1.3
            px, py = px + math.cos(a) * 8, py + math.sin(a) * 8
            pts.append((px, py))
        d.line(pts, fill=170, width=2)
    for _ in range(5):
        px = r.random() * w * 2
        y0 = r.random() * h
        d.line([(px, y0), (px + r.normal() * 6, y0 + h * (.4 + r.random()))], fill=84, width=2)
    dust = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255 * .75
    a2 = al + vig * (1 - al)
    c2 = (col * al[..., None] + hexc('#1A0A12') * (vig * (1 - al))[..., None]) / np.maximum(a2, 1e-3)[..., None]
    a3 = dust + a2 * (1 - dust)
    c3 = (dust[..., None] + c2 * (a2 * (1 - dust))[..., None]) / np.maximum(a3, 1e-3)[..., None]
    save('fx-leak', c3, a3, q=80)


def fx_swirl():
    """星くずのリング: 光の帯がまわる。手前と奥で太さを変える（奥=back は写真の後ろ、手前=front は前）"""
    w, h = 1000, 1000
    x, y = grid(w, h)
    r = rng(271)
    for name, front in (('fx-swirl-back', False), ('fx-swirl-front', True)):
        L, D = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
        for k, (rx, ry, tilt, cy, wd) in enumerate(((440, 150, -.32, 520, 5.0), (400, 118, .30, 560, 3.6), (470, 190, -.12, 500, 2.4))):
            c, s = math.cos(tilt), math.sin(tilt)
            dx, dy = x - 500, y - cy
            u, v = (dx * c + dy * s) / rx, (-dx * s + dy * c) / ry
            rad = np.hypot(u, v)
            a = np.arctan2(v, u)
            half = smooth(-.10, .22, np.sin(a)) if front else smooth(.10, -.22, np.sin(a))
            dist = (rad - 1) * ry * np.hypot(np.cos(a) * ry / rx * .8 + .001, 1) * 1.0
            t = ((a / (2 * math.pi) + .18 * k) % 1)
            taper = smooth(0, .10, t) * smooth(1, .93, t)
            wide = wd * (.35 + 1.5 * t) * (1.35 if front else .8)
            core = np.exp(-(dist / wide) ** 2)
            gl = np.exp(-(dist / (wide * 5.5)) ** 2) * .34
            L = np.maximum(L, core * half * taper * (.25 + .75 * t))
            D = np.maximum(D, gl * half * taper * (.3 + .7 * t))
            for _ in range(150):
                aa = r.random() * 2 * math.pi
                if (math.sin(aa) > .05) != front:
                    continue
                q = 1 + r.normal() * .07
                px, py = rx * q * math.cos(aa), ry * q * math.sin(aa)
                add_star(L, 500 + px * c - py * s, cy + px * s + py * c, 5 + (r.random() ** 4) * (56 if front else 34), 0, .55 + .45 * r.random())
        a = np.clip(L + D * (1 - L), 0, 1)
        col = mix(np.broadcast_to(hexc('#FFD36B'), (h, w, 3)), hexc('#FFFFFF'), np.clip(L * 1.25, 0, 1))
        save(name, col, a, q=82)


def fx_live():
    """ライブの光: 客席（人の影）とペンライト。ペンライトの色はアプリで付けるので、影と光を分ける"""
    w, h = 1200, 520
    x, y = grid(w, h)
    r = rng(281)
    ss = 2
    crowd = Image.new('L', (w * ss, h * ss), 0)
    d = ImageDraw.Draw(crowd)
    glow, core = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)
    lit = Image.new('L', (w * ss, h * ss), 0)
    dl = ImageDraw.Draw(lit)
    for row, (by, sc, n) in enumerate(((250, .62, 30), (345, .85, 22), (455, 1.2, 15))):
        for i in range(n):
            cx = (i + .5 + (r.random() - .5) * .5) * w / n
            hy = by + r.normal() * 9
            rad = 27 * sc
            if row == 2:
                pass
            d.ellipse([(cx - rad) * ss, (hy - rad * 1.12) * ss, (cx + rad) * ss, (hy + rad * 1.12) * ss], fill=255)
            d.rounded_rectangle([(cx - rad * 1.75) * ss, (hy + rad * .95) * ss, (cx + rad * 1.75) * ss, (h + 60) * ss], radius=int(rad * 1.3 * ss), fill=255)
            if r.random() < .82:
                sd = 1 if r.random() > .5 else -1
                hx, hy2 = cx + sd * rad * (1.2 + r.random() * .7), hy - rad * (1.2 + r.random() * 1.3)
                d.line([(cx + sd * rad * 1.35) * ss, (hy + rad * 1.4) * ss, hx * ss, hy2 * ss], fill=255, width=int(rad * .52 * ss))
                a = -math.pi / 2 + (r.random() - .5) * .8
                ln = rad * 2.7
                tx, ty = hx + math.cos(a) * ln, hy2 + math.sin(a) * ln
                dl.line([hx * ss, hy2 * ss, tx * ss, ty * ss], fill=255, width=int(rad * .36 * ss))
                dl.ellipse([(tx - rad * .18) * ss, (ty - rad * .18) * ss, (tx + rad * .18) * ss, (ty + rad * .18) * ss], fill=255)
    cr = np.asarray(crowd.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    lt = np.asarray(lit.resize((w, h), Image.LANCZOS)).astype(np.float32) / 255
    cr = np.maximum(cr, smooth(300, 520, y) * .9)
    rimm = np.clip(cr - np.roll(cr, 3, 0), 0, 1)
    save('fx-live-crowd', mix(np.broadcast_to(hexc('#06040F'), (h, w, 3)), hexc('#8A7FC0'), np.clip(rimm * .5, 0, 1)), cr * .94, q=80)
    g = np.clip(blur(lt, 9) * 1.5, 0, 1) * .85 + np.clip(blur(lt, 30) * 2.2, 0, 1) * .45
    save('fx-live-glow', np.ones((h, w, 3)), np.clip(g, 0, 1), q=70)
    save('fx-live-core', np.ones((h, w, 3)), np.clip(lt, 0, 1), q=80)


# ───────── テンプレートの材料 ─────────
def tx_kraft():
    w, h = 900, 1125
    a = noise(w, h, 4, 301, 2) * .5 + noise(w, h, 60, 302, 5) * .5
    img = mix(hexc('#C79F6E'), hexc('#DDBB8D'), a)
    r = rng(303)
    im = Image.new('L', (w, h), 128)
    d = ImageDraw.Draw(im)
    for _ in range(2600):
        px, py, t, l = r.random() * w, r.random() * h, r.random() * 6.3, 4 + r.random() * 16
        d.line([px, py, px + math.cos(t) * l, py + math.sin(t) * l], fill=int(128 + r.normal() * 46), width=1)
    img += ((np.asarray(im).astype(np.float32) / 255 - .5) * .26)[..., None]
    x, y = grid(w, h)
    img *= (1 - .20 * smooth(.6, 1.15, np.hypot(x / w - .5, y / h - .5) * 1.6))[..., None]
    save('tx-kraft', img, q=80)


def tx_paper():
    """紙のしわと繊維（色はアプリで付ける）"""
    w, h = 900, 1200
    n = noise(w, h, 260, 311, 6, .62)
    gy, gx = np.gradient(blur(n, 2.2))
    cre = np.clip((gx + gy) * 14, -1, 1)
    f = noise(w, h, 4, 312, 2) - .5
    st = smooth(.62, 1, noise(w, h, 380, 313, 5)) * .025
    save_shade('tx-paper', np.clip(cre, 0, 1) * .22 + np.clip(f, 0, 1) * .10, np.clip(-cre, 0, 1) * .20 + np.clip(-f, 0, 1) * .10 + st, q=74)


def tx_torn():
    """ちぎった紙（白）。四角の台紙のふちが不ぞろい"""
    w, h = 800, 900
    x, y = grid(w, h)
    n = lambda k: (noise(w, 8, 70, k, 5, .6)[0] - .5) * 34
    m = lambda k: (noise(h, 8, 70, k, 5, .6)[0] - .5) * 34
    inn = np.minimum.reduce([y - 34 - n(321)[None], h - 34 - y - n(322)[None], x - 34 - m(323)[:, None], w - 34 - x - m(324)[:, None]])
    core = np.minimum.reduce([y - 46 - n(325)[None], h - 46 - y - n(326)[None], x - 46 - m(327)[:, None], w - 46 - x - m(328)[:, None]])
    al = smooth(-.8, .8, inn)
    fib = noise(w, h, 5, 329, 3)
    col = mix(np.broadcast_to(hexc('#FFFDF8'), (h, w, 3)), hexc('#E9E1D2'), fib * .45)
    col = mix(col, hexc('#FFFFFF'), smooth(8, 0, core) * .7)
    col *= (1 - .10 * smooth(3, 0, inn) - .06 * np.exp(-((core) / 3) ** 2))[..., None]
    save('tx-torn', col, al, q=80)


def tx_tape():
    """マスキングテープ（色はアプリで付ける）。両はしがぎざぎざ"""
    w, h = 420, 110
    x, y = grid(w, h)
    z = np.abs(((y / 13) % 1) - .5) * 16
    al = smooth(-1, 1, np.minimum(x - 4 - z, w - 4 - x - z)) * smooth(0, 2, np.minimum(y - 3, h - 3 - y))
    f = noise(w, h, 30, 331, 4)
    save('tx-tape-mask', np.ones((h, w, 3)), al * .86, q=80)
    save_shade('tx-tape', al * (.10 + .20 * smooth(.5, 1, f) + .10 * np.exp(-((y - 12) / 8) ** 2)), al * (.10 * smooth(.5, 0, f) + .06 * (np.sin(x * 1.1) * .5 + .5)), q=80)


def tx_vinyl():
    s = 900
    x, y = grid(s, s)
    c = s / 2
    d = np.hypot(x - c, y - c) / c
    a = np.arctan2(y - c, x - c)
    groove = .5 + .5 * np.sin(d * c * 1.9)
    band = 1 - .6 * np.exp(-((d[..., None] - np.array([.50, .63, .78])) / .006) ** 2).sum(-1)
    sheen = (np.clip(np.cos(2 * (a + .72)), 0, 1) ** 9 * .62 + np.clip(np.cos(2 * (a - .55)), 0, 1) ** 26 * .38)
    v = .045 + .03 * groove + sheen * (.18 + .18 * groove) * smooth(.36, .5, d) * smooth(1, .93, d)
    v *= band
    tint = np.dstack([v * (1 + .22 * np.cos(a * 2 + d * 6)), v, v * (1 + .30 * np.sin(a * 2 + d * 6))])
    edge = np.exp(-((d - .985) / .008) ** 2) * .24
    save('tx-vinyl', np.clip(tint + edge[..., None], 0, 1), smooth(1.0, .994, d), q=84)


def tx_holo():
    """ホログラムの箔（虹色の細かいもよう）"""
    w, h = 600, 840
    x, y = grid(w, h)
    p = 60
    u, v = (x + y) / p, (x - y) / p
    cu, cv = np.floor(u), np.floor(v)
    hsh = np.mod(np.sin(cu * 12.9898 + cv * 78.233) * 43758.5453, 1)
    fu, fv = u - cu - .5, v - cv - .5
    ph = (x * .55 + y * .9) / 190 + hsh * .55 + (np.abs(fu) + np.abs(fv)) * .8
    col = np.dstack([.72 + .28 * np.cos(2 * math.pi * (ph + q)) for q in (0, .33, .66)])
    st = np.exp(-(np.abs(fu * fv) * 190)) * smooth(.5, 0, np.hypot(fu, fv))
    col = mix(col, hexc('#FFFFFF'), np.clip(st, 0, 1) * .75)
    col *= (.90 + .10 * hsh)[..., None]
    save('tx-holo', col, q=80)


def tx_damask():
    """美術館の壁紙: 立体的な唐草（色はアプリで付ける）"""
    w, h = 900, 1200
    ss = 2
    tw, th = 225, 300

    def motif(d, k):
        S = tw * k
        for ox, oy in ((0, 0), (tw, 0), (0, th), (tw, th), (tw / 2, th / 2)):
            for sd in (-1, 1):
                def P(px, py):
                    return ((ox + sd * px * tw) * k, (oy + py * th) * k)
                for (a0, r0, cx, cy, tn) in ((0, .15, .155, -.05, 1), (2.6, .12, .14, .17, -1), (1.2, .09, .09, -.27, 1)):
                    pts = [P(cx + r0 * (1 - t) * math.cos(a0 + tn * t * 7.4) * 1.0, cy + r0 * (1 - t) * math.sin(a0 + tn * t * 7.4) * .75) for t in np.linspace(0, .9, 46)]
                    for i in range(len(pts) - 1):
                        d.line([pts[i], pts[i + 1]], fill=255, width=max(2, int(S * .030 * (1 - i / 60))))
                for t in np.linspace(.05, .95, 7):
                    px, py = .02 + .19 * math.sin(math.pi * t), -.36 + .72 * t
                    q = P(px, py)
                    a = math.atan2((t - .5) * 1.2, 1)
                    l = tw * .10
                    leaf = [P(px + (l / tw) * u * math.cos(a) * 1 - vv * .03, py + (l / th) * u * math.sin(a) + vv * .022) for u, vv in ((0, 0), (.4, 1), (1, 0), (.4, -1))]
                    d.polygon(leaf, fill=255)
            d.polygon([((ox + dx * tw) * k, (oy + dy * th) * k) for dx, dy in ((0, -.40), (.045, -.26), (0, -.12), (-.045, -.26))], fill=255)
            d.polygon([((ox + dx * tw) * k, (oy + dy * th) * k) for dx, dy in ((0, .40), (.05, .24), (0, .10), (-.05, .24))], fill=255)
            rr = tw * .05
            d.ellipse([(ox - rr) * k, (oy - rr) * k, (ox + rr) * k, (oy + rr) * k], fill=255)
    m = draw_mask(tw, th, motif, 4)
    m = np.tile(m, (h // th, w // tw))
    b = blur(m, 1.6)
    gy, gx = np.gradient(b)
    e = -(gx + gy)
    f = noise(w, h, 4, 341, 2) - .5
    save_shade('tx-damask', m * .10 + np.clip(e, 0, 1) * .55 + np.clip(f, 0, 1) * .05, np.clip(-e, 0, 1) * .55 + np.clip(-f, 0, 1) * .08, q=78)


def tx_frame():
    """金の額縁（9つに切らず、4:5の窓のまま1枚で使う）。彫りの深いふちと角の唐草"""
    w, h = 960, 1200
    ss = 2
    x, y = grid(w, h)
    e = np.minimum.reduce([x, y, w - 1 - x, h - 1 - y])
    B = 132.0
    t = np.clip(e / B, 0, 1)
    prof = lambda q: (.55 * np.exp(-((q - .10) / .085) ** 2) + .16 * smooth(.16, .30, q) * smooth(.78, .62, q) + .34 * np.exp(-((q - .47) / .20) ** 2) + .62 * np.exp(-((q - .83) / .055) ** 2) + .28 * np.exp(-((q - .955) / .028) ** 2))
    H0 = prof(t) * 30

    def orn(d, k):
        for fx in (0, 1):
            for fy in (0, 1):
                def P(px, py):
                    return ((px if not fx else w - px) * k, (py if not fy else h - py) * k)
                for sw in (0, 1):
                    Q = (lambda a, b: P(a, b)) if not sw else (lambda a, b: P(b, a))
                    for (cx, cy, r0, a0, tn, tt) in ((150, 58, 50, 2.6, -1, 8.6), (246, 66, 36, 2.9, 1, 8.0), (318, 58, 25, 2.6, -1, 7.6)):
                        pts = [Q(cx + r0 * (1 - q) ** .9 * math.cos(a0 + tn * q * tt), cy + r0 * (1 - q) ** .9 * math.sin(a0 + tn * q * tt)) for q in np.linspace(0, .93, 60)]
                        for i in range(59):
                            d.line([pts[i], pts[i + 1]], fill=255, width=max(3, int((15 - 9 * i / 59) * k * r0 / 50)))
                        q = pts[-1]
                        rr = 6 * k * r0 / 50 + 3 * k
                        d.ellipse([q[0] - rr, q[1] - rr, q[0] + rr, q[1] + rr], fill=255)
                    for i in range(6):
                        a = .10 + i * .24
                        cx, cy = 74 + math.cos(a) * 58, 74 + math.sin(a) * 58
                        px, py = Q(cx, cy)
                        rr = 17 * k
                        d.ellipse([px - rr, py - rr, px + rr, py + rr], fill=235)
                c0 = P(66, 66)
                rr = 30 * k
                d.ellipse([c0[0] - rr, c0[1] - rr, c0[0] + rr, c0[1] + rr], fill=255)
        for i in range(9):
            for yy in (62, h - 62):
                cx = w / 2 + (i - 4) * 36
                rr = (17 - abs(i - 4) * 1.6) * k
                d.ellipse([cx * k - rr, yy * k - rr, cx * k + rr, yy * k + rr], fill=255)
            for xx in (62, w - 62):
                cy = h / 2 + (i - 4) * 36
                rr = (17 - abs(i - 4) * 1.6) * k
                d.ellipse([xx * k - rr, cy * k - rr, xx * k + rr, cy * k + rr], fill=255)
    o = draw_mask(w, h, orn, 2)
    o = blur(o, 2.6) * .55 + blur(o, 7) * .6
    # 内側のふちの玉飾り
    per = np.where(np.minimum(x, w - 1 - x) < np.minimum(y, h - 1 - y), y, x)
    bead = np.clip(1 - (((per % 20) - 10) / 9.5) ** 2 - ((e - 109) / 7.5) ** 2, 0, 1) ** .5
    Z = H0 + o * 26 + bead * 11
    gy, gx = np.gradient(blur(Z, .9))
    n = np.dstack([-gx * .75, -gy * .75, np.ones_like(gx)])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array([-.5, -.62, .60])
    L /= np.linalg.norm(L)
    dif = np.clip(n @ L, 0, 1)
    hv = L + np.array([0, 0, 1.0])
    hv /= np.linalg.norm(hv)
    sp = np.clip(n @ hv, 0, 1)
    env = .5 + .5 * np.sin(n[..., 0] * 5.5 + n[..., 1] * 7 + 1.2)
    v = np.clip(dif * .74 + env * .22 + (noise(w, h, 30, 351, 4) - .5) * .10, 0, 1)
    col = ramp(v, [(0, '#2E1A04'), (.25, '#7A4E10'), (.5, '#C28E2C'), (.72, '#EEC865'), (.9, '#FFF0B4'), (1, '#FFFBE6')])
    col = mix(col, hexc('#FFFDF0'), np.clip(sp ** 46 * .9, 0, 1))
    ao = np.clip(blur(Z, 9) - Z, 0, 14) / 14
    col *= (1 - .55 * ao)[..., None]
    al = smooth(B + .8, B - .8, e) * smooth(-.5, 1, e)
    # 窓の内側に落ちる影
    shd = np.exp(-np.clip(e - B, 0, 999) / 15) * (e >= B) * .55 * np.where((x - B < 60) | (y - B < 60), 1, .5)
    a = al + shd * (1 - al)
    save('tx-frame', col * (al / np.maximum(a, 1e-3))[..., None], a, q=88)


def sc_station():
    """駅の通路: タイルの壁に光る大きな看板（窓は別に重ねる）、つやのある床"""
    w, h = 1080, 1350
    x, y = grid(w, h)
    fl = h * .815
    tw, thh = 90, 45
    row = np.floor(y / thh)
    X = x + (row % 2) * tw / 2
    ux, uy = X % tw, y % thh
    e = np.minimum.reduce([ux, tw - ux, uy, thh - uy])
    hsh = np.mod(np.sin(np.floor(X / tw) * 12.9898 + row * 78.233) * 43758.5453, 1)
    tile = .80 + .07 * (hsh - .5) + .05 * smooth(8, 2, uy) - .05 * smooth(thh - 8, thh - 2, uy)
    v = np.where(e < 2.2, .60, tile)
    v = blur(v.astype(np.float32), .7)
    wall = v[..., None] * hexc('#E9EEF2')
    # 看板の光が壁ににじむ
    bx0, bx1, by0, by1 = w * .15, w * .85, h * .115, h * .735
    dd = np.hypot(np.maximum(np.maximum(bx0 - x, x - bx1), 0), np.maximum(np.maximum(by0 - y, y - by1), 0))
    amb = .34 + .70 * np.exp(-dd / 95)
    wall *= amb[..., None]
    wall += (np.exp(-((x - w * .5) / 520) ** 2 - (y / 90) ** 2) * .22)[..., None]
    base = smooth(fl - 46, fl - 44, y)
    wall = mix(wall, hexc('#2A3038') * (.6 + .5 * np.exp(-dd / 110))[..., None], base)
    # 床: 壁と看板が映る
    d = np.clip((y - fl) / (h - fl), 0, 1)
    pr = 1 / (d + .35)
    fx, fz = (x - w / 2) * pr / 150, pr * 7
    jf = np.minimum(np.abs(fx - np.round(fx)) * 150 / pr, np.abs(fz - np.round(fz)) * 26 / pr)
    fc = hexc('#5B626C') * (.55 + .2 * noise(w, h, 5, 361, 2) + .10 * noise(w, h, 120, 362, 4))[..., None]
    ref = np.exp(-((x - w / 2) / (w * .36)) ** 2) * (1 - .62 * d) * .74
    fc = fc * .62 + (ref * (.8 + .2 * noise(w, h, 30, 363, 3)))[..., None] * hexc('#F2F6FA') * .62
    fc = mix(fc, hexc('#23272D'), smooth(1.6, .4, jf) * .5)
    # 点字ブロックの黄色い線
    yl = smooth(.60, .62, d) * smooth(.86, .84, d)
    dots = smooth(.42, .30, np.hypot(((fx * 6) % 1) - .5, ((d * 13) % 1) - .5))
    fc = mix(fc, hexc('#E2B72E') * (.62 + .22 * dots + .22 * ref)[..., None], yl * .92)
    img = np.where((y > fl)[..., None], fc, wall)
    img = mix(img, hexc('#0A0C10'), np.exp(-((y - fl) / 5) ** 2) * .6)
    img *= (1 - .42 * smooth(.55, 1.05, np.hypot((x / w - .5) * 1.5, (y / h - .45) * 1.1)))[..., None]
    save('sc-station', img, q=84)


def sc_desk():
    """窓辺の机: ぼけた窓の光と、木の天板。アクリルスタンドを置く場所"""
    w, h = 1080, 1350
    x, y = grid(w, h)
    tb = h * .70
    img = ramp(np.clip(y / tb, 0, 1), [(0, '#FFF6E6'), (.5, '#FBE7D2'), (1, '#E9C7AE')]).copy()
    # 窓と庭の緑、レースのカーテン（強くぼかす）
    gr = noise(w, h, 110, 371, 4)
    out = ramp(gr, [(0, '#8DB98A'), (.45, '#CFE5B4'), (.75, '#F5FBE0'), (1, '#FFFFFF')])
    out = mix(out, ramp(np.clip(y / (h * .5), 0, 1), [(0, '#CFEBFF'), (1, '#FFFFFF')]), smooth(.42, .12, y / h))
    win = smooth(-6, 6, np.minimum.reduce([x - w * .10, w * .90 - x, y - h * .02, h * .60 - y]))
    bar = np.maximum(smooth(16, 12, np.abs(x - w * .5)), smooth(13, 9, np.abs(y - h * .30)))
    sc = mix(img, out, win * (1 - bar))
    sc = mix(sc, hexc('#FFFDF8'), win * bar)
    cur = smooth(w * .30, w * .16, x) + smooth(w * .70, w * .84, x)
    fold = .5 + .5 * np.sin(x / 15 + noise(w, h, 300, 372, 2) * 5)
    sc = mix(sc, mix(np.broadcast_to(hexc('#FFFFFF'), (h, w, 3)), hexc('#EAD9CC'), fold * .6), np.clip(cur, 0, 1) * .72 * smooth(h * .64, h * .60, y))
    sc = blur(sc.astype(np.float32), 15)
    r = rng(373)
    for _ in range(26):
        cx, cy, s = w * (.12 + .76 * r.random()), h * (.05 + .5 * r.random()), 14 + r.random() * 36
        m = smooth(s, s - 5, np.hypot(x - cx, y - cy)) * (.10 + .20 * r.random())
        sc = 1 - (1 - sc) * (1 - m[..., None] * hexc('#FFF9DC'))
    # 天板: 遠近のついた木目
    d = np.clip((y - tb) / (h - tb), 0, 1)
    pr = 1 / (d + .62)
    U, V = (x - w / 2) * pr * .55 + 900, pr * 900
    g = noise(1800, 1800, 360, 374, 5)
    ring = g[np.clip(V, 0, 1799).astype(int), np.clip(U * .22 + 500, 0, 1799).astype(int)]
    grain = .5 + .5 * np.sin(ring * 60 + V * .09)
    fine = noise(1800, 1800, 7, 375, 2)[np.clip(V * 1.6, 0, 1799).astype(int) % 1800, np.clip(U * .1 + 200, 0, 1799).astype(int)]
    wood = ramp(np.clip(grain * .7 + fine * .3, 0, 1), [(0, '#9A6A44'), (.5, '#BE8C62'), (1, '#D9AD82')])
    plank = np.abs(((U + 130) / 210) % 1 - .5)
    wood *= (1 - .45 * smooth(.488, .498, plank))[..., None]
    lit = np.exp(-(((x - w * .42) / 430) ** 2)) * (1 - .55 * d)
    wood = 1 - (1 - np.clip(wood * .92, 0, 1)) * (1 - (lit * .46)[..., None] * hexc('#FFF3DA'))
    refl = sc[np.clip(2 * tb - y, 0, h - 1).astype(int), x.astype(int)]
    wood = mix(wood, refl, .17 * (1 - d))
    img = np.where((y > tb)[..., None], wood, sc)
    img = mix(img, hexc('#7A5232'), np.exp(-((y - tb) / 3.5) ** 2) * .34)
    near = smooth(.75, 1, y / h)
    img = mix(img, blur(img.astype(np.float32), 5), near)
    save('sc-desk', img, q=84)


def tx_poster():
    """映画のポスターの空気: 逆光のちりとざらつき（写真の上に重ねる）"""
    w, h = 900, 1200
    x, y = grid(w, h)
    r = rng(381)
    L = np.zeros((h, w), np.float32)
    for _ in range(170):
        cx, cy, s = r.random() * w, h * (1 - r.random() ** 1.4 * .9), 2 + r.random() ** 4 * 18
        x0, x1, y0, y1 = int(max(0, cx - s - 2)), int(min(w, cx + s + 2)), int(max(0, cy - s - 2)), int(min(h, cy + s + 2))
        if x1 <= x0 or y1 <= y0:
            continue
        yy, xx = np.mgrid[y0:y1, x0:x1]
        L[y0:y1, x0:x1] = np.maximum(L[y0:y1, x0:x1], smooth(s, s * .55, np.hypot(xx - cx, yy - cy)) * (.18 + .5 * r.random()) * (.55 if s > 9 else 1))
    f = r.random((h, w)) - .5
    save('tx-poster', np.broadcast_to(np.where((f > 0)[..., None] | (L > .05)[..., None], hexc('#FFE6C0'), hexc('#000000')), (h, w, 3)), np.maximum(L, np.where(np.abs(f) > .3, np.abs(f) * .10, 0)), q=50, aq=30)


ALL = {k.replace('_', '-', 1): v for k, v in globals().items() if k.split('_')[0] in ('bg', 'fx', 'tx', 'sc') and callable(v)}
if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name in sys.argv[1:] or ALL:
        ALL[name]()
