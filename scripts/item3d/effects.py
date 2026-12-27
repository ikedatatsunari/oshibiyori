"""エフェクトの立体（SSR・UR）。小さな立体を1つずつ描き、アプリで奥行きをつけて並べる"""
from scenes import *
from objects import soft_env

# ───────── 紙吹雪: 箔の紙が、ひらひら裏返りながら落ちる ─────────
def _foil(kind):
    n = 22
    u, v = np.meshgrid(np.linspace(-1, 1, n), np.linspace(-1, 1, 14), indexing='ij')
    if kind == 'strip':  # くるくる巻いたテープ
        a = np.linspace(0, TAU * 2.1, 90)
        c = np.stack([np.cos(a) * .34, (a / a[-1] - .5) * 1.7, np.sin(a) * .34], 1)
        w = np.linspace(-1, 1, 6)
        return gridmesh(c[:, None] + np.stack([0 * w, w * .13, 0 * w], 1)[None], 0, crease=180)
    if kind == 'star':
        return extrude(star_poly(5, .80, .5), .05, .02, 0, 60)
    x, y = u * .78, v * .50
    z = .16 * np.sin(u * 2.2 + .5) + .05 * v ** 2
    return gridmesh(np.stack([x, y, z], -1), 0, crease=180)


CONF = dict(gold=((1, .70, .27), '#FFF4DC'), pink=((1, .30, .56), '#FFD0E4'), blue=((.28, .66, 1), '#D0E8FF'), mint=((.30, .92, .70), '#D8FFF0'))


def confetti(t, col, kind, **k):
    c, li = CONF[col]
    g = _foil(kind)
    g = g.rot('x', 360 * t).rot('y', 25).rot('z', 24 * math.sin(TAU * t)) if kind != 'strip' else g.rot('y', 360 * t).rot('z', 26 + 8 * math.sin(TAU * t))
    E = studio([(-40, 40, 40, 34, '#FFFFFF', 13, 2), (140, 30, 40, 40, '#FFFFFF', 8, 3), (60, -10, 14, 80, li, 8, 2), (-120, -20, 40, 50, li, 5, 4)], top=(.8, .75, .8), mid=(.35, .30, .35), low=(.25, .18, .22))
    return finish(render(g, [Mat('metal', c, rough=.16)], E, cam=(0, 0, 6), fov=20, depth=5, den=(2, 130, 12), **k), 1.0, 1.1, (.25, 2.2, .4))


for _c, _k in (('gold', 'sheet'), ('pink', 'sheet'), ('blue', 'sheet'), ('mint', 'star'), ('gold', 'strip'), ('pink', 'strip')):
    SCENES[f'fx-confetti-{_c}-{_k}'] = dict(f=functools.partial(confetti, col=_c, kind=_k), frames=24, size=112, spp=81, still=224, cols=6, q=82)


# ───────── 雪: 氷の結晶 ─────────
@functools.lru_cache(None)
def _flake(kind):
    r = np.random.default_rng(30 + kind)
    seg = []
    B = [[(.34, .26), (.56, .34), (.78, .20)], [(.28, .16), (.46, .30), (.64, .24), (.82, .13)]][kind]
    seg.append(((0, .10), (0, .97), .050))
    for y, l in B:
        for s in (-1, 1):
            seg.append(((0, y), (s * l * .82, y + l * .58), .036))
    W = .30 if kind else .24

    def f(p):
        a = np.arctan2(p[:, 0], p[:, 1])
        rad = np.hypot(p[:, 0], p[:, 1])
        q = (a + np.pi / 6) % (np.pi / 3) - np.pi / 6
        x, y = rad * np.sin(q), rad * np.cos(q)
        d = np.full(len(p), 9.)
        P = np.stack([x, y], 1)
        for A, C, w in seg:
            A, C = np.array(A), np.array(C)
            e = C - A
            t = np.clip(((P - A) @ e) / (e @ e), 0, 1)
            dd = np.linalg.norm(P - A - t[:, None] * e, axis=1)
            d = np.minimum(d, np.maximum(dd * .9 + np.abs(p[:, 2]) * .75, 0) - w * 1.35)
        hexa = np.maximum(y - W, 0) * 1 + (y - W < 0) * (y - W)
        d = np.minimum(d, hexa * .8 + np.abs(p[:, 2]) * .9 - .03)
        return d
    return sdf(f, (-1.02, -1.02, -.10), (1.02, 1.02, .10), 220, 0)


