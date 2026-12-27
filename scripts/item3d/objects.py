"""スタンプとインテリアの立体（SSR・UR）"""
from scenes import *

BOX = lambda w, h, d, b=.03, m=0, res=40: extrude([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], d, b, m, res)
PEARL = lambda c='#FFFFFF', film=0: Mat('paint', c, coat=1, coat_rough=.04, film=film)


def soft_env(tint='#BFD0FF', side='#FF9AD8', k=1.0):
    return studio([(-42, 45, 38, 28, '#FFFFFF', 11 * k, 1.5), (56, 12, 11, 80, '#FFFFFF', 7 * k, 1), (-122, 5, 36, 70, side, 4 * k, 4), (128, 8, 40, 66, tint, 4.5 * k, 4), (0, 86, 90, 12, '#FFFFFF', 3 * k, 4)], top=(.60, .58, .72), mid=(.24, .21, .32), low=(.16, .11, .18))


def gold_env():
    return studio([(-42, 45, 36, 30, '#FFFFFF', 10, 1.5), (52, 10, 10, 84, '#FFF4DC', 9, 1), (-78, 5, 8, 80, '#FFFFFF', 6, 1), (-150, 0, 60, 60, '#FFB45A', 2.5, 6), (130, 5, 40, 60, '#FF9A5A', 3, 5), (0, 86, 90, 12, '#FFFFFF', 3, 4)], top=(.5, .45, .42), mid=(.15, .11, .10), low=(.14, .07, .03))


# ───────── トロフィー ─────────
@once
def _trophy():
    cup = [(0, -.10), (.10, -.10), (.13, -.02), (.26, .08), (.42, .26), (.53, .52), (.575, .80), (.585, .98), (.625, 1.02), (.63, 1.06), (.60, 1.085), (.555, 1.06), (.535, .98), (.52, .8), (.47, .52), (.36, .30), (.2, .16), (0, .13)]
    stem = [(0, -.72), (.36, -.72), (.375, -.69), (.36, -.65), (.27, -.62), (.16, -.55), (.095, -.44), (.085, -.36), (.15, -.32), (.165, -.27), (.15, -.22), (.08, -.18), (.08, -.10), (0, -.10)]
    ms = [lathe(cup, 0, 128, 50), lathe(stem, 0, 96, 40)]
    for i in range(20):  # 杯の下のひだ
        a = TAU * i / 20
        p = curve([(.13, 0, 0), (.27, .09, 0), (.43, .27, 0), (.525, .48, 0)], 24)
        ms.append(tube(p, .032 * np.sin(np.linspace(.35, np.pi - .05, 24)) + .004, 1, 10).rot('y', 360 * i / 20))
    for i in range(36):
        ms.append(sphere(.022, 1, 12).move(math.sin(TAU * i / 36) * .607, .965, math.cos(TAU * i / 36) * .607))
    for s in (-1, 1):  # 持ち手
        p = curve([(.54, .86, 0), (.74, .98, 0), (.93, .88, 0), (.94, .62, 0), (.78, .38, 0), (.58, .26, 0), (.44, .24, 0)], 60)
        h = tube(p, np.interp(np.linspace(0, 1, 60), [0, .5, 1], [.045, .062, .04]), 0, 18)
        c = tube(curve([(.94, .62, 0), (1.03, .56, 0), (1.05, .47, 0), (.99, .44, 0), (.965, .49, 0)], 24), np.linspace(.035, .022, 24), 0, 12)
        ms.append((h + c + sphere(.05, 1, 16).move(.74, .985, 0)).scale(s, 1, 1))
    # 正面の星と宝石
    st = extrude(star_poly(5, .245, .48), .05, .02, 1, 60, puff=.05)
    ms.append(st.rot('x', -9).move(0, .66, .565))
    ms.append(sphere(.062, 2, 24).scale(1, 1, .7).move(0, .655, .655))
    # 台
    ms.append(lathe([(0, -1.13), (.52, -1.13), (.545, -1.11), (.545, -1.05), (.50, -1.02), (.47, -.98), (.45, -.76), (.42, -.725), (0, -.725)], 3, 96, 30))
    for y, r in ((-1.035, .52), (-.745, .435)):
        ms.append(ring(r, .02, 0, 96, k=12).rot('x', 90).move(0, y, 0))
    pl = BOX(.42, .13, .03, .012, 1).move(0, -.88, .465)
    ms.append(pl)
    return join(ms)


def orbit(ms, t, n, r, y, s, m, wob=.12, seed=1, shape=None):
    """まわりを回る小さい物（1周で元の並びにもどる）"""
    q = np.random.default_rng(seed)
    for i in range(n):
        a = 360 * (i / n) + 360 / n * t
        o = shape or _star3()
        ms.append(o.scale(s * (1 if n < 2 else [.75, 1.15, .9][0])).rot('y', 360 * t + i * 0).mat(m).move(r * math.sin(math.radians(a)), y + wob * math.sin(math.radians(a) * 1 + .6), r * math.cos(math.radians(a))))


from scenes import _star3, _heart, _leaf, _petal, _aim, _blossom, _lantern, _frame_star, _outline, _sweep, _bead_ring, _frame_cam  # noqa: E402


@scene(frames=30, cols=6)
def st_trophy(t, **k):
    ms = [_trophy().rot('y', 26 * math.sin(TAU * t))]
    orbit(ms, t, 6, 1.12, .12, .13, 1)
    M = [GOLD(.13), GOLD(.07), Mat('glass', '#FFFFFF', rough=0, ior=1.8, absorb=(.05, 5, 4)), Mat('paint', '#152A78', coat=1, coat_rough=.03)]
    a = render(join(ms).rot('x', 9), M, gold_env(), cam=(0, 0, 8), at=(0, -.02, 0), fov=18.8, depth=9, den=(3, 150, 12), **k)
    return finish(a, 1.0, 1.06, (.28, 2.0, .4), [(.28, .17, .13, pulse(t, 0, .26)), (.66, .42, .10, pulse(t, .5, .22))])


