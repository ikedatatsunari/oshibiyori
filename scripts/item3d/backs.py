"""背景の立体（SSR・UR）。高さの地図から面の向きを出し、まわりの光を映して描く。
光の向きや形を少しずつ変えた絵を3枚作り、アプリでゆっくり重ねかえて、光が流れるように見せる"""
from scenes import *

W0, H0 = 864, 1536
_blur = blur


def blur(a, s):
    """端の外は、端の色が続くものとしてならす"""
    k = int(s * 3) + 2
    return _blur(np.pad(a, ((k, k), (k, k), (0, 0)), mode='edge'), s)[k:-k, k:-k]


def chamfer(mask, n):
    """mask の所からの距離（画素。n まで）"""
    d = np.where(mask, 0, 999.).astype(np.float32)
    for _ in range(n):
        p = np.pad(d, 1, mode='edge')
        c = p[1:-1, 1:-1]
        d = np.minimum.reduce([c, p[:-2, 1:-1] + 1, p[2:, 1:-1] + 1, p[1:-1, :-2] + 1, p[1:-1, 2:] + 1, p[:-2, :-2] + 1.414, p[2:, 2:] + 1.414, p[:-2, 2:] + 1.414, p[2:, :-2] + 1.414])
    return d


def normals(h):
    """高さ（画素の単位）→ 面の向き"""
    gy, gx = np.gradient(h)
    n = np.stack([-gx, gy, np.ones_like(h)], -1)
    return n / np.linalg.norm(n, axis=-1, keepdims=True)


def reflect(n, E, spread=.55):
    """映り込み。画面の端ほど、ななめに見る"""
    H, W = n.shape[:2]
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    v = np.stack([-(x / W * 2 - 1) * spread, (y / H * 2 - 1) * spread * H / W * .7, np.ones_like(x) * 1.6], -1)
    v /= np.linalg.norm(v, axis=-1, keepdims=True)
    r = 2 * (n * v).sum(-1, keepdims=True) * n - v
    az, el = np.degrees(np.arctan2(r[..., 0], r[..., 2])), np.degrees(np.arcsin(np.clip(r[..., 1], -1, 1)))
    h, w = E.shape[:2]
    fx, fy = (az + 180) / 360 * w - .5, np.clip((90 - el) / 180 * h - .5, 0, h - 1.001)
    i, j = np.floor(fy).astype(int), np.floor(fx).astype(int)
    u, t = (fx - j)[..., None], (fy - i)[..., None]
    g = lambda a, b: E[np.minimum(a, h - 1), b % w]
    return (g(i, j) * (1 - u) + g(i, j + 1) * u) * (1 - t) + (g(i + 1, j) * (1 - u) + g(i + 1, j + 1) * u) * t


def film(c, sat=1.06, seed=1):
    """光の量 → 8bit"""
    f = lambda x: (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)
    l = (c * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
    c = np.maximum(l + (c - l) * sat, 0)
    m = c.max(-1, keepdims=True).clip(1e-6)
    a = srgb(.62 * f(c * .8) + .38 * c / m * f(m * .8))
    a = a + (np.random.default_rng(seed).random((*a.shape[:2], 1)) - .5) / 200
    return Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), 'RGB')