def snow(t, kind, **k):
    r = np.random.default_rng(3)
    dots = [(r.uniform(-180, 180), r.uniform(-60, 85), r.uniform(12, 26), r.uniform(12, 26), r.choice(['#FFFFFF', '#DCEBFF', '#E8DCFF']), r.uniform(4, 11), .8) for _ in range(26)]
    E = studio([(-40, 45, 40, 34, '#FFFFFF', 12, 2)] + dots, top=(1.1, 1.25, 1.5), mid=(.55, .72, 1.1), low=(.35, .48, .95))
    # 六角形なので、60度まわると元の形に重なる
    g = _flake(kind).rot('z', 60 * t).rot('y', 34 * math.sin(TAU * t)).rot('x', 20 * math.cos(TAU * t))
    a = render(g, [Mat('glass', rough=0, ior=1.45, disp=.04, absorb=(.9, .22, 0))], E, cam=(0, 0, 6), fov=20.5, depth=10, den=(2, 170, 10), **k)
    return finish(a, 1.0, 1.1, (.3, 2.2, .5), [(.42, .36, .16, pulse(t, 0, .25))])


for _i in (0, 1):
    SCENES[f'fx-snow-{_i}'] = dict(f=functools.partial(snow, kind=_i), frames=24, size=200, spp=81, still=360, cols=6, q=80)


# ───────── 黄金の蝶 ─────────
def _wing(upper, n=80):
    """羽のふちの線（右の羽。根もとが原点）"""
    if upper:
        q = [(0, .02, 0), (.10, .34, 0), (.34, .74, 0), (.66, .97, 0), (.93, .98, 0), (1.0, .80, 0), (.93, .52, 0), (.80, .26, 0), (.52, .06, 0), (.22, -.03, 0)]
    else:
        q = [(0, .0, 0), (.26, -.02, 0), (.58, -.04, 0), (.76, -.20, 0), (.76, -.42, 0), (.62, -.60, 0), (.52, -.80, 0), (.44, -.95, 0), (.38, -.76, 0), (.30, -.60, 0), (.14, -.40, 0), (.03, -.16, 0)]
    return curve(q, n, loop=True)[:, :2]


@once
def _butterfly_wing():
    ms = []
    for up in (True, False):
        o = _wing(up)
        z = lambda p: .10 * np.sin(np.clip(np.hypot(p[:, 0], p[:, 1]), 0, 1.3) * 2.2) * (1 if up else .6) - (0 if up else .02)
        L = lambda p: np.c_[p, z(p)]
        ms.append(tube(L(o), .017, 1, 8, loop=True))
        # 羽の面: ふちの線を、根もとへ縮めた網
        c = np.array([.36, .44]) if up else np.array([.38, -.30])
        k = np.linspace(1, .0, 14)[:, None, None]
        P = c + (o[None] - c) * k
        Z = z(P.reshape(-1, 2)).reshape(P.shape[:2])
        g = gridmesh(np.concatenate([P, Z[..., None]], -1), 0, loop_v=True, crease=180)
        g = g.paint(lambda p: lin('#E8590C') + (lin('#FFE3A0') - lin('#E8590C')) * np.clip(np.hypot(p[:, 0], p[:, 1])[:, None] * 1.15 - .25, 0, 1))
        ms.append(g)
        idx = [8, 14, 20, 27, 34, 41, 49, 57, 65] if up else [10, 17, 24, 31, 38, 45, 52, 60]
        for i in idx:  # すじ
            a, b = np.array([.05, .06 if up else -.06]), o[i % len(o)]
            m = (a + b) / 2 + np.array([-(b - a)[1], (b - a)[0]]) * .08
            s = curve([(*a, 0), (*m, 0), (*b, 0)], 16)[:, :2]
            ms.append(tube(L(s), np.linspace(.020, .010, 16), 1, 6))
        ms += [sphere(.020, 2, 12).move(*L(o[i:i + 1] * .93 + c * .07)[0]) for i in range(4, 76, 6)]
    return join(ms)