# ───────── 金メダル ─────────
@once
def _medal():
    ms = [lathe([(0, -.05), (.72, -.05), (.74, -.075), (.80, -.09), (.86, -.075), (.875, -.03), (.875, .03), (.86, .075), (.80, .09), (.74, .075), (.72, .05), (0, .05)], 0, 160, 30).rot('x', 90)]
    ms.append(_bead_ring([(math.sin(a) * .79, math.cos(a) * .79, z) for a in np.linspace(0, TAU, 48, endpoint=False) for z in (.09, -.09)], .022, 1))
    # 数字の1
    one = [(-.02, .30), (.115, .30), (.115, -.21), (.20, -.21), (.20, -.31), (-.15, -.31), (-.15, -.21), (-.045, -.21), (-.045, .10), (-.15, .05), (-.15, .17)]
    ms.append(extrude(one, .13, .026, 1, 90).move(0, .02, .05))
    ms.append(extrude(star_poly(5, .36, .5), .08, .02, 1, 60, puff=.03).move(0, 0, -.06))
    for s in (-1, 1):  # 月桂樹
        for i in range(8):
            a = math.radians(200 - i * 20)
            p = np.array([math.sin(a) * .53, math.cos(a) * .53, .055])
            d = -math.degrees(a) + 90
            for o in (-30, 30):
                ms.append(_leaf().scale(.20 - i * .007).rot('x', 14).rot('z', d + o).move(*p).scale(s, 1, 1))
        ms.append(tube(np.array([[s * math.sin(a) * .53, math.cos(a) * .53, .06] for a in np.radians(np.linspace(205, 58, 30))]), .012, 0, 8))
    ms.append(sphere(.055, 2, 20).scale(1, 1, .6).move(0, -.54, .075))
    ms.append(ring(.12, .035, 0, 48, k=14).move(0, .97, 0))
    return join(ms)


@once
def _medal_ribbon():
    ms = []
    n, w = 46, 15
    for s in (-1, 1):  # V の字に折り返すリボン。色は縦のしま
        c = curve([(0, 1.02, .02 * s), (s * .16, 1.24, .05 * s), (s * .34, 1.52, .02), (s * .50, 1.80, -.05)], n)
        v = np.linspace(-1, 1, w)
        P = np.zeros((n, w, 3))
        for i in range(n):
            t = c[min(i + 1, n - 1)] - c[max(i - 1, 0)]
            t /= np.linalg.norm(t)
            u = np.array([t[1], -t[0], 0])
            q = .26 * min(1, .45 + i / n * 2.2)
            P[i] = c[i] + v[:, None] * u * q + np.c_[0 * v, 0 * v, .035 * np.sin(v * 2.6 + i * .16) + .03 * s]
        g = gridmesh(P, 3, crease=180)
        # しまの色は、横の位置から
        cc = np.zeros((n, w, 3), np.float32)
        for j, x in enumerate(v):
            cc[:, j] = lin('#FFFFFF') if .30 < abs(x) < .52 else lin('#2F55E8') if abs(x) <= .30 else lin('#E8356E')
        a, b = n, w
        i, j = np.meshgrid(np.arange(a - 1), np.arange(b - 1), indexing='ij')
        kk = lambda x, y: x * b + y
        i, j = i.ravel(), j.ravel()
        f = np.concatenate([np.stack([kk(i, j), kk(i + 1, j), kk(i + 1, j + 1)], 1), np.stack([kk(i, j), kk(i + 1, j + 1), kk(i, j + 1)], 1)])
        col = cc.reshape(-1, 3)[f]
        g = Mesh(g.v, g.n, 3, col if len(col) == len(g.v) else None)
        ms.append(g)
    return join(ms)


@scene(frames=30, cols=6)
def st_medal(t, **k):
    q = 34 * math.sin(TAU * t) - 6
    ms = [_medal().rot('y', q), _medal_ribbon()]
    E = gold_env() + studio([(0, 14, 34, 26, '#FFF0CC', 1.5, 9)], top=(0, 0, 0), mid=(0, 0, 0), low=(0, 0, 0))
    M = [GOLD(.15), GOLD(.07), Mat('glass', rough=0, ior=1.8, absorb=(.05, 5, 4)), Mat('paint', '#FFFFFF', rough=.45, coat=.35, coat_rough=.25)]
    a = render(join(ms).move(0, -.46, 0).scale(.91), M, E, cam=(0, 0, 8), at=(0, .0, 0), fov=18.4, depth=9, den=(3, 150, 12), **k)
    return finish(a, 1.0, 1.08, (.28, 2.0, .4), [(.30, .42, .14, pulse(t, 0, .26)), (.70, .74, .10, pulse(t, .5, .22))])


# ───────── 惑星 ─────────
@once
def _planet_ball():
    s = sphere(.70, 0, 256)

    def paint(p):
        q = p / .70
        w = noise3(q * 2.6 + 7, 5, 5) * .20
        y = q[:, 1] + w * .55
        n = noise3(np.stack([q[:, 0] * 1.6, y * 16, q[:, 2] * 1.6], 1) + 11, 6, 5)
        stops = [(-1, '#5B2FD0'), (-.62, '#8F4BE8'), (-.40, '#FF7FC0'), (-.22, '#FFC79A'), (-.05, '#FFE6C0'), (.12, '#FF9FC4'), (.32, '#B46BF0'), (.58, '#6B7BFF'), (1, '#8FE0FF')]
        c = np.stack([np.interp(y + n * .10, [a[0] for a in stops], [lin(a[1])[i] for a in stops]) for i in range(3)], 1)
        # 大きなうずの目
        d = np.stack([(np.arctan2(q[:, 0], q[:, 2]) - .55), (q[:, 1] + .24) * 2.0], 1)
        r = np.hypot(d[:, 0], d[:, 1])
        c = c * (1 - np.exp(-(r / .26) ** 4)[:, None] * .75) + np.exp(-(r / .26) ** 4)[:, None] * .75 * lin('#FF5FA8') * (1 + .35 * np.cos(r * 40))[:, None]
        return (c * (1 + n * .5)[:, None]).clip(0, 1) ** 1.25
    return s.paint(paint)


@once
def _planet_ring():
    r = np.random.default_rng(4)
    ms, x = [], .90
    cols = ['#FFE3A8', '#FFC1DE', '#C9B8FF', '#9FD8FF', '#FFF0D0']
    i = 0
    while x < 1.42:
        w = r.uniform(.018, .06)
        if not 1.13 < x < 1.17:
            g = lathe([(x, -.006), (x + w * .5, -.011), (x + w, -.006), (x + w, .006), (x + w * .5, .011), (x, .006), (x, -.006)], 1, 220, 180)
            g.c[:] = lin(cols[i % 5]) * r.uniform(.6, 1.1)
            ms.append(g)
        x += w + r.uniform(.004, .014)
        i += 1
    return join(ms)


