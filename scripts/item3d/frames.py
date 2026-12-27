"""フレームの立体（SSR・UR）。丸と四角の2つの形で作る"""
from scenes import *
from scenes import _aim, _bead_ring, _blossom, _frame_cam, _frame_star, _leaf, _outline, _petal, _star3, _sweep
from objects import _ice, _shard

DOME = lambda c, w, h, z, n=12: [(math.cos(x) * w + c, math.sin(x) * h + z) for x in np.linspace(0, np.pi, n)]


def hue(h, s=1.0):
    """虹の色（光の量）"""
    st = [(0, '#FF4F6E'), (.16, '#FF9A3D'), (.32, '#FFE14D'), (.48, '#4FDB8A'), (.64, '#46B6FF'), (.80, '#7C6BFF'), (.92, '#E368F0'), (1, '#FF4F6E')]
    h = np.asarray(h) % 1
    return np.stack([np.interp(h, [a[0] for a in st], [lin(a[1])[i] for a in st]) for i in range(3)], -1) * s


def corner(shape):
    return (.705 if shape == 'round' else .93) * 1.02


def sparks(shape, t):
    w = .5 + corner(shape) / 2.6
    return [(w - .015, 1 - w - .02, .13, pulse(t, 0, .22)), (1 - w, w - .01, .10, pulse(t, .5, .2))]


# ───────── 蒼のリング ─────────
@once
def _ryusei_ring(shape):
    prof = [(.135, -.05), (.135, .03), (.122, .045)] + DOME(.085, .030, .035, .045) + [(.05, .035), (.045, .015), (.018, .015), (.012, .035)] + DOME(-.022, .030, .045, .045) + [(-.06, .035), (-.072, .045), (-.085, .03), (-.085, -.05)]
    ms = [_sweep(shape, prof, 0)]
    P, N = _outline(shape, 1.0, 360)
    ms.append(tube(np.c_[P + N * .125, np.full(360, .042)], .013, 1, 10, loop=True))
    ms.append(tube(np.c_[P - N * .076, np.full(360, .046)], .011, 1, 10, loop=True))
    n = 40
    P, N = _outline(shape, 1.0, n)
    for i in range(n):  # 溝をまたぐ銀の留め具
        a = math.degrees(math.atan2(-N[i][0], N[i][1]))
        ms.append(sphere(1, 1, 14).scale(.016, .036, .018).rot('z', a).move(*(P[i] + N[i] * .032), .035))
    return join(ms)