@once
def _butterfly_body():
    ms = [lathe([(0, -.52), (.022, -.48), (.042, -.30), (.048, -.10), (.040, .0), (.060, .10), (.060, .20), (.036, .27), (.052, .33), (.044, .40), (0, .43)][::1], 1, 28, 180)]
    for s in (-1, 1):
        p = curve([(.02 * s, .40, .02), (.08 * s, .56, .06), (.20 * s, .74, .06), (.27 * s, .76, .04)], 20)
        ms += [tube(p, np.linspace(.010, .006, 20), 1, 6), sphere(.022, 1, 12).move(*p[-1])]
    return join(ms)


@scene(frames=24, size=240, spp=81, still=480, q=82)
def fx_butterfly(t, **k):
    # 羽ばたき: 開いた形（いちばんきれいな瞬間）から始める
    q = 34 + 36 * math.cos(TAU * t) * -1 + 0
    up = 4 + 62 * (.5 - .5 * math.cos(TAU * t)) ** .9
    w = _butterfly_wing()
    m = join([w.rot('y', -up), w.scale(-1, 1, 1).rot('y', up), _butterfly_body()])
    m = m.rot('x', -34).rot('z', 14).move(0, .05 * math.cos(TAU * t) - .02, 0)
    E = studio([(-42, 45, 40, 32, '#FFFFFF', 12, 2), (54, 10, 12, 84, '#FFF4DC', 9, 1.5), (-140, 0, 50, 60, '#FFB45A', 4, 6), (130, 5, 50, 70, '#FF9A5A', 4, 6)], top=(.9, .8, .6), mid=(.4, .28, .18), low=(.3, .16, .06))
    M = [Mat('petal', '#FFFFFF', thru=.45, emit=(.14, .07, .01)), GOLD(.13), Mat('paint', '#FFF6E0', coat=1, coat_rough=.02)]
    a = render(m.scale(.96), M, E, cam=(0, 0, 7), fov=18.0, depth=6, den=(3, 140, 12), **k)
    return finish(a, 1.05, 1.12, (.35, 1.5, .6), [(.24, .24, .14, pulse(t, 0, .25)), (.74, .70, .09, pulse(t, .5, .2))])


# ───────── 花火: 奥行きのある光の玉が開いて、しだれて消える ─────────
def _dir(n, seed):
    i = np.arange(n) + .5
    y = 1 - 2 * i / n
    a = np.pi * (1 + 5 ** .5) * i + seed
    s = np.sqrt(1 - y * y)
    return np.stack([np.cos(a) * s, y, np.sin(a) * s], 1)


FIREWORK = {
    0: dict(n=150, cols=['#FFC24A', '#FFE9B0'], core='#FFFFFF', droop=.52, inner=None),
    1: dict(n=170, cols=['#FF4FA0', '#FF9AD8'], core='#FFF0FA', droop=.30, inner=(60, '#5FD8FF')),
    2: dict(n=170, cols=['#5C8CFF', '#A98CFF'], core='#F0F4FF', droop=.30, inner=(60, '#FFD36B')),
}


def firework(t, kind, size=280, spp=0, seed=1):
    F = FIREWORK[kind]
    S = size * 2
    img_ = np.zeros((S, S, 3), np.float32)
    t = max(t, .012)

    def burst(n, cols, R0, sd, w):
        d = _dir(n, sd)
        r = np.random.default_rng(sd)
        v = r.uniform(.93, 1.05, n)
        # ひとつずつ、通ったあとが尾になる
        T = np.linspace(max(0, t - .20 - .16 * t), t, 46)
        for j, tt in enumerate(T):
            e = 1 - np.exp(-tt * 5.4)
            p = d * (R0 * e * v)[:, None]
            y = p[:, 1] - F['droop'] * tt ** 2 * R0 * 1.25
            zz = 1 + p[:, 2] * .28  # 手前ほど大きく明るい
            x, y = p[:, 0] * zz, y * zz
            q = j / 45
            head = q ** 2.2
            life = np.clip((1 - tt) / .42, 0, 1) ** 1.4
            fl = 1 if t < .55 else .45 + .55 * (np.sin(tt * 90 + np.arange(n) * 2.4) > 0)
            b = head * life * fl * zz ** 2 * w
            px, py = (x * .5 + .5) * S, (.5 - y * .5 - .03) * S
            c = lin(cols[0]) * (1 - q ** 3) + lin(cols[1]) * q ** 3 * 1.6
            if j == 45:
                c = c + lin(F['core']) * 3.2
            i0, j0 = np.floor(py - .5).astype(int), np.floor(px - .5).astype(int)
            fy, fx = py - .5 - i0, px - .5 - j0
            for a, wy in ((0, 1 - fy), (1, fy)):
                for g, wx in ((0, 1 - fx), (1, fx)):
                    k = (i0 + a >= 0) & (i0 + a < S) & (j0 + g >= 0) & (j0 + g < S)
                    np.add.at(img_, (i0[k] + a, j0[k] + g), (b * wy * wx)[k, None] * c)
    burst(F['n'], F['cols'], .86, seed + kind * 7, 1.0)
    if F['inner']:
        burst(F['inner'][0], [F['inner'][1], '#FFFFFF'], .46, seed + 3, 1.1)
    L = blur(img_, .9 * S / 560) * 2.6 + blur(img_, 2.6 * S / 560) * 2.2 + blur(img_, 9 * S / 560) * 2.4
    fl = math.exp(-t * 16)
    y, x = np.mgrid[0:S, 0:S] / S * 2 - 1
    L += (np.exp(-(x * x + (y + .06) ** 2) / (.03 + t * .5)) * fl * 2.6)[..., None] * lin(F['cols'][1])
    L += (np.exp(-(x * x + (y + .06) ** 2) / .30) * math.exp(-t * 3.2) * .10)[..., None] * lin(F['cols'][0])
    L = L[::2, ::2] * .25 + L[1::2, ::2] * .25 + L[::2, 1::2] * .25 + L[1::2, 1::2] * .25
    return light_rgba(L * 1.6)


