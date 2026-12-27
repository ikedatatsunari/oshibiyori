"""お部屋の一覧・カードで見せる、小さな部屋（SSR・UR）。マイホームの中は room3d-parts がその場で描く"""
from scenes import *
from scenes import _cushion, _star3
from objects import BOX, _shard
from effects import light_rgba


def shell(ms, wall, floor, w=2.5):
    box = lambda a, b, c, x, y, z, m, bv=.03: ms.append(BOX(a, b, c, bv, m).move(x, y, z))
    box(2.5, 2.3, .12, 0, .05, -1.21, wall)
    ms.append(extrude([(-1.25, -1.15), (1.25, -1.15), (1.25, 1.15), (-1.25, 1.15)], .12, .03, wall, 40).rot('y', 90).move(-1.21, .05, 0))
    box(2.62, .14, 2.62, 0, -1.16, 0, floor, .04)
    return box


def crescent(m, z=1.0, d=.05):
    a, b = np.linspace(.62, TAU - .62, 60), np.linspace(TAU - 1.02, 1.02, 50)
    o = np.stack([np.cos(a), np.sin(a)], 1)
    c0 = (o[0][0] + .0)
    r1 = math.hypot(o[0][0] - .52, o[0][1])
    i0 = math.atan2(o[-1][1], o[-1][0] - .52) % TAU
    i1 = math.atan2(o[0][1], o[0][0] - .52)
    q = np.linspace(i0, i1, 50)[1:-1]
    p = np.concatenate([o, np.stack([.52 + r1 * np.cos(q), r1 * np.sin(q)], 1)])
    return extrude(p * z, d, d * .35, m, 90)


# ───────── 蒼夜の部屋 ─────────
@once
def _ryusei_room():
    ms = []
    box = shell(ms, 0, 1)
    # 夜空の大きな窓
    r = np.random.default_rng(3)
    yy, xx = np.mgrid[0:61, 0:61] / 60
    P = np.stack([-.18 + xx * 1.20, .92 - yy * 1.28, np.full_like(xx, -1.143)], -1)
    g = gridmesh(P, 2, crease=180)

    def sky(p):
        v = (p[:, 1] + .36) / 1.28
        n = noise3(np.c_[p[:, 0] * 3 + 5, p[:, 1] * 3 + 5, 0 * p[:, 0]], 8, 4)
        c = lin('#0A1A66') * v[:, None] + lin('#3E7BFF') * ((1 - v) ** 1.6)[:, None]
        return c * 1.4 + (np.exp(-((p[:, 1] - .3 - (p[:, 0] - .4) * .7) / .22) ** 2) * np.clip(.6 + n, 0, 1.4))[:, None] * lin('#8A7BFF') * 1.1
    ms.append(g.paint(sky))
    for _ in range(46):
        ms.append(sphere(r.uniform(.005, .013), 3, 8).move(r.uniform(-.14, .98), r.uniform(-.25, .88), -1.13))
    ms.append(sphere(.15, 3, 40).scale(1, 1, .12).move(.70, .60, -1.13))
    for x in (-.20, .42, 1.04):
        box(.045, 1.36, .07, x, .28, -1.12, 4, .012)
    for y in (-.38, .28, .94):
        box(1.29, .045, .07, .42, y, -1.12, 4, .012)
    # 青い光の線（天井・壁ぎわ・床のふち）
    for a, b in (((-1.13, 1.12, -1.13), (1.22, 1.12, -1.13)), ((-1.13, 1.12, -1.13), (-1.13, 1.12, 1.22)), ((-1.13, -1.07, -1.13), (1.25, -1.07, -1.13)), ((-1.13, -1.07, -1.13), (-1.13, -1.07, 1.25)), ((-1.13, 1.12, -1.13), (-1.13, -1.07, -1.13))):
        ms.append(tube(np.array([a, b]), .016, 5, 8))
    ms.append(crescent(5, .27, .05).rot('z', 24).rot('y', 90).move(-1.10, .46, .42))
    for y, z, s in ((.80, .02, .06), (.62, .84, .045), (.20, .06, .04)):
        ms.append(_star3().scale(s).mat(5).rot('y', 90).move(-1.10, y, z))
    # ベッド
    box(1.02, .20, 1.42, -.56, -.98, -.38, 4, .04), box(1.06, .62, .10, -.56, -.80, -1.08, 4, .04)
    box(.96, .17, 1.36, -.56, -.82, -.37, 7, .07)
    u, v = np.meshgrid(np.linspace(-1, 1, 40), np.linspace(-1, 1, 40), indexing='ij')
    q = np.stack([-.56 + u * .53, -.715 + .035 * np.cos(u * 7 + v * 3) * .5 - .16 * smooth(np.abs(u)) , -.10 + v * .44], -1)
    ms.append(gridmesh(q, 6, crease=180)), ms.append(gridmesh(q - [0, .03, 0], 6, crease=180))
    for x in (-.78, -.34):
        ms.append(_cushion().scale(.78, 1.05, .62).rot('x', 24).mat(7).move(x, -.66, -.86))
    # 棚とクリスタル
    box(.62, .05, .30, .82, -.55, -.98, 4, .012), box(.62, .05, .30, .82, -.86, -.98, 4, .012)
    for x in (.53, 1.11):
        box(.04, .56, .28, x, -.80, -.98, 4, .01)
    for x, h, s in ((.66, -.36, .19), (.80, -.42, .13), (.93, -.38, .17)):
        ms.append(_shard().scale(s).rot('y', x * 90).mat(8).move(x, h, -.96))
    # 丸いラグと台座の結晶
    ms.append(lathe([(0, 0), (.56, 0), (.58, .015), (.56, .035), (0, .035)], 6, 80).move(.62, -1.09, .42))
    ms.append(ring(.50, .010, 5, 90, k=8).rot('x', 90).move(.62, -1.052, .42))
    ms.append(lathe([(0, 0), (.21, 0), (.22, .04), (.17, .09), (0, .09)], 4, 60).move(.62, -1.06, .42))
    return join(ms)