def frame_ryusei(t, shape, **k):
    ms = [_ryusei_ring(shape)]
    # 溝の中を青い光が回る（明るい所が2つ、半周ずつ）
    P, N = _outline(shape, 1.0, 360)
    line = tube(np.c_[P + N * .032, np.full(360, .022)], .011, 2, 10, loop=True)

    def glow(p):
        a = np.arctan2(p[:, 0], p[:, 1]) / TAU
        d = ((a - t / 2) * 2 % 1)
        f = np.exp(-d * 4.2) + np.exp(-(1 - d) * 26)
        return lin('#1E8CFF') * 1.1 + (f[:, None] * np.array([1.6, 5.0, 8.0]))
    ms.append(line.paint(glow))
    c = corner(shape)
    for s, z, ph in ((1, .29, 0), (-1, .25, .5)):  # 右上と左下に、氷の結晶の束
        for j, (o, l, tw) in enumerate(((0, 1, 0), (-36, .70, 30), (34, .74, 60), (-64, .46, 10), (62, .48, 80))):
            q = 8 * math.sin(TAU * (t + ph))
            ms.append(_shard().scale(z * l).rot('y', tw + 60 * t).move(0, z * l * .42, 0).rot('z', o + q - 45 + (0 if s > 0 else 180)).move(c * s * .97, c * s * .97, .13 + .02 * j))
        ms.append(sphere(.052, 1, 24).move(c * s * .96, c * s * .96, .17))
    if shape == 'round':  # 上に小さな三日月
        pass
    for i in range(10):  # ただよう氷のつぶ
        a = TAU * i / 10 + .3
        R0 = (1.18 if shape == 'round' else 1.17)
        p = np.array([math.sin(a), math.cos(a)]) * R0
        ms.append(_ice()[i % 6].scale(.030 + .012 * (i % 3)).mat(3).rot('y', 180 * 2 * t).move(p[0], p[1] + .02 * math.sin(TAU * t + i), .12))
    E = studio([(-40, 50, 30, 34, '#FFFFFF', 8, 2), (140, 50, 30, 34, '#FFFFFF', 8, 2), (30, 10, 10, 90, '#DCEBFF', 9, 1.5), (-150, 10, 10, 90, '#DCEBFF', 9, 1.5), (85, -20, 40, 50, '#2F7BFF', 4, 5), (-95, -20, 40, 50, '#2F7BFF', 4, 5)], top=(.60, .74, 1.1), mid=(.22, .32, .60), low=(.10, .16, .42))
    E = np.roll(E, int(round(E.shape[1] / 2 * t)), 1)
    M = [Mat('metal', (.10, .20, .62), rough=.20, coat=1, coat_rough=.03), SILVER(.09), Mat('glow', emit=(1, 1, 1)), Mat('glass', rough=0, ior=1.6, disp=.05, absorb=(1.1, .22, .0))]
    a = render(join(ms), M, E, **{**_frame_cam(k), 'depth': 14})
    return finish(a, 1.05, 1.08, (.34, 1.6, .5), sparks(shape, t))


# ───────── お花 ─────────
@functools.lru_cache(None)
def _flower(kind):
    """0: 桜  1: 5枚の丸い花  2: 八重  3: ちいさな花"""
    if kind == 0:
        return _blossom()
    ms = []
    n, lay = ((5, 1), (7, 3), (5, 1))[kind - 1]
    a, b = (('#FFFDF6', '#FFD0E0'), ('#FF8FB8', '#D92F74'), ('#C9A8FF', '#7F4FE0'))[kind - 1]
    for l in range(lay):
        for i in range(n):
            u, v = np.meshgrid(np.linspace(0, 1, 9), np.linspace(-1, 1, 9), indexing='ij')
            w = .50 * np.sin(np.pi * np.clip(u * .80 + .06, 0, 1)) ** .62
            q = 1 - l * .24
            P = np.stack([v * w * q, u * q, (.22 + l * .42) * u ** 1.6 * q + .20 * (v * w) ** 2 * 1.6 + .05 * l], -1)
            g = gridmesh(P, 0, crease=180)
            g = g.paint(lambda p: lin(b) + (lin(a) - lin(b)) * np.clip(np.hypot(p[:, 0], p[:, 1]) * 1.5 - .1, 0, 1)[:, None])
            ms.append(g.rot('z', 360 / n * (i + .5 * (l % 2)) + l * 11))
    for i in range(12):
        x = 137.5 * i
        ms.append(sphere(.045, 1, 10).move(.03 * math.sqrt(i) , 0, .16 + .06 * (lay > 1)).rot('z', x))
    return join(ms)


