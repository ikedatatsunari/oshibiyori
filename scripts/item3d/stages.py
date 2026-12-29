"""ホームの推しの後ろの「ステージ」10種（SSR・UR）。形はすべて計算で作った自社制作。
1つのステージは、動かない絵（back）と、動く小物の絵、手前の絵（front）の重ね。どれも同じカメラで描くので、置き場所は絵の中の位置のまま。
単位は home.py と同じ: 窓の幅の半分=1。床が y=0、推しは z=-.44 のあたりに立つ。推しの体で |x|<.45 はほとんど隠れる"""
import kit
from home import *
from home import _mask
from objects import ell, rcone
from scenes import _star3

PAINT = lambda c, r=.35, coat=.8, cr=.06, **k: Mat('paint', c, rough=r, coat=coat, coat_rough=cr, **k)
GLOW = lambda *e: Mat('glow', emit=e)
rng = np.random.default_rng


def day(warm=1.0, k=1.0):
    return studio([(-38, 44, 50, 42, '#FFF6EA', 6.0 * k, 4), (48, 24, 26, 80, '#FFFFFF', 3.4 * k, 4), (150, 20, 60, 60, '#CFE0FF', 2.0 * k, 6), (0, -30, 160, 40, '#FFE4D0', .5, 10)], top=(1.0, .98, 1.02), mid=(.60, .57 * warm, .58 * warm), low=(.38, .33, .32))


def night(tint='#8FA0FF', k=1.0):
    return studio([(-42, 46, 44, 36, '#FFF2E0', 4.2 * k, 4), (60, 20, 24, 90, tint, 4.0 * k, 4), (-120, 10, 30, 90, '#FF9AD8', 2.6 * k, 5), (180, 30, 80, 60, tint, 2.0 * k, 6)], top=(.46, .46, .62), mid=(.26, .25, .38), low=(.18, .15, .24))


def around(m, n, f=None, a0=0., center=(0, 0, 0)):
    """m（+z 向き・半径こみ）を y 軸のまわりに n 個ならべる"""
    return join([(f(i, m) if f else m).rot('y', a0 + 360 * i / n) for i in range(n)]).move(*center)


def pbox(w, h, d, m=0):
    """角の立った箱（小さな窓・うすい板）"""
    v = np.array([(x, y, z) for x in (-w / 2, w / 2) for y in (-h / 2, h / 2) for z in (-d / 2, d / 2)])
    return flat(v, [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)], m)


def fan(poly, m=0, cup=0., th=0.):
    """まん中から見わたせる形の、うすい板（葉・花びら）"""
    P = np.asarray(poly, float)
    r = np.hypot(*P.T)
    rim = np.c_[P, cup * r ** 2]
    k = len(P)
    v = np.concatenate([[[0, 0, 0]], np.c_[P * .5, cup * r ** 2 * .25], rim])
    i = np.arange(k)
    j = (i + 1) % k
    f = np.concatenate([np.c_[0 * i, 1 + i, 1 + j], np.c_[1 + i, 1 + k + i, 1 + k + j], np.c_[1 + i, 1 + k + j, 1 + j]])
    return smooth(v, f, m, 180)


def cloud(blobs, m=0, seed=0, res=130, rough=.05):
    """もこもこの雲。blobs: (x, y, z, 半径)"""
    r = rng(seed)
    B = [b for b in blobs]
    for x, y, z, q in blobs:  # 大きな玉のまわりに、小さなこぶを付ける
        for _ in range(9):
            a, e = r.uniform(0, TAU), r.uniform(-.1, 1.35)
            k = q * r.uniform(.36, .58)
            B.append((x + math.cos(a) * math.cos(e) * q * .80, y + math.sin(e) * q * .74, z + math.sin(a) * math.cos(e) * q * .8, k))
    B = np.asarray(B, float)

    def f(p):
        q = p + .02 * np.stack([noise3(p * 5 + o, seed, 2) for o in (0, 9, 17)], 1)
        d = np.full(len(p), 9.)
        for x, y, z, r in B:
            d = smin(d, np.linalg.norm((q - [x, y, z]) * [1, 1.08, 1], axis=1) - r, .012)
        return d - rough * .5 * noise3(p * 9, seed + 1, 2)
    lo, hi = (B[:, :3] - B[:, 3:]).min(0) - .08, (B[:, :3] + B[:, 3:]).max(0) + .08
    return sdf(f, lo, hi, res, m)


# ───────── メリーゴーラウンド（UR） ─────────
@once
def _horse():
    """右（+x）を向いて駆ける木馬。0 体 1 金 2 鞍 3 たてがみ 4 目 5 花"""
    def body(p):
        q = p * [1, 1, 1]
        d = ell(q, (0, 0, 0), (.27, .150, .125))
        d = smin(d, ell(q, (.17, .02, 0), (.15, .155, .120)), .05)
        d = smin(d, ell(q, (-.18, .03, 0), (.14, .150, .125)), .05)
        d = smin(d, rcone(q, (.22, .07, 0), (.37, .34, 0), .115, .070), .05)
        d = smin(d, rcone(q, (.37, .36, 0), (.53, .235, 0), .078, .046), .03)
        d = smin(d, ell(q, (.545, .225, 0), (.045, .040, .038)), .02)
        s = p.copy()
        s[:, 2] = np.abs(s[:, 2])
        d = smin(d, rcone(s, (.350, .42, .035), (.345, .49, .045), .022, .006), .015)
        for hip, knee, foot, z in (((.20, -.06), (.36, -.15), (.33, -.32), .065), ((.19, -.08), (.27, -.24), (.12, -.30), -.065), ((-.21, -.05), (-.20, -.22), (-.36, -.32), .07), ((-.21, -.05), (-.30, -.19), (-.45, -.24), -.07)):
            d = smin(d, rcone(p, (*hip, z), (*knee, z), .078, .038), .04)
            d = smin(d, rcone(p, (*knee, z), (*foot, z), .036, .024), .02)
        return d
    ms = [sdf(body, (-.56, -.42, -.2), (.64, .56, .2), 150, 0)]
    for (kx, ky), (fx, fy), z in (((.36, -.15), (.33, -.32), .065), ((.27, -.24), (.12, -.30), -.065), ((-.20, -.22), (-.36, -.32), .07), ((-.30, -.19), (-.45, -.24), -.07)):
        k, f = np.array([kx, ky, z]), np.array([fx, fy, z])
        u = (f - k) / np.linalg.norm(f - k)
        ms.append(tube(np.array([f - u * .010, f + u * .050]), [.030, .040], 1, 14))
    # 鞍と、しき布
    shell = lambda g, x0, x1, y0: (lambda p: np.maximum(np.maximum(body(p) - g, np.maximum(x0 - p[:, 0], p[:, 0] - x1)), y0 - p[:, 1]))
    ms.append(sdf(shell(.016, -.17, .13, -.09), (-.2, -.13, -.2), (.16, .22, .2), 90, 2))
    ms.append(sdf(shell(.024, -.19, -.165, -.10), (-.22, -.14, -.2), (-.13, .22, .2), 90, 1))
    ms.append(sdf(shell(.024, .125, .15, -.10), (.1, -.14, -.2), (.18, .24, .2), 90, 1))
    ms.append(sdf(lambda p: smin(ell(p, (-.02, .155, 0), (.12, .030, .085)), ell(p, (-.115, .185, 0), (.032, .055, .075)), .03), (-.2, .08, -.12), (.14, .28, .12), 70, 5))
    # くつわ・胸の帯と、花
    ms.append(ring(1, .10, 1, 60, k=8).rot('y', 90).scale(.01, .066, .060).rot('z', -38).move(.485, .270, 0))
    ms.append(tube(np.array([[.485, .28, .058], [.40, .25, .085], [.25, .22, .115], [.10, .17, .10]]), .008, 1, 8))
    for x, y, z, s in ((.355, .405, .072, .034), (.30, .02, .118, .042), (.245, -.03, .125, .032), (-.02, .02, .150, .050), (-.27, .11, .118, .036)):
        for i in range(6):
            ms.append(sphere(s * .5, 6, 12).scale(1, 1, .55).move(math.cos(TAU * i / 6) * s * .62 + x, math.sin(TAU * i / 6) * s * .62 + y, z + .012))
        ms.append(sphere(s * .42, 1, 12).move(x, y, z + .022))
    ms.append(sphere(.0145, 4, 14).move(.432, .345, .064))
    # たてがみと尾
    r = rng(3)
    for i in range(22):
        u = i / 21
        a = np.array([.385 - .21 * u, .455 - .27 * u, 0])
        for z in (-.02, .03, .055):
            L = .15 + .05 * r.random()
            ms.append(tube(curve([a, a + [-.055, .015, z * .7], a + [-.09, -.06, z * 1.3], a + [-.07 - .04 * r.random(), -L, z * 1.6]], 16), np.array([.012, .024, .022, .004])[np.minimum((np.linspace(0, 1, 16) * 3.99).astype(int), 3)] * .9, 3, 8))
    for i in range(16):
        w = r.uniform(-.05, .05)
        ms.append(tube(curve([(-.30, .09, w * .2), (-.42, .15 + w * .5, w), (-.52, .02 + w, w * 1.4), (-.50, -.16 + w, w * 1.2), (-.57, -.25 + w * 1.5, w)], 26), np.interp(np.linspace(0, 1, 26), [0, .4, 1], [.018, .028, .003]), 3, 8))
    return join(ms)