def light_rgba(L, k=1.0):
    """光だけの絵 → 透明な所のある絵（明るいほど濃い）"""
    L = np.maximum(L, 0) * k
    m = L.max(-1, keepdims=True)
    al = 1 - np.exp(-m * 1.5)
    n = al.shape[0], al.shape[1]
    e = [np.clip((1 - np.abs((np.arange(q) + .5) / q * 2 - 1)) / .08, 0, 1) for q in n]
    al = al * np.minimum(e[0][:, None], e[1][None])[..., None]
    c = L / m.clip(1e-5)
    c = c + (1 - c) * np.clip((m - 1.1) / 3.5, 0, .92)
    return np.concatenate([srgb(c), al], -1)


for _i in FIREWORK:
    # 0コマ目がいちばん開いた形になるよう、時刻をずらして並べる
    SCENES[f'fx-firework-{_i}'] = dict(f=functools.partial(lambda t, kind, **k: firework((t + .34) % 1, kind, **k), kind=_i), frames=30, size=240, spp=1, still=480, cols=6, q=78)


# ───────── 星くずのリング ─────────
@scene(frames=24, size=112, spp=81, still=224, q=82)
def fx_stardust(t, **k):
    E = studio([(-40, 40, 40, 34, '#FFFFFF', 13, 2), (140, 40, 40, 34, '#FFFFFF', 13, 2), (60, -5, 14, 80, '#FFE0A8', 8, 2), (-120, -5, 14, 80, '#FFE0A8', 8, 2)], top=(.9, .8, .7), mid=(.4, .3, .25), low=(.3, .2, .12))
    from scenes import _star3
    a = render(_star3().rot('y', 180 * t * 2).rot('z', 12), [GOLD(.09)], E, cam=(0, 0, 6), fov=22, depth=6, den=(2, 140, 12), **k)
    return finish(a, 1.05, 1.08, (.4, 1.6, .7), [(.36, .32, .22, pulse(t, 0, .3))])