@once
def _flower_ring(shape):
    r = np.random.default_rng(17)
    prof = [(.05, -.04)] + [(math.cos(x) * .042, math.sin(x) * .042 + .01) for x in np.linspace(-.6, np.pi + .3, 15)] + [(-.075, -.01), (-.088, -.045)]
    ms = [_sweep(shape, prof, 2)]
    P, N = _outline(shape, 1.0, 720)
    # つた: 輪にからむ細い枝
    s = np.linspace(0, TAU, 720, endpoint=False)
    for ph in (0, np.pi):
        ms.append(tube(np.c_[P + N * (.058 * np.cos(s * 17 + ph))[:, None], .02 + .055 * np.sin(s * 17 + ph)], .009, 3, 7, loop=True))
    n = 46
    P, N = _outline(shape, 1.0, n)
    ang = np.arctan2(P[:, 0], P[:, 1])
    for i in range(n):
        d = abs((math.degrees(ang[i]) - 45 + 90) % 180 - 90)  # 右上・左下からの角度
        big = max(0, 1 - d / 62)
        t = math.degrees(math.atan2(-N[i][0], N[i][1]))
        for _ in range(2):
            ms.append(_leaf().scale(r.uniform(.12, .17) * (.8 + .4 * big)).mat(3).rot('x', 24).rot('z', t + r.uniform(-85, 85)).move(*(P[i] + N[i] * r.uniform(-.03, .05)), .035))
        if big <= 0:
            if i % 2 == 0:
                ms.append(_aim(_flower(3), np.array([N[i][0] * .4, N[i][1] * .4, 1]), r.uniform(0, 72)).scale(.052).move(*(P[i] + N[i] * r.uniform(-.02, .04)), .075))
            continue
        for j in range(2 if big > .35 else 1):
            kind = int(r.choice([0, 0, 1, 2, 3]))
            z = (.080 + .085 * big) * r.uniform(.8, 1.15) * (.62 if kind == 3 else 1)
            o = r.uniform(-.045, .10) * (1 + big * .3)
            ms.append(_aim(_flower(kind), np.array([N[i][0] * .5 + r.normal(0, .22), N[i][1] * .5 + r.normal(0, .22), 1]), r.uniform(0, 72)).scale(z).move(*(P[i] + N[i] * o), .08 + .05 * big * r.random() + .02 * j))
        for _ in range(3):
            p = P[i] + N[i] * r.uniform(-.06, .16)
            ms.append(sphere(r.uniform(.010, .018), 4, 10).move(*p, r.uniform(.07, .16)))
    for i in range(12):  # 朝つゆ
        j = int(r.integers(0, n))
        ms.append(sphere(.016, 5, 16).move(*(P[j] + N[j] * r.uniform(-.03, .08)), .13))
    return join(ms)


def frame_flower(t, shape, **k):
    q = TAU * t

    def sway(p):  # 風にゆれる: 高い所ほど動く
        z = np.clip(p[:, 2] - .03, 0, .4)
        a = np.arctan2(p[:, 0], p[:, 1])
        d = np.stack([np.sin(q + a * 2) * z * .30, np.cos(q + a * 3) * z * .22, 0 * z], 1)
        return p + d
    g = _flower_ring(shape)
    ms = [Mesh(sway(g.v.reshape(-1, 3)).reshape(g.v.shape), g.n, g.m, g.c)]
    c = corner(shape)
    for s, z, ph in ((1, .175, 0), (-1, .14, .5)):  # いちばん大きな花
        ms.append(_flower(2).scale(z).rot('y', 14 * math.sin(TAU * (t + ph))).rot('x', -10).move(c * s * .98, c * s * .98, .17))
        ms.append(_flower(0).scale(z * .95).rot('y', -18 * math.sin(TAU * (t + ph))).move(c * s * .98 - .20, c * s * .98 + .10 * s, .13))
    r = np.random.default_rng(2)
    for i in range(8):  # 舞う花びら
        u = (t + i / 8) % 1
        x0 = r.uniform(-1.05, 1.05)
        z = r.uniform(.07, .10) * min(1, u * 6, (1 - u) * 6) + .001
        side = 1.12 * (1 if i % 2 else -1)
        ms.append(_petal(0, .5).scale(z).rot('x', 360 * t + i * 50).rot('y', i * 70).move(side + .06 * math.sin(TAU * u + i), 1.1 - 2.2 * u, .2))
    E = studio([(-40, 50, 44, 34, '#FFF4E6', 11, 3), (60, 14, 14, 84, '#FFFFFF', 6, 2), (-125, 5, 40, 70, '#FFB0D8', 4, 5), (130, 5, 40, 70, '#CFC4FF', 4, 5)], top=(.70, .62, .70), mid=(.34, .27, .32), low=(.2, .13, .16))
    M = [Mat('petal', '#FFFFFF', thru=.30), Mat('paint', '#FFC23D', coat=.6), ROSE(.13), Mat('paint', '#4FA06A', rough=.4, coat=.8, coat_rough=.1), Mat('paint', '#FFFDF8', coat=1, coat_rough=.04), Mat('glass', rough=0, ior=1.35)]
    a = render(join(ms), M, E, **_frame_cam(k))
    return finish(a, 1.0, 1.14, (.18, 2.4, .3), sparks(shape, t))