@once
def _ice():
    r = np.random.default_rng(8)
    out = []
    for i in range(6):
        pl = [(*(v / np.linalg.norm(v)), r.uniform(.7, 1)) for v in r.normal(size=(9, 3))] + [(1, 0, 0, 1), (-1, 0, 0, 1), (0, 1, 0, 1), (0, -1, 0, 1), (0, 0, 1, 1), (0, 0, -1, 1)]
        out.append(polytope(pl, 2))
    return out


@scene()
def st_planet(t, **k):
    r = np.random.default_rng(3)
    tilt = lambda m: m.rot('x', 20).rot('z', -20)
    ms = [tilt(_planet_ball().rot('y', 0)) if False else tilt(_planet_ball().rot('y', 26 * math.sin(TAU * t))), tilt(_planet_ring())]
    for i in range(30):  # 輪にまじる氷のつぶ（6こずつの並びが、1周の6分の1進むと重なる）
        g = i % 5
        a = 60 * (i // 5) + g * 13 + 60 * t
        R0 = [.95, 1.08, 1.21, 1.32, 1.46][g]
        ms.append(tilt(_ice()[g].scale([.030, .022, .036, .024, .032][g]).rot('y', 360 * t).move(R0 * math.sin(math.radians(a)), [.03, -.025, .03, -.02, .0][g], R0 * math.cos(math.radians(a)))))
    q = TAU * t
    ms.append(sphere(.105, 3, 48).move(.98 * math.sin(q + .6), .62 + .10 * math.sin(q), .7 * math.cos(q + .6)))
    for x, y, s in ((-.98, .78, .10), (.92, -.80, .12), (-1.02, -.70, .07)):
        ms.append(_star3().scale(s).rot('y', 360 * t + x * 90).mat(4).move(x, y + .03 * math.sin(q + x * 3), .2))
    E = studio([(-46, 42, 40, 32, '#FFFFFF', 13, 2), (70, 8, 10, 80, '#D8C8FF', 6, 1.5), (-135, 5, 40, 70, '#5B8CFF', 6, 4), (138, -10, 40, 60, '#FF6AC0', 6, 4)], top=(.35, .30, .55), mid=(.12, .09, .22), low=(.09, .04, .16))
    M = [Mat('paint', '#FFFFFF', rough=.5, coat=1, coat_rough=.05), Mat('metal', '#FFFFFF', rough=.26), Mat('glass', rough=0, ior=1.6, disp=.04, absorb=(.4, .1, 0)), Mat('paint', '#9FD8FF', coat=1, coat_rough=.04, film=.0), GOLD(.10)]
    a = render(join(ms), M, E, cam=(0, 0, 8), at=(0, 0, 0), fov=19.6, depth=9, den=(3, 150, 12), **k)
    return finish(a, 1.02, 1.14, (.3, 2.0, .5), [(.36, .29, .13, pulse(t, 0, .26)), (.80, .43, .09, pulse(t, .5, .22))])


# ───────── ロケット ─────────
@once
def _rocket():
    body = curve([(.0, 1.22, 0), (.10, 1.08, 0), (.24, .82, 0), (.36, .45, 0), (.405, .05, 0), (.38, -.35, 0), (.29, -.68, 0)], 90)
    p = body[:, :2]
    nose, mid = p[p[:, 1] > .72], p[p[:, 1] <= .74]
    ms = [lathe(nose[::-1], 1, 96, 60), lathe(mid[::-1], 0, 96, 60)]
    at = lambda y: float(np.interp(-y, -p[:, 1], p[:, 0]))
    for y in (.73, -.50):
        ms.append(ring(at(y) + .004, .026, 2, 96, k=12).rot('x', 90).move(0, y, 0))
    for i in range(20):
        a = TAU * i / 20
        ms.append(sphere(.014, 2, 10).move(math.sin(a) * (at(-.60) + .004), -.60, math.cos(a) * (at(-.60) + .004)))
    ms.append(lathe([(0, -.68), (.29, -.68), (.29, -.71), (.20, -.75), (.17, -.80), (.24, -.95), (.21, -.95), (.12, -.80), (0, -.78)], 2, 72, 30))
    # 丸い窓
    z = at(.28)
    ms.append((ring(.185, .042, 2, 80, k=16) + sphere(.175, 3, 48).scale(1, 1, .42)).rot('x', -9).move(0, .30, z - .015))
    ms.append((ring(.085, .022, 2, 60, k=12) + sphere(.08, 3, 32).scale(1, 1, .42)).rot('x', 2).move(0, -.10, at(-.1) - .005))
    # 羽3枚
    fin = np.array(curve([(.30, -.12, 0), (.52, -.30, 0), (.72, -.62, 0), (.76, -1.0, 0), (.62, -.90, 0), (.45, -.76, 0), (.26, -.66, 0)], 60))[:, :2]
    f = extrude(np.concatenate([fin, [[.20, -.4]]]), .10, .04, 1, 60, puff=.02)
    for i in range(3):
        ms.append(f.rot('y', 120 * i - 90 + 60))
    return join(ms)


@scene()
def st_rocket(t, **k):
    w = 1 + .10 * math.sin(TAU * t * 3) + .05 * math.sin(TAU * t * 5)
    ms = [_rocket().rot('y', 24 * math.sin(TAU * t))]
    for s, m, l in ((.17, 4, .62 * w), (.115, 5, .44 * w), (.06, 6, .28 * w)):  # 炎（内側ほど白い）
        y = np.linspace(0, 1, 30)
        if m > 4:  # 色は、根もとの白から黄・橙・桃へ
            continue
        g = lathe(np.stack([s * np.sin(np.pi * (y * .86 + .14)) ** .9 * (1 + .06 * np.sin(y * 9 - TAU * t * 3)), -.86 - l * y], 1)[::-1], m, 48, 180)
        ms.append(g.paint(lambda p: np.stack([np.interp((-.86 - p[:, 1]) / l + np.hypot(p[:, 0], p[:, 2]) * .9, [0, .28, .5, .75, 1.1], v) for v in ([5, 5, 4.2, 3, 1.6], [4.6, 3.4, 1.7, .5, .2], [3.2, .9, .25, .35, .9])], 1)))
    q = np.random.default_rng(5)
    for i in range(12):  # うしろへ流れる星くず
        u = (t + i / 12) % 1
        a = q.uniform(0, TAU)
        s = .05 * math.sin(math.pi * u) * q.uniform(.7, 1.3) + .001
        ms.append(_star3().scale(s).rot('y', 360 * t + i * 40).mat(2 if i % 2 else 7).move(math.cos(a) * (.12 + .42 * u), -1.0 - .62 * u, math.sin(a) * .3))
    E = soft_env('#9FC4FF', '#FF9AD0')
    M = [PEARL('#F4F6FF'), Mat('paint', '#F0245E', coat=1, coat_rough=.03), GOLD(.10), Mat('glass', '#FFFFFF', rough=0, ior=1.5, absorb=(3.2, .9, .05)), Mat('glow', emit=(1, 1, 1)), Mat('glow', emit=(4.0, 1.9, .30)), Mat('glow', emit=(6, 5.2, 3.6)), Mat('paint', '#7FD8FF', coat=1, coat_rough=.03)]
    m = join(ms).move(0, .16, 0).scale(.86).rot('z', -32).move(-.03, .03 + .035 * math.sin(TAU * t), 0)
    a = render(m, M, E, cam=(0, 0, 8), at=(0, 0, 0), fov=17.6, depth=9, den=(3, 150, 12), **k)
    return finish(a, .98, 1.1, (.35, 1.8, .55), [(.64, .22, .12, pulse(t, 0, .26)), (.45, .50, .10, pulse(t, .5, .22))])


# ───────── 立体の式の部品 ─────────
def rcone(p, a, b, r0, r1):
    """太さの変わる丸い棒への距離"""
    a, b = np.asarray(a, float), np.asarray(b, float)
    e = b - a
    t = np.clip(((p - a) @ e) / (e @ e), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * e, axis=1) - (r0 + (r1 - r0) * t)


def ell(p, c, r):
    q = (p - np.asarray(c)) / np.asarray(r)
    k = np.linalg.norm(q, axis=1)
    return (k - 1) * min(r)


# ───────── ユニコーン ─────────
@once
def _unicorn():
    def f(p):
        z = np.abs(p[:, 2])
        p = np.stack([p[:, 0], p[:, 1], z], 1)
        d = rcone(p, (.36, -.78, 0), (.16, .22, 0), .44, .30)
        d = smin(d, ell(p, (.02, .36, 0), (.40, .37, .315)), .16)
        d = smin(d, rcone(p, (-.14, .27, 0), (-.60, -.02, 0), .265, .185), .14)
        d = smin(d, ell(p, (-.62, -.04, 0), (.20, .175, .185)), .08)
        d = smin(d, ell(p, (-.10, .16, .12), (.24, .22, .20)), .08)  # ほお
        d = -smin(-d, ell(p, (-.735, .03, .085), (.030, .045, .035)), .02)  # 鼻
        return d
    ms = [sdf(f, (-.95, -1.25, -.6), (1.0, .85, .6), 130, 0)]
    # 口もと
    for s in (-1, 1):
        ms.append(tube(curve([(-.70, -.115, .13 * s), (-.62, -.135, .175 * s), (-.52, -.10, .200 * s)], 16), np.array([.004] + [.012] * 14 + [.004]), 4, 8))
        # 目: 大きな深い青紫のガラス玉と、まつげ
        e = np.array([-.235, .33, .268 * s])
        ms.append(sphere(1, 3, 40).scale(.074, .108, .050).rot('y', -26 * s).move(*e))
        ms.append(sphere(.026, 5, 14).move(e[0] - .040, e[1] + .046, e[2] + .040 * s))
        ms.append(sphere(.012, 5, 10).move(e[0] + .006, e[1] - .045, e[2] + .050 * s))
        lid = curve([(e[0] - .085, e[1] + .045, e[2] + .012 * s), (e[0] - .02, e[1] + .118, e[2] + .018 * s), (e[0] + .085, e[1] + .070, e[2] + .012 * s), (e[0] + .15, e[1] + .085, e[2] - .01 * s)], 24)
        ms.append(tube(lid, np.interp(np.linspace(0, 1, 24), [0, .5, 1], [.006, .016, .004]), 4, 10))
        for k in range(2):
            b = lid[15 + k * 4]
            ms.append(tube(np.array([b, b + [.055, .035 - k * .012, .004 * s]]), np.array([.009, .002]), 4, 8))
        ms.append(sphere(1, 6, 24).scale(.085, .060, .018).rot('y', -18 * s).move(-.245, .13, .315 * s))  # ほおの色
        # 耳
        ear = sdf(lambda p: np.maximum(smin(rcone(p, (0, 0, 0), (0, .30, 0), .095, .012), rcone(p, (0, .02, 0), (0, .16, 0), .10, .06), .05), -rcone(p, (0, .05, .085), (0, .25, .05), .062, .006)), (-.14, -.12, -.14), (.14, .36, .14), 48, 0)
        ms.append(ear.rot('y', -40 * s if s > 0 else 180 + 40).rot('x', 14 * s).rot('z', -8).move(.12, .62, .17 * s))
    # 角: 金のらせん
    n = 90
    ax = np.stack([np.linspace(0, -.36, n), np.linspace(0, .80, n), 0 * np.linspace(0, 1, n)], 1)
    q = np.linspace(0, TAU, 30, endpoint=False)
    rr = np.linspace(.092, .006, n)
    u = np.linspace(0, 1, n)
    P = np.zeros((n, 30, 3))
    A, B = np.array([.912, .41, 0]), np.array([0, 0, 1.0])
    for i in range(n):
        g = 1 + .16 * np.abs(np.sin(q * 1.0 + u[i] * 19)) ** .7 - .08
        P[i] = ax[i] + (np.cos(q)[:, None] * A + np.sin(q)[:, None] * B) * (rr[i] * g)[:, None]
    ms.append(gridmesh(P[::-1], 1, loop_v=True, crease=60).move(-.13, .66, 0))
    ms.append(ring(.105, .022, 1, 48, k=10).rot('x', 90).rot('z', 24).move(-.13, .675, 0))
    return join(ms)


MANE = ['#FF8FC8', '#C79BFF', '#8FC4FF', '#9CF0DE', '#FFD59A', '#FFA6D8']


@once
def _mane():
    r = np.random.default_rng(12)
    ms = []
    c = [lin(x) for x in MANE]
    for i in range(34):  # 首のうしろを流れる毛束
        u = i / 33
        s = (-1 if i % 2 else 1)
        st = np.array([.02 + .30 * u, .72 - .55 * u ** 1.3, s * r.uniform(.0, .13)])
        out, dn = r.uniform(.24, .46), r.uniform(.55, .85) * (1 - .25 * u)
        z = s * r.uniform(.10, .40)
        p = curve([st, st + [.18, .10 - .1 * u, z * .3], st + [.24 + out * .55, -.18, z * .8], st + [.20 + out * .8, -.18 - dn * .55, z], st + [.06 + out * .9, -.20 - dn, z * .9], st + [.22 + out, -.24 - dn * 1.12, z * .8], st + [.33 + out * .9, -.12 - dn * 1.04, z * .7]], 46)
        p[:, 0] = np.minimum(p[:, 0], 1.02)
        w = np.interp(np.linspace(0, 1, 46), [0, .15, .6, 1], [.03, .085, .075, .006]) * r.uniform(.85, 1.2)
        q = np.linspace(0, TAU, 20, endpoint=False)
        g = 1 + .16 * np.cos(q * 5)  # 毛のすじ
        m = tube(p, w, 2, 20, sect=np.stack([np.cos(q) * g, np.sin(q) * g * .62], 1), twist=1.4)
        a, b = c[i % 6], c[(i + 1) % 6]
        y0, y1 = p[:, 1].max(), p[:, 1].min()
        ms.append(m.paint(lambda v, a=a, b=b, y0=y0, y1=y1: a + (b - a) * np.clip((y0 - v[:, 1:2]) / (y0 - y1), 0, 1)))
    for i in range(9):  # 前がみ
        s = -1 if i % 2 else 1
        st = np.array([.02 + .02 * i, .72, .02 * s * i])
        p = curve([st, st + [-.10, .14, .06 * s], st + [-.30 + .02 * i, .08, .13 * s], st + [-.36 + .03 * i, -.10, (.17 + .01 * i) * s], st + [-.27 + .02 * i, -.20, (.20 + .008 * i) * s]], 34)
        q = np.linspace(0, TAU, 20, endpoint=False)
        g = 1 + .16 * np.cos(q * 5)
        m = tube(p, np.interp(np.linspace(0, 1, 34), [0, .3, 1], [.04, .062, .005]), 2, 20, sect=np.stack([np.cos(q) * g, np.sin(q) * g * .62], 1), twist=1.2)
        m.c[:] = c[i % 6]
        ms.append(m)
    return join(ms)


@scene()
def st_unicorn(t, **k):
    q = TAU * t
    ms = [_unicorn(), _mane()]
    # 首もとの金の飾りと宝石
    c = lambda R0: np.stack([np.cos(np.linspace(0, TAU, 90, endpoint=False)) * R0, 0 * np.linspace(0, 1, 90), np.sin(np.linspace(0, TAU, 90, endpoint=False)) * R0], 1)
    ms.append(tube(c(.425), .038, 1, 12, loop=True).rot('z', 14).move(.28, -.50, 0))
    ms.append(_heart().scale(.15).mat(8).rot('y', -90).rot('z', 12).move(-.17, -.66, 0))
    # 足もとの雲
    r = np.random.default_rng(6)
    for i in range(26):
        a = TAU * i / 13
        R0 = (.60 if i < 13 else .34) * r.uniform(.9, 1.1)
        ms.append(sphere(r.uniform(.17, .25), 9, 32).move(.36 + R0 * math.cos(a), -1.0 + (.05 if i < 13 else .13) * r.uniform(.4, 1.3), R0 * math.sin(a)))
    m = join(ms).move(-.16, .06, 0).scale(.92).rot('y', 24 + 15 * math.sin(q))
    o = []
    for i, (x, y, s) in enumerate(((-.98, .62, .13), (-.92, -.58, .16), (.98, .80, .11), (-.62, 1.0, .07))):
        o.append(_star3().scale(s).rot('y', 360 * t + i * 60).mat(1 if i % 2 else 7).move(x, y + .035 * math.sin(q + i * 1.7), .3))
    M = [Mat('paint', '#FFF3F8', rough=.5, coat=.9, coat_rough=.08, film=380), GOLD(.10), Mat('paint', '#FFFFFF', rough=.4, coat=1, coat_rough=.12), Mat('paint', '#1B0F4A', coat=1, coat_rough=.0), Mat('paint', '#4A2A6A', rough=.3, coat=.6), Mat('glow', emit=(3, 3, 3)), Mat('paint', '#FF9FC4', rough=.6), Mat('paint', '#FF9FD8', coat=1, coat_rough=.02), Mat('glass', rough=0, ior=1.7, disp=.04, absorb=(.1, 3.0, 1.2)), Mat('paint', '#FFF4FB', rough=.7, coat=.3, coat_rough=.3)]
    a = render(join([m] + o), M, soft_env('#C8C0FF', '#FF9AD0'), cam=(0, .1, 8), at=(-.02, .13, 0), fov=19.6, depth=7, den=(3, 130, 12), **k)
    return finish(a, 1.0, 1.16, (.22, 2.2, .4), [(.33, .11, .14, pulse(t, 0, .26)), (.16, .70, .09, pulse(t, .5, .22))])


# ───────── ギター ─────────
@once
def _guitar():
    out = curve([(.14, .47, 0), (.24, .52, 0), (.32, .74, 0), (.45, .82, 0), (.54, .68, 0), (.49, .42, 0), (.41, .16, 0), (.45, -.08, 0), (.61, -.32, 0), (.66, -.62, 0), (.50, -.90, 0), (.18, -1.0, 0), (-.16, -1.0, 0), (-.50, -.92, 0), (-.66, -.64, 0), (-.60, -.32, 0), (-.43, -.06, 0), (-.40, .18, 0), (-.50, .46, 0), (-.59, .78, 0), (-.51, .95, 0), (-.36, .88, 0), (-.25, .60, 0), (-.14, .47, 0)], 110, loop=True)[:, :2]
    f2 = poly_sdf(out)
    body = extrude(out, .20, .055, 0, 130)

    def burst(p):  # ふちへ向かって濃くなる色
        d = np.clip(-f2(p[:, :2]) / .30, 0, 1)[:, None]
        a, b, c = lin('#3A0FB8'), lin('#F01E8C'), lin('#FFB05A')
        return np.where(d < .45, a + (b - a) * d / .45, b + (c - b) * (d - .45) / .55)
    ms = [body.paint(burst)]
    e = np.r_[out[2:], out[:2]]
    ms.append(tube(np.c_[out * .985, np.full(110, .088)], .014, 1, 8, loop=True))
    pg = curve([(.12, .40, 0), (.30, .42, 0), (.37, .16, 0), (.38, -.10, 0), (.50, -.34, 0), (.42, -.58, 0), (.16, -.50, 0), (-.10, -.42, 0), (-.30, -.20, 0), (-.28, .14, 0), (-.13, .40, 0)], 70, loop=True)[:, :2]
    ms.append(extrude(pg, .03, .01, 2, 90).move(0, 0, .108))
    for y in (.20, -.10):  # ピックアップ
        ms.append(BOX(.34, .10, .05, .02, 3).move(0, y, .135))
        ms += [sphere(.016, 1, 10).move(x, y, .162) for x in np.linspace(-.125, .125, 6)]
    ms.append(BOX(.36, .13, .06, .02, 1).move(0, -.62, .125))
    ms += [BOX(.036, .10, .05, .012, 1, 20).move(x, -.60, .165) for x in np.linspace(-.125, .125, 6)]
    for x, y in ((.40, -.52), (.49, -.70)):
        ms.append(lathe([(0, 0), (.062, 0), (.058, .055), (.045, .065), (0, .065)], 1, 40).rot('x', 90).move(x, y, .10))
    ms.append(tube(np.array([[.36, -.30, .11], [.39, -.27, .20]]), .014, 1, 8) + sphere(.026, 2, 12).move(.395, -.265, .21))
    # ネックと指板
    ms.append(extrude([(-.105, .30), (.105, .30), (.085, 2.0), (-.085, 2.0)], .11, .045, 4, 90).move(0, 0, .055))
    ms.append(extrude([(-.108, .32), (.108, .32), (.086, 2.0), (-.086, 2.0)], .035, .01, 5, 90).move(0, 0, .125))
    ys = [2.0 - 1.62 * (1 - 2 ** (-i / 9)) * 1.22 for i in range(1, 19)]
    for i, y in enumerate(y for y in ys if y > .34):
        ms.append(tube(np.array([[-.10, y, .146], [.10, y, .146]]), .008, 1, 8))
        if i in (2, 4, 6, 8, 11):
            ms.append(extrude(star_poly(5, .045, .5), .012, .004, 2, 24).move(0, y + .045, .143))
    # 頭とペグ
    hd = curve([(-.09, 1.98, 0), (.09, 1.98, 0), (.14, 2.10, 0), (.13, 2.34, 0), (.20, 2.50, 0), (.06, 2.58, 0), (-.10, 2.50, 0), (-.16, 2.30, 0), (-.15, 2.08, 0)], 50, loop=True)[:, :2]
    ms.append(extrude(hd, .09, .03, 0, 60).paint(lambda p: np.broadcast_to(lin('#6A1CC8'), p.shape) * 1.0).move(0, 0, .04))
    ms.append(BOX(.19, .03, .05, .01, 2, 24).move(0, 1.99, .135))
    for i in range(3):
        for s in (-1, 1):
            y = 2.12 + i * .13
            ms.append(lathe([(0, 0), (.026, 0), (.026, .06), (0, .06)], 1, 20).rot('x', 90).move(.07 * s, y, .085))
            ms.append(sphere(1, 1, 16).scale(.058, .036, .022).move(.23 * s, y, .035) + tube(np.array([[.1 * s, y, .035], [.2 * s, y, .035]]), .011, 1, 8))
    for i, x in enumerate(np.linspace(-1, 1, 6)):  # 弦
        ms.append(tube(np.array([[x * .125, -.60, .192], [x * .066, 2.0, .165], [(.07 if x > 0 else -.07), 2.12 + (i % 3) * .13, .14]]), .0055 - i * .0005, 6, 6))
    return join(ms)


@scene()
def prop_guitar(t, **k):
    m = _guitar().move(0, -.72, 0).scale(.70).rot('y', 30 * math.sin(TAU * t)).rot('z', -30)
    q = TAU * t
    ms = [m]
    for i, (x, y, s) in enumerate(((-.92, .62, .13), (.96, -.55, .15), (-.62, .98, .08))):
        ms.append(_star3().scale(s).rot('y', 360 * t + i * 60).mat(1).move(x, y + .04 * math.sin(q + i * 2), .2))
    E = soft_env('#9FC4FF', '#FF9AD0')
    M = [Mat('paint', '#FFFFFF', rough=.35, coat=1, coat_rough=.015), GOLD(.10), Mat('paint', '#FFF6FA', coat=1, coat_rough=.03, film=420), Mat('paint', '#151018', coat=1, coat_rough=.05), Mat('paint', '#D99A5A', coat=1, coat_rough=.08), Mat('paint', '#3A1A20', coat=.6, coat_rough=.15), SILVER(.15)]
    a = render(join(ms), M, E, cam=(0, 0, 8), at=(0, .04, 0), fov=17.2, depth=7, den=(3, 160, 12), **k)
    return finish(a, 1.0, 1.1, (.25, 2.2, .4), [(.24, .55, .14, pulse(t, 0, .26)), (.74, .17, .10, pulse(t, .5, .22))])


# ───────── 花束 ─────────
@functools.lru_cache(None)
def _rose(color, deep, N=26):
    ms = []
    for i in range(N):
        o = i / (N - 1)
        R0, H, W = .05 + .30 * o ** .9, .50 - .10 * o, 1.9 - 1.05 * o
        u, v = np.meshgrid(np.linspace(0, 1, 11), np.linspace(-1, 1, 11), indexing='ij')
        w = np.sin(np.pi * (u * .72 + .10)) ** .6
        an = v * W * w
        rad = R0 * (.30 + .70 * u ** .55) + o * .26 * u ** 3.2 + .015 * v ** 2
        y = H * u * (1 - .16 * v ** 2) - o * .17 * u ** 4 - .10 * o
        P = np.stack([rad * np.sin(an), y, rad * np.cos(an)], -1)
        g = gridmesh(P, 0, crease=180)
        g = g.paint(lambda p: lin(deep) + (lin(color) - lin(deep)) * np.clip(p[:, 1:2] / .42 + .25 * o, 0, 1) ** 1.1)
        ms.append(g.rot('y', 137.5 * i))
    return join(ms).move(0, -.12, 0)


@once
def _bouquet():
    r = np.random.default_rng(9)
    ms = []
    kinds = [('#FFB3CF', '#E8447E'), ('#FFF1E0', '#F2B48A'), ('#D9B8FF', '#8A4BE0'), ('#FF7FA8', '#C81E5A')]
    c0 = np.array([0, .18, 0])
    D = [(0, .50, .86), (-.52, .52, .68), (.52, .55, .66), (-.28, .95, .30), (.30, .96, .28), (-.86, .40, .32), (.86, .42, .30), (0, .02, 1), (-.62, .02, .80), (.62, .04, .80), (0, 1, -.15)]
    for i, d in enumerate(D):
        d = np.array(d) / np.linalg.norm(d)
        g = _rose(*kinds[[0, 1, 2, 3, 0, 2, 1, 2, 3, 0, 1][i]])
        ms.append(_aim(g.rot('x', 90), d, 40 * i).scale([.72, .62, .64, .56, .56, .50, .52, .56, .52, .54, .5][i]).move(*(c0 + d * np.array([.74, .58, .50]))))
    for i in range(46):  # かすみ草と小花
        d = r.normal(size=3)
        d[1], d[2] = abs(d[1]) * .9, abs(d[2]) * 1.0 + .1
        d /= np.linalg.norm(d)
        p = c0 + d * np.array([.86, .72, .62]) * r.uniform(.98, 1.16)
        if i % 7 == 0:
            ms.append(_aim(_blossom(), d, r.uniform(0, 72)).scale(.14).move(*p))
        else:
            for _ in range(3):
                ms.append(sphere(r.uniform(.022, .036), 1, 12).move(*(p + r.normal(0, .045, 3))))
    for i in range(20):  # 葉
        a = r.uniform(-1.5, 1.5)
        d = np.array([math.sin(a), r.uniform(-.1, .7), .5 * abs(math.cos(a)) + .1])
        d /= np.linalg.norm(d)
        ms.append(_leaf().scale(.52, .52, .8).rot('x', 90 - 20).rot('z', r.uniform(-30, 30)).mat(2).rot('x', -90) if False else _aim(_leaf().scale(.46).mat(2).rot('x', -62), np.array([math.sin(a) * .6, .2, 1]), math.degrees(-a) * .9 + r.uniform(-20, 20)).move(*(c0 + d * [.80, .66, .52])))
    # 包み紙: 2重のひだ
    for j, (m, R1, y1, k) in enumerate(((3, 1.02, .34, 11), (4, .90, .50, 9))):
        a = np.linspace(0, TAU, 220, endpoint=False)
        u = np.linspace(0, 1, 40)
        U, A = np.meshgrid(u, a, indexing='ij')
        rad = .13 + (R1 - .13) * U ** .85
        rad = rad * (1 + .085 * U * np.cos(A * k + j) + .02 * U * np.cos(A * k * 3))
        lift = y1 + .10 * np.cos(A * k + j + 1) * 1 - .34 * np.cos(A) * 1.0
        y = -.72 + (lift + .72) * U
        P = np.stack([rad * np.sin(A), y, rad * np.cos(A) * .80], -1)
        ms.append(gridmesh(P, m, loop_v=True, crease=180))
    a = np.linspace(0, TAU, 160, endpoint=False)
    U, A = np.meshgrid(np.linspace(0, 1, 16), a, indexing='ij')
    rad = .14 + .24 * U
    rad = rad * (1 + .12 * np.cos(A * 9) * U)
    ms.append(gridmesh(np.stack([rad * np.sin(A), -.72 - .42 * U, rad * np.cos(A) * .8], -1), 3, loop_v=True, crease=180))
    # 結び目のリボン
    ms.append(ring(.165, .05, 5, 60, k=12).scale(1, .82, 1).rot('x', 90).move(0, -.72, 0))
    band = np.stack([np.cos(np.linspace(0, TAU, 16, endpoint=False)) * .018, np.sin(np.linspace(0, TAU, 16, endpoint=False)) * .105], 1)
    for s in (-1, 1):
        ms.append(tube(curve([(0, -.72, .17), (.20 * s, -.57, .30), (.40 * s, -.54, .28), (.43 * s, -.69, .24), (.24 * s, -.76, .27), (0, -.73, .18)], 60), 1, 5, sect=band))
        ms.append(tube(curve([(0, -.73, .18), (.10 * s, -.88, .28), (.20 * s, -1.04, .25), (.33 * s, -1.24, .30)], 40), 1, 5, sect=band * .85, twist=.7 * s))
    ms.append(sphere(.075, 6, 32).scale(1, .9, .7).move(0, -.72, .24))
    return join(ms)


@scene()
def prop_flowers(t, **k):
    q = TAU * t
    ms = [_bouquet().move(0, .10, 0).scale(.93).rot('y', 20 * math.sin(q))]
    r = np.random.default_rng(3)
    for i in range(9):  # 舞う花びら
        u = (t + i / 9) % 1
        s = r.uniform(.12, .17) * min(1, u * 7, (1 - u) * 7) + .001
        x0 = r.uniform(.82, 1.05) * (1 if i % 2 else -1)
        ms.append(_petal(0, .5).scale(s).rot('x', 360 * t + 40 * i).rot('y', 57 * i).move(x0 + .08 * math.sin(TAU * u + i), 1.0 - 2.0 * u, .35))
    M = [Mat('petal', '#FFFFFF', thru=.30), Mat('paint', '#FFFFFF', rough=.5, coat=.4), Mat('paint', '#3F8F5A', rough=.4, coat=.8, coat_rough=.1), Mat('petal', '#FFE3EE', thru=.45), Mat('petal', '#EBDCFF', thru=.5), Mat('paint', '#F0508E', rough=.35, coat=.9, coat_rough=.12), Mat('glass', rough=0, ior=1.7, disp=.04, absorb=(.1, 1.4, .5))]
    E = studio([(-40, 48, 46, 34, '#FFF6EA', 13, 2), (62, 14, 14, 80, '#FFFFFF', 6, 2), (-125, 10, 40, 70, '#FFC0E0', 4, 5), (130, 10, 40, 70, '#D0C8FF', 5, 5)], top=(.72, .66, .76), mid=(.38, .31, .38), low=(.22, .15, .20))
    a = render(join(ms), M, E, cam=(0, .5, 8), at=(0, -.03, 0), fov=17.4, depth=7, den=(3, 130, 12), **k)
    return finish(a, .98, 1.14, (.2, 2.4, .35), [(.36, .25, .12, pulse(t, 0, .26)), (.50, .70, .10, pulse(t, .5, .22))])


# ───────── 龍青のアクリルスタンド ─────────
@once
def _ryusei_art():
    """アプリの龍青の絵（assets/chara/ryusei_sticker.png）を、厚みのあるアクリルの前の面に置く。絵は変えない"""
    im = Image.open(os.path.join(HERE, '..', '..', 'assets', 'chara', 'ryusei_sticker.png')).convert('RGBA')
    pad = 40
    c = Image.new('RGBA', (im.width + pad * 2, im.height + pad * 2))
    c.paste(im, (pad, pad))
    a = np.asarray(c).astype(np.float32) / 255
    al, h, w = a[..., 3], *a.shape[:2]
    # ふちからの距離（画素）
    d = np.where(al > .5, 0, 99.).astype(np.float32)
    for _ in range(34):
        for dy, dx, s in ((0, 1, 1), (0, -1, 1), (1, 0, 1), (-1, 0, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414), (-1, -1, 1.414)):
            d = np.minimum(d, np.roll(d, (dy, dx), (0, 1)) + s)
    d = blur(d[..., None] - (blur(al[..., None], 1.0) - .5) * 1.0, 1.6)[..., 0]
    px = 1.92 / im.height  # 1画素の大きさ
    x0, y0 = w / 2, h / 2

    def f2(p):
        x, y = np.clip(p[:, 0] / px + x0, 0, w - 1.01), np.clip(y0 - p[:, 1] / px, 0, h - 1.01)
        i, j = y.astype(int), x.astype(int)
        u, v = x - j, y - i
        return ((d[i, j] * (1 - u) + d[i, j + 1] * u) * (1 - v) + (d[i + 1, j] * (1 - u) + d[i + 1, j + 1] * u) * v) * px
    H, W = h * px / 2, w * px / 2
    rim, dep, bev = .075, .17, .035

    def f(p):  # 絵のまわりを広めに囲む、透明の板
        q = f2(p[:, :2]) - rim + bev
        z = np.abs(p[:, 2]) - dep / 2 + bev
        return np.minimum(np.maximum(q, z), 0) + np.hypot(np.maximum(q, 0), np.maximum(z, 0)) - bev
    plate = sdf(f, (-W, -H, -.13), (W, H, .13), 190, 1)
    yy, xx = np.mgrid[0:h + 1, 0:w + 1]
    V = np.stack([(xx - .5 - x0 + .5) * px, (y0 - yy) * px, 0 * xx], -1).astype(np.float32)
    J = np.argwhere(al > .35)
    i, j = J[:, 0], J[:, 1]
    z = .089
    q = np.stack([V[i, j], V[i + 1, j], V[i + 1, j + 1], V[i, j + 1]], 1)
    q[..., 2] = z
    T = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    col = np.concatenate([a[i, j, :3]] * 2)
    col = np.where(col <= .04045, col / 12.92, ((col + .055) / 1.055) ** 2.4)
    art = Mesh(T, np.broadcast_to(np.array([0, 0, 1.0]), T.shape), 0, np.repeat(col[:, None], 3, 1))
    back = Mesh(T[:, ::-1] * [1, 1, -1] + [0, 0, 0], np.broadcast_to(np.array([0, 0, -1.0]), T.shape), 2)
    return art + back + plate


@once
def _shard():
    pl = [(math.cos(a), .0, math.sin(a), .26) for a in np.radians(np.arange(0, 360, 60))] + [(math.cos(a), .62, math.sin(a), .60) for a in np.radians(np.arange(0, 360, 60))] + [(math.cos(a), -.8, math.sin(a), .58) for a in np.radians(np.arange(0, 360, 60))]
    return polytope(pl, 3)


@scene(spp=81)
def st_ryusei(t, **k):
    q = TAU * t
    ms = [_ryusei_art().move(0, .17, 0).rot('y', 20 * math.sin(q))]
    # 台座: 深い青の円盤に、光る輪
    ms.append(lathe([(0, -1.10), (.56, -1.10), (.60, -1.07), (.60, -1.00), (.56, -.965), (.50, -.955), (0, -.955)], 4, 128, 30))
    ms.append(ring(.605, .014, 5, 128, k=10).rot('x', 90).move(0, -1.035, 0))
    ms.append(ring(.44, .011, 5, 128, k=10).rot('x', 90).move(0, -.952, 0))
    ms.append(ring(.575, .012, 6, 128, k=10).rot('x', 90).move(0, -.972, 0))
    for i in range(6):  # まわりを回る氷の結晶
        a = 60 * i + 60 * t
        ms.append(_shard().scale(.13).rot('z', 14).rot('y', 120 * t).move(.86 * math.sin(math.radians(a)), -.90 + .05 * math.sin(math.radians(a * 2)), .62 * math.cos(math.radians(a))))
    for i, (x, y, s) in enumerate(((-.86, .72, .30), (.92, .50, .24))):
        ms.append(_shard().scale(s * .7).rot('z', 12 - i * 26).rot('y', 60 * t + 20).move(x, y + .04 * math.sin(q + i * 2), -.1))
    E = studio([(-44, 46, 36, 28, '#FFFFFF', 11, 1.5), (58, 10, 10, 84, '#DCEBFF', 8, 1), (-122, 5, 36, 70, '#3FB4FF', 6, 4), (128, 8, 40, 66, '#5B7CFF', 6, 4), (0, 86, 90, 12, '#FFFFFF', 3, 4)], top=(.62, .66, .80), mid=(.30, .32, .42), low=(.12, .14, .24))
    M = [Mat('paint', '#FFFFFF', rough=.5, coat=.75, coat_rough=.03), Mat('glass', '#F2FAFF', rough=0, ior=1.45, disp=.03, absorb=(.35, .10, .02)), Mat('paint', '#0C1C4A', coat=1, coat_rough=.04), Mat('glass', rough=0, ior=1.55, disp=.05, absorb=(1.7, .42, .0)), Mat('paint', '#0B1A52', coat=1, coat_rough=.02), Mat('glow', emit=(.45, 2.4, 5.2)), SILVER(.10)]
    a = render(join(ms).rot('x', 5), M, E, cam=(0, 0, 8), at=(0, .01, 0), fov=17.4, depth=9, den=(2, 220, 14), **k)
    return finish(a, 1.14, 1.08, (.3, 1.8, .5), [(.27, .13, .12, pulse(t, 0, .26)), (.74, .80, .10, pulse(t, .5, .22))])