def swirl(part, phase, S=900):
    """写真を囲む、3本の星くずの流れ。part は奥か手前の半分。phase（0〜2）は粒の位置ちがい（重ねてまたたかせる）"""
    r = np.random.default_rng(5)
    H = S * 2
    L = np.zeros((H, H, 3), np.float32)

    def splat(x, y, b, c):
        px, py = (x * .5 + .5) * H, (.5 - y * .5) * H
        i0, j0 = np.floor(py - .5).astype(int), np.floor(px - .5).astype(int)
        fy, fx = py - .5 - i0, px - .5 - j0
        for a, wy in ((0, 1 - fy), (1, fy)):
            for g, wx in ((0, 1 - fx), (1, fx)):
                k = (i0 + a >= 0) & (i0 + a < H) & (j0 + g >= 0) & (j0 + g < H)
                np.add.at(L, (i0[k] + a, j0[k] + g), (b * wy * wx)[k, None] * c[k])
    cols = [lin('#FFD27A'), lin('#FFB0D8'), lin('#BFD0FF')]
    for w, (R0, tl, sq, wid) in enumerate(((.86, 14, .30, .030), (.80, -11, .24, .022), (.92, 3, .20, .016))):
        n = 26000
        q = np.random.default_rng(50 + w * 10 + (phase if phase else 0))
        a = q.uniform(0, TAU, n)
        g = q.normal(0, 1, n)
        den = .25 + .75 * np.exp(-((((a - 1.2 * w) / TAU) % 1)) * 1.6)  # 彗星のように濃さが流れる
        keep = q.random(n) < den
        a, g = a[keep], g[keep]
        rad = R0 + g * wid * (1 + .8 * np.sin(a * 3 + w))
        x, z = rad * np.cos(a), rad * np.sin(a)
        y = z * sq * -1 + g * wid * .5
        c_, s_ = math.cos(math.radians(tl)), math.sin(math.radians(tl))
        X, Y = x * c_ - y * s_, x * s_ + y * c_
        sel = (z > 0) if part == 'front' else (z <= 0)
        fade = np.clip(np.abs(z) * 8, 0, 1) * .5 + .5
        big = q.random(len(a)) ** 14
        br = (.05 + big * 5) * (1.25 if part == 'front' else .6) * fade
        c = cols[w][None] * .75 + q.random((len(a), 1)) * .5
        splat(X[sel], Y[sel], br[sel], c[sel])
        # 芯の細い光の線
        aa = np.linspace(0, TAU, 9000)
        rr = R0 + .008 * np.sin(aa * 4 + w)
        x, z = rr * np.cos(aa), rr * np.sin(aa)
        y = -z * sq
        sel = (z > 0) if part == 'front' else (z <= 0)
        dd = np.exp(-((((aa - 1.2 * w) / TAU) % 1)) * 3.0)
        splat((x * c_ - y * s_)[sel], (x * s_ + y * c_)[sel], (dd * (.9 if part == 'front' else .4))[sel], np.broadcast_to(cols[w] * .6 + .4, (len(aa), 3))[sel])
    k = H / 1800
    L = blur(L, .9 * k) * 1.5 + blur(L, 3 * k) * 2.2 + blur(L, 14 * k) * 3.5
    L = (L[::2, ::2] + L[1::2, ::2] + L[::2, 1::2] + L[1::2, 1::2]) / 4
    return img(light_rgba(L * (2.2 if part == 'front' else 1.7)))


for _p in ('back', 'front'):
    for _i in range(2):
        STILLS[f'fx-swirl-{_p}-{_i}'] = (functools.partial(swirl, _p, _i), dict(quality=76))


# ───────── フィルムの光 ─────────
def leak(phase, W=540, H=720):
    """ふちから差す、あたたかい光。phase ごとに光の位置が変わる（重ねて流す）"""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    x, y = x / W, y / H
    r = np.random.default_rng(70)
    n = noise2(W, H, 260, 31, 5) - .5
    L = np.zeros((H, W, 3), np.float32)
    c = [lin('#FF3D1E'), lin('#FF9A2E'), lin('#FFE2A0'), lin('#FF4F9A')]
    e = TAU * phase / 3
    A = [(0, .18, .135, .20), (1, .82, .15, .22), (0, .86, .085, .15), (1, .10, .08, .17)]
    for i, (sx, cy, w, h) in enumerate(A):
        cy = cy + .10 * math.sin(e + i * 1.9)
        k = .72 + .42 * math.sin(e + i * 1.6 + .8)
        d = np.abs(x - sx) + n * .20
        g = np.exp(-((y - cy + n * .16) / h) ** 2)
        for q, col, b in ((1.45, c[0] if i % 2 == 0 else c[3], .9), (.85, c[1], 1.5), (.42, c[2], 2.6)):
            L += (np.exp(-(np.maximum(d, 0) / (w * q)) ** 1.7) * g * b * k)[..., None] * col
    # 横に細くのびる光（レンズのにじみ）
    for i, (cy, b) in enumerate(((.18, .9), (.80, .8))):
        cy = cy + .10 * math.sin(e + (0 if i == 0 else 1) * 1.9)
        d = (x if i == 0 else 1 - x)
        L += (np.exp(-((y - cy) / .006) ** 2) * np.exp(-d * 2.6) * b)[..., None] * c[2] + (np.exp(-((y - cy) / .035) ** 2) * np.exp(-d * 3.2) * b * .5)[..., None] * c[1]
    a = light_rgba(L * .8)
    a[..., 3:] = np.clip((1 - np.exp(-L.max(-1, keepdims=True) * .95)) + (r.random((H, W, 1)) - .5) / 90, 0, 1)
    return img(a)