# ───────── レインボー ─────────
def frame_rainbow(t, shape, **k):
    n = 480
    P, N = _outline(shape, 1.0, n)
    s = np.linspace(0, 1, n, endpoint=False)
    ms = []
    # 7本の色ガラスの管が、ねじれながら輪になる。1周のあいだに、1回転して元の色の並びにもどる
    c = lambda i: hue(i / 7) * .72 + .28 * lin('#FFF0FA')
    for i in range(7):
        a = TAU * (s * 9 + i / 7 + t)
        g = tube(np.c_[P + N * (.024 + .068 * np.cos(a))[:, None], .035 + .062 * np.sin(a)], .036, 0, 14, loop=True)
        g.c[:] = c(i)
        ms.append(g)
    ms.append(_sweep(shape, [(.137, -.05), (.137, .012), (.118, .03), (.105, .012), (.105, -.05)], 1))
    ms.append(_sweep(shape, [(-.055, -.05), (-.055, .012), (-.068, .03), (-.085, .012), (-.085, -.05)], 1))
    m = 60
    Q, W = _outline(shape, 1.0, m)
    ms.append(_bead_ring(np.c_[Q + W * .121, np.full(m, .034)], .0165, 1))
    cc = corner(shape)
    # 右上に雲と星、左下に星
    r = np.random.default_rng(4)
    q = math.sin(TAU * t)
    for x, y, z in ((-.17, -.03, .105), (-.05, .035, .14), (.09, .02, .12), (.18, -.045, .09), (.02, -.06, .11), (-.09, -.07, .09)):
        ms.append(sphere(z, 2, 36).move(cc + x, cc + y + .012 * q, .16 + r.uniform(0, .05)))
    ms.append(_frame_star().scale(.17).rot('z', -12).rot('y', 24 * q).mat(1).move(cc + .13, cc + .16, .26))
    ms.append(_frame_star().scale(.23).rot('z', 14).rot('y', -24 * q).mat(1).move(-cc, -cc, .20))
    for i, (dx, dy) in enumerate(((-.24, .06), (.10, -.24), (.26, .05))):
        g = _star3().scale(.065).rot('y', 180 * 2 * t + i * 50).mat(3)
        g.c[:] = hue(i * .3 + .1)
        ms.append(g.move(-cc + dx, -cc + dy, .2))
    E = frame_env(t)
    M = [Mat('metal', '#FFFFFF', rough=.16, coat=1, coat_rough=.02), GOLD(.10), Mat('paint', '#FFF6FC', rough=.6, coat=.5, coat_rough=.2), Mat('paint', '#FFFFFF', coat=1, coat_rough=.02)]
    a = render(join(ms), M, E * 1.25, **_frame_cam(k))
    return finish(a, 1.10, 1.22, (.2, 2.4, .35), sparks(shape, t))


# ───────── クリスタル ─────────
@functools.lru_cache(None)
def _quartz(i):
    r = np.random.default_rng(40 + i)
    a0 = r.uniform(0, 60)
    pl = [(math.cos(a), 0, math.sin(a), .20 * r.uniform(.8, 1.15)) for a in np.radians(a0 + np.arange(0, 360, 60))]
    pl += [(math.cos(a), .72, math.sin(a), .72 * r.uniform(.92, 1.03)) for a in np.radians(a0 + np.arange(0, 360, 60))]
    pl += [(0, -1, 0, .06)]
    return polytope(pl, 0)