def smooth(x):
    x = np.clip((x - .82) / .18, 0, 1)
    return x * x * (3 - 2 * x)


_iso = dict(cam=(6.2, 4.6, 6.2), at=(.02, -.10, .02), fov=24.4)


@scene(frames=36, size=320, spp=100, still=640)
def room_ryusei(t, **k):
    q = TAU * t
    ms = [_ryusei_room()]
    ms.append(_shard().scale(.44).rot('y', 60 * t).mat(8).move(.62, -.46 + .04 * math.sin(q), .42))
    for i in range(6):
        a = 60 * i + 60 * t
        ms.append(_shard().scale(.085).rot('z', 16).rot('y', 120 * t).mat(8).move(.62 + .40 * math.sin(math.radians(a)), -.62 + .06 * math.sin(math.radians(2 * a)), .42 + .40 * math.cos(math.radians(a))))
    r = np.random.default_rng(5)
    for i in range(22):  # ただよう光のつぶ
        u = (t + r.random()) % 1
        s = r.uniform(.010, .020) * math.sin(math.pi * u) + .0005
        ms.append(sphere(s, 5, 8).move(r.uniform(-1, 1.2), -1.0 + 1.9 * u, r.uniform(-.9, 1.2)))
    E = studio([(52, 44, 34, 34, '#BFD6FF', 7, 2), (-60, 30, 40, 60, '#5B8CFF', 4, 6)], top=(.26, .32, .62), mid=(.13, .17, .40), low=(.06, .08, .22))
    M = [Mat('paint', '#1B2F86', rough=.55, coat=.3, coat_rough=.3), Mat('paint', '#0E1C5C', coat=1, coat_rough=.05), Mat('glow', emit=(1.5, 1.5, 1.5)), Mat('glow', emit=(5, 5.6, 6.5)), Mat('paint', '#0A1338', coat=1, coat_rough=.08), Mat('glow', emit=(.5, 2.6, 6.0)), Mat('paint', '#2F5BE0', rough=.7), Mat('paint', '#DCE8FF', rough=.7), Mat('glass', rough=0, ior=1.55, disp=.05, absorb=(1.2, .30, .0), emit=(.06, .30, .62))]
    a = render(join(ms), M, E, depth=9, den=(3, 130, 12), **_iso, **k)
    return finish(a, 1.30, 1.10, (.42, 1.5, .5), [(.62, .47, .11, pulse(t, 0, .26)), (.30, .34, .09, pulse(t, .5, .22))])