for _i in range(3):
    STILLS[f'fx-leak-{_i}'] = (functools.partial(leak, _i), dict(quality=74))


@scene(frames=24, size=160, spp=81, still=320, q=80)
def fx_leak_orb(t, **k):
    """ただようレンズの玉（光を集める、うすいガラスの粒）"""
    r = np.random.default_rng(8)
    dots = [(r.uniform(-180, 180), r.uniform(-50, 85), r.uniform(14, 34), r.uniform(14, 34), r.choice(['#FFD9A0', '#FF9A5A', '#FFFFFF', '#FF8AB8']), r.uniform(4, 11), 1.2) for _ in range(20)]
    E = np.roll(studio(dots, top=(1.0, .6, .35), mid=(.5, .22, .14), low=(.35, .10, .10)), int(512 * t), 1)
    a = render(sphere(.86, 0, 96), [Mat('glass', rough=0, ior=1.33, disp=.04, absorb=(0, .25, .6), alpha=.62, film=430)], E, cam=(0, 0, 6), fov=20, depth=10, den=(2, 120, 10), **k)
    return finish(a, 1.05, 1.1, (.4, 1.8, .6), [(.36, .32, .14, pulse(t, 0, .3))])


# ───────── ライブの光: 客席の手とペンライト ─────────
def crowd(row, part, W=1200, H=420):
    """row 0 は奥、1 は手前。part: 影（人の形）・色（推し色で染まる光）・芯（白い光）"""
    S = 2
    w, h = W * S, H * S
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    y = h - y
    r = np.random.default_rng(90 + row)
    n = 13 if row else 22
    k = h / 420 * (1.0 if row else .62)  # 大きさ
    base = h * (.30 if row else .40)
    D = np.full((h, w), 1e6, np.float32)
    N = np.zeros((h, w), np.float32)
    glow, core = np.zeros((h, w), np.float32), np.zeros((h, w), np.float32)

    def cap(ax, ay, bx, by, r0, r1):
        e = np.array([bx - ax, by - ay])
        x0, x1 = int(max(0, min(ax, bx) - 60 * k)), int(min(w, max(ax, bx) + 60 * k))
        if x1 <= x0:
            return
        X, Y = x[:, x0:x1], y[:, x0:x1]
        t = np.clip(((X - ax) * e[0] + (Y - ay) * e[1]) / (e @ e), 0, 1)
        d = np.hypot(X - ax - t * e[0], Y - ay - t * e[1]) - (r0 + (r1 - r0) * t)
        D[:, x0:x1] = np.minimum(D[:, x0:x1], d)
    for i in range(n):
        cx = (i + .5 + r.uniform(-.28, .28)) / n * w
        top = base + r.uniform(-18, 22) * k
        cap(cx, top - 8 * k, cx, top + 8 * k, 30 * k, 27 * k)  # 頭
        cap(cx - 40 * k, top - 72 * k, cx + 40 * k, top - 72 * k, 40 * k, 40 * k)  # 肩
        for s in ((-1, 1) if r.random() < .5 else (r.choice([-1, 1]),)):
            hx, hy = cx + s * r.uniform(40, 62) * k, top + r.uniform(40, 92) * k
            cap(cx + s * 52 * k, top - 62 * k, hx, hy, 15 * k, 11 * k)
            cap(hx, hy, hx + s * 2 * k, hy + 10 * k, 15 * k, 13 * k)
            a = math.radians(r.uniform(-24, 24)) + s * .10
            l = 92 * k
            tx, ty = hx + math.sin(a) * l, hy + 14 * k + math.cos(a) * l
            e = np.array([tx - hx, ty - hy - 14 * k])
            t = np.clip(((x - hx) * e[0] + (y - hy - 14 * k) * e[1]) / (e @ e), 0, 1)
            d = np.hypot(x - hx - t * e[0], y - hy - 14 * k - t * e[1])
            rr = 7.5 * k
            glow += np.exp(-np.maximum(d - rr, 0) / (11 * k)) * .95 + np.exp(-np.maximum(d - rr, 0) / (46 * k)) * .34
            core += np.clip((rr - d) / (2.2 * S / 2) + .5, 0, 1) * (.72 + .28 * np.sqrt(np.clip(1 - (d / rr) ** 2, 0, 1)))
            # にぎり
            cap(hx - math.sin(a) * 4 * k, hy, hx + math.sin(a) * 16 * k, hy + math.cos(a) * 16 * k, 8 * k, 8 * k)
    D = np.minimum(D, y - (base - 80 * k))
    m = np.clip(.5 - D / S, 0, 1)
    down = lambda a: (a[::2, ::2] + a[1::2, ::2] + a[::2, 1::2] + a[1::2, 1::2]) / 4
    if part == 'body':  # ペンライトに照らされた、体のふち
        rim = np.exp(-np.maximum(-D, 0) / (9 * k)) * np.clip(glow, 0, 1.2)
        c = np.stack([(.012 + rim * .16), (.008 + rim * .13), (.024 + rim * .24)], -1) * (1.0 if row else 1.7)
        a = np.concatenate([srgb(c), m[..., None]], -1)
        return img(np.stack([down(a[..., i]) for i in range(4)], -1))
    g = down(np.clip(glow, 0, 1) if part == 'glow' else np.clip(core, 0, 1))
    e = np.clip(np.minimum(np.arange(H), np.arange(H)[::-1]) / 24, 0, 1)[:, None]
    return img(np.stack([np.ones_like(g)] * 3 + [g * e], -1))