def carousel_parts():
    C, R0 = -.95, 1.25
    P, G, CR, FL, BU, MI, PK, TE, DK = range(9)  # 桃 金 白 床 玉 鏡 濃い桃 青緑 紺
    M = [PAINT('#FF9EC2'), GOLD(.17), PAINT('#FFF6EA', .4), Mat('paint', '#FFFFFF', rough=.25, coat=1, coat_rough=.05), GLOW(5.5, 3.6, 1.5), SILVER(.06), PAINT('#E8447F'), PAINT('#4CC3C7'), PAINT('#3C2A70')]
    ms = []
    # 回る床
    ms.append(lathe([(0, .068), (R0 - .03, .068)][::-1], FL, 160, 30).paint(lambda q: np.where((((np.arctan2(q[:, 0], q[:, 2]) / TAU * 32).round().astype(int) + (np.hypot(q[:, 0], q[:, 2]) > .82)) % 2)[:, None] == 0, lin('#FFEFE0'), lin('#F7B9CC'))))
    ms.append(lathe([(R0 - .04, .0), (R0 + .02, 0), (R0 + .02, .015), (R0 - .01, .022), (R0 - .01, .050), (R0 + .02, .058), (R0 + .02, .074), (R0 - .04, .074)], G, 160, 30))
    ms.append(lathe([(R0 - .005, .020), (R0 - .005, .054)], PK, 160))
    ms.append(around(sphere(.013, BU, 12).move(0, .037, R0), 72))
    ms.append(lathe([(0, .10), (.46, .10), (.475, .092), (.48, .068)][::-1], CR, 120, 30).move(0, 0, .51)), ms.append(ring(.478, .010, G, 120, k=10).rot('x', 90).move(0, .088, .51))
    # まん中の柱: 鏡の板と金の柱
    for i in range(8):
        a = 45 * i + 22.5
        pan = [BOX(.27, .66, .03, .008, CR, 60).move(0, .60, .37), BOX(.20, .52, .02, .008, MI, 60).move(0, .60, .387)]
        o = np.array([[-.1, -.26], [.1, -.26], [.1, .26], [-.1, .26]])
        pan.append(tube(np.c_[o * [1.06, 1.02], np.full(4, .398)] + [0, .60, 0], .010, G, 8, loop=True))
        pan.append(extrude(heart_poly(.12), .03, .012, PK, 30, puff=.01).move(0, .97, .392))
        ms.append(join(pan).rot('y', a)), ms.append(tube(np.array([[0, .07, .415], [0, 1.2, .415]]), .020, G, 12).rot('y', a + 22.5))
    ms.append(lathe([(.40, .07), (.46, .07), (.46, .16), (.41, .19), (.41, .22), (0, .22)], PK, 80, 30)), ms.append(lathe([(.41, 1.0), (.44, 1.03), (.52, 1.14), (.60, 1.24)], CR, 80, 40))
    # 屋根
    prof = curve([(R0 + .06, 1.265, 0), (.98, 1.38, 0), (.58, 1.51, 0), (.25, 1.63, 0), (.07, 1.76, 0)], 40)[:, :2]
    st = lambda q: np.where(((np.arctan2(q[:, 0], q[:, 2]) / TAU * 24 + .5).astype(float) % 2 // 1)[:, None] == 0, lin('#FF8DB6'), lin('#FFF6EA'))
    ms.append(lathe(prof, FL, 384, 60).paint(st))
    for i in range(24):  # 屋根の金の骨
        q = np.stack([0 * prof[:, 0], prof[:, 1] + .006, prof[:, 0]], 1)
        ms.append(tube(q, .0075, G, 8).rot('y', (i + .5) * 15 - 15 / 2 * 0))
    ms.append(lathe([(.0, 1.262), (R0 + .05, 1.262)], CR, 120)), ms.append(ring(R0 + .055, .022, G, 200, k=12).rot('x', 90).move(0, 1.268, 0))
    for r, n in ((.72, 30), (.98, 40)):
        ms.append(around(sphere(.017, BU, 10).move(0, 1.248, r), n)), ms.append(ring(r, .010, G, 120, k=8).rot('x', 90).move(0, 1.258, 0))
    # たれ飾り
    N = 24
    W = 2 * (R0 + .06) * math.tan(math.pi / N)
    a = np.linspace(np.pi, 0, 26)[1:-1]
    sc = np.concatenate([[(-W / 2, 0), (-W / 2, -.10)], np.stack([np.cos(a) * W / 2, -.10 - np.sin(a) * .085], 1), [(W / 2, -.10), (W / 2, 0)]])
    pan = extrude(sc, .024, .009, 0, 70)
    edge = tube(np.c_[sc[1:-1], np.full(len(sc) - 2, .014)], .010, G, 8)
    he, stt = extrude(heart_poly(.115), .03, .013, PK, 34, puff=.012), _star3().scale(.062).mat(G)
    for i in range(N):
        d = [pan.mat(PK if i % 2 else CR), edge, (stt if i % 2 else he).move(0, -.085, .020), sphere(.019, BU, 14).move(0, -.200, .012), sphere(.012, G, 10).move(-W / 2, -.105, .02)]
        ms.append(join(d).move(0, 1.268, R0 + .058).rot('y', i * 15))
    ms.append(around(sphere(.0175, BU, 12).move(0, 1.30, R0 + .062), 60))
    # てっぺん
    ms.append(lathe([(.10, 2.0), (.12, 2.02), (.09, 2.05), (.05, 2.06), (.075, 2.10), (.05, 2.15), (0, 2.16)], G, 40, 40).move(0, -.28, 0))
    ms.append(_star3().scale(.075).mat(G).move(0, 1.875, 0))
    base = join(ms).move(0, 0, C)
    # 木馬
    H, gold = _horse(), 1
    def horse(x, z, y, yaw, s, side):
        h = H.scale(s).rot('y', yaw).move(x, y, z)
        pole = tube(np.stack([np.full(260, x), np.linspace(-.42 * s + y - .02, 1.27, 260), np.full(260, z)], 1), .017, gold, 10, sect=star_poly(6, 1, .72), twist=60)
        return h + pole
    MH = lambda body, mane, saddle: [PAINT(body, .3, 1, .04), GOLD(.17), PAINT(saddle, .35, 1), PAINT(mane, .4, .8, .1), PAINT('#2A1838', .2, 1, .01), PAINT('#FFF3E0'), PAINT('#FF6FA5')]
    L = [('back', base, M)]
    L.insert(1, ('horse-l2', horse(-.66, -1.42, .66, 18, .62, -1), MH('#FFE7C2', '#C98A4A', '#8A63D8')))
    L.insert(2, ('horse-r2', horse(.66, -1.42, .62, 162, .62, 1), MH('#FFE7C2', '#C98A4A', '#8A63D8')))
    L.append(('horse-l', horse(-.735, -.50, .56, 40, .80, -1), MH('#FFFDFC', '#FF9CC4', '#38B6C4')))
    L.append(('horse-r', horse(.735, -.50, .50, 140, .80, 1), MH('#FFFDFC', '#B79CF5', '#E8447F')))
    return L, day()


# ───────── 天使の翼（UR） ─────────
def feather(L, W, m=0, bend=.10, seed=0, tip=.55):
    """根もとが原点、先が +x の羽根。羽軸と、細かなすじ"""
    u, v = np.meshgrid(np.linspace(0, 1, 46), np.linspace(-1, 1, 23), indexing='ij')
    prof = np.clip(u * 7, 0, 1) ** .7 * (1 - np.clip((u - tip) / (1 - tip), 0, 1) ** 2.4) ** .5
    w = W * prof * np.where(v > 0, 1.0, .72)
    x = L * (u + .035 * np.abs(v) * (1 - u) * 1.6)
    y = v * w + bend * L * u ** 2
    z = .16 * W * (1 - v * v) + .012 * W * np.sin((u * 26 + np.abs(v) * 5) * TAU * .9) * np.abs(v) - .10 * L * u ** 2
    g = gridmesh(np.stack([x, y, z], -1), m, crease=180)
    s = np.linspace(0, .96, 24)
    shaft = tube(np.stack([L * s, bend * L * s ** 2, .17 * W - .10 * L * s ** 2 + .002], 1), np.interp(s, [0, 1], [.075 * W, .012 * W]), m, 8)
    return g + shaft


def wing():
    """右の翼（左は裏返し）。0 白い羽 1 金"""
    r = rng(5)
    arm = curve([(.06, .74, 0), (.20, 1.12, 0), (.42, 1.40, 0), (.66, 1.47, 0)], 60)
    ms = []
    A = lambda t: arm[int(round(np.clip(t, 0, 1) * 59))]
    # 奥の列ほど長い
    rows = [  # 本数, 長さ(根もと→まん中→先), 幅, 向き(根もと→先), z, 色
        (17, (.40, .78, .60), .070, (-100, -52, 14), -.06, ('#F4F8FF', '#4F86F0')),
        (17, (.30, .54, .42), .066, (-104, -58, 8), -.02, ('#FFFFFF', '#9A7BF0')),
        (18, (.20, .33, .27), .056, (-110, -64, 2), .025, ('#FFFFFF', '#FF9CCB')),
        (18, (.12, .19, .16), .046, (-114, -70, -4), .060, ('#FFFFFF', '#FFD98A')),
    ]
    for k, (n, Ls, W, an, z, cols) in enumerate(rows):
        c0, c1 = lin(cols[0]), lin(cols[1])
        for i in range(n):
            t = (i + .5 * (k % 2)) / (n - 1)
            L, a = np.interp(t, [0, .55, 1], Ls), np.interp(t, [0, .5, 1], an) + r.uniform(-1.6, 1.6)
            f = feather(L, W * (1 - .15 * t), 0, bend=-.10)
            f = f.paint(lambda q, L=L: c0 + (c1 - c0) * (np.clip(q[:, :1] / L - .35, 0, 1) / .65) ** 1.1)
            p = A(t)
            ms.append(f.rot('x', r.uniform(-6, 6)).rot('z', a).move(p[0], p[1], z + .0016 * i + r.uniform(-.004, .004)))
    # 骨の上の、小さな羽
    for i in range(70):
        t = r.random()
        p = A(t)
        ms.append(feather(.085, .034, 0, -.1).rot('z', np.interp(t, [0, .5, 1], [-120, -78, -14]) + r.uniform(-18, 18)).move(p[0] + r.uniform(-.012, .012), p[1] + .022 - r.uniform(0, .05), .085 + r.uniform(0, .015)))
    # 金の飾り: 翼のふちをたどるつると、しずく
    ms.append(tube(arm + [0, .030, .085], np.interp(np.linspace(0, 1, 60), [0, .5, 1], [.010, .017, .006]), 1, 12))
    for i, t in enumerate(np.linspace(.12, .97, 9)):
        p = A(t)
        ms.append(sphere(.017 if i % 2 else .024, 2 if i % 2 == 0 else 1, 18).move(p[0], p[1] + .032, .100))
        if i % 2 == 0:
            ms.append(ring(.028, .006, 1, 30, k=8).move(p[0], p[1] + .032, .098))
    return join(ms).move(0, 0, -.62)


def mirror(m):
    q = Mesh(m.v * [-1, 1, 1], m.n * [-1, 1, 1], m.m, m.c)
    return Mesh(q.v[:, ::-1], q.n[:, ::-1], q.m, q.c[:, ::-1])


def wings_parts():
    W = [Mat('petal', '#FFFFFF', rough=.5, thru=.22), GOLD(.15), Mat('paint', '#FFFFFF', rough=.2, coat=1, coat_rough=.02, film=420)]
    R_ = wing()
    # 天窓: 金の枠に色ガラスの花の窓（推しの後ろの光の輪になる）
    WR = .72
    win = [ring(WR, .030, 1, 200, k=16), ring(WR - .055, .010, 1, 200, k=10), ring(.47, .014, 1, 160, k=10), ring(.20, .014, 1, 100, k=10)]
    pane = lambda q, a: (lambda r_: np.clip(.55 + .55 * r_ + .16 * noise3(q * 13, 4, 3), .2, 1.6)[:, None] * a)(np.hypot(q[:, 0], q[:, 1]))
    def sector(r0, r1, a0, a1, c, z=0.):
        a, r_ = np.meshgrid(np.linspace(a0, a1, 16), np.linspace(r0, r1, 10), indexing='ij')
        g = gridmesh(np.stack([np.cos(a) * r_, np.sin(a) * r_, np.full(a.shape, z)], -1), 3, crease=180)
        return g.paint(lambda q: pane(q, lin(c)))
    n = 16
    for i in range(n):
        a = TAU * i / n
        win.append(sector(.47, WR, a, a + TAU / n, ('#2F6BE8', '#7A4BE0')[i % 2]))
        win.append(sector(.20, .47, a, a + TAU / n, ('#FF7FBE', '#58B8FF')[i % 2]))
        d = np.array([math.cos(a), math.sin(a)])
        win.append(tube(np.array([[*(d * .20), .0], [*(d * (WR - .01)), .0]]), .009, 1, 10))
        m = a + TAU / n / 2
        k = np.array([math.cos(m), math.sin(m)])
        win.append(ring(.052, .009, 1, 40, k=8).move(*(k * .57), .004)), win.append(lathe([(0, .012), (.046, .0)][::-1], 3, 30).rot('x', 90).move(*(k * .57), .004).paint(lambda q: np.tile(lin('#FFD76A') * 1.25, (len(q), 1))))
        t = np.linspace(0, np.pi, 16)
        o = np.array([-k[1], k[0]])
        win.append(tube(np.c_[k * .36 + np.cos(t)[:, None] * o * .066 + np.sin(t)[:, None] * k * .07, np.full(16, .004)], .007, 1, 8))
    win.append(sector(0, .20, 0, TAU, '#FFE08A'))
    for i in range(32):
        big = i % 2 == 0
        win.append(extrude([(-.016, 0), (0, -.02), (.016, 0), (0, .10 if big else .055)], .02, .006, 1, 24).move(0, WR + .028, 0).rot('z', i * 11.25))
        win.append(sphere(.014, 2, 12).move(0, WR, .030).rot('z', i * 11.25))
    halo = join(win).move(0, .90, -1.05)
    W.append(Mat('paint', '#FFFFFF', rough=.12, coat=1, coat_rough=.02, emit=(.42, .42, .42)))
    # 大理石の段と柱
    M = [Mat('paint', '#FFFFFF', rough=.25, coat=1, coat_rough=.05), GOLD(.17), Mat('petal', '#FFFFFF', rough=.8, thru=.12), Mat('paint', '#FFFFFF', rough=.2, coat=1, coat_rough=.02, film=420), PAINT('#9FC3FF')]
    tint = lambda q: lin('#A9B8F2') + (lin('#FFF6FA') - lin('#A9B8F2')) * np.clip((q[:, 1:2] + .14 + .05 * noise3(q * 5, 3, 2)[:, None]) / .24, 0, 1)
    vein = lambda q: (np.array([.93, .92, .95]) * (1 - .30 * np.clip(1 - np.abs(noise3(q * 3.2, 7, 4)) * 9, 0, 1)[:, None] * [1.1, .9, .6]))
    st = []
    for y, r, h in ((-.04, .80, .055), (.015, .64, .05), (.062, .49, .045)):
        st.append(lathe([(0, y + h), (r - .015, y + h), (r, y + h - .012), (r, y + .012), (r + .012, y), (0, y)][::-1], 0, 140, 30).paint(vein))
        st.append(ring(r + .002, .008, 1, 140, k=8).rot('x', 90).move(0, y + h - .018, 0))
    st = join(st).move(0, -.03, -.44)
    def column(x, h, z):
        a = np.linspace(0, TAU, 160, endpoint=False)
        sect = np.stack([np.cos(a), np.sin(a)], 1) * (1 - .07 * np.abs(np.sin(a * 8)) ** .6 * 1.0)[:, None]
        q = [tube(np.array([[0, .06, 0], [0, h * .5, 0], [0, h, 0]]), [.085, .083, .074], 0, 160, sect=sect).paint(vein)]
        for y0, rr in ((.0, .125), (.035, .108)):
            q.append(lathe([(0, y0), (rr, y0), (rr + .006, y0 + .015), (rr, y0 + .032), (0, y0 + .032)], 0, 60, 40))
        q.append(ring(.090, .013, 1, 60, k=10).rot('x', 90).move(0, .078, 0)), q.append(ring(.080, .012, 1, 60, k=10).rot('x', 90).move(0, h - .01, 0))
        q.append(lathe([(0, 0), (.078, 0), (.11, .05), (.125, .07), (.125, .095), (0, .095)], 0, 60, 30).move(0, h, 0))
        for s in (-1, 1):  # うずまき
            t = np.linspace(0, 2.2 * TAU, 60)
            q.append(tube(np.stack([s * (.105 + .036 * (1 - t / t[-1] * .85) * np.cos(t)), h + .045 + .036 * (1 - t / t[-1] * .85) * np.sin(t), np.full(60, .105)], 1), .010, 1, 8))
        q.append(sphere(.075, 3, 40).move(0, h + .165, 0)), q.append(lathe([(.05, 0), (.045, .02), (.03, .03)], 1, 30).move(0, h + .09, 0))
        return join(q).move(x, 0, z)
    st = st + column(-.90, .40, -.42) + column(.90, .40, -.42)
    r = rng(8)
    bl = [(x, -.02 + .05 * r.random(), -.62 - .25 * r.random(), .12 + .06 * r.random()) for x in np.linspace(-1.05, 1.05, 15)]
    back = cloud(bl, 2, 3, 190).paint(tint)
    fr = [(s * x, y, z, q) for s in (-1, 1) for x, y, z, q in ((1.00, -.02, -.10, .12), (.86, .02, -.06, .095), (.72, -.03, -.04, .10), (.60, -.02, .00, .075), (.47, -.055, .03, .075), (.33, -.075, .05, .065), (.93, .09, -.16, .07))] + [(x, -.135, .05, .062) for x in np.linspace(-.30, .30, 8)]
    front = cloud(fr, 2, 5, 190).paint(tint)
    sky = day(1.05, .82)
    return [('halo', halo, W), ('wing-l', mirror(R_), W), ('wing-r', R_, W), ('back', st + back, M), ('front', front, M)], sky


# ───────── 紅葉の鳥居（SSR） ─────────
@once
def _maple():
    """もみじの葉（先が +y、大きさ1）"""
    q = []
    for a, L in ((0, 1.), (42, .92), (84, .74), (124, .46)):
        for s in ((1, -1) if a else (1,)):
            q.append((s * a, L))
    q.sort()
    P = []
    for i, (a, L) in enumerate(q):
        for da, k in ((-12, .52), (-8, .62), (-6.5, .60), (0, 1.0), (6.5, .60), (8, .62), (12, .52)):
            t = math.radians(a + da)
            P.append((math.sin(t) * L * k, math.cos(t) * L * k))
        if i < len(q) - 1:
            t = math.radians((a + q[i + 1][0]) / 2)
            P.append((math.sin(t) * .27, math.cos(t) * .27))
    P.append((0, -.12))
    return fan(P[::-1], 0, -.22) + tube(np.array([[0, -.1, 0], [.02, -.35, -.02], [.05, -.62, -.10]]), [.022, .017, .012], 0, 6)


REDS = ['#E8331E', '#F2571F', '#F98A1E', '#D41F2A', '#FFB52E', '#C4182E']


def leaves(pts, size, seed, up=.35):
    r = rng(seed)
    m, out = _maple(), []
    for p in pts:
        c = lin(REDS[r.choice(6, p=[.26, .24, .17, .16, .09, .08])]) * r.uniform(.85, 1.1)
        out.append(m.scale(size * r.uniform(.7, 1.2)).rot('z', r.uniform(-180, 180)).rot('x', r.uniform(-55, 40)).rot('y', r.uniform(-50, 50)).move(*p).paint(lambda q, c=c: np.tile(c, (len(q), 1))))
    return join(out)


def bough(side, seed):
    """上から差しかかる枝と葉"""
    r = rng(seed)
    main = curve([(1.03, .98, -.42), (1.0, 1.18, -.26), (.86, 1.36, -.12), (.64, 1.47, -.04), (.44, 1.50, .0)], 50)
    ms, pts = [tube(main, np.linspace(.034, .008, 50), 1, 10)], []
    for i in range(6, 50, 3):
        a = r.uniform(-1, 1)
        d = np.array([-.10 + .08 * a, r.uniform(-.16, .10), r.uniform(-.10, .16)]) * 1.5
        q = curve([main[i], main[i] + d * .5 + [0, .02, 0], main[i] + d], 12)
        ms.append(tube(q, np.linspace(.010, .003, 12), 1, 6))
        for k in q[3:]:
            pts += [k + r.normal(0, .036, 3) for _ in range(4)]
        pts += [main[i] + r.normal(0, .045, 3) for _ in range(3)]
    pts = [p for p in pts if p[0] < 1.0 and p[1] < 1.60]
    m = join(ms)
    lv = leaves(pts, .060, seed + 1)
    m = Mesh(m.v, m.n, m.m, np.tile(np.array(lin('#4A2E22'), np.float32), (*m.v.shape[:2], 1))) + lv.mat(0)
    return m if side > 0 else mirror(m)


def torii_parts():
    RD, BK, G, ST, MO, GR, GL, PA, RP, WD = range(10)  # 朱 黒 金 石 月 苔 灯り 紙 縄 木
    M = [PAINT('#E23A1B', .32, 1, .06), PAINT('#1D1A22', .3, 1, .06), GOLD(.18), Mat('paint', '#FFFFFF', rough=.8), Mat('glow', '#FFFFFF', emit=(1.25, 1.0, .62)), Mat('paint', '#FFFFFF', rough=.9), GLOW(5.0, 2.9, 1.1), Mat('petal', '#FFFDF8', rough=.6, thru=.3), Mat('paint', '#E6C98C', rough=.8), Mat('paint', '#FFFFFF', rough=.35, coat=.7)]
    ms = []
    z0 = -.72
    # 柱
    for s in (-1, 1):
        ms.append(tube(np.array([[s * .93, .02, z0], [s * .87, 1.44, z0]]), [.077, .070], RD, 48))
        ms.append(lathe([(0, .0), (.115, 0), (.112, .10), (.095, .125), (0, .125)], BK, 60, 30).move(s * .93, .02, z0))
        for y, x in ((1.17, .882), (.25, .921)):
            ms.append(lathe([(.082, -.02), (.088, -.012), (.088, .012), (.082, .02)], G, 60).move(s * x, y, z0))
        ms.append(BOX(.05, .10, .30, .01, BK, 40).move(s * .895, 1.20, z0))  # くさび
    # 笠木（反り上がる）と、その上の黒い屋根
    def beam(w, h, d, y, sweep, m, bev=.012):
        x = np.linspace(-w, w, 90)
        yy = y + sweep * (np.abs(x) / w) ** 2.6
        k = d / 2
        sect = np.array([(-h / 2, -k + bev), (-h / 2 + bev, -k), (h / 2 - bev, -k), (h / 2, -k + bev), (h / 2, k - bev), (h / 2 - bev, k), (-h / 2 + bev, k), (-h / 2, k - bev)])
        P = np.stack([np.c_[np.full(90, 0) + x, yy + a, np.full(90, z0 + b)] for a, b in sect], 1)
        P = np.concatenate([np.repeat(P[:1].mean(1, keepdims=True), 8, 1), P, np.repeat(P[-1:].mean(1, keepdims=True), 8, 1)])
        return gridmesh(P, m, loop_v=True, crease=30)
    ms += [beam(1.13, .085, .19, 1.455, .070, RD), beam(1.19, .080, .24, 1.535, .080, RD), beam(1.225, .038, .32, 1.592, .088, BK), beam(1.02, .100, .10, 1.20, 0, RD)]
    ms.append(beam(1.226, .010, .325, 1.569, .088, G, .003))
    # 額
    ms.append(BOX(.22, .27, .05, .015, G, 50).move(0, 1.345, z0 + .10)), ms.append(BOX(.17, .22, .05, .01, BK, 50).move(0, 1.345, z0 + .112)), ms.append(extrude(heart_poly(.11), .03, .012, G, 40, puff=.01).move(0, 1.345, z0 + .145))
    # しめ縄と紙垂
    q = np.linspace(-.80, .80, 120)
    rope = np.stack([q, 1.12 - .10 * (1 - (q / .80) ** 2), np.full(120, z0 + .13)], 1)
    ms.append(tube(rope, np.interp(np.abs(q), [0, .8], [.050, .022]), RP, 30, sect=star_poly(3, 1.05, .82), twist=TAU * 7))
    for x in (-.60, -.36, .36, .60):
        y = 1.12 - .10 * (1 - (x / .80) ** 2) - .03
        zig = [(0, 0), (.055, 0), (.055, -.06), (.085, -.06), (.085, -.125), (.115, -.125), (.115, -.20), (.050, -.20), (.050, -.135), (.022, -.135), (.022, -.07), (0, -.07)]
        ms.append(extrude(np.array(zig) - [.05, 0], .008, .003, PA, 50).move(x, y, z0 + .17))
    # 月
    ms.append(lathe([(0, .0), (.70, 0)], MO, 140).rot('x', 90).move(0, .92, -1.7).paint(lambda q: (1 - .34 * np.clip(noise3(np.c_[q[:, :2] * 2.4, q[:, 2:] * 0], 11, 4), 0, 1) - .25 * (np.hypot(q[:, 0], q[:, 1] - .92) / .7) ** 3)[:, None] * np.array([1, .90, .62])))
    ms.append(ring(.70, .012, G, 160, k=10).move(0, .92, -1.69))
    # 金の雲（重なった丸い帯）
    def kumo(x, y, z, w, s=1.0):
        q = []
        for dx, dy, L, h in ((0, 0, w, .062), (.10, .062, w * .62, .055), (-.14, -.058, w * .60, .050)):
            q.append(extrude(rrect(L, h * 1.05, h * .52, 12), .05, .018, G, 90).move(dx, dy, .01 * len(q)))
        return join(q).scale(s, 1, 1).move(x, y, z)
    ms += [kumo(-.98, .80, -1.45, .62), kumo(1.00, .66, -1.5, .66, -1), kumo(-.80, .42, -1.55, .50, -1), kumo(.86, 1.02, -1.6, .40)]
    # 島: 石だたみと苔と段
    top = lambda x, z: .02 + .05 * np.exp(-((np.abs(x) - .95) / .28) ** 2) + .015 * noise3(np.stack([x * 4, 0 * x, z * 4], -1).reshape(-1, 3), 2, 3).reshape(x.shape)
    a, r_ = np.meshgrid(np.linspace(0, TAU, 200, endpoint=False), np.linspace(0, 1, 60), indexing='ij')
    ex = 1 + .05 * np.sin(a * 5 + 1) + .04 * np.sin(a * 9)
    X, Z = 1.08 * r_ * np.cos(a) * ex, .66 * r_ * np.sin(a) * ex - .62
    Y = top(X, Z) * (1 - r_ ** 8) - .045 * r_ ** 10
    gm = gridmesh(np.stack([X, Y, Z], -1)[::-1], GR, loop_u=True, crease=180)
    ms.append(gm.paint(lambda q: lin('#4F7A34') * (1 + .35 * noise3(q * 14, 5, 3))[:, None] + np.array([.03, .02, 0]) * np.clip(noise3(q * 5, 9, 2), 0, 1)[:, None]))
    X, Z = 1.08 * np.cos(a) * ex, .66 * np.sin(a) * ex - .62
    d = r_
    rock = gridmesh(np.stack([X * (1 - .10 * d), -.045 - .085 * d, Z * (1 - .10 * d)], -1), ST, loop_u=True, crease=180)
    ms.append(rock.warp(lambda q: q + .025 * np.stack([noise3(q * 7 + o, 4, 3) for o in (0, 5, 9)], 1)).paint(lambda q: lin('#8B8496') * (.9 + .3 * noise3(q * 10, 6, 3))[:, None]))
    r = rng(12)
    ms.append(lathe([(0, .078), (.47, .078), (.485, .070), (.49, .03), (.50, .0), (0, 0)][::-1], ST, 120, 30).move(0, 0, -.44).paint(lambda q: lin('#C9C3CF') * (1 + .12 * noise3(q * 16, 3, 3))[:, None]))
    ms.append(ring(.485, .007, G, 120, k=8).rot('x', 90).move(0, .074, -.44))
    for x, z, s in ((-.24, .10, .10), (.20, .11, .095), (-.63, -.14, .10), (.63, -.14, .10), (-.55, .02, .07), (.52, .03, .075)):  # 飛び石
        n = 9
        aa = np.linspace(0, TAU, n, endpoint=False)
        k = 1 + r.uniform(-.14, .14, n)
        ms.append(extrude(curve(np.stack([np.cos(aa) * k * s, np.sin(aa) * k * s * .72, 0 * aa], 1), 40, loop=True)[:, :2], .05, .016, ST, 50).rot('x', -90).move(x, .015, z).paint(lambda q: lin('#B9B3C2') * (1 + .16 * noise3(q * 18, 8, 3))[:, None]))
    # 石灯ろう
    for s in (-1, 1):
        t = [lathe([(0, 0), (.10, 0), (.105, .03), (.07, .05), (.045, .07), (.042, .20), (.06, .225), (.10, .25), (.10, .275), (0, .275)], ST, 6, 20).rot('y', 30)]
        t += [BOX(.022, .10, .022, .004, ST, 30).move(sx * .052, .325, sz * .052) for sx in (-1, 1) for sz in (-1, 1)]
        t.append(sphere(.040, GL, 20).move(0, .322, 0))
        t.append(lathe([(0, .375), (.13, .375), (.142, .392), (.09, .420), (.035, .455), (.03, .465), (.040, .485), (.028, .515), (0, .535)], ST, 6, 20).rot('y', 30))
        ms.append(join(t).scale(1.0).move(s * .93, .05, -.12).paint(lambda q: lin('#B4AEBC') * (1 + .16 * noise3(q * 15, 13, 3))[:, None]))
    b = join(ms)
    # 地面の落ち葉
    P = []
    while len(P) < 80:
        x, z = r.uniform(-1.05, 1.05), r.uniform(-.85, .0)
        if (x / 1.08) ** 2 + ((z + .62) / .66) ** 2 < .92 and not (abs(x) < .46 and z > -.9):
            P.append((x, float(top(np.array([x]), np.array([z]))[0]) + .012, z))
    lv = join([leaves([p], .042, 40 + i).rot('x', 0) for i, p in enumerate(P)])
    M.append(Mat('petal', '#FFFFFF', rough=.5, thru=.35))
    fl = lv.mat(10)
    return [('back', b + fl, M), ('bough-l', bough(-1, 21), [M[10], M[10]]), ('bough-r', bough(1, 33), [M[10], M[10]])], day(.95)


# ───────── 宝石箱のオルゴール（UR） ─────────
def gear(R0, n, w, m=0, spokes=5, hole=.62):
    """歯車（正面 +z）"""
    a = np.linspace(0, TAU, n * 12, endpoint=False)
    k = np.clip(np.sin(a * n) * 2.4, -1, 1)
    out = np.stack([np.cos(a), np.sin(a)], 1) * (R0 * (1 + .075 * k))[:, None]
    q = np.stack([np.cos(a), np.sin(a)], 1)
    r1 = R0 * hole * 1.22
    b = w * .18
    P = np.stack([np.c_[q * r1, np.full(len(a), -w / 2)], np.c_[out, np.full(len(a), -w / 2)], np.c_[out, np.full(len(a), w / 2 - b)], np.c_[out * .985, np.full(len(a), w / 2)], np.c_[q * r1 * 1.05, np.full(len(a), w / 2)], np.c_[q * r1, np.full(len(a), w / 2 - b)]], 1)
    ms = [gridmesh(P, m, loop_u=True, loop_v=True, crease=30), lathe([(0, w * .62), (R0 * .20, w * .62), (R0 * .24, w * .4), (R0 * .24, -w / 2), (0, -w / 2)][::-1], m, 40, 30).rot('x', 90), sphere(R0 * .09, m, 20).move(0, 0, w * .62)]
    for i in range(spokes):
        ms.append(BOX(R0 * .13, r1 * .95, w * .7, w * .12, m, 40).move(0, r1 * .55, 0).rot('z', 360 * i / spokes))
    for i in range(spokes * 2):
        ms.append(sphere(R0 * .028, m, 10).move(0, R0 * .87, w / 2).rot('z', 360 * i / spokes / 2))
    return join(ms)


def tufted(poly_in, m, z, cell=.17, puff=.035, n=230, x0=-1.05, x1=1.05, y0=0., y1=1.75):
    """ひし形にぬい止めた布張り。poly_in(x, y) が真の所だけ"""
    x, y = np.meshgrid(np.linspace(x0, x1, n), np.linspace(y0, y1, n), indexing='ij')
    u, v = (x + y) / cell, (x - y) / cell
    h = (np.abs(np.sin(np.pi * u)) * np.abs(np.sin(np.pi * v))) ** .42
    g = gridmesh(np.stack([x, y, z + puff * h], -1), m, crease=180)
    c = g.v.mean(1)
    ok = poly_in(c[:, 0], c[:, 1])
    bt = []
    for i in range(-14, 15):
        for j in range(-14, 24):
            X, Y = (i + j) * cell / 2, (i - j) * cell / 2
            if y0 < Y < y1 and poly_in(np.array([X]), np.array([Y]))[0]:
                bt.append((X, Y))
    return Mesh(g.v[ok], g.n[ok], g.m[ok], g.c[ok]), bt


def musicbox_parts():
    EN, G, VE, PE, MI, G1, G2, G3, CR, RG = range(10)  # うるし 金 布 真珠 鏡 宝石x3 白 桃金
    M = [PAINT('#0E5A66', .25, 1, .03), GOLD(.15), Mat('petal', '#C2185B', rough=.9, thru=.05), Mat('paint', '#FFF6F0', rough=.2, coat=1, coat_rough=.02, film=420), SILVER(.05),
         Mat('glass', '#FF6FA8', rough=0, ior=1.9, absorb=(.2, 3.2, 1.6)), Mat('glass', '#8FD0FF', rough=0, ior=1.9, absorb=(3.0, .9, .15)), Mat('glass', '#FFFFFF', rough=0, ior=2.1, disp=.05), PAINT('#FFF4E4'), ROSE(.18)]
    ms = []
    D = -1.02
    # ふた: 花のような形の板。表は布張り、ふちは金
    def lid(r):
        t = np.linspace(-np.pi / 2, 1.5 * np.pi, 400, endpoint=False)
        k = 1 + .045 * np.cos(8 * (t - np.pi / 2))
        x, y = np.cos(t) * k, np.sin(t) * k
        x, y = np.sign(x) * np.abs(x) ** .72, np.sign(y) * np.abs(y) ** .80
        return np.stack([x * (1.13 - r), .88 + y * (.86 - r)], 1)
    o = lid(0)
    ms.append(extrude(o[::4], .10, .03, EN, 150).move(0, 0, D - .04))
    for r, w, m, z in ((.035, .022, G, .030), (.115, .014, G, .030)):
        ms.append(tube(np.c_[lid(r), np.full(400, D + z)], w, m, 12, loop=True))
    f = poly_sdf(lid(.12)[::3])
    cl, bt = tufted(lambda x, y: f(np.stack([x, y], 1)) < 0, VE, D + .012)
    ms.append(cl)
    ms += [sphere(.015, PE, 14).move(x, y, D + .024) for x, y in bt]
    for i, q in enumerate(lid(.075)[::10]):
        ms.append(sphere(.022 if i % 5 else .034, PE if i % 5 else RG, 16).move(*q, D + .040))
    # だ円の鏡と、花の冠
    a = np.linspace(0, TAU, 200, endpoint=False)
    ov = np.stack([np.cos(a) * .52, .90 + np.sin(a) * .60, np.full(200, D + .06)], 1)
    ms.append(lathe([(0, .004), (.52, 0)][::-1], MI, 160).rot('x', 90).scale(1, .60 / .52, 1).move(0, .90, D + .056))
    ms.append(tube(ov, .034, G, 16, loop=True)), ms.append(tube((ov - [0, .90, 0]) * [.92, .93, 1] + [0, .90, .004], .010, G, 10, loop=True))
    for i in range(44):
        ms.append(sphere(.017, PE, 12).move(math.cos(TAU * i / 44) * .575, .90 + math.sin(TAU * i / 44) * .655, D + .062))
    for s in (-1, 1):  # つる草
        for pts, w in (([(.56, .62), (.70, .60), (.84, .72), (.80, .86), (.70, .84), (.72, .76)], .017), ([(.58, 1.12), (.74, 1.10), (.90, 1.20), (.86, 1.34), (.74, 1.31), (.77, 1.23)], .017), ([(.62, .40), (.76, .34), (.90, .42), (.92, .56), (.84, .56)], .014), ([(.40, 1.40), (.52, 1.50), (.68, 1.48), (.70, 1.38), (.61, 1.36)], .014)):
            q = curve(np.array([(s * x, y, D + .060) for x, y in pts]), 50)
            ms.append(tube(q, np.interp(np.linspace(0, 1, 50), [0, .3, 1], [w * .4, w, w * .45]), G, 10)), ms.append(sphere(w * 1.6, G, 14).move(*q[-1]))
    gem = lambda m, r: brilliant(m).rot('x', 90).scale(r)
    # 箱: 手前のへりは低く、角は丸い。中は布張り
    def rim(r, y, n=60):
        q = rrect(2.06 - 2 * r, 1.02 - 2 * r, .20, n)
        return np.stack([q[:, 0], np.full(len(q), y), q[:, 1] - .50], 1)
    P = np.stack([rim(r, y) for r, y in ((.05, -.075), (0, -.055), (0, -.03), (.012, -.02), (.012, .055), (0, .065), (0, .095), (.018, .108), (.045, .098), (.05, .055))], 1)
    ms.append(gridmesh(P[:, ::-1], EN, loop_u=True, crease=40))
    for y, w in ((-.045, .013), (.080, .015)):
        ms.append(tube(rim(-.004, y), w, G, 10, loop=True))
    q = rim(-.004, .018, 60)
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    for i, t in enumerate(np.linspace(0, L[-1], 60, endpoint=False)):
        c = np.array([np.interp(t, L, q[:, j]) for j in range(3)])
        if c[2] > -.3:
            ms.append(sphere(.017, PE, 12).move(*c) if i % 2 else _star3().scale(.026).mat(G).move(*c))
    fl, bt = tufted(lambda x, y: (np.abs(x) < .985) & (y > .03) & (y < .98), VE, 0, cell=.15, puff=.028)
    ms.append(fl.rot('x', -90).move(0, .040, .0))
    # 回る台
    ms.append(lathe([(0, .100), (.43, .100), (.445, .092), (.455, .07), (.47, .062), (.48, .04), (0, .03)][::-1], CR, 140, 30).scale(.93, 1, .93).move(0, 0, -.49))
    ms += [ring(.452 * .93, .010, G, 140, k=10).rot('x', 90).move(0, .078, -.49), ring(.33, .005, G, 140, k=8).rot('x', 90).move(0, .101, -.49)]
    ms.append(around(sphere(.0125, PE, 12).move(0, .060, .440), 60, center=(0, 0, -.49)))
    # 左: 真珠のネックレス・指輪・大きな宝石　右: 香水びん・ティアラ・リング
    r = rng(4)
    for pts, k, c in (([(-.98, .55, -.72), (-.90, .30, -.55), (-.80, .13, -.36), (-.62, .10, -.22), (-.52, .10, -.12), (-.66, .11, -.03), (-.86, .10, -.06), (-1.02, .06, .02), (-1.00, -.05, .04)], 58, PE), ([(.99, .50, -.72), (.93, .28, -.52), (.80, .13, -.34), (.60, .10, -.16), (.72, .11, -.05), (.92, .10, -.09), (1.02, .04, .02)], 46, PE)):
        q = curve(np.array(pts), k)
        ms += [sphere(.026, c if i % 6 else G, 16).move(*p) for i, p in enumerate(q)]
    ms.append(gem(G1, .13).rot('x', -30).rot('y', 24).move(-.76, .20, -.22)), ms.append(gem(G2, .085).rot('x', -26).rot('y', -20).move(-.56, .15, -.02)), ms.append(gem(G3, .070).rot('x', -30).move(.55, .14, -.02)), ms.append(gem(G2, .10).rot('x', -34).rot('y', -24).move(.90, .17, -.14))
    for x, z, m, rr in ((-.90, -.34, G3, .062), (.60, -.20, G1, .055)):
        ms.append(ring(.075, .013, G, 60, k=12).move(x, .175, z)), ms.append(gem(m, rr).rot('x', -90).move(x, .285, z)), ms.append(lathe([(.02, 0), (.045, .03), (.040, .034), (.01, .01)], G, 20).move(x, .245, z))
    bt_ = [lathe([(0, 0), (.095, 0), (.105, .02), (.105, .13), (.07, .19), (.035, .20), (.035, .235), (0, .235)], G1, 8, 20), lathe([(.04, .195), (.046, .20), (.046, .23), (.03, .24), (0, .24)], G, 40), sphere(.05, G3, 30).move(0, .29, 0), lathe([(.106, .0), (.110, .004), (.110, .03), (.106, .034)], G, 8, 20)]
    ms.append(join(bt_).move(.80, .07, -.42))
    # ティアラ
    t = np.linspace(-1.9, 1.9, 60)
    ti = [tube(np.stack([np.sin(t) * .15, 0 * t, np.cos(t) * .15], 1), .012, G, 10)]
    for i, b in enumerate(np.linspace(-1.5, 1.5, 7)):
        h = .15 - .030 * abs(i - 3)
        p = np.array([math.sin(b) * .15, 0, math.cos(b) * .15])
        ti += [tube(curve([p + [-.022, 0, 0], p + [-.016, h * .6, 0], p + [0, h, 0], p + [.016, h * .6, 0], p + [.022, 0, 0]], 20), .006, G, 8), sphere(.017, PE, 14).move(*(p + [0, h + .012, 0])), gem(G1 if i % 2 else G2, .024).move(*(p + [0, h * .4, .006]))]
    ms.append(join(ti).rot('x', -8).move(-.62, .11, -.52))
    gr = lambda R0, n: gear(R0, n, .05, 0) + ring(R0 * .80, .010, 0, 80, k=8).move(0, 0, .026)
    GM = [GOLD(.20)]
    return [('gear-a', gr(.22, 16).move(-.93, 1.40, -1.16), GM), ('gear-b', gr(.15, 11).move(-.985, 1.065, -1.17).mat(0), [ROSE(.2)]), ('gear-c', gr(.22, 16).move(.93, 1.40, -1.16), GM), ('gear-d', gr(.15, 11).move(.985, 1.065, -1.17), [ROSE(.2)]), ('back', join(ms), M)], day(.95, .95)


# ───────── 時計じかけの大時計（UR） ─────────
def bars(txt, h, m, z=0.):
    """ローマ数字"""
    W = dict(I=.26, V=.72, X=.74)
    ms, x = [], 0
    bar = lambda x0, x1, w: extrude(np.array([(x0 - w, h / 2), (x0 + w, h / 2), (x1 + w, -h / 2), (x1 - w, -h / 2)])[::-1], .022, .005, m, 40)
    tot = sum(W[c] for c in txt) * h
    x = -tot / 2
    for c in txt:
        w = W[c] * h
        k = x + w / 2
        if c == 'I':
            ms.append(bar(k, k, h * .075))
        elif c == 'V':
            ms += [bar(k - w * .36, k, h * .080), bar(k + w * .36, k, h * .035)]
        else:
            ms += [bar(k - w * .36, k + w * .36, h * .080), bar(k + w * .36, k - w * .36, h * .035)]
        ms.append(BOX(w * .96, h * .075, .022, .004, m, 40).move(k, h / 2, 0))
        if c != 'V':
            ms.append(BOX(w * .96, h * .075, .022, .004, m, 40).move(k, -h / 2, 0))
        x += w
    return join(ms).move(0, 0, z)


def clock_parts():
    FA, G, BZ, DK, CO, GL, RD, BL = range(8)  # 文字盤 金 青銅 黒 銅 灯り 赤 紺
    M = [Mat('paint', '#FFFFFF', rough=.35, coat=.8, emit=(.32, .25, .14)), GOLD(.17), Mat('metal', (.42, .25, .13), rough=.30), PAINT('#241A1E', .35, 1, .05), Mat('metal', (.90, .42, .25), rough=.20), GLOW(6.0, 3.2, 1.0), PAINT('#8E1F2F', .3, 1, .04), PAINT('#1C2F66', .3, 1, .04)]
    ms = []
    cy, z, R0 = .90, -.95, .74
    face = lambda q: (np.array([1.0, .93, .78]) * (1 - .22 * (np.hypot(q[:, 0], q[:, 1]) / R0)[:, None] ** 2 * [.6, 1, 1.5]) * (1 - .05 * noise3(q * 6, 2, 3)[:, None]))
    c = [lathe([(0, 0), (R0, 0)][::-1], FA, 160).rot('x', 90).paint(face)]
    prof = [(-.03, .0), (-.035, .045), (-.01, .065), (.02, .055), (.03, .075), (.065, .10), (.105, .085), (.12, .05), (.12, -.06), (.02, -.06)]
    a = np.linspace(0, TAU, 220, endpoint=False)
    P = np.stack([np.stack([np.cos(a) * (R0 + o), np.sin(a) * (R0 + o), np.full(220, zz)], 1) for o, zz in prof], 1)
    c.append(gridmesh(P, G, loop_u=True, loop_v=True, crease=35))
    c += [ring(R0 * .985, .008, BL, 160, k=8).move(0, 0, .01), ring(R0 * .655, .006, G, 160, k=8).move(0, 0, .008), ring(R0 * .34, .010, G, 120, k=8).move(0, 0, .010)]
    for i in range(60):
        big = i % 5 == 0
        c.append(BOX(.016 if big else .007, .036 if big else .026, .016, .003, DK, 16).move(0, R0 * .945, .010).rot('z', i * 6))
    for i, t in enumerate(('XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI')):
        c.append(bars(t, .125, BL).move(0, R0 * .795, .016).rot('z', -30 * i))
        c.append(sphere(.022, RD if i % 3 == 0 else G, 16).scale(1, 1, .6).move(0, R0 + .052, .095).rot('z', -30 * i))
    for i in range(16):  # まん中の透かしの花
        t = np.linspace(0, np.pi, 20)
        c.append(tube(np.stack([np.cos(t) * .046, R0 * .36 + np.sin(t) * .17, np.full(20, .010)], 1), .006, G, 8).rot('z', 22.5 * i))
    ms.append(join(c).move(0, cy, z))
    # 上の冠と、わきの鐘の飾り
    ms += [BOX(.34, .07, .16, .02, BZ, 50).move(0, cy + R0 + .10, z), _star3().scale(.075).mat(G).move(0, cy + R0 + .175, z + .09)]
    # 柱: 青銅の角柱に金の輪と灯り、管
    for s in (-1, 1):
        x = s * .93
        ms += [BOX(.17, .56, .17, .02, BZ, 60).move(x, .34, -.52), BOX(.235, .07, .235, .018, DK, 50).move(x, .055, -.52), BOX(.225, .05, .225, .015, G, 50).move(x, .635, -.52), BOX(.115, .40, .02, .008, RD, 50).move(x, .345, -.432)]
        ms.append(tube(np.c_[rrect(.115, .40, .012, 6) + [x, .345], np.full(24, -.424)], .007, G, 8, loop=True))
        ms.append(gear(.048, 9, .02, G).move(x, .345, -.415)), ms.append(gear(.034, 8, .02, CO).move(x + .012, .435, -.415)), ms.append(gear(.034, 8, .02, CO).move(x - .012, .255, -.415))
        # ランプ
        ms += [lathe([(0, 0), (.080, 0), (.085, .015), (.055, .035), (0, .035)], G, 40).move(x, .66, -.52), sphere(.050, GL, 24).scale(1, 1.35, 1).move(x, .775, -.52), lathe([(0, .16), (.075, .16), (.085, .175), (.035, .225), (.015, .26), (0, .265)][::1], G, 40).move(x, .69, -.52)]
        ms += [tube(np.array([[x + .068 * math.cos(b), .69, -.52 + .068 * math.sin(b)], [x + .068 * math.cos(b), .86, -.52 + .068 * math.sin(b)]]), .0055, G, 8) for b in np.linspace(0, TAU, 6, endpoint=False)]
        # 銅の管
        q = curve([(s * 1.05, .02, -.66), (s * 1.055, .50, -.68), (s * 1.03, .82, -.72), (s * .92, .96, -.80), (s * .80, 1.0, -.92)], 60)
        ms.append(tube(q, .032, CO, 16))
        for k in (6, 24, 42):
            ms.append(tube(q[k:k + 3], .044, G, 16))
        ms += [lathe([(0, 0), (.062, 0), (.066, .02), (.062, .03), (0, .03)], G, 40).rot('x', 90).move(s * .70, .20, -.37), lathe([(0, .031), (.052, .031)][::-1], FA, 40).rot('x', 90).move(s * .70, .20, -.37), tube(np.array([[s * .70, .20, -.336], [s * .70 + .022, .235, -.336]]), .004, RD, 6), tube(np.array([[s * .70, .02, -.38], [s * .70, .16, -.38]]), .018, CO, 12)]
    # 床: 歯車の形の台
    pl = gear(1.06, 40, .07, BZ, 0, .30).rot('x', -90).scale(1, 1, .60).move(0, -.02, -.44)
    ms += [pl, lathe([(0, .022), (.92, .022), (.93, .0)][::-1], DK, 160).scale(1, 1, .60).move(0, 0, -.44)]
    for r in (.90, .74):
        ms.append(ring(r, .010, G, 200, k=8).rot('x', 90).scale(1, 1, .60).move(0, .024, -.44))
    for i in range(36):
        b = TAU * i / 36
        ms.append(sphere(.016, G, 12).scale(1, .6, 1).move(math.cos(b) * .82, .024, -.44 + math.sin(b) * .82 * .6))
    ms.append(lathe([(0, .085), (.44, .085), (.46, .075), (.47, .02), (0, .02)][::-1], RD, 140, 30).move(0, 0, -.44))
    ms += [ring(.462, .012, G, 140, k=10).rot('x', 90).move(0, .072, -.44), around(sphere(.012, G, 10).move(0, .045, .474), 48, center=(0, 0, -.44)), ring(.34, .005, G, 120, k=8).rot('x', 90).move(0, .086, -.44)]
    # 針
    def hand(L, w):
        q = [extrude([(-w * .35, 0), (-w, L * .55), (0, L), (w, L * .55), (w * .35, 0), (w * .5, -L * .20), (-w * .5, -L * .20)][::-1], .022, .007, 0, 60), ring(w * 1.1, w * .28, 0, 40, k=10).move(0, L * .50, .004), sphere(w * 1.2, 1, 24).scale(1, 1, .5).move(0, 0, .012)]
        return join(q)
    HM = [PAINT('#1C2F66', .25, 1, .03), GOLD(.15)]
    hh = hand(.36, .034).rot('z', -304).move(0, cy, z + .035)
    mh = hand(.56, .026).rot('z', -48).move(0, cy, z + .055)
    g = lambda R0, n, x, y, zz, m, w=.06: (gear(R0, n, w, 0, 6).move(x, y, zz), [m])
    Bz, Go, Co = Mat('metal', (.50, .30, .16), rough=.26), GOLD(.2), Mat('metal', (.92, .45, .28), rough=.22)
    L = [('gear-a', *g(.34, 22, -.86, 1.30, -1.22, Bz)), ('gear-b', *g(.20, 14, -1.02, .84, -1.18, Co)), ('gear-c', *g(.30, 20, .92, 1.36, -1.22, Go)), ('gear-d', *g(.24, 16, 1.00, .84, -1.18, Bz))]
    return L + [('back', join(ms), M), ('hand-h', hh, HM), ('hand-m', mh, HM)], studio([(-38, 44, 50, 42, '#FFF0DA', 6.0, 4), (48, 24, 26, 80, '#FFE2C0', 3.6, 4), (150, 20, 60, 60, '#A8C4FF', 2.4, 6), (0, -30, 160, 40, '#FFD0A0', .6, 10)], top=(.80, .76, .80), mid=(.50, .44, .44), low=(.30, .24, .24))


# ───────── 魔法の本の塔（SSR） ─────────
LEATHER = ['#8C1D3F', '#1E3F8F', '#0F6B5C', '#5B2A8C', '#B5541C', '#23284F', '#A8862B']


def book(w, h, d, c, seed=0):
    """寝かせた本（背が手前 +z）。0 革 1 金 2 紙"""
    q = [pbox(w, .013, d, 0).move(0, h / 2 - .006, 0), pbox(w, .013, d, 0).move(0, -h / 2 + .006, 0)]
    t = np.linspace(-np.pi / 2, np.pi / 2, 14)
    P = np.stack([np.stack([np.linspace(-w / 2, w / 2, 24), np.full(24, math.sin(b) * h / 2), np.full(24, d / 2 - .01 + math.cos(b) * .026)], 1) for b in t], 1)
    q.append(gridmesh(P, 0, crease=180))
    for x in (-w * .36, -w * .22, w * .22, w * .36):
        q.append(tube(np.stack([np.full(14, x), np.sin(t) * h * .5, d / 2 - .008 + np.cos(t) * .028], 1), .0065, 1, 8))
    q.append(extrude([(0, -h * .30), (h * .30, 0), (0, h * .30), (-h * .30, 0)], .010, .003, 1, 20).move(0, 0, d / 2 + .018))
    y = np.linspace(-h / 2 + .012, h / 2 - .012, max(3, int(h / .007)))
    ws = [pbox(w - .03, h - .022, d - .03, 2).move(0, 0, -.004)]
    ws += [tube(np.array([[s * (w / 2 - .0155), yy, -d / 2 + .02], [s * (w / 2 - .0155), yy, d / 2 - .03]]), .0016, 2, 5) for s in (-1, 1) for yy in y]
    m = join(q + ws)
    c = lin(c)
    m.c[m.m == 0] = c
    m.c[m.m == 2] = lin('#F3E3C2')
    return m


def openbook(s=1.0, c='#5B2A8C', bend=.10, lines=True):
    """開いた本（ページが +y。背は z 軸）"""
    u, z = np.meshgrid(np.linspace(0, 1, 40), np.linspace(-.5, .5, 30), indexing='ij')
    ms = []
    for k in (-1, 1):
        for j in range(5):  # ページの重なり
            o = j * .012
            y = bend * (np.sin(np.clip(u * 1.25, 0, 1) * np.pi) * .9 + .22 * (1 - u)) * (1 - j * .10) - o * .8 + .02
            g = gridmesh(np.stack([k * u * (.68 + j * .010), y, z * (1.0)], -1), 2, crease=180)
            ms.append(Mesh(g.v, g.n * np.sign(g.n[..., 1:2] + 1e-9), g.m, np.tile(np.float32(lin('#FFF3D6') * (1 - .06 * j)), (*g.v.shape[:2], 1))))
        g = gridmesh(np.stack([k * u * .73, bend * .75 * np.sin(np.clip(u * 1.25, 0, 1) * np.pi) * .55 - .055, z * 1.08], -1), 0, crease=180)
        ms.append(Mesh(g.v, g.n, g.m, np.tile(np.float32(lin(c)), (*g.v.shape[:2], 1))))
        q = np.array([[k * .735, -.050 + bend * .02, -.54], [k * .735, -.050 + bend * .02, .54]])
        ms.append(tube(q, .010, 1, 8))
        if lines:
            r = rng(5 + k)
            for i in range(13):
                zz = -.40 + i * .062
                e = .60 - (.18 * r.random() if i % 4 == 3 else 0)
                x = np.linspace(.12, e, 24)
                y = bend * (np.sin(np.clip(x / .68 * 1.25, 0, 1) * np.pi) * .9 + .22 * (1 - x / .68)) + .0225
                ms.append(tube(np.stack([k * x, y, np.full(24, zz)], 1), .0035, 3, 5))
    return join(ms).scale(s)


def library_parts():
    M = [Mat('paint', '#FFFFFF', rough=.35, coat=.45, coat_rough=.22), GOLD(.18), Mat('paint', '#FFFFFF', rough=.75), Mat('paint', '#8A6A4A', rough=.8), PAINT('#FFF6E8', .5), GLOW(9, 4.6, 1.4), Mat('glass', '#C9B4FF', rough=0, ior=1.45, absorb=(.6, .9, .1)), Mat('petal', '#FFFFFF', rough=.5, thru=.3), PAINT('#3E2A78', .35, .5, .2), Mat('paint', '#FFFFFF', rough=.2, coat=1, emit=(1.6, 1.2, 2.6))]
    ms = [openbook(1.0, '#4A2391', .055).scale(1.42, 1.0, .86).move(0, -.005, -.42)]
    # ページのふちの金と、しおりのリボン
    ms.append(gridmesh(np.stack([np.stack([np.full(20, x) + .02 * np.sin(np.linspace(0, 5, 20)), np.interp(np.linspace(0, 1, 20), [0, .5, .7, 1], [.05, .05, .015, -.085]), np.linspace(-.3, .10, 20)], 1) for x in (-.56, -.49)], 0), 8, crease=180))
    ms.append(lathe([(0, .125), (.42, .125), (.44, .115), (.45, .06), (0, .05)][::-1], 8, 140, 30).move(0, -.02, -.44)), ms.append(ring(.442, .010, 1, 140, k=10).rot('x', 90).move(0, .092, -.44))
    for i in range(12):
        ms.append(_star3().scale(.022).mat(1).move(0, .075, .452).rot('y', 30 * i).move(0, -.01, -.44))
    # 本の塔
    r = rng(17)
    tops = []
    for s, n, z0, x0 in ((-1, 12, -.80, .80), (1, 10, -.80, .80), (-1, 5, -.36, .93), (1, 6, -.36, .93)):
        y = .03
        for i in range(n):
            big = z0 < -.5
            h = r.uniform(.075, .125) if big else r.uniform(.05, .085)
            w, d = (r.uniform(.40, .50), r.uniform(.30, .36)) if big else (r.uniform(.24, .30), r.uniform(.19, .23))
            ms.append(book(w, h, d, LEATHER[int(r.integers(7))]).rot('y', r.uniform(-16, 16)).move(s * x0 + r.uniform(-.03, .03), y + h / 2, z0))
            y += h + .001
        tops.append((s * x0, y, z0))
    # 立てかけた本
    for s in (-1, 1):
        ms.append(book(.34, .07, .25, LEATHER[(s + 1)]).rot('x', 72).rot('z', s * 14).rot('y', -s * 24).move(s * .62, .19, -.60))
    # 塔の上: 地球儀のような輪、砂時計、ろうそく、水晶玉
    x, y, z = tops[0]
    ms += [lathe([(0, 0), (.075, 0), (.08, .015), (.02, .04), (.014, .10), (0, .10)], 1, 40).move(x, y, z), sphere(.075, 8, 40).move(x, y + .20, z)]
    for ax, dg in (('y', 0), ('y', 62), ('x', 70)):
        ms.append(ring(.125, .008, 1, 80, k=8).rot(ax, dg).rot('z', 20).move(x, y + .20, z))
    x, y, z = tops[1]
    ms += [lathe([(0, 0), (.095, 0), (.10, .02), (.06, .05), (.07, .07), (0, .06)], 1, 40).move(x, y, z), sphere(.115, 6, 60).move(x, y + .165, z), sphere(.045, 9, 30).move(x, y + .165, z)]
    fl = []
    for x, y, z in (*tops[2:], (-.60, .07, -.12), (.62, .07, -.12), (-.72, .07, -.02), (.74, .07, -.03)):
        for dx, dz, h in ((0, 0, .15), (.062, .02, .10), (-.055, .03, .075)) if y > .1 else ((0, 0, .09),):
            q = lathe([(0, 0), (.023, 0), (.025, .02), (.024, h - .01), (.018, h), (0, h - .006)], 4, 24, 40).move(x + dx, y, z + dz)
            ms += [q, lathe([(0, 0), (.034, 0), (.037, .008), (.028, .012), (0, .012)], 1, 24).move(x + dx, y, z + dz)]
            for a in (.4, 2.2, 4.1):
                ms.append(sphere(.007, 4, 10).scale(1, 2.6, 1).move(x + dx + .023 * math.cos(a), y + h - .022, z + dz + .023 * math.sin(a)))
            ms.append(lathe([(0, 0), (.011, .010), (.013, .022), (.006, .046), (0, .062)], 5, 20, 180).move(x + dx, y + h + .006, z + dz))
    # 後ろの大きな魔法の輪
    ring_ = [ring(.66, .018, 1, 200, k=12), ring(.60, .007, 1, 200, k=8), ring(.40, .010, 1, 160, k=8)]
    for i in range(24):
        ring_.append(sphere(.012, 9, 10).move(0, .63, 0).rot('z', 15 * i))
    for i in range(12):
        ring_.append(tube(np.array([[0, .40, 0], [0, .60, 0]]), .005, 1, 6).rot('z', 30 * i))
    q = np.array([[math.sin(TAU * i * 3 / 7) * .595, math.cos(TAU * i * 3 / 7) * .595, 0] for i in range(7)])
    for i in range(7):  # 7つの角の星の線
        ring_.append(tube(np.array([q[i], q[(i + 1) % 7]]), .008, 1, 8))
    for i in range(14):
        ring_.append((_star3().scale(.04) if i % 2 else extrude(heart_poly(.07), .03, .012, 1, 30)).mat(1).move(0, .535, .01).rot('z', 360 * (i + .5) / 14))
    mg = join(ring_).move(0, .98, -1.25)
    f1 = openbook(.22, '#1E3F8F', .16).rot('x', 40).rot('z', 16).rot('y', 20).move(-.68, 1.42, -.40)
    f2 = openbook(.19, '#8C1D3F', .16).rot('x', 36).rot('z', -18).rot('y', -24).move(.74, 1.36, -.36)
    f3 = openbook(.13, '#0F6B5C', .16).rot('x', 44).rot('z', -10).move(.46, 1.58, -.7)
    return [('ring', mg, M), ('back', join(ms), M), ('book-a', f1, M), ('book-b', f2, M), ('book-c', f3, M)], studio([(-38, 44, 50, 42, '#FFF0DA', 5.6, 4), (48, 24, 26, 80, '#FFFFFF', 3.2, 4), (150, 20, 60, 60, '#B49CFF', 3.2, 6), (0, -30, 160, 40, '#FFD0A0', .6, 10)], top=(.84, .82, .95), mid=(.50, .47, .56), low=(.32, .27, .32))


# ───────── 水晶の洞くつ（SSR） ─────────
def prism(L, r0, seed=0):
    """六角の水晶（根もとが原点、先が +y）"""
    r = rng(seed)
    a = np.arange(6) * TAU / 6 + r.uniform(-.12, .12, 6)
    k = r0 * r.uniform(.86, 1.12, 6)
    tip = np.array([r.uniform(-.25, .25) * r0, L, r.uniform(-.25, .25) * r0])
    h = L - r0 * r.uniform(1.5, 2.3, 6)
    b = np.c_[np.cos(a) * k * .9, np.zeros(6) - .05 * L, np.sin(a) * k * .9]
    t = np.c_[np.cos(a) * k, h, np.sin(a) * k]
    v = np.r_[b, t, [tip]]
    f = []
    for i in range(6):
        j = (i + 1) % 6
        f += [[i, i + 6, j], [j, i + 6, j + 6], [i + 6, 12, j + 6]]
    return flat(v, f)


def crystal_parts():
    CL, G, RO, AG, FL, GS = range(6)
    M = [Mat('paint', '#FFFFFF', rough=.12, coat=1, coat_rough=.01, emit=(.30, .30, .30)), GOLD(.18), Mat('paint', '#FFFFFF', rough=.85), Mat('paint', '#FFFFFF', rough=.2, coat=1, coat_rough=.02), Mat('paint', '#FFFFFF', rough=.12, coat=1, coat_rough=.02), Mat('glass', '#FFFFFF', rough=0, ior=1.5, disp=.03, absorb=(.5, .9, .1))]
    ms = []
    c0 = np.array([0, .74])
    edge = lambda a, r: r * (1 + .035 * np.sin(a * 3 + 1) + .028 * np.sin(a * 5 + 4) + .012 * np.sin(a * 11))
    # めのうの輪切り: 外の岩 → 色のしま → 水晶の空どう
    n = 420
    a = np.linspace(0, TAU, n, endpoint=False)
    u = np.linspace(0, 1, 120)
    A, U = np.meshgrid(a, u, indexing='ij')
    ro, ri = edge(a, 1.0), edge(a + .15, .70)
    rr = ro[:, None] * (1 - U) + ri[:, None] * U
    sq = lambda rr: np.stack([np.cos(A) * rr * 1.03, np.sin(A) * rr * .87 + c0[1], np.zeros_like(rr)], -1)
    P = sq(rr)
    P[..., 2] = -.92 + .02 * np.sin(U * np.pi)
    disc = gridmesh(P, AG, loop_u=True, crease=180)
    wob = .030 * noise3(np.stack([np.cos(A) * 2.2, np.sin(A) * 2.2, U * .4], -1).reshape(-1, 3), 4, 3).reshape(A.shape)
    band = np.clip(U + wob, 0, 1)
    stops = [(0, '#3B2A6E'), (.07, '#5A3AA8'), (.13, '#F3E9FF'), (.17, '#7A4FD0'), (.30, '#3E6BE0'), (.36, '#DDF4FF'), (.40, '#34B4D8'), (.52, '#6FE0E0'), (.57, '#FFFFFF'), (.61, '#FF9AD0'), (.74, '#E060C0'), (.80, '#FFE6F6'), (.85, '#A66BEA'), (1, '#D9C2FF')]
    X = [s[0] for s in stops]
    C = np.stack([np.interp(band, X, [lin(s[1])[i] for s in stops]) for i in range(3)], -1) * (1 + .22 * np.sin(band * 190)[..., None] * .5)
    disc.c = _near(disc.v, P, C)
    ms.append(disc)
    q = sq(ro[:, None] * np.ones((1, 120)))[:, 0]
    ms.append(tube(np.c_[q[:, :2], np.full(n, -.915)], .020, G, 12, loop=True)), ms.append(tube(np.c_[sq(ri[:, None] * np.ones((1, 120)))[:, 0, :2], np.full(n, -.905)], .009, G, 10, loop=True))
    # 岩の厚み
    back = np.stack([np.c_[q[:, :2], np.full(n, -.93)], np.c_[(q[:, :2] - c0) * 1.03 + c0, np.full(n, -1.05)], np.c_[(q[:, :2] - c0) * .9 + c0, np.full(n, -1.25)], np.c_[(q[:, :2] - c0) * .02 + c0, np.full(n, -1.36)]], 1)
    ms.append(gridmesh(back, RO, loop_u=True, crease=180).paint(lambda q: lin('#5B4C78') * (1 + .4 * noise3(q * 9, 3, 3))[:, None]))
    # 空どうの奥（暗い紫）
    hole = np.stack([np.c_[(sq(ri[:, None] * np.ones((1, 120)))[:, 0, :2] - c0) * k + c0, np.full(n, zz)] for k, zz in ((1, -.91), (.97, -1.02), (.80, -1.18), (.45, -1.27), (.01, -1.30))], 1)
    ms.append(gridmesh(hole, RO, loop_u=True, crease=180).paint(lambda q: lin('#7A46C8') * np.clip(1.15 - .35 * noise3(q * 14, 6, 3), .4, 2)[:, None]))
    r = rng(9)
    PAL = ['#8E5BFF', '#C77DFF', '#FF8FD8', '#6FA8FF', '#66E4F0', '#E9D8FF']

    def shard(p, d, L, w, c, sd):
        m = prism(L, w, sd)
        d = np.asarray(d, float) / np.linalg.norm(d)
        ax = np.cross([0, 1., 0], d)
        g = math.degrees(math.acos(np.clip(d[1], -1, 1)))
        m = m.rot(ax if np.linalg.norm(ax) > 1e-6 else 'x', g)
        c0_, c1_ = lin(c) * .75, lin('#FFFFFF') * .55 + lin(c) * .75
        m = m.paint(lambda q: c0_ + (c1_ - c0_) * np.clip((q @ d) / L, 0, 1)[:, None] ** 1.6)
        return m.move(*p)
    # 空どうのふちから中へのびる水晶
    for i in range(150):
        t = r.uniform(0, TAU)
        k = float(edge(np.array([t + .15]), .70)[0])
        p = np.array([math.cos(t) * k * 1.03, math.sin(t) * k * .87 + c0[1], -.99 + r.uniform(-.04, .03)])
        d = np.array([c0[0] - p[0] + r.uniform(-.35, .35), c0[1] - p[1] + r.uniform(-.35, .35), r.uniform(.05, .75)])
        ms.append(shard(p, d, r.uniform(.07, .20), r.uniform(.014, .034), PAL[int(r.integers(6))], i))
    # 奥の壁にびっしり
    for i in range(190):
        t, k = r.uniform(0, TAU), .62 * math.sqrt(r.random())
        ms.append(shard((math.cos(t) * k, c0[1] + math.sin(t) * k * .87, -1.24 + .25 * k ** 2), (r.uniform(-.4, .4), r.uniform(-.4, .4), 1), r.uniform(.05, .12), r.uniform(.02, .042), PAL[int(r.integers(3))], 300 + i))
    # 足もとの大きな水晶
    for s in (-1, 1):
        for x, z, L, w, tx, tz, c in ((.80, -.62, .62, .080, .16, .05, 0), (.95, -.55, .42, .066, .50, .12, 3), (.66, -.66, .40, .058, -.10, .10, 2), (.92, -.38, .30, .055, .55, .35, 4), (.72, -.36, .24, .045, .06, .42, 1), (1.00, -.68, .50, .062, .30, -.1, 1), (.60, -.32, .15, .034, -.3, .5, 4), (.84, -.24, .17, .036, .35, .7, 2), (.50, -.70, .20, .036, -.2, .2, 3)):
            ms.append(shard((s * x, .0, z), (s * tx, 1, tz), L * r.uniform(.92, 1.08), w, PAL[(c + (s > 0)) % 6], int(r.integers(9999))))
        for i in range(26):
            ms.append(shard((s * r.uniform(.50, 1.04), .0, r.uniform(-.62, -.06)), (s * r.uniform(-.2, .8), 1, r.uniform(0, .9)), r.uniform(.05, .12), r.uniform(.012, .026), PAL[int(r.integers(6))], int(r.integers(9999))))
    # 床
    t, k = np.meshgrid(np.linspace(0, TAU, 160, endpoint=False), np.linspace(0, 1, 40), indexing='ij')
    ex = 1 + .04 * np.sin(t * 4 + 2) + .03 * np.sin(t * 9)
    X, Z = 1.07 * k * np.cos(t) * ex, .58 * k * np.sin(t) * ex - .50
    ms.append(gridmesh(np.stack([X, .015 - .09 * k ** 9 + .010 * noise3(np.stack([X * 9, 0 * X, Z * 9], -1).reshape(-1, 3), 2, 2).reshape(X.shape), Z], -1)[::-1], RO, loop_u=True, crease=180).paint(lambda q: lin('#8A74C8') * (1 + .4 * noise3(q * 12, 5, 3))[:, None]))
    ms.append(polytope([(0, 1, 0, .04), (0, -1, 0, .05), *[(math.cos(TAU * i / 12), .55, math.sin(TAU * i / 12), .425) for i in range(12)]], FL).move(0, .045, -.44).paint(lambda q: np.clip(lin('#CDBBFF') * (1 + .25 * noise3(q * 6, 8, 3))[:, None], 0, 1)))
    ms.append(tube(np.array([[math.cos(TAU * (i + .5) / 12) * .487, .020, -.44 + math.sin(TAU * (i + .5) / 12) * .487] for i in range(12)]), .009, G, 10, loop=True))
    fl = [shard((x, y - L / 2, z), (tx, 1, .1), L, w, PAL[c], 70 + c) + tube(np.array([[x - w * 1.1, y - L * .22, z], [x + w * 1.1, y - L * .22, z]]), .001, G, 6) for x, y, z, L, w, tx, c in ((-.60, 1.10, -.55, .21, .040, -.25, 4), (.62, 1.22, -.55, .23, .043, .25, 2), (.70, .80, -.45, .15, .030, -.2, 3), (-.72, .72, -.45, .15, .030, .2, 1))]
    return [('back', join(ms), M), ('float-a', join([fl[0], fl[2]]), M), ('float-b', join([fl[1], fl[3]]), M)], studio([(-38, 44, 50, 42, '#FFF6FF', 6.0, 4), (48, 24, 26, 80, '#C9E4FF', 4.0, 4), (150, 20, 60, 60, '#FF9AE0', 3.2, 6), (0, -30, 160, 40, '#B59CFF', .8, 10)], top=(.80, .78, 1.0), mid=(.50, .45, .66), low=(.34, .27, .46))


def _near(v, P, C):
    """網の点の色を、面の頂点へうつす（同じ点をさがす）"""
    from_ = {}
    K = np.round(P.reshape(-1, 3), 4)
    for k, c in zip(map(tuple, K), C.reshape(-1, 3)):
        from_[k] = c
    out = np.array([from_.get(tuple(k), (.6, .4, .9)) for k in np.round(v.reshape(-1, 3).astype(float), 4)], np.float32)
    return out.reshape(v.shape)


# ───────── ネオンの夜街（SSR） ─────────
def neon_parts():
    WA, WI, FL, FR, ST = range(5)
    M = [Mat('paint', '#FFFFFF', rough=.35, coat=.6, coat_rough=.1), GLOW(1, 1, 1), Mat('paint', '#0B0A1E', rough=.12, coat=1, coat_rough=.03), Mat('metal', (.30, .32, .42), rough=.3), Mat('paint', '#14122E', rough=.3, coat=1, coat_rough=.05)]
    ms = []
    r = rng(6)
    pal = [(1.6, 1.15, .55), (.45, 1.25, 1.9), (1.8, .55, 1.3), (1.5, 1.35, .9)]
    # ビル
    B = [(-.96, .24, 1.18, -1.05, 0), (-.72, .26, 1.46, -1.22, 1), (-.44, .26, 1.22, -1.36, 2), (-.14, .28, 1.52, -1.48, 0), (.16, .28, 1.36, -1.42, 1), (.46, .28, 1.58, -1.34, 2), (.74, .26, 1.28, -1.20, 0), (.98, .24, 1.50, -1.06, 1), (-1.05, .22, .66, -.78, 1), (1.05, .22, .72, -.78, 2), (-.80, .20, .50, -.74, 2), (.80, .20, .56, -.74, 0)]
    B += [(-.84, .34, .92, -1.40, 2), (-.56, .34, 1.34, -1.52, 0), (-.29, .34, 1.02, -1.60, 1), (.02, .34, 1.20, -1.64, 2), (.32, .34, 1.06, -1.60, 0), (.60, .34, 1.02, -1.52, 1), (.86, .34, 1.12, -1.40, 2)]
    hue = ['#2A2566', '#1B2C66', '#40225E']
    for x, w, h, z, c in B:
        k = np.float32(lin(hue[c]))
        b = [BOX(w, h + .16, .20, .010, WA, 60).move(x, h / 2 - .08, z), BOX(w + .02, .025, .22, .006, WA, 40).move(x, h, z), BOX(w * .5, .07, .12, .006, WA, 30).move(x, h + .035, z)]
        m = join(b)
        m.c[:] = k
        ms.append(m)
        nx, ny = max(3, int(w / .052)), int(h / .062)
        for i in range(nx):
            for j in range(1, ny):
                if r.random() < .56:
                    q = pbox(.026, .034, .006, WI).move(x + (i - (nx - 1) / 2) * w / nx, j * .062, z + .102)
                    q.c[:] = np.float32(np.array(pal[int(r.choice(4, p=[.42, .24, .12, .22]))]) * r.uniform(.35, 1.0))
                    ms.append(q)
        if h > 1.2:
            ms.append(tube(np.array([[x + w * .2, h, z], [x + w * .2, h + .16, z]]), .005, FR, 6))
            q = sphere(.011, WI, 10).move(x + w * .2, h + .165, z)
            q.c[:] = (3.2, .4, .5)
            ms.append(q)
    # ぬれたように映る床と、光の輪の台
    a = np.linspace(0, TAU, 120, endpoint=False)
    ms.append(lathe([(0, .010), (1.06, .010), (1.075, 0), (1.075, -.055), (0, -.06)][::-1], FL, 180, 30).scale(1, 1, .56).move(0, 0, -.46))
    def tubel(p, rr, c, loop=False, n=8):
        q = tube(np.asarray(p, float), rr, WI, n, loop=loop)
        q.c[:] = np.float32(c)
        return q
    PI, CY, YE, VI = (4.2, .55, 2.2), (.35, 2.7, 4.2), (4.2, 2.6, .5), (2.0, .8, 4.4)
    el = lambda R0, y, k=.56: np.stack([np.cos(a) * R0, np.full(120, y), np.sin(a) * R0 * k - .46], 1)
    ms += [tubel(el(1.078, -.012), .010, CY, True), tubel(el(1.078, -.042), .007, PI, True), tubel(el(.80, .013), .005, VI, True)]
    ms.append(lathe([(0, .085), (.44, .085), (.455, .078), (.46, .01), (0, .01)][::-1], ST, 6, 20).move(0, 0, -.44))
    hx = lambda R0, y: np.array([[math.sin(TAU * i / 6) * R0, y, math.cos(TAU * i / 6) * R0 - .44] for i in range(6)])
    for y, c in ((.080, PI), (.030, CY)):
        q = hx(.468, y)
        ms += [tubel([q[i], q[(i + 1) % 6]], .009, c) for i in range(6)]
    for i in range(12):  # 床の放射の線
        t = TAU * i / 12
        ms.append(tubel([[math.cos(t) * .56, .0135, math.sin(t) * .56 * .56 - .46], [math.cos(t) * 1.0, .0135, math.sin(t) * 1.0 * .56 - .46]], .0035, CY if i % 2 else VI))
    # 看板の台（暗い板と金具）
    def board(x, y, w, h, z, yaw=0):
        return (slab(w, h, .035, .05, .010, ST, 60) + tube(np.c_[rrect(w - .02, h - .02, .045), np.full(56, .02)], .006, FR, 8, loop=True)).rot('y', yaw).move(x, y, z)
    sg = []
    def sign(x, y, w, h, z, yaw, lines):
        ms.append(board(x, y, w, h, z, yaw))
        t = [tubel(np.c_[np.asarray(p, float), np.full(len(p), .045)], rr, c, lp) for p, rr, c, lp in lines]
        t += [tubel(np.c_[rrect(w - .055, h - .055, .035), np.full(56, .036)], .0050, lines[0][2], True)]
        return join(t).rot('y', yaw).move(x, y, z)
    C2 = lambda pts, n=40, loop=False: curve(np.c_[np.asarray(pts, float), np.zeros(len(pts))], n, loop)[:, :2]
    heart = heart_poly(.17, 60)
    star = lambda R0: star_poly(5, R0, .45)
    crown = np.array([(-.10, -.055), (-.12, .055), (-.055, .005), (0, .085), (.055, .005), (.12, .055), (.10, -.055)])
    note = [C2([(-.045, -.055), (-.075, -.075), (-.095, -.055), (-.070, -.035), (-.045, -.050)], 24), np.array([(-.045, -.05), (-.045, .085)]), np.array([(-.045, .085), (.065, .105)]), np.array([(.065, .105), (.065, -.03)]), C2([(.065, -.035), (.035, -.055), (.015, -.035), (.040, -.015), (.065, -.030)], 24)]
    A_ = sign(-.80, .98, .32, .30, -.60, 16, [(heart, .010, PI, True), (heart * .62, .006, (4.4, 1.6, 3.0), True)])
    B_ = sign(.82, 1.08, .32, .30, -.60, -16, [(star(.105), .010, YE, True), (star(.055), .006, CY, True)])
    C_ = sign(.84, .70, .36, .22, -.52, -16, [(crown, .009, CY, True)] + [(np.array([(x, y), (x, y + .001)]), .012, PI, False) for x, y in ((-.12, .072), (0, .100), (.12, .072))])
    D_ = sign(-.84, .64, .26, .28, -.52, 16, [(q, .0095, CY if i % 2 else VI, False) for i, q in enumerate(note)])
    for s in (-1, 1):  # 看板の柱
        ms.append(tube(np.array([[s * .99, 0, -.62], [s * .99, 1.24, -.66]]), .018, FR, 12))
        for y in (.66, 1.02):
            ms.append(tube(np.array([[s * .99, y, -.63], [s * .80, y, -.60]]), .010, FR, 8))
    # 推しの後ろの大きなハートの光（二重）と、三角の光
    hb = heart_poly(1.42, 160) * [1, .98]
    big = join([tubel(np.c_[hb, np.zeros(160)], .021, PI, True, 12), tubel(np.c_[hb * .89 + [0, .01], np.zeros(160)], .012, CY, True, 10)]).move(0, .94, -.98)
    return [('back', join(ms), M), ('neon-heart', big, M), ('neon-a', join([A_, C_]), M), ('neon-b', join([B_, D_]), M)], night('#6FB4FF', .85)


# ───────── クレーンゲーム（SSR） ─────────
def plush(kind, c, c2, seed=0):
    """ぬいぐるみ（高さおよそ1）。0 毛 1 目 2 リボン 3 ほっぺ"""
    def f(p):
        s = p.copy()
        s[:, 0] = np.abs(s[:, 0])
        d = ell(p, (0, .05, 0), (.27, .27, .23))
        d = smin(d, ell(p, (0, .50, .02), (.33, .28, .28)), .03)
        d = smin(d, ell(s, (.27, .16, .12), (.10, .15, .10)), .03)
        d = smin(d, ell(s, (.17, -.13, .17), (.11, .10, .17)), .03)
        if kind == 'bear':
            d = smin(d, ell(s, (.24, .74, 0), (.105, .105, .06)), .02)
        elif kind == 'bunny':
            d = smin(d, rcone(s, (.13, .72, 0), (.19, 1.08, -.03), .075, .065), .03)
        elif kind == 'cat':
            d = smin(d, rcone(s, (.20, .68, 0), (.27, .86, 0), .10, .015), .02)
        return d - .006 * noise3(p * 26, seed, 2)
    m = sdf(f, (-.5, -.32, -.4), (.5, 1.2, .45), 84, 0)
    k, k2 = lin(c), lin(c2)
    m = m.paint(lambda q: np.where(((np.linalg.norm((q - [0, .42, .27]) / [.15, .10, .14], axis=1) < 1) | (np.linalg.norm((q - [0, .04, .2]) / [.17, .18, .12], axis=1) < 1))[:, None], k2, k))
    ms = [m]
    for s in (-1, 1):
        ms += [sphere(.034, 1, 16).move(s * .125, .53, .270), sphere(.045, 3, 14).scale(1, .7, .4).move(s * .205, .445, .262), sphere(.10, 2, 20).scale(.9, .62, .5).rot('z', s * 20).move(s * .095, .27, .27)]
    ms += [sphere(.030, 1, 14).scale(1.2, .8, .7).move(0, .470, .305), sphere(.040, 2, 14).move(0, .27, .30)]
    return join(ms)


def crane_parts():
    FU, EY, RI, CH, PK, G, CR, BU, MI, SI, CY, YE, BK, GL = range(14)
    M = [Mat('paint', '#FFFFFF', rough=.95), PAINT('#241826', .2, 1, .02), PAINT('#FF5C9A', .5), Mat('paint', '#FF9FB6', rough=.9), PAINT('#FF6FAE', .25, 1, .03), GOLD(.17), PAINT('#FFFDFA', .3, 1, .05), GLOW(5.5, 3.8, 1.7), SILVER(.06), SILVER(.18), PAINT('#5CC8F2', .25, 1, .03), PAINT('#FFD23F', .3, 1, .04), PAINT('#3A2A66', .3, 1, .04), Mat('glass', '#FFFFFF', rough=0, ior=1.12)]
    ms = []
    zb, zf = -1.10, -.10
    # 奥の板: 水色の地に星と水玉
    r = rng(2)
    ms.append(BOX(1.92, 1.30, .04, .008, CR, 80).move(0, .68, zb).paint(lambda q: lin('#BDE9FF') + (lin('#FFE3F1') - lin('#BDE9FF')) * np.clip((q[:, 1:2] - .1) / 1.15, 0, 1)))
    for i in range(7):
        for j in range(5):
            x, y = -.86 + i * .287 + (.143 if j % 2 else 0), .22 + j * .235
            if abs(x) < .93:
                ms.append((_star3().scale(.046).mat(YE) if (i + j) % 3 == 0 else extrude(heart_poly(.085), .02, .008, PK, 24) if (i + j) % 3 == 1 else lathe([(0, .012), (.030, .010), (.034, 0)][::-1], CR, 24).rot('x', 90)).move(x, y, zb + .028))
    # 柱と、上の看板
    for s in (-1, 1):
        for z in (zb, -.20):
            ms.append(BOX(.085, 1.34, .085, .025, PK, 60).move(s * .955, .66, z)), ms.append(tube(np.array([[s * .955, .05, z + .046], [s * .955, 1.28, z + .046]]), .010, G, 8))
        ms += [sphere(.0165, BU, 12).move(s * .955, .14 + i * .095, -.150) for i in range(12)]
        ms.append(BOX(.008, 1.18, .80, .002, GL, 30).move(s * .955, .67, -.62))
    ms += [BOX(2.02, .26, 1.0, .05, PK, 110).move(0, 1.42, -.63), BOX(1.96, .03, 1.02, .01, G, 80).move(0, 1.295, -.62), BOX(1.80, .185, .03, .012, CR, 90).move(0, 1.425, -.125)]
    p = rrect(1.86, .225, .05, 14)
    q = np.c_[p, np.zeros(len(p))]
    L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
    ms += [sphere(.0165, BU, 12).move(np.interp(t, L, q[:, 0]), np.interp(t, L, q[:, 1]) + 1.425, -.112) for t in np.linspace(0, L[-1], 46)]
    for i, x in enumerate(np.linspace(-.76, .76, 9)):  # 看板の飾り
        o = _star3().scale(.062).mat(YE) if i % 2 else extrude(heart_poly(.125), .04, .016, PK, 34, puff=.012)
        ms.append(o.rot('z', (-1) ** i * 8).move(x, 1.425, -.095))
    ms += [sphere(.060, CY if s < 0 else YE, 30).move(s * .86, 1.585, -.2) for s in (-1, 1)]
    # レール
    for z in (-.78, -.34):
        ms.append(tube(np.array([[-.92, 1.255, z], [.92, 1.255, z]]), .013, SI, 10))
    # 床と、手前の操作台
    ms.append(BOX(1.98, .06, .98, .02, CR, 90).move(0, .02, -.62).paint(lambda q: np.where(((np.floor(q[:, 0] / .10) + np.floor(q[:, 2] / .10)).astype(int) % 2 == 0)[:, None], lin('#FFFFFF'), lin('#FFC7DF'))))
    ms += [BOX(2.06, .155, .22, .035, PK, 110).move(0, -.012, -.05), BOX(2.0, .018, .24, .006, G, 90).move(0, .062, -.05)]
    ms.append(tube(np.array([[-1.0, -.055, .064], [1.0, -.055, .064]]), .009, G, 8))
    for s in (-1, 1):
        ms += [lathe([(0, 0), (.045, 0), (.047, .012), (.030, .022), (0, .022)], BK, 40).move(s * .86, .066, -.02), tube(np.array([[s * .86, .07, -.02], [s * .875, .155, -.01]]), .010, SI, 10), sphere(.034, YE if s < 0 else CY, 24).move(s * .876, .165, -.01)]
        for k, c in ((.66, CY), (.56, YE), (.46, RI)):
            ms += [lathe([(0, .020), (.026, .020), (.031, .012), (.031, 0)][::-1], c if s < 0 else (YE, RI, CY)[int(round((.66 - k) * 10))], 30).move(s * k, .068, .0), ring(.034, .005, G, 40, k=8).rot('x', 90).move(s * k, .070, .0)]
    ms += [BOX(.10, .075, .02, .008, BK, 40).move(s * .66, -.012, .064) for s in (-1, 1)] + [BOX(.060, .010, .012, .002, SI, 14).move(s * .66, -.005, .078) for s in (-1, 1)]
    for x in np.linspace(-.42, .42, 7):
        ms.append(extrude(heart_poly(.055), .02, .008, CR, 20).move(x, -.005, .066))
    # 台
    ms.append(lathe([(0, .088), (.42, .088), (.44, .078), (.45, .045), (0, .04)][::-1], YE, 140, 30).move(0, 0, -.52)), ms.append(ring(.446, .010, G, 140, k=10).rot('x', 90).move(0, .066, -.52))
    # ぬいぐるみの山
    KD = [('bear', '#C98A52', '#FFE9CC'), ('bunny', '#FFD3E4', '#FFFFFF'), ('cat', '#8FB7F2', '#FFFFFF'), ('bear', '#FF9FC0', '#FFF0F5'), ('bunny', '#C9B2F5', '#FFFFFF'), ('cat', '#FFD978', '#FFFDF0'), ('bear', '#7FD8C2', '#F2FFFB')]
    pl = [plush(*k, seed=i) for i, k in enumerate(KD)]
    for i, (x, y, z, s, k, a, t) in enumerate(((-.76, .12, -.36, .30, 0, 12, 0), (-.52, .10, -.30, .20, 4, -8, 10), (.76, .12, -.36, .30, 1, -12, 0), (.52, .10, -.29, .20, 6, 10, -8), (-.80, .14, -.72, .34, 2, 20, -8), (-.56, .13, -.80, .34, 5, -6, 8), (.80, .14, -.72, .34, 3, -18, 10), (.54, .13, -.82, .34, 4, 8, -6), (-.80, .47, -.80, .27, 1, 12, 14), (.78, .47, -.80, .27, 0, -10, -12), (-.56, .45, -.92, .25, 3, -10, -14), (.56, .45, -.92, .25, 2, 12, 12), (-.36, .12, -.92, .30, 6, 0, 6), (.34, .12, -.92, .30, 5, 0, -6), (-.86, .72, -.90, .20, 6, 10, -6), (.70, .72, -.92, .20, 4, -10, 8))):
        ms.append(pl[k].scale(s).rot('z', t).rot('y', a).move(x, y, z))
    for i in range(34):  # カプセル
        s = 1 if i % 2 else -1
        x, z = s * r.uniform(.44, .90), r.uniform(-.46, -.20)
        ms.append((lathe([(.034 * math.cos(t), .034 * math.sin(t)) for t in np.linspace(-1.57, 0, 8)], (RI, CY, YE)[i % 3], 24) + lathe([(.034 * math.cos(t), .034 * math.sin(t)) for t in np.linspace(0, 1.57, 8)], CR, 24)).rot('z', r.uniform(0, 180)).rot('y', r.uniform(0, 180)).move(x, .085, z))
    # アーム（右上で、くまをつかむ）
    x, z = .60, -.45
    cl = [BOX(.20, .07, .52, .02, CY, 50).move(x, 1.235, -.56), tube(np.array([[x, 1.23, z], [x, 1.08, z]]), .013, SI, 12), lathe([(0, .11), (.045, .11), (.075, .08), (.080, .02), (.055, 0), (0, 0)][::-1], PK, 50, 30).move(x, .985, z), ring(.081, .008, G, 60, k=8).rot('x', 90).move(x, 1.02, z)]
    for a in (30, 150, 270):
        cl.append(tube(curve([(.03, .0, 0), (.125, -.045, 0), (.150, -.14, 0), (.085, -.225, 0), (.045, -.235, 0)], 30), np.interp(np.linspace(0, 1, 30), [0, .7, 1], [.013, .013, .007]), SI, 10).rot('y', a).move(x, .985, z)), cl.append(sphere(.019, G, 14).move(.125, -.045, 0).rot('y', a).move(x, .985, z))
    cl.append(pl[3].scale(.22).rot('y', -14).move(x, .73, z))
    return [('back', join(ms), M), ('claw', join(cl), M)], day(1.0, .92)


# ───────── 空の気球（SSR） ─────────
def balloon(cols, seed=0, n=16, deco=True):
    """気球（球の半径1、まん中が原点）。0 布 1 金 2 かご 3 縄 4 炎 5 白"""
    t = np.linspace(.02, 1, 60)
    prof = np.stack([np.sin(np.pi * np.clip(t, 0, 1) ** .92) ** .82 * (1 - .10 * (1 - t) ** 2), -1.22 + 2.25 * t], 1)
    prof[:, 0] = np.maximum(prof[:, 0], np.where(t < .5, .16, 0))
    a = np.linspace(0, TAU, n * 12, endpoint=False)
    g = 1 - .045 * (1 - np.abs(np.sin(a * n / 2)) ** .5)
    P = np.stack([np.sin(a)[None] * prof[:, :1] * (1 - (1 - g[None]) * np.clip(prof[:, :1] * 1.4, 0, 1)), np.repeat(prof[:, 1:], len(a), 1), np.cos(a)[None] * prof[:, :1] * (1 - (1 - g[None]) * np.clip(prof[:, :1] * 1.4, 0, 1))], -1)
    C = [lin(c) for c in cols]
    m = gridmesh(P, 0, loop_v=True, crease=180)
    def col(q):
        k = np.floor((np.arctan2(q[:, 0], q[:, 2]) / TAU * n) % n).astype(int)
        y = q[:, 1]
        z = np.abs(((np.arctan2(q[:, 0], q[:, 2]) / TAU * n) % 1) - .5) * 2
        o = np.array([C[i % 2] for i in k])
        band = np.abs(y + .02) < .20
        o = np.where(band[:, None], C[2], o)
        zig = np.abs(np.abs(y + .02) - .20) < .035
        o = np.where(zig[:, None], lin('#FFD25A') * 1.0, o)
        top = y > .84
        return np.where(top[:, None], C[2], o)
    # 縫い目の色がにじまないよう、面ごとに色を決める
    c = col(m.v.mean(1))
    m.c = np.repeat(np.asarray(c, np.float32)[:, None], 3, 1)
    ms = [m]
    if deco:
        for i in range(8):
            o = (_star3().scale(.12) if i % 2 else extrude(heart_poly(.24), .06, .025, 1, 30, puff=.02)).mat(5 if i % 2 else 1)
            ms.append(o.move(0, -.02, .985).rot('y', 45 * i))
    ms += [ring(.17, .020, 1, 60, k=8).rot('x', 90).move(0, -1.19, 0), sphere(.055, 1, 20).move(0, 1.05, 0)]
    # かご
    bz = lambda y: .20 + .03 * (y + 1.95) * 2
    a = np.linspace(0, TAU, 200, endpoint=False)
    Q = np.stack([np.stack([np.sin(a) * bz(y) * (1 + .030 * np.sign(np.sin(a * 24)) * (1 if j % 2 else -1)), np.full(200, y), np.cos(a) * bz(y) * (1 + .030 * np.sign(np.sin(a * 24)) * (1 if j % 2 else -1))], 1) for j, y in enumerate(np.linspace(-1.98, -1.70, 16))], 0)
    ms.append(gridmesh(Q, 2, loop_v=True, crease=60)), ms.append(ring(.225, .026, 2, 80, k=10).rot('x', 90).move(0, -1.69, 0)), ms.append(ring(.205, .020, 2, 80, k=10).rot('x', 90).move(0, -1.98, 0)), ms.append(lathe([(0, -1.97), (.2, -1.97)], 2, 40))
    for i in range(8):
        b = TAU * (i + .5) / 8
        ms.append(tube(np.array([[math.sin(b) * .165, -1.19, math.cos(b) * .165], [math.sin(b) * .215, -1.69, math.cos(b) * .215]]), .008, 3, 6))
        ms.append(sphere(.045, 6, 14).scale(1, 1.25, .8).move(math.sin(b) * .245, -1.80, math.cos(b) * .245))
    ms += [lathe([(0, 0), (.05, 0), (.06, .05), (.045, .09), (0, .09)], 1, 30).move(0, -1.46, 0), lathe([(0, 0), (.045, .04), (.05, .08), (.02, .19), (0, .25)], 4, 24, 180).move(0, -1.37, 0)]
    return join(ms)


def balloon_parts():
    M = [Mat('petal', '#FFFFFF', rough=.35, thru=.16), GOLD(.17), Mat('paint', '#B9783C', rough=.7), Mat('paint', '#E8D2A8', rough=.8), GLOW(7, 3.6, .9), PAINT('#FFFDFA'), PAINT('#E05A7A', .8, 0)]
    b1 = balloon(('#FF5C7A', '#FFF3E4', '#3A6FE0'), 1).scale(.335).rot('y', 10).rot('z', 2).move(-.70, 1.24, -.62)
    b2 = balloon(('#2FB6C8', '#FFF6D8', '#FF8A3C'), 2).scale(.290).rot('y', -8).rot('z', -2).move(.75, 1.14, -.48)
    b3 = balloon(('#A77BF0', '#FFE9F6', '#FFCF4A'), 3, deco=False).scale(.150).move(-.34, 1.50, -1.4)
    b4 = balloon(('#FFC93F', '#FFFFFF', '#FF6FA5'), 4, deco=False).scale(.165).move(.36, 1.52, -1.35)
    N = [Mat('petal', '#FFFFFF', rough=.8, thru=.12), Mat('paint', '#FFFFFF', rough=.4, coat=.7, coat_rough=.1), GOLD(.18), Mat('paint', '#FFFFFF', rough=.25, coat=1, coat_rough=.04), Mat('paint', '#FFFFFF', rough=.5, coat=.5), PAINT('#FFFDFA')]
    ms = []
    # にじ（奥）
    RB = ['#FF6B7E', '#FFA552', '#FFE066', '#7FE08A', '#5CC4FF', '#6E86FF', '#B884FF']
    t = np.linspace(0, np.pi, 120)
    for i, c in enumerate(RB):
        R0 = 1.12 - i * .052
        q = tube(np.stack([np.cos(t) * R0, .16 + np.sin(t) * R0 * .98, np.full(120, -1.30)], 1), .0285, 3, 16)
        ms.append(q.paint(lambda p, c=c: np.tile(lin(c), (len(p), 1))))
    # 木の空の甲板: 丸い板張り、金のふち、手すり
    wood = lambda q: np.array(lin('#D79A5E')) * (1 + .16 * noise3(np.c_[q[:, 0] * 30, q[:, 1] * 0, q[:, 2] * 3], 3, 3) + .13 * (np.floor(q[:, 0] / .088) % 2 - .5))[:, None] * np.where((np.abs((q[:, 0] / .088) % 1 - .5) > .47)[:, None], .45, 1)
    dk = gridmesh(np.stack([np.stack([np.sin(b) * k, np.full(200, .045), np.cos(b) * k], 1) for b in [np.linspace(0, TAU, 200, endpoint=False)] for k in np.linspace(.001, .90, 220)], 0), 4, loop_v=True, crease=180).paint(wood) + lathe([(.90, .045), (.915, .035), (.915, -.03), (.88, -.05), (0, -.05)][::-1], 4, 200, 30).paint(lambda q: np.tile(lin('#B9753C'), (len(q), 1)))
    ms.append(dk.scale(1, 1, .62).move(0, 0, -.50))
    ov = lambda R0, y, n=200: np.stack([np.sin(np.linspace(0, TAU, n, endpoint=False)) * R0, np.full(n, y), np.cos(np.linspace(0, TAU, n, endpoint=False)) * R0 * .62 - .50], 1)
    ms += [tube(ov(.92, .030), .014, 2, 10, loop=True), tube(ov(.92, -.030), .012, 2, 10, loop=True)]
    ms.append(lathe([(0, .088), (.42, .088), (.44, .078), (.45, .04), (0, .04)][::-1], 5, 140, 30).move(0, 0, -.44)), ms.append(ring(.446, .010, 2, 140, k=10).rot('x', 90).move(0, .066, -.44))
    for i in range(16):  # 羅針盤の星
        L = .33 if i % 4 == 0 else .21 if i % 2 == 0 else .12
        ms.append(extrude([(-.022, 0), (0, L), (.022, 0), (0, -.02)][::-1], .008, .003, 2 if i % 2 == 0 else 3, 24).paint(lambda q, i=i: np.tile(np.array([1, 1, 1.]) if i % 2 == 0 else lin('#5CA8F0'), (len(q), 1))).rot('z', 22.5 * i).rot('x', -90).move(0, .090, -.44))
    # 手すりと旗
    post = [b for b in np.radians(np.r_[np.linspace(62, 298, 13)])]
    top = []
    for b in post:
        x, z = math.sin(b) * .90, math.cos(b) * .90 * .62 - .50
        ms += [lathe([(0, 0), (.026, 0), (.026, .02), (.013, .04), (.019, .13), (.013, .22), (.024, .245), (0, .25)], 5, 20, 40).move(x, .045, z), sphere(.026, 2, 16).move(x, .315, z)]
        top.append((x, .285, z))
    ms.append(tube(curve(top, 120), .016, 2, 10))
    FC = ['#FF6B8E', '#FFD24A', '#5CC4FF', '#8FE0A0', '#C79BFF']
    for i in range(len(top) - 1):
        p0, p1 = np.array(top[i]), np.array(top[i + 1])
        for k in (.27, .73):
            c = p0 + (p1 - p0) * k
            w = extrude([(-.034, 0), (0, -.075), (.034, 0)], .006, .002, 3, 20).paint(lambda q, i=i, k=k: np.tile(lin(FC[(i * 2 + (k > .5)) % 5]), (len(q), 1)))
            d = p1 - p0
            ms.append(w.rot('y', -math.degrees(math.atan2(d[2], d[0]))).move(*(c + [0, -.012, .010])))
    tint = lambda q: lin('#9FC0F2') + (lin('#FFFFFF') - lin('#9FC0F2')) * np.clip((q[:, 1:2] + .15 + .05 * noise3(q * 5, 3, 2)[:, None]) / .22, 0, 1)
    r = rng(8)
    back = cloud([(x, .02 + .08 * r.random() + .10 * abs(x) ** 2, -.98 - .2 * r.random(), .12 + .07 * r.random()) for x in np.linspace(-1.0, 1.0, 14)], 0, 3, 180).paint(tint)
    front = cloud([(s * x, y, z, q) for s in (-1, 1) for x, y, z, q in ((.99, -.02, -.10, .115), (.84, -.035, -.02, .095), (.68, -.055, .02, .080), (.54, -.085, .04, .070), (.42, -.115, .05, .066), (1.0, .08, -.22, .075))] + [(x, -.140, .05, .062) for x in np.linspace(-.32, .32, 8)], 0, 5, 180).paint(tint)
    far = [('far-a', b3, M), ('far-b', b4, M)]
    return [('back', join(ms) + back, N), *far, ('balloon-l', b1, M), ('balloon-r', b2, M), ('front', front, N)], day(1.0, .95)


# 層の名前（奥から順）
LAYERS = {
    'carousel': ['back', 'horse-l2', 'horse-r2', 'horse-l', 'horse-r'], 'wings': ['halo', 'wing-l', 'wing-r', 'back', 'front'],
    'musicbox': ['gear-a', 'gear-b', 'gear-c', 'gear-d', 'back'], 'clock': ['gear-a', 'gear-b', 'gear-c', 'gear-d', 'back', 'hand-h', 'hand-m'],
    'torii': ['back', 'bough-l', 'bough-r'], 'library': ['ring', 'back', 'book-a', 'book-b', 'book-c'], 'crystal': ['back', 'float-a', 'float-b'],
    'neon': ['back', 'neon-heart', 'neon-a', 'neon-b'], 'crane': ['back', 'claw'], 'balloon': ['back', 'far-a', 'far-b', 'balloon-l', 'balloon-r', 'front'],
}
STAGES = {'carousel': carousel_parts, 'wings': wings_parts, 'musicbox': musicbox_parts, 'clock': clock_parts, 'torii': torii_parts, 'library': library_parts, 'crystal': crystal_parts, 'neon': neon_parts, 'crane': crane_parts, 'balloon': balloon_parts}


def shot(name, size=SIZE, spp=100, only=None, den=(5, 70, 13)):
    """→ [(層の名前, RGBA)]"""
    L, E = STAGES[name]()
    out = []
    for n, m, M in L:
        if only and n not in only:
            continue
        a = render(m, M, E, size=size, spp=spp, depth=6, den=den, **CAM)
        if tuple(size) == SIZE:
            np.save(f'/tmp/stage/{name}.{n}.npy', a)
        out.append((n, finish_layer(a, name)))
    return out


def stack(ims, bg=None):
    o = None
    for _, a in ims:
        i = img(a)
        o = i if o is None else Image.alpha_composite(o, i)
    return o


OUT = os.path.join(HERE, '..', '..', 'assets', 'stage')
FALLING = {'torii': 'leaf', 'wings': 'feather'}


_blur0 = kit.blur


def _fast_blur(a, s):
    """大きなぼかしは、縮めた絵でぼかして戻す（見た目は同じで、何倍も速い）"""
    k = int(min(8, s // 3))
    if k < 2 or a.shape[0] % 100 or a.shape[1] % 100:
        return _blur0(a, s)
    h, w = a.shape[0] // k, a.shape[1] // k
    re = lambda q, wh, f: np.stack([np.asarray(Image.fromarray(q[..., i].astype(np.float32), 'F').resize(wh, f)) for i in range(q.shape[2])], -1)
    return re(_blur0(re(a, (w, h), Image.BOX), s / k), (a.shape[1], a.shape[0]), Image.BICUBIC).clip(0, None)


kit.blur = _fast_blur


def finish_layer(a, name=''):
    if name == 'neon':  # ネオンのまわりは、光をにじませる
        return tone(a, .92, sat=1.16, bloom=1.1, bloom_at=1.25, halo=1.5, fade=False)
    return tone(a, .92, sat=1.12, bloom=.16, bloom_at=1.6, halo=.25, fade=False)


def falling(kind, size=110, spp=196):
    """舞い落ちる葉・羽根"""
    if kind == 'leaf':
        m, M = _maple().rot('x', -18).rot('y', 20), Mat('petal', '#F0561E', rough=.5, thru=.35)
    else:
        c0, c1 = lin('#FFFFFF'), lin('#B9A6FF')
        m = feather(1.8, .34, 0, .16).paint(lambda q: c0 + (c1 - c0) * np.clip(q[:, :1] / 1.8, 0, 1)).move(-.9, -.12, 0).rot('z', 35)
        M = Mat('petal', '#FFFFFF', rough=.5, thru=.22)
    return finish_layer(render(m, [M], day(), cam=(0, 0, 9), at=(0, 0, 0), fov=2 * math.degrees(math.atan(1.12 / 9)), size=size, spp=spp, depth=4, den=(3, 90, 12)))


def save(im, n):
    im.save(f'{OUT}/{n}.webp', quality=86, method=6)


def export_one(n):
    """1つのステージを切り出す → stage-art.ts の行"""
    ims = []
    for k in LAYERS[n]:
        a = finish_layer(np.load(f'/tmp/stage/{n}.{k}.npy'), n)
        if n in ('wings', 'balloon'):  # 雲の下の端は、まっすぐ切れずに消えていく
            t = np.clip((a.shape[0] - np.arange(a.shape[0])) / 60, 0, 1)
            a[..., 3] *= (t * t * (3 - 2 * t))[:, None]
        ims.append((k, a))
    save(stack(ims).resize((440, 360), Image.LANCZOS), n)
    ts = [f"  'stage-{n}': {{", f"    thumb: require('../../assets/stage/{n}.webp'),"]
    if n in FALLING:
        save(img(falling(FALLING[n])), FALLING[n])
        ts.append(f"    leaf: require('../../assets/stage/{FALLING[n]}.webp'),")
    ts.append('    layers: [')
    for k, a in ims:
        ys, xs = np.where(a[..., 3] > .004)
        H, W = a.shape[:2]
        x0, x1, y0, y1 = max(xs.min() - 2, 0), min(xs.max() + 3, W), max(ys.min() - 2, 0), min(ys.max() + 3, H)
        save(img(a[y0:y1, x0:x1]), f'{n}-{k}')
        b = ', '.join(f'{v:.4f}' for v in (x0 / W, y0 / H, (x1 - x0) / W, (y1 - y0) / H))
        ts.append(f"      {{ name: '{k}', img: require('../../assets/stage/{n}-{k}.webp'), box: [{b}] }},")
    return ts + ['    ],', '  },']


def export():
    """描き終えた層（/tmp/stage の .npy）を切り出して、assets/stage と components/stage-art.ts へ"""
    from multiprocessing import Pool
    os.makedirs(OUT, exist_ok=True)
    ts = ['// scripts/item3d/stages.py が書き出した一覧（手で直さない）。box は絵の中の位置 [左, 上, 幅, 高さ]（0〜1）', "import type { StageId } from '@/lib/stages';", '', 'export type StageLayer = { name: string; img: number; box: readonly [number, number, number, number] };', '', '/** layers は奥から順。front は推しの手前。leaf は舞い落ちる物、thumb は止まった1枚 */', 'export const STAGE_ART: Record<StageId, { thumb: number; leaf?: number; layers: StageLayer[] }> = {']
    with Pool(4) as p:
        for q in p.map(export_one, STAGES, 1):
            ts += q
    ts.append('};')
    open(os.path.join(HERE, '..', '..', 'src', 'components', 'stage-art.ts'), 'w').write('\n'.join(ts) + '\n')


if __name__ == '__main__':
    import sys, time
    os.makedirs('/tmp/stage', exist_ok=True)
    if sys.argv[1:] == ['export']:
        export()
        sys.exit()
    k, spp = float(sys.argv[1]), int(sys.argv[2])
    for n in sys.argv[3:] or STAGES:  # 「wings:back,front」のように書くと、その層だけ描く
        t = time.time()
        n, _, only = n.partition(':')
        L = shot(n, (int(1100 * k), int(900 * k)), spp, only.split(',') if only else None)
        for q, a in L:
            img(a).save(f'/tmp/stage/{n}.{q}.png')
        if not only:
            stack(L).save(f'/tmp/stage/{n}.png')
        print(n, round(time.time() - t), 's', flush=True)