# ───────── ステージ ─────────
@once
def _stage_room():
    ms = []
    box = shell(ms, 0, 1)
    # 舞台（2段の丸い台）と、ふちの光
    for R0, y, h in ((1.02, -1.09, .16), (.70, -.93, .13)):
        ms.append(lathe([(0, 0), (R0, 0), (R0 + .01, .01), (R0 + .01, h - .02), (R0 - .01, h), (0, h)], 2, 120, 30).move(-.10, y, -.10))
        ms.append(ring(R0 + .012, .016, 3, 120, k=10).rot('x', 90).move(-.10, y + h - .03, -.10))
        ms.append(ring(R0 + .012, .009, 4, 120, k=10).rot('x', 90).move(-.10, y + .03, -.10))
    # 奥の大きな星の電飾
    st = star_poly(5, .66, .5)
    for z, m, w in ((1.0, 3, .024), (.80, 4, .017), (.60, 3, .012)):
        p = np.concatenate([np.linspace(st[i], st[(i + 1) % 10], 12, endpoint=False) for i in range(10)]) * z
        ms.append(tube(np.c_[p, np.zeros(len(p))], w, m, 10, loop=True).move(.18, .30, -1.10))
    # 左の壁: 音の高さの光
    r = np.random.default_rng(4)
    for i in range(13):
        h = .16 + .50 * abs(math.sin(i * .9)) * r.uniform(.6, 1.1)
        for j in range(int(h / .062)):
            ms.append(BOX(.075, .042, .03, .008, 3 if j * .062 < .30 else 4 if j * .062 < .48 else 5, 20).rot('y', 90).move(-1.13, -.55 + j * .062, -.95 + i * .165))
    # 鉄骨と灯体
    def truss(a, b):
        a, b = np.array(a, float), np.array(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        s = np.cross(d, [0, 1, 0])
        for o in ((s * .05 + [0, .045, 0]), (s * -.05 + [0, .045, 0]), np.array([0, -.045, 0])):
            ms.append(tube(np.array([a + o, b + o]), .013, 6, 8))
        n = 13
        for i in range(n):
            p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            ms.append(tube(np.array([p + s * .05 + [0, .045, 0], q - [0, .045, 0]]), .008, 6, 6))
            ms.append(tube(np.array([p - s * .05 + [0, .045, 0], q - [0, .045, 0]]), .008, 6, 6))
    truss((-1.10, 1.08, -.72), (1.22, 1.08, -.72)), truss((-.80, 1.08, -1.10), (-.80, 1.08, 1.22))
    for x, y, z, m in LAMPS:
        ms.append(lathe([(0, .10), (.06, .10), (.075, .02), (.085, -.09), (0, -.09)][::-1], 6, 30, 30).move(x, y - .13, z))
        ms.append(sphere(.075, m, 20).scale(1, .35, 1).move(x, y - .225, z))
    # スピーカー
    for x, z in ((1.02, -.94), (-.98, .98)):
        for j in range(2):
            y = -.86 + j * .47
            box(.34, .45, .32, x, y, z, 2, .02)
            for h, s in ((-.09, .11), (.12, .06)):
                ms.append((ring(s, .012, 6, 40, k=8) + sphere(s * .92, 7, 30).scale(1, 1, .3)).rot('y', 0).move(x, y + h, z + .165))
    # マイクスタンド
    ms.append(lathe([(0, 0), (.15, 0), (.155, .015), (.14, .03), (.02, .045), (.014, .06), (.014, .66), (0, .66)], 8, 40, 30).move(-.10, -.80, -.02))
    mic = lathe([(0, -.17), (.024, -.17), (.036, .02), (.040, .04), (0, .05)], 7, 30) + sphere(.062, 6, 30).move(0, .085, 0) + ring(.052, .010, 8, 40, k=8).rot('x', 90).move(0, .045, 0)
    ms.append(mic.rot('z', -30).rot('y', -40).move(-.10, -.10, .0))
    return join(ms)


LAMPS = [(-.45, 1.05, -.72, 9), (.28, 1.05, -.72, 10), (.98, 1.05, -.72, 11), (-.80, 1.05, -.05, 10), (-.80, 1.05, .72, 11)]


def project(p, size):
    """画面のどこに見えるか"""
    c, a = np.array(_iso['cam'], float), np.array(_iso['at'], float)
    f = (a - c) / np.linalg.norm(a - c)
    r_ = np.cross(f, [0, 1, 0])
    r_ /= np.linalg.norm(r_)
    u = np.cross(r_, f)
    d = np.asarray(p, float) - c
    z = d @ f
    k = 1 / math.tan(math.radians(_iso['fov'] / 2))
    return (np.array([d @ r_ * k / z, -(d @ u) * k / z]) * .5 + .5) * size


@scene(frames=36, size=320, spp=100, still=640)
def room_stage(t, **k):
    q = TAU * t
    ms = [_stage_room()]
    r = np.random.default_rng(6)
    for i in range(34):  # 舞う紙吹雪
        u = (t + r.random()) % 1
        s = r.uniform(.026, .040) * min(1, u * 8, (1 - u) * 8) + .0005
        a, sp = r.uniform(0, 360), r.choice([1, 2])
        ms.append(BOX(1.5, 1, .06, .02, int(r.integers(12, 16)), 12).scale(s).rot('x', a + 360 * sp * t).rot('y', a * 2).move(r.uniform(-1, 1.15) + .08 * math.sin(TAU * u + a), 1.0 - 1.95 * u, r.uniform(-.9, 1.15)))
    E = studio([(52, 44, 34, 34, '#E8DCFF', 6, 2), (-60, 30, 40, 60, '#C06BFF', 4, 6)], top=(.28, .22, .46), mid=(.15, .10, .28), low=(.08, .05, .16))
    pk, bl, gd = (6, .9, 3.2), (.8, 2.6, 6.5), (6, 4.2, 1.6)
    pu = 1 + .22 * math.sin(q * 2)
    M = [Mat('paint', '#2A1A5E', rough=.5, coat=.4, coat_rough=.25), Mat('paint', '#170E3A', coat=1, coat_rough=.04), Mat('paint', '#120C2C', coat=1, coat_rough=.05), Mat('glow', emit=tuple(x * .75 * pu for x in pk)), Mat('glow', emit=tuple(x * .75 * (2 - pu) for x in bl)), Mat('glow', emit=gd), SILVER(.18), Mat('paint', '#08060F', coat=1, coat_rough=.1), GOLD(.12), Mat('glow', emit=pk), Mat('glow', emit=bl), Mat('glow', emit=gd), Mat('metal', (1, .70, .27), rough=.2), Mat('metal', (1, .35, .62), rough=.2), Mat('metal', (.35, .7, 1), rough=.2), Mat('metal', (.75, .5, 1), rough=.2)]
    a = finish(render(join(ms), M, E, depth=7, den=(3, 130, 12), **_iso, **k), 1.35, 1.12, (.42, 1.5, .5))
    # 灯体からのびる光の筋
    S = a.shape[0]
    y, x = np.mgrid[0:S, 0:S].astype(np.float32) + .5
    L = np.zeros((S, S, 3), np.float32)
    for i, (lx, ly, lz, m) in enumerate(LAMPS):
        p0 = project((lx, ly - .24, lz), S)
        p1 = project((-.10 + .75 * math.sin(q + i * 1.3), -.80, -.05 + .55 * math.cos(q + i * 1.9)), S)
        d = p1 - p0
        l = np.linalg.norm(d)
        d /= l
        u = ((x - p0[0]) * d[0] + (y - p0[1]) * d[1]) / l
        v = np.abs((x - p0[0]) * -d[1] + (y - p0[1]) * d[0]) / S
        w = .012 + .085 * np.clip(u, 0, 1.2)
        g = np.exp(-(v / w) ** 2) * np.clip(u * 30, 0, 1) * np.clip(1.12 - u, 0, 1) ** 1.1
        L += (g * .42)[..., None] * np.array({9: (1, .22, .60), 10: (.22, .55, 1), 11: (1, .74, .32)}[m])
    b = light_rgba(L, 1.0)
    al = b[..., 3:] * np.clip(a[..., 3:] * 1.2, 0, 1)
    oa = al + a[..., 3:] * (1 - al)
    c = 1 - (1 - a[..., :3]) * (1 - b[..., :3] * al)
    return glints(np.concatenate([c, oa], -1), [(.58, .30, .13, pulse(t, 0, .26)), (.42, .56, .09, pulse(t, .5, .22))])