for _r in (0, 1):
    for _p in ('body', 'glow', 'core'):
        STILLS[f'fx-live-{_p}-{_r}'] = (functools.partial(crowd, _r, _p), dict(quality=78))


def beam(W=240, H=960):
    """もやの中を進む、1本の光（白。アプリで推し色に染める）"""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    v = y / H
    w = .10 + .82 * v
    d = np.abs((x + .5) / W * 2 - 1) / w
    n = noise2(W, H, 180, 12, 5)
    a = (np.exp(-(d * 1.45) ** 2.6) * .62 + np.exp(-(d * 3.2) ** 2) * .50) * (1 - v) ** 1.15 * (.62 + .76 * n)
    a = np.clip(a * 1.35, 0, 1) * np.clip(1.02 - d, 0, 1) ** .5
    a = np.clip(a + (np.random.default_rng(1).random((H, W)) - .5) / 120, 0, 1)
    return img(np.stack([np.ones_like(a)] * 3 + [a], -1))


STILLS['fx-live-beam'] = (beam, dict(quality=78))


@scene(frames=24, size=200, spp=81, still=400, q=82)
def fx_live_light(t, **k):
    """舞台の灯体（ムービングライト）。首を振る"""
    q = math.sin(TAU * t)
    hd = [lathe([(0, .34), (.30, .34), (.36, .26), (.40, -.10), (.42, -.40), (.46, -.44), (.46, -.52), (.40, -.52), (.38, -.46), (0, -.46)][::-1], 0, 72, 30), sphere(.38, 2, 48).scale(1, .28, 1).move(0, -.48, 0)]
    for y in (.0, .10, .20):
        hd.append(ring(.40 - y * .1, .018, 1, 60, k=8).rot('x', 90).move(0, y, 0))
    h = join(hd).rot('z', 20 * q).rot('x', -24)
    arm = [tube(curve([(-.50, 0, 0), (-.56, .30, 0), (-.40, .62, 0), (0, .66, 0), (.40, .62, 0), (.56, .30, 0), (.50, 0, 0)], 50), .06, 0, 12), lathe([(0, .62), (.22, .62), (.22, .80), (0, .80)][::1], 0, 40, 30)]
    m = join([h] + arm).move(0, -.12, 0)
    E = soft_env('#9FC4FF', '#FF9AD0', .8)
    M = [Mat('metal', (.16, .16, .22), rough=.28, coat=.6, coat_rough=.1), SILVER(.14), Mat('glow', emit=(6, 6, 6))]
    a = render(m, M, E, cam=(0, 0, 6), fov=18.5, depth=5, den=(2, 140, 12), **k)
    return finish(a, 1.0, 1.05, (.6, 1.6, .8))