@once
def _crystal_ring(shape):
    r = np.random.default_rng(23)
    ms = [_sweep(shape, [(.10, -.05), (.10, .0)] + DOME(.02, .055, .035, .0) + [(-.06, .0), (-.072, .022), (-.085, .0), (-.085, -.05)], 4)]
    n = 60
    P, N = _outline(shape, 1.0, n)
    ms.append(_bead_ring(np.c_[P - N * .076, np.full(n, .022)], .012, 4))
    ang = np.arctan2(P[:, 0], P[:, 1])
    for i in range(n):
        d = abs((math.degrees(ang[i]) - 45 + 90) % 180 - 90)
        big = max(0, 1 - d / 80) ** 1.3
        t = math.degrees(math.atan2(-N[i][0], N[i][1]))
        for j in range(2):
            l = (.105 + .17 * big) * r.uniform(.7, 1.2) * (1 if j < 2 else .7)
            lean = r.uniform(-26, 26) + (18 if j == 1 else -18 if j == 0 else 0)
            q = _quartz(int(r.integers(0, 8))).scale(l * r.uniform(.8, 1.25), l, l).rot('x', r.uniform(14, 62) if j < 2 else 80)
            ms.append(q.mat(int(r.choice([0, 1, 2, 3], p=[.34, .24, .24, .18]))).rot('z', t + lean).move(*(P[i] + N[i] * (.012 + .02 * j)), .02 + .02 * j))
    return join(ms)


def frame_crystal(t, shape, **k):
    ms = [_crystal_ring(shape)]
    c = corner(shape)
    for s, z, ph in ((1, .185, 0), (-1, .15, .5)):  # 大きなカットの宝石
        q = 26 * math.sin(TAU * (t + ph))
        ms.append(brilliant(5, .36, .5, .56).scale(z).rot('x', 90 - 14).rot('y', q).move(c * s * .985, c * s * .985, .24))
        ms.append(ring(z * 1.0, .016, 4, 64, k=10).rot('x', -14).rot('y', q).move(c * s * .985, c * s * .985, .235))
    r = np.random.default_rng(8)
    dots = []
    for _ in range(15):  # 光の点。向かい合わせに同じ物を置く
        a, e, w, col, p = r.uniform(-180, 0), r.uniform(-30, 80), r.uniform(9, 20), r.choice(['#FFFFFF', '#FFFFFF', '#FFD6F0', '#CFE6FF']), r.uniform(4, 11)
        dots += [(a, e, w, w, col, p, .6), (a + 180, e, w, w, col, p, .6)]
    E = studio([(-40, 45, 26, 40, '#FFFFFF', 9, 1.2), (140, 45, 26, 40, '#FFFFFF', 9, 1.2), (60, 0, 12, 90, '#BFD6FF', 7, 1.5), (-120, 0, 12, 90, '#BFD6FF', 7, 1.5)] + dots, top=(1.0, 1.1, 1.5), mid=(.42, .42, .75), low=(.36, .25, .58))
    E = np.roll(E, int(round(E.shape[1] / 2 * t)), 1)
    g = lambda *a: Mat('glass', rough=0, ior=1.5, disp=.03, absorb=a)
    M = [g(1.9, .30, .0), g(.10, 1.5, .25), g(1.0, 1.25, .0), g(.10, .10, .04), SILVER(.08), Mat('glass', rough=0, ior=2.2, disp=.06, absorb=(.45, .25, .0))]
    a = render(join(ms), M, E, **{**_frame_cam(k), 'depth': 18})
    return finish(a, 1.0, 1.18, (.24, 2.4, .4), sparks(shape, t))


for _n, _f in (('ryusei', frame_ryusei), ('flower', frame_flower), ('rainbow', frame_rainbow), ('crystal', frame_crystal)):
    for _s in ('round', 'square'):
        SCENES[f'frame-{_n}-{_s}'] = dict(f=functools.partial(_f, shape=_s), frames=30, size=400, spp=100, still=800, cols=5, q=80)