def down2(a):
    return (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4


def smooth01(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


# ───────── 金屏風 ─────────
@once
def _gold_maps():
    W, H = W0, H0
    r = np.random.default_rng(31)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    h = np.zeros((H, W), np.float32)
    alb = np.ones((H, W, 3), np.float32) * lin('#FFB02A')
    met = np.ones((H, W), np.float32)
    # 金箔: 四角い箔を少しずつずらして重ねる。1枚ごとに、わずかに傾きと色がちがう
    s = 108
    tx, ty, tone_ = np.zeros((H, W), np.float32), np.zeros((H, W), np.float32), np.zeros((H, W), np.float32)
    for j in range(-1, H // s + 2):
        for i in range(-1, W // s + 2):
            a, b = int(i * s + r.uniform(-7, 7)), int(j * s + r.uniform(-7, 7))
            x0, x1, y0, y1 = max(0, a), min(W, a + s + 9), max(0, b), min(H, b + s + 9)
            if x1 <= x0 or y1 <= y0:
                continue
            tx[y0:y1, x0:x1], ty[y0:y1, x0:x1], tone_[y0:y1, x0:x1] = r.normal(0, .030), r.normal(0, .030), r.normal(0, .10)
            h[y0:y1, x0:x1] += .55
    h += (noise2(W, H, 60, 3, 5) - .5) * 3.2 + (noise2(W, H, 9, 4, 3) - .5) * .75
    alb *= (1 + tone_ + (noise2(W, H, 160, 5, 5) - .5) * .35)[..., None]
    # すやり霞: ふちの盛り上がった金の雲
    cl = np.full((H, W), 1e6, np.float32)
    bands = [(-.10, .72, .125), (.42, 1.15, .215), (-.1, .40, .30), (.62, 1.1, .055), (.30, 1.1, .70), (-.1, .62, .785), (.48, 1.1, .875), (-.1, .34, .955), (-.1, .16, .665)]
    for a, b, c in bands:
        rr = .038 * H * (1 if b - a > .5 else .8)
        for k, (da, db, dc) in enumerate(((0, 0, 0), (.10, -.13, -.040), (-.05, -.22, .042))):
            A, B, C = (a + (da if a > -.05 else 0)) * W, (b + (db if b < 1.05 else 0)) * W, (c + dc) * H
            q = np.clip(x, A, max(A, B))
            d = np.hypot(x - q, y - C) - rr * (1 if k == 0 else .62)
            cl = np.minimum(cl, d)
    ins = smooth01((-cl) / 13)
    h = h + ins * 11 + np.exp(-(cl + 7) ** 2 / 22) * 5.5
    for k in (26, 38):  # 雲の中の細い線
        h += np.exp(-((cl + k) / 1.8) ** 2) * 2.0
    alb = alb * (1 - ins[..., None] * .0) + ins[..., None] * (lin('#FFD468') - alb) * .75
    shadow = np.exp(-np.maximum(np.roll(cl, (-9, -6), (0, 1)), 0) / 9) * (cl > 0)
    # 松と梅（七宝のような厚い色）
    B = []
    def branch(pts, w0, n=260):
        c = curve(pts, n)
        for t, p in zip(np.linspace(0, 1, n), c):
            B.append((p[0] * W, p[1] * H, w0 * (1 - .75 * t)))
    branch([(1.05, .36, 0), (.90, .395, 0), (.80, .375, 0), (.66, .43, 0), (.52, .425, 0), (.40, .465, 0)], 17)
    branch([(.80, .375, 0), (.74, .335, 0), (.64, .325, 0), (.56, .295, 0)], 9)
    branch([(.66, .43, 0), (.60, .475, 0), (.60, .52, 0)], 8)
    br = np.full((H, W), 1e6, np.float32)
    for px, py, w in B:
        x0, x1, y0, y1 = int(max(0, px - 40)), int(min(W, px + 40)), int(max(0, py - 40)), int(min(H, py + 40))
        if x1 > x0 and y1 > y0:
            br[y0:y1, x0:x1] = np.minimum(br[y0:y1, x0:x1], np.hypot(x[y0:y1, x0:x1] - px, y[y0:y1, x0:x1] - py) - w)
    def lay(d, hi, col, rnd_=7, m=0, edge=True):
        """d<0 の所に、ふっくらした色の面をのせる。ふちは金の線"""
        nonlocal h, alb, met, shadow
        k = smooth01(-d / 1.6)
        h = h * (1 - k) + k * (8 + hi * np.sqrt(np.clip(-d / rnd_, 0, 1)))
        alb = alb * (1 - k[..., None]) + k[..., None] * col
        met = met * (1 - k) + k * m
        shadow = np.maximum(shadow * (1 - k), np.exp(-np.maximum(np.roll(d, (5, 4), (0, 1)), 0) / 7) * (d > 0) * .8)
        if edge:
            e = np.exp(-((d + 1.2) / 1.7) ** 2)
            alb = alb * (1 - e[..., None]) + e[..., None] * lin('#FFD468')
            met = np.maximum(met, e)
            h = h + e * 1.5
    lay(br, 6, lin('#5A2E1C') * (1 + (noise2(W, H, 22, 8, 4) - .5) * .9)[..., None], 10)
    pads = [(.985, .335, 1.0), (.83, .335, 1.1), (.70, .392, .92), (.56, .262, .95), (.655, .292, .72), (.44, .435, 1.0), (.60, .545, .86), (.545, .388, .62), (.93, .425, .66)]
    for px, py, z in pads:  # 松の葉のかたまり（扇を重ねた雲の形）
        d = np.full((H, W), 1e6, np.float32)
        for q in range(-3, 4):
            rad = (44 - abs(q) * 6.5) * z
            d = np.minimum(d, np.hypot((x - px * W - q * 27 * z), (y - py * H + (9 - abs(q) * 5) * z)) - rad)
        d = np.maximum(d, (y - py * H - 20 * z))
        a = np.arctan2(y - py * H - 26 * z, x - px * W)
        rib = .5 + .5 * np.cos(a * 46)
        lay(d, 13, (lin('#0E6B4F') + (lin('#46C08A') - lin('#0E6B4F')) * (np.clip((py * H + 20 * z - y) / (66 * z), 0, 1) * .75 + rib * .25)[..., None]), 26)
        k = smooth01(-(d + 5) / 3)
        h = h + k * rib * 1.8
    fl = [(.30, .515, 34, 0), (.375, .548, 25, 1), (.215, .545, 22, 1), (.42, .392, 20, 0), (.755, .305, 24, 1), (.70, .47, 28, 0), (.79, .455, 19, 1), (.51, .50, 19, 1), (.885, .285, 19, 0), (.13, .505, 16, 0), (.30, .583, 15, 0)]
    for px, py, R0, kind in fl:  # 梅の花
        dx, dy = x - px * W, y - py * H
        d = np.full((H, W), 1e6, np.float32)
        for i in range(5):
            a = TAU * i / 5 + kind * .5 - np.pi / 2
            d = np.minimum(d, np.hypot(dx - math.cos(a) * R0 * .62, dy - math.sin(a) * R0 * .62) - R0 * .50)
        rr = np.hypot(dx, dy) / R0
        c0, c1 = (lin('#E0203E'), lin('#FF6A7A')) if kind == 0 else (lin('#FFE3E8'), lin('#FFFFFF'))
        lay(d, 9, c0 + (c1 - c0) * np.clip(rr, 0, 1)[..., None], 12)
        for i in range(12):
            a = TAU * i / 12
            q = np.hypot(dx - math.cos(a) * R0 * .34, dy - math.sin(a) * R0 * .34)
            e = np.exp(-(q / (R0 * .07)) ** 2)
            alb = alb * (1 - e[..., None]) + e[..., None] * lin('#FFD468')
            met = np.maximum(met, e)
            h = h + e * 3.5
        e = smooth01((R0 * .13 - rr * R0) / 2)
        alb = alb * (1 - e[..., None]) + e[..., None] * lin('#FFD468')
        met, h = np.maximum(met, e), h + e * 4
    return h, alb, met, shadow, tx, ty


def bg_gold(phase):
    h, alb, met, shadow, tx, ty = _gold_maps()
    H, W = h.shape
    x = np.arange(W) / W
    n = normals(blur(h[..., None], .7)[..., 0] * .95)
    # 屏風の折れ: 6枚が交互に向きを変える。折れ目は丸くへこむ
    f = x * 6
    k = np.floor(f)
    u = f - k
    slope = np.where(k % 2 == 0, 1, -1) * .26
    edge = np.exp(-(np.minimum(u, 1 - u) / .022) ** 2)
    n = n + np.stack([slope[None] * np.ones((H, 1)) + tx, ty, 0 * tx], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    e = (phase / 3) * 360
    E = studio([(-34 + 26 * math.sin(math.radians(e)), 28 + 14 * math.cos(math.radians(e)), 40, 34, '#FFF3D6', 7.4, 9), (48 + 20 * math.cos(math.radians(e)), -10, 22, 80, '#FFE2B0', 3.4, 8), (170, 30, 90, 60, '#FFD9A0', 1.5, 14)], top=(.95, .80, .62), mid=(.36, .25, .15), low=(.20, .10, .04))
    R = reflect(n, E)
    dif = np.clip(n @ (np.array([-.45, .60, .66])), 0, 1)[..., None] * lin('#FFF0D8') * 1.25 + .32
    F = .05 + .5 * (1 - n[..., 2:].clip(0, 1)) ** 2
    c = met[..., None] * alb * (R * 1.05 + .06) + (1 - met[..., None]) * (alb * dif + R * F * 1.3)
    c = c * (1 - .55 * shadow[..., None]) * (1 - .62 * edge[None, :, None]) * (.90 + .10 * np.where(k % 2 == 0, 1.12, .82))[None, :, None]
    g = np.maximum(c - 1.25, 0)
    c = c + (blur(g, 4) + blur(g, 14)) * .35
    # 金粉
    r = np.random.default_rng(77 + phase)
    S = np.zeros((H, W, 1), np.float32)
    for _ in range(260):
        S[r.integers(0, H), r.integers(0, W)] = r.random() ** 3 * 26
    return film((c + (blur(S, .8) * 2 + blur(S, 2.6) * 2) * lin('#FFF6DC')) * .98)


# ───────── 白と黒の半透明（推し色に重ねて使う） ─────────
def shade(s, k=1.0, wk=1.0, seed=2):
    """s: 明るさ（1 がもとの色）→ 明るい所は白、暗い所は黒の半透明"""
    s = s + (np.random.default_rng(seed).random(s.shape) - .5) / 90
    up, dn = 1 - np.exp(-np.maximum(s - 1, 0) * wk), 1 - np.clip(s, 0, 1) ** k
    a = np.where(s > 1, up, dn)
    g = (s > 1).astype(np.float32)
    return img(np.stack([g, g, g, np.clip(a, 0, 1)], -1))


# ───────── つやめきサテン ─────────
def bg_satin(phase, W=720, H=1280):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = x / W, y / W
    e = TAU * phase / 3
    n = lambda c, a, b, o=2: (noise2(W, H, c, a, o) - .5) * math.cos(e) * .22 + (noise2(W, H, c, b, o) - .5) * math.sin(e) * .22
    a0, a1, a2 = noise2(W, H, 900, 61, 1) - .5, noise2(W, H, 640, 62, 2) - .5, noise2(W, H, 420, 63, 1) - .5
    # ななめに流れる長いひだ。太いひだの上に、細いひだが寄りそう
    p = (x * .95 + y * .50) * 1.55 + a0 * 2.5 + a1 * .75 + n(620, 71, 72, 1) * .9
    fold = lambda t: (.5 + .5 * np.cos(TAU * t)) ** 1.55
    h = fold(p) * 74 + fold(p * 2 + a2 * 1.7 + .30) * 22 * (.4 + .6 * fold(p + .3)) + fold(p * 3.1 + a1 * 2.4) * 8
    h = blur(h[..., None], 7)[..., 0]
    N = normals(h * 1.05)
    E = studio([(-38, 38, 34, 44, '#FFFFFF', 4.6, 9), (62, 6, 16, 90, '#FFFFFF', 3.0, 8), (150, 10, 60, 80, '#FFFFFF', 1.2, 12)], top=(.62,) * 3, mid=(.26,) * 3, low=(.05,) * 3)
    R = reflect(N, E, .4)[..., 0]
    d = np.clip(N @ np.array([-.42, .52, .74]), 0, 1)
    ao = np.clip(1 + (h - blur(h[..., None], 40)[..., 0]) / 70, .45, 1.2)
    s = (d * .86 + .24) * ao + R * .56
    return shade(s * .93, .80, 1.05)


# ───────── きらめきラメ ─────────
def bg_glitter(phase, W=900, H=1600):
    r = np.random.default_rng(83)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    # ゆるく波うつ布に、六角のラメを敷きつめる。下ほど粒が大きい（手前）
    a0, a1 = noise2(W, H, 900, 84, 1) - .5, noise2(W, H, 420, 85, 2) - .5
    p = (x / W * .80 + y / W * .55) * 1.0 + a0 * 1.8
    h = (.5 + .5 * np.cos(TAU * p)) ** 1.4 * 62 + (.5 + .5 * np.cos(TAU * (p * 1.9 + a1))) * 12
    h = blur(h[..., None], 9)[..., 0]
    N = normals(h * .8)
    big = np.clip((y / H - .12) / .88, 0, 1)
    out, bright = np.full((H, W), .52, np.float32), np.zeros((H, W), np.float32)
    # 並びがそろって縞に見えないよう、1層ごとに向きを変え、ゆるくゆがめる
    wx, wy = (noise2(W, H, 120, 88, 3) - .5) * 60, (noise2(W, H, 120, 89, 3) - .5) * 60
    X0, Y0 = x + wx, y + wy
    e = TAU * phase / 3
    L = np.array([-.35 + .20 * math.cos(e), .55 + .15 * math.sin(e), .75])
    L = L / np.linalg.norm(L)
    fine = None
    for lay, (cell, dens) in enumerate(((4.2, 1.0), (7.5, .42), (13, .13))):
        q = math.radians(19 + lay * 23)
        x, y = X0 * math.cos(q) - Y0 * math.sin(q) + 2 * H, X0 * math.sin(q) + Y0 * math.cos(q) + 40
        gx, gy = np.floor(x / cell).astype(int), np.floor(y / cell + (gx_odd := (np.floor(x / cell) % 2) * .5)).astype(int)
        nx, ny = gx.max() + 1, gy.max() + 2
        rx, ry = r.normal(0, .42, (ny, nx)).astype(np.float32), r.normal(0, .42, (ny, nx)).astype(np.float32)
        on = r.random((ny, nx)) < dens
        lum = r.uniform(.6, 1.0, (ny, nx)).astype(np.float32)
        n = np.stack([N[..., 0] + rx[gy, gx], N[..., 1] + ry[gy, gx], N[..., 2]], -1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        cx, cy = (gx + .5) * cell, (gy + .5 - gx_odd) * cell
        dx, dy = np.abs(x - cx), np.abs(y - cy)
        inside = np.clip((cell * .5 - np.maximum(dx * .866 + dy * .5, dy)) / .9, 0, 1)
        c = np.clip(n @ L, 0, 1)
        s = lum[gy, gx] * (.30 + .75 * c ** 3) + c ** 60 * 3.0 + c ** 420 * 16
        m = inside * on[gy, gx] * (np.clip(big * 2.4 - lay * .55, 0, 1) if lay else 1)
        out = out * (1 - m) + m * s
        bright = bright * (1 - m) + m * np.maximum(s - 2.6, 0)
    base = np.clip(N @ L, 0, 1)
    out = out * (.62 + .72 * base ** 2)
    b = bright[..., None]
    out = out + (blur(b, 1.2) * .8 + blur(b, 4) * 1.2 + blur(b, 16) * 1.2)[..., 0]
    # 強く光る粒の十字
    v, u = np.where(bright > 5.5)
    if len(u):
        for i in r.permutation(len(u))[:34]:
            l = int(r.uniform(16, 44))
            for ax in (0, 1):
                t = np.arange(-l, l + 1)
                a, c = (v[i] + (t if ax else 0), u[i] + (0 if ax else t))
                a, c = np.broadcast_arrays(a, c)
                k = (a >= 0) & (a < H) & (c >= 0) & (c < W)
                out[a[k], c[k]] += ((1 - np.abs(t) / l) ** 2 * 1.8)[k]
    return shade(out * 1.62, .62, .62)


# ───────── オーロラの湖 ─────────
def _pine(cv, x, y, h, col, r):
    from PIL import ImageDraw
    d = ImageDraw.Draw(cv)
    n = 13
    d.rectangle([x - h * .012, y - h * .1, x + h * .012, y], fill=col)
    for i in range(n):
        t = i / n
        w = h * .19 * (1 - t) ** .85 * r.uniform(.85, 1.12) + 1
        yy = y - h * (.06 + .90 * t)
        d.polygon([(x - w, yy + h * .035), (x - w * .45, yy), (x, yy - h * .125), (x + w * .5, yy - h * .01), (x + w * r.uniform(.9, 1.1), yy + h * .035), (x + w * .3, yy + h * .012), (x, yy + h * .03), (x - w * .35, yy + h * .012)], fill=col)


@once
def _aurora_land(W, H, hz):
    """山と森（形と、光の当たりぐあい）"""
    r = np.random.default_rng(101)
    lay = []
    x = np.arange(W) / W
    for k, (base, amp, cell, seed) in enumerate(((.150, .135, 300, 7), (.085, .120, 210, 9))):
        pr = noise2(W, 8, cell, seed + 1, 7)[3]
        pr = np.abs(pr - .5) * -2 + 1  # とがった峰
        top = hz - (base * .35 + amp * (pr ** 1.5)) * H * (1.0 if k == 0 else .72)
        y, X = np.mgrid[0:H, 0:W].astype(np.float32)
        m = np.clip(y - top[None] + .5, 0, 1) * (y < hz)
        # 面: 斜面の細かなひだ
        q = noise2(W, H, 120, seed + 11, 7) * 1.0 + np.abs(noise2(W, H, 90, seed + 12, 7) - .5) * -1.6
        n = normals(blur((q * 74)[..., None], .8)[..., 0])
        dep = (y - top[None]) / (hz - top[None]).clip(1)
        snow = smooth01((.62 - dep + (noise2(W, H, 60, seed + 13, 5) - .5) * 1.1) * 3.2)
        lay.append((m, n, snow, dep))
    cv = Image.new('L', (W, H), 0)
    for i in range(150):
        X = r.uniform(-.02, 1.02)
        s = r.uniform(.022, .055) * (.7 + 1.0 * abs(X - .5))
        _pine(cv, X * W, hz + 2, s * H, 255, r)
    near = Image.new('L', (W, H), 0)
    for X, s in [(-.02, .40), (.075, .30), (.15, .205), (.215, .13), (1.02, .43), (.93, .27), (.845, .175), (.78, .11), (.02, .22), (.985, .20)]:
        _pine(near, X * W, H * (.93 + .06 * r.random()), s * H * 1.0, 255, r)
    return lay, np.asarray(cv).astype(np.float32) / 255, np.asarray(near).astype(np.float32) / 255


def bg_aurora(phase, W=W0, H=H0):
    e = TAU * phase / 3
    r = np.random.default_rng(100)
    hz = int(H * .655)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    v = y / hz
    st = [(0, '#030616'), (.45, '#071335'), (.85, '#12305E'), (1, '#1F4F78')]
    C = np.stack([np.interp(v, [s[0] for s in st], [lin(s[1])[i] for s in st]) for i in range(3)], -1)
    S = np.zeros((H, W, 3), np.float32)
    for _ in range(1100):
        S[int(r.random() * hz), r.integers(0, W)] += np.asarray(lin(r.choice(['#FFFFFF', '#CFDCFF', '#FFE9D6']))) * (r.random() ** 8 * 8 + .06)
    C += blur(S, .8) * 2.4 + blur(S, 2.6) * 1.4
    # オーロラ: 空に立つ光のカーテン。上から見た曲線を細かくたどり、遠近をつけて縦の光を積む
    A = np.zeros((hz, W, 3), np.float32)
    yy = np.arange(hz, dtype=np.float32)
    foc = 1.05
    for c, (z0, amp, hb, ht, k, ph, col) in enumerate(((2.6, .95, .50, 1.75, 1.0, .0, 0), (3.9, 1.3, .62, 2.3, .75, 2.1, 1), (6.0, 1.6, .72, 2.9, .50, 4.0, 2))):
        n = 9000
        s = np.linspace(-1, 1, n)
        X = s * z0 * .85
        wob = lambda a, b, f, q: np.sin(s * f + q) * math.cos(e) * a + np.cos(s * f * 1.13 + q * 2) * math.sin(e) * b
        Z = z0 + amp * (.55 * np.sin(s * 5.2 + ph) + .30 * np.sin(s * 11.5 + ph * 2)) + wob(.16, .16, 7, ph)
        X = X + .16 * np.sin(s * 8.3 + ph * 1.4) + wob(.07, .07, 9, ph + 1)
        ray = np.interp(s * 1000 + 1000, np.arange(2001), noise2(2001, 8, 16, 140 + c * 3, 3)[3]) * (.62 + .38 * np.sin(s * 31 + e + ph)) + .30
        ray = ray * (.55 + .45 * np.sin(s * 3.1 + ph + .5 * math.sin(e)))
        sx = (X / Z * foc + .5) * W
        y0 = hz * (1.0 - hb / Z * 1.62)
        y1 = hz * (1.0 - ht / Z * 1.62)
        wgt = k * 210 / n * W / 864 * np.clip(ray, 0, 2)
        ok = (sx >= 0) & (sx < W - 1)
        # 折り重なる所だけが光りすぎないように、濃さをならす
        D = _blur(np.bincount(sx[ok].astype(int), wgt[ok], W)[None, :, None] * np.ones((3, 1, 1)), 3)[1, :, 0]
        D = D / max(D.mean(), 1e-6) + .15
        wgt = np.where(ok, wgt * np.interp(sx, np.arange(W), D) ** -.62, 0)
        for i in np.where(ok)[0]:
            j = int(sx[i])
            u = (y0[i] - yy) / (y0[i] - y1[i])  # 0 下のふち → 1 上
            g = np.where(u > 0, np.exp(-u * 3.0) * (1 - np.exp(-u * 46)), np.exp(u * 60) * .0)
            q = np.clip(u, 0, 1)
            base = (lin('#3DFFB0'), lin('#38F0E0'), lin('#5AFFA0'))[col]
            hi = (lin('#B060FF'), lin('#FF6AD0'), lin('#7A7BFF'))[col]
            cc = base * (1 - q[:, None]) ** 1.4 + hi * (q[:, None] ** .7) * 1.0 + np.exp(-((u - .03) / .03) ** 2)[:, None] * lin('#E8FFF0') * .9
            f = sx[i] - j
            A[:, j] += (g * wgt[i] * (1 - f))[:, None] * cc
            A[:, j + 1] += (g * wgt[i] * f)[:, None] * cc
    A = blur(A, 2.2) * .85 + blur(A, 10) * .40 + blur(A, 46) * .40
    C[:hz] += A * 3.1
    low = blur(A, 60)[-1:, :].mean((0, 1)) * 0 + A.mean((0, 1))
    glow = low / max(low.max(), 1e-6)
    lay, forest, near = _aurora_land(W, H, hz)
    for k, (m, n, snow, dep) in enumerate(lay):
        up = np.clip(n[..., 1] * .75 + n[..., 2] * .55, 0, 1)[..., None]
        moon = np.clip(n @ np.array([.62, .42, .66]), 0, 1)[..., None] ** 1.5
        a = snow[..., None] * .80 + (1 - snow[..., None]) * .055
        c = a * (up * glow * (.32 if k else .24) + moon * lin("#BFD6FF") * (.38 if k else .24) + lin('#24407A') * .35)
        c = c + (1 - k) * lin('#1B4468') * .42 + np.clip(dep, 0, 1)[..., None] ** 2 * lin('#2A6E8C') * .30
        C = C * (1 - m[..., None]) + c * m[..., None]
    f = forest[..., None]
    C = C * (1 - f) + f * (lin('#04101E') + np.clip((hz - y) / (H * .05), 0, 1)[..., None] * glow * .035)
    # 湖: さざ波でゆれる映り込み
    dy = np.arange(H - hz)
    t = dy / (H - hz)
    rip = noise2(W, H, 90, 160, 5)[: H - hz] - .5
    ripx = noise2(W, (H - hz), 40, 161, 4) - .5
    ys = hz - 1 - dy[:, None] * (.92 + .10 * t[:, None]) + (rip * 24 * t[:, None] + ripx * 20 * (.15 + t[:, None]) + 3 * np.sin(dy[:, None] * (1.4 - t[:, None]) + rip * 20) * t[:, None])
    xs = x[: H - hz] + ripx * 20 * t[:, None]
    yi, xi = np.clip(ys, 0, hz - 1).astype(int), np.clip(xs, 0, W - 1).astype(int)
    R = C[yi, xi]
    R = R * .55 + .45 * blur(R, 3)
    q = (.88 - .42 * t)[:, None, None]
    C[hz:] = R * q * lin('#D8F0FF') + lin('#041226') * (1 - q)
    # 月明かりと光のきらめき
    g = np.clip((ripx - .10) * 6, 0, 1) ** 3 * np.exp(-((x[: H - hz] / W - .5) / .30) ** 2)
    C[hz:] += (g * (.10 + .12 * t[:, None]))[..., None] * glow * .55
    C[hz:hz + 3] += lin('#8FE8FF') * .10
    # 手前の雪をかぶった木
    nr = near[..., None]
    sn = np.clip(near - np.roll(near, (5, 2), (0, 1)), 0, 1)[..., None] * .55
    C = C * (1 - nr) + nr * (lin('#020912') + sn * glow * .55 + sn * lin('#CFE4FF') * .10)
    # もや
    fog = np.exp(-((y - hz) / (H * .022)) ** 2)[..., None] * (.35 + .65 * noise2(W, H, 300, 170, 4))[..., None]
    C = C + fog * (glow * .085 + lin('#5FA8D0') * .05)
    return film(C * 1.12, 1.12)


# ───────── ステンドグラス ─────────
@once
def _glass_maps(W=W0, H=H0):
    """ガラスの区切り（番号）・色・鉛の線からの距離"""
    r = np.random.default_rng(121)
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    cx, cy, U = W * .5, H * .36, W
    dx, dy = (x - cx) / U, (y - cy) / U
    R, A = np.hypot(dx, dy), np.arctan2(dx, -dy) % TAU
    idm = np.zeros((H, W), np.int32)
    pal = {}
    nid = [1]
    def put(mask, col):
        idm[mask] = nid[0]
        pal[nid[0]] = lin(col) * r.uniform(.82, 1.18)
        nid[0] += 1
    # 地: 下から立ちのぼる、ばらのつると菱の格子
    g = .118
    a, b = np.floor((x / U + (y / U) * .62) / g).astype(int), np.floor((x / U - (y / U) * .62) / g + 40).astype(int)
    cols = ['#2438C8', '#1B62D8', '#3A2BC0', '#1E8FD8', '#5A2FD0', '#2FA8D8']
    for i in np.unique(a):
        for j in np.unique(b):
            m = (a == i) & (b == j)
            if m.any():
                put(m, cols[int(r.integers(0, 6))])
    # 大きな丸窓
    for r0, r1, n, off, cs in ((.0, .445, 1, 0, ['#FFE27A']), (.335, .445, 24, 0, ['#7A2FD8', '#C02FA8', '#2F56E0']), (.0, .335, 1, 0, ['#FFD45A'])):
        k = np.floor((A / TAU * n + off) % n).astype(int)
        for i in range(n):
            put((R >= r0) & (R < r1) & (k == i), cs[i % len(cs)])
    for i in range(24):  # 外の輪の玉
        q = TAU * (i + .5) / 24
        put(np.hypot(dx - math.sin(q) * .390, dy + math.cos(q) * .390) < .033, ['#FFD45A', '#FF6A9A', '#6AF0D8'][i % 3])
    for i in range(12):  # 花びら（外）
        q = TAU * i / 12
        u, v = dx * math.sin(q) - dy * math.cos(q), dx * math.cos(q) + dy * math.sin(q)
        put((np.abs(v) < .083 * np.sin(np.pi * np.clip((u - .10) / .235, 0, 1)).clip(0) ** .62) & (u > .10) & (u < .335), ['#FF4F8A', '#FF8AB8'][i % 2])
    for i in range(12):
        q = TAU * (i + .5) / 12
        u, v = dx * math.sin(q) - dy * math.cos(q), dx * math.cos(q) + dy * math.sin(q)
        put((np.abs(v) < .046 * np.sin(np.pi * np.clip((u - .055) / .145, 0, 1)).clip(0) ** .7) & (u > .055) & (u < .20), ['#FFB02E', '#FFD96A'][i % 2])
    put(R < .072, '#FFF3C0')
    # 下: 3本のばら
    def rose(px, py, z, c):
        X, Y = (x / U - px) / z, (y / U - py) / z
        for (ex, ey, ang) in ((-1.0, .55, -.5), (1.0, .55, .5)):  # 葉
            X1, Y1 = X - ex * .95, Y - ey - .45
            u, v = X1 * math.cos(ang) + Y1 * math.sin(ang), -X1 * math.sin(ang) + Y1 * math.cos(ang)
            put((np.abs(v) < .34 * np.cos(np.clip(u / .85, -1, 1) * np.pi / 2)) & (np.abs(u) < .85), '#25B86A' if ex < 0 else '#1C9A70')
        rr, aa = np.hypot(X, Y), np.arctan2(X, -Y) % TAU
        for r1, n, off, br in ((1.0, 5, 0, .80), (.70, 5, .5, 1.0), (.42, 3, .2, 1.25)):
            k = np.floor((aa / TAU * n + off + rr * .35) % n).astype(int)
            lim = r1 * (1 - .09 * np.cos((aa / TAU * n + off) % 1 * TAU))
            for i in range(n):
                put((rr < lim) & (k == i), c)
                pal[nid[0] - 1] = lin(c) * br * r.uniform(.85, 1.2)
        put(rr < .17, '#FFE27A')
    H_ = H / U
    stem = lambda x0, x1, y0, y1: put(np.abs(x / U - (x0 + (x1 - x0) * np.clip((y / U - y0) / (y1 - y0), 0, 1) + .02 * np.sin((y / U) * 14))) + ((y / U < y0) | (y / U > y1)) * 9 < .012, '#1C9A60')
    stem(.50, .50, 1.22, H_ + .1), stem(.20, .30, 1.40, H_ + .1), stem(.80, .70, 1.40, H_ + .1)
    rose(.20, 1.34, .125, '#FF5C9E'), rose(.80, 1.34, .125, '#B35CFF'), rose(.50, 1.16, .155, '#F02A5C')
    # 四すみの星
    for px, py, s in ((.09, .075, .052), (.91, .075, .052)):
        put(poly_sdf(star_poly(5, s, .5))(np.c_[(x / U - px).ravel(), (py - y / U).ravel()]).reshape(H, W) < 0, '#FFE27A')
    e = np.zeros((H, W), bool)
    e[:, 1:] |= idm[:, 1:] != idm[:, :-1]
    e[1:] |= idm[1:] != idm[:-1]
    d = blur(chamfer(e, 34)[..., None], .7)[..., 0]
    P = np.zeros((nid[0], 3), np.float32)
    for k, c in pal.items():
        P[k] = c
    tilt = r.normal(0, .05, (nid[0], 2)).astype(np.float32)
    return idm, P[idm], d, tilt[idm]


def bg_stained(phase, W=W0, H=H0):
    idm, col, d, tilt = _glass_maps()
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    e = TAU * phase / 3
    lw = 4.6
    lead = smooth01((lw - d) / 1.6)
    # ガラス: 手吹きのゆがみと、ふちの厚み
    bump = (noise2(W, H, 34, 131, 4) - .5) * 9 + (noise2(W, H, 110, 132, 3) - .5) * 16
    h = bump + np.sqrt(np.clip(d / 17, 0, 1)) * 9
    n = normals(blur(h[..., None], .9)[..., 0])
    n = n + np.concatenate([tilt, 0 * tilt[..., :1]], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    # うしろの日ざし（ゆっくり動く）
    sx, sy = W * (.5 + .17 * math.cos(e)), H * (.33 + .075 * math.sin(e))
    q = np.hypot((x - sx), (y - sy) * .82) / W
    sun = .34 + 1.0 * np.exp(-(q / .36) ** 2) + .80 * np.exp(-(q / .85) ** 2)
    bend = np.clip(1 + (n[..., 0] * (sx - x) + -n[..., 1] * (sy - y) * -1) / W * 3.4, .25, 2.6)
    cloud = .80 + .5 * (noise2(W, H, 420, 133 + phase, 3) - .3)
    T = (sun * bend * cloud)[..., None]
    c = col ** 1.25 * T * 1.55 + col * T * .10
    c *= (.50 + .50 * smooth01(d / 22))[..., None]
    E = studio([(-40 + 24 * math.cos(e), 36, 30, 30, '#FFFFFF', 5, 5), (55, 5 + 14 * math.sin(e), 12, 80, '#DCE8FF', 3, 4)], top=(.35, .36, .45), mid=(.12, .12, .18), low=(.05, .04, .08))
    R = reflect(n, E)
    c = c + R * (.045 + .40 * (1 - n[..., 2:].clip(0, 1)) ** 2) * 1.2
    # 鉛の線: 丸みのある、にぶい金
    z = np.sqrt(np.clip(1 - (d / lw) ** 2, 0, 1)) * lw
    ln = normals(blur(z[..., None], .8)[..., 0] * 1.3)
    Lc = np.array([1, .74, .42]) * reflect(ln, E) * .85 + np.array([.030, .022, .020])
    c = c * (1 - lead[..., None]) + Lc * lead[..., None]
    # あふれる光と、手前へのびる光の筋
    g = np.maximum(c - .9, 0) * (1 - lead[..., None])
    c = c + blur(g, 7) * .25 + blur(g, 26) * .35
    s = down2(down2(g))
    ray = np.zeros_like(s)
    hh, ww = s.shape[:2]
    yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
    ox, oy = sx / 4, sy / 4 - hh * .10
    N_ = 48
    for i in range(N_):
        k = 1 - .62 * i / N_
        a, b = np.clip(oy + (yy - oy) * k, 0, hh - 1).astype(int), np.clip(ox + (xx - ox) * k, 0, ww - 1).astype(int)
        ray += s[a, b] * (1 - i / N_) / N_
    ray = np.stack([np.asarray(Image.fromarray(blur(ray, 1.5)[..., i]).resize((W, H), Image.BICUBIC)) for i in range(3)], -1)
    return film((c + np.maximum(ray, 0) * 1.7) * .92, 1.12)


for _i in range(3):
    STILLS[f'bg-gold-{_i}'] = (functools.partial(bg_gold, _i), dict(quality=78))
    STILLS[f'bg-satin-{_i}'] = (functools.partial(bg_satin, _i), dict(quality=74))
    STILLS[f'bg-glitter-{_i}'] = (functools.partial(bg_glitter, _i), dict(quality=50, alpha_quality=40))
    STILLS[f'bg-aurora-{_i}'] = (functools.partial(bg_aurora, _i), dict(quality=78))
    STILLS[f'bg-stained-{_i}'] = (functools.partial(bg_stained, _i), dict(quality=74))
