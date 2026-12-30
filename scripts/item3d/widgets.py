"""ウィジェットの着せ替え（10種）の立体。形も色も計算だけで作る（外の素材・AIは使わない）。
絵は1枚で、推しの写真の所だけ穴（半透明の陰だけ）になっている。アプリとウィジェットは、写真の上にこの絵を重ねる。
推し色で染まる所（TINT）も、同じように明暗だけを残した半透明にする。
写真と文字の場所は src/lib/widget-skin.ts の表（158×158 と 338×158 の画面での位置）を、アプリと一緒に使う。
使い方: python3 scripts/item3d/widgets.py 名前 [s|m] [--spp 100] [--test]"""
import argparse, json
from goods import *
from frames import _flower
from goods import _heart, _p_crown, _sheet_hole, _star3, _tape

ROOT = os.path.join(HERE, '..', '..')
PLAN = json.loads(open(f'{ROOT}/src/lib/widget-skin.ts').read().split('/* plans */')[1].split('/* end */')[0])
SIZE = {'s': (158, 158), 'm': (338, 158)}
PX = {'s': (510, 510), 'm': (1092, 510)}
# 書き出す大きさ。ウィジェットは1枚の画素数に上限があり、使えるメモリーも小さいので、いちばん大きい iPhone で見て足りる所までにする
OUT = {'s': (480, 480), 'm': (1014, 474)}
U = 79.0
CAMZ = 8.0
HOLE, TINT = 0, 1  # 材質の番号: 0=写真の穴 1=推し色で染まる所
BASE = [Mat('paint', (.5, .5, .5), rough=.8), Mat('paint', (.5, .5, .5), rough=.7)]
SKINS = {}


def skin(f):
    SKINS['wg-' + f.__name__[3:]] = f
    return f


class Stage:
    """1つの絵の場面。場所は画面の点（左上が原点）で決め、z は手前がプラス（点）"""
    def __init__(self, name, fam):
        self.fam, self.wide = fam, fam == 'm'
        self.W, self.H = SIZE[fam]
        self.plan = PLAN[name][fam]
        self.ms, self.mats = [], list(BASE)

    def mat(self, *a, **k):
        self.mats.append(a[0] if isinstance(a[0], list) else Mat(*a, **k))
        return len(self.mats) - 1

    def at(self, x, y, z=0):
        return (x - self.W / 2) / U, (self.H / 2 - y) / U, z / U

    def add(self, mesh, x=None, y=None, z=0, s=None):
        if s is not None:
            mesh = mesh.scale(s / U)
        self.ms.append(mesh if x is None else mesh.move(*self.at(x, y, z)))

    def photo(self):
        p = self.plan['photo']
        return p['x'] + p['w'] / 2, p['y'] + p['h'] / 2, p['w'], p['h'], p.get('r')

    def text(self):
        t = self.plan['text']
        return t['x'] + t['w'] / 2, t['y'] + t['h'] / 2, t['w'], t['h']

    def hole(self, z=0, grow=.8):
        """写真の場所の板"""
        x, y, w, h, r = self.photo()
        P = circ(w / 2 + grow)[0] if r is None else rrect(w + grow * 2, h + grow * 2, r + grow)[0]
        self.add(self.turn(disc(P, HOLE)).scale(1 / U), x, y, z)

    def turn(self, m):
        """写真のかたむき（時計まわりがプラス）"""
        return m.rot('z', -self.plan['photo'].get('rot', 0))

    def shoot(self, env, spp, seed=1, depth=8, den=(4, 110, 12), k=1.0):
        px = tuple(int(v * k) for v in PX[self.fam])
        cam = dict(cam=(0, 0, CAMZ), at=(0, 0, 0), fov=2 * math.degrees(math.atan(1 / CAMZ)))
        m = join(self.ms)
        a = render(m, self.mats, env, size=px, spp=spp, depth=depth, seed=seed, den=den, **cam)
        ink = {HOLE: (1., 0, 0), TINT: (0, 1., 0)}
        g = [self.mats[i] if self.mats[i][0] == KINDS['glass'] else Mat('glow', emit=ink.get(i, (0, 0, 0))) for i in range(len(self.mats))]
        q = render(Mesh(m.v, m.n, m.m), g, np.zeros((8, 16, 3), np.float32), size=px, spp=36, depth=6, den=None, **cam)
        return a, q


def board(w, h, r, z0, z1, m, col, n=420, b=.6, rings=46):
    """色つきの厚い板（表の面にも細かく点を置く）"""
    P, N = rrect(w, h, r, n)
    rows = [np.c_[P, np.full(n, z0)], np.c_[P, np.full(n, z1 - b)], np.c_[P - N * b * .3, np.full(n, z1 - b * .3)], np.c_[P - N * b, np.full(n, z1)]]
    rows += [np.c_[(P - N * b) * k, np.full(n, z1)] for k in np.linspace(1, 1e-3, rings)[1:]]
    return gridmesh(np.array(rows), m, loop_v=True, crease=30).paint(lambda p: col(p[:, 0], p[:, 1]))


def disc(P, m, z=0., rings=2):
    n = len(P)
    c = P.mean(0)
    return gridmesh(np.array([np.c_[c + (P - c) * k, np.full(n, z)] for k in np.linspace(1e-3, 1, rings)[::-1]]), m, loop_v=True, crease=180)


def plane(w, h, m, f=None, n=300, bump=None):
    """手前を向いた板。f(x,y) → 色。大きさは点"""
    a, b = max(2, int(n * w / max(w, h))), max(2, int(n * h / max(w, h)))
    x, y = np.meshgrid(np.linspace(-w / 2, w / 2, a), np.linspace(-h / 2, h / 2, b), indexing='ij')
    z = np.zeros_like(x) if bump is None else bump(x, y)
    g = gridmesh(np.stack([x, y, z], -1), m, crease=180)
    if f is not None:
        g = g.paint(lambda p: f(p[:, 0], p[:, 1]))
    return g


def mixc(a, b, t):
    t = np.asarray(t)[..., None]
    return np.asarray(a) * (1 - t) + np.asarray(b) * t


def wood(light, dark, seed=1, plank=None, along='x', grain=1.0):
    """木目の色。plank=板の幅（点）"""
    L, D = lin(light), lin(dark)
    r = np.random.default_rng(seed)
    off = r.uniform(0, 90, 64)
    sh = r.uniform(-.5, .5, 64)

    def f(x, y):
        if along == 'y':
            x, y = y, x
        k = np.floor(y / plank).astype(int) % 64 if plank else np.zeros(len(x), int)
        q = np.c_[x * .012 + off[k], y * .16 + off[k] * 3, np.full(len(x), seed * 1.7)]
        n = noise3(q, seed, 4)
        ringy = .5 + .5 * np.sin((y * .35 + noise3(np.c_[x * .010 + off[k], y * .05, 0 * x], seed + 1, 3) * 7) * grain * 2.2)
        fine = noise3(np.c_[x * .05 + off[k], y * 1.3, 0 * x], seed + 2, 2)
        t = np.clip(.32 + n * .30 + ringy * .30 + fine * .16 + sh[k] * .30, 0, 1)
        c = mixc(L, D, t)
        if plank:
            e = np.abs((y / plank) % 1 - .5) * 2
            c = c * (1 - .72 * np.clip((e - .955) / .045, 0, 1))[:, None]
        return c
    return f


def tube2(pts, r, m, n=60, seg=12, loop=False):
    return tube(curve(np.array(pts, float), n, loop) if len(pts) > 2 or loop else np.array(pts, float), r, m, seg, loop=loop)


def rmesh(prof, m, seg=120, crease=35):
    """上から見る皿など: (半径, 手前へ) を z 軸のまわりに回す"""
    return lathe(np.asarray(prof, float), m, seg, crease).rot('x', 90)


# ───────── R: 推しカフェ ─────────
def macaron(c, cream, m, mc):
    ms = []
    for s in (1, -1):
        sh = lathe([(0, 8.6), (5, 8.2), (8.6, 6.4), (10.2, 3.8), (10.5, 2.6)][::-1], m, 60, 180)
        a = np.linspace(0, TAU, 150, endpoint=False)
        ft = np.stack([np.stack([np.sin(a) * R0 * (1 + .025 * np.sin(a * 37 + j) * np.sin(a * 11)), np.full(150, y), np.cos(a) * R0 * (1 + .025 * np.sin(a * 37 + j) * np.sin(a * 11))], -1) for j, (R0, y) in enumerate(((10.0, 2.7), (11.1, 2.3), (11.2, 1.4), (10.2, .9)))])
        q = sh + gridmesh(ft, m, loop_v=True, crease=180)
        ms.append((q if s > 0 else q.scale(1, -1, 1)))
    ms = [k.paint(lambda p: np.tile(lin(c), (len(p), 1)) * (1 + .06 * noise3(p * .5, 3, 2))[:, None]) for k in ms]
    ms.append(lathe([(0, -1.3), (9.6, -1.3), (10.2, 0), (9.6, 1.3), (0, 1.3)][::-1], mc, 50, 60).paint(lambda p: np.tile(lin(cream), (len(p), 1))))
    return join(ms)


def latte(S, R0, cer, gold):
    """カフェラテ（上から）。ハートのラテアート"""
    ms = [rmesh([(R0 * 1.62, 3.2), (R0 * 1.60, 4.0), (R0 * 1.52, 3.6), (R0 * 1.0, 1.6), (0, 1.2)], cer, 140, 40)]
    ms.append(rmesh([(R0 * 1.645, 2.9), (R0 * 1.645, 4.1), (R0 * 1.585, 4.1), (R0 * 1.585, 3.4)], gold, 140, 40))
    ms.append(rmesh([(R0 * .62, 1), (R0 * .82, 8), (R0 * .97, 18), (R0 * 1.0, 24), (R0 * .985, 24.8), (R0 * .955, 24.6), (R0 * .93, 22), (R0 * .90, 18)], cer, 140, 50))
    ms.append(rmesh([(R0 * .995, 23.6), (R0 * 1.008, 24.6), (R0 * .975, 25.2), (R0 * .95, 24.5)], gold, 140, 40))
    ms.append(tube2([(R0 * .90, 0, 9), (R0 * 1.32, -1, 9), (R0 * 1.52, -1, 14), (R0 * 1.34, 0, 20), (R0 * .96, 0, 20)], R0 * .085, cer, 50, 14).rot('z', -38))
    crema, milk = lin('#8A4A1E'), lin('#FFF3E0')
    hs = poly_sdf(heart_poly(R0 * 1.12, 80))
    n = 150
    a, q = np.meshgrid(np.linspace(0, TAU, 200, endpoint=False), np.linspace(1e-3, 1, n), indexing='ij')
    P = np.stack([np.cos(a) * q * R0 * .925, np.sin(a) * q * R0 * .925, np.full_like(a, 21.0)], -1)
    g = gridmesh(P, S.latte, loop_u=True, crease=180)

    def col(p):
        d = hs(np.c_[p[:, 0], p[:, 1] + R0 * .02])
        r = np.hypot(p[:, 0], p[:, 1]) / R0
        w = noise3(np.c_[p[:, :2] * .22, 0 * r], 5, 3)
        heart = 1 / (1 + np.exp((d + w * .5) * 2.4))
        rim = np.exp(-((d - 3.2 - w) / .8) ** 2) * .62 + np.exp(-((d - 6.4 - w) / .7) ** 2) * .40
        t = np.clip(heart + rim, 0, 1) * (r < .86)
        c = mixc(crema * (1.05 + .25 * w)[:, None], milk, t)
        return c * (1 - .45 * np.clip((r - .82) / .11, 0, 1))[:, None]
    ms.append(g.paint(col))
    return join(ms)


def spoon(m):
    u, v = np.meshgrid(np.linspace(0, 1, 26), np.linspace(-1, 1, 21), indexing='ij')
    w = 4.4 * np.sin(np.pi * np.clip(u * .97 + .02, 0, 1)) ** .55
    b = gridmesh(np.stack([v * w, u * 14 - 7, 2.2 * (v ** 2 + (2 * u - 1) ** 2) - 2], -1), m, crease=180)
    return b + gridmesh(np.stack([v * w, u * 14 - 7, 2.2 * (v ** 2 + (2 * u - 1) ** 2) - 2.5], -1), m, crease=180) + tube2([(0, 6.5, .2), (0, 13, 2.4), (0, 24, 2.6), (0, 35, 1.6)], np.interp(np.linspace(0, 1, 60), [0, .2, .7, 1], [1.2, .8, .9, 1.7]), m, 60, 12)


def leaf(l, w, m, c, d, bend=.2):
    u, v = np.meshgrid(np.linspace(0, 1, 24), np.linspace(-1, 1, 13), indexing='ij')
    ww = w * np.sin(np.pi * np.clip(u * .94 + .03, 0, 1)) ** .8
    P = np.stack([v * ww, u * l, bend * l * np.sin(u * 2.4) * .5 + np.abs(v) * ww * .45 + .3 * np.sin(np.abs(v) * 3 + u * 26) * (np.abs(v) > .1)], -1)
    g = gridmesh(P, m, crease=180)
    return g.paint(lambda p: mixc(lin(c), lin(d), np.clip(np.abs(p[:, 0]) / w * .9 + .15 * np.sin(p[:, 1] * 2.2 - np.abs(p[:, 0]) * 1.6), 0, 1)))


def paper(w, h, r, z, m, d=1.0):
    return slab(w, h, r, z, z + d, m, 240, .25)


def border(w, h, r, z, m, t=.35):
    P, _ = rrect(w, h, r, 400)
    return tube(np.c_[P, np.full(400, z)], t, m, 8, loop=True)


@skin
def wg_cafe(S):
    cer = S.mat('paint', '#FFFCF7', rough=.35, coat=1, coat_rough=.04)
    gold = S.mat(GOLD(.2))
    tab = S.mat('paint', '#FFFFFF', rough=.5, coat=.35, coat_rough=.22)
    S.latte = S.mat('paint', '#FFFFFF', rough=.6, coat=.6, coat_rough=.12)
    pap = S.mat('paint', '#FFF9EC', rough=.85)
    vc = S.mat('paint', '#FFFFFF', rough=.65, coat=.25, coat_rough=.3)
    red = S.mat('paint', '#E8203C', rough=.35, coat=1, coat_rough=.06)
    silver = S.mat(GOLD(.14))
    cream = S.mat('paint', '#FFFFFF', rough=.8)
    leafm = S.mat('petal', '#FFFFFF', thru=.25)
    S.add(plane(S.W + 40, S.H + 40, tab, wood('#E9B98A', '#A8693A', 3, 39.5, grain=.8), 620).move(0, 0, -.5).scale(1 / U))
    # レースの敷物と、写真をのせる皿
    x, y, w, h, _ = S.photo()
    R0 = w / 2
    n = 26
    for i in range(n):
        a = TAU * i / n
        S.add(rmesh([(R0 * .165, .1), (R0 * .165, .9), (R0 * .10, .9), (R0 * .10, .1)], cream, 30), x + math.cos(a) * R0 * 1.13, y + math.sin(a) * R0 * 1.13, 0, 1)
    S.add(rmesh([(R0 * 1.14, .1), (R0 * 1.14, 1.0), (0, 1.0)], cream, 120), x, y, 0, 1)
    S.add(rmesh([(R0 * 1.09, 1), (R0 * 1.115, 4.2), (R0 * 1.10, 4.9), (R0 * 1.07, 4.6), (R0 * 1.02, 3.2), (R0 * 1.0, 2.4), (R0 * .985, 2.2)], cer, 200, 40), x, y, 0, 1)
    S.add(rmesh([(R0 * 1.118, 4.0), (R0 * 1.112, 5.1), (R0 * 1.082, 5.0), (R0 * 1.08, 4.4)], gold, 200, 40), x, y, 0, 1)
    S.add(ring(R0 * 1.008, .55, gold, 200, k=10), x, y, 2.6, 1)
    S.hole(2.3)
    # カフェラテ
    cx, cy, cr = (334, 19, 26) if S.wide else (131, 40, 21)
    S.add(latte(S, cr, cer, gold), cx, cy, 0, 1)
    S.add(spoon(silver).rot('z', 150 if S.wide else 158), *((296, 17, 6) if S.wide else (103, 63, 6)), s=.95 if S.wide else .8)
    # お菓子
    pink, mint = ('#FF9DBB', '#FFF1DE'), ('#A9DDB4', '#FFF6E4')
    mac = [(318, 128, pink, 1.15, (58, 24)), (292, 148, mint, 1.1, (28, -40))] if S.wide else [(148, 86, pink, .82, (52, 30))]
    for mx, my, (c, k), s, (rx, rz) in mac:
        S.add(macaron(c, k, vc, vc).rot('x', rx).rot('z', rz), mx, my, 9 * s, s)
    for bx, by, s, rz in ([(150, 146, 9.5, 20), (168, 13, 8.5, -30)] if S.wide else [(101, 88, 6.8, 24)]):
        b = _berry_big(red, vc, leafm)
        S.add(b.rot('x', 62).rot('z', rz), bx, by, 6, s)
    # 葉の枝
    r = np.random.default_rng(5)
    for ox, oy, ang, k, l in ([(4, 160, 40, 6, .95), (225, -8, 168, 6, .9)] if S.wide else [(1, 97, 70, 5, .62), (98, -6, 176, 5, .7)]):
        q = curve([(0, 0, 3), (4, 16, 5), (3, 32, 6), (8, 48, 5)], 30)
        b = [tube(q, .55, leafm, 8).paint(lambda p: np.tile(lin('#7A8F5A'), (len(p), 1)))]
        for i in range(k * 2):
            p = q[int(4 + i * 24 / (k * 2))]
            b.append(leaf(12 - i * .35, 4.6, leafm, '#8DB58A', '#CFE3C2').rot('x', 16).rot('z', (58 if i % 2 else -58) + r.uniform(-9, 9)).move(*p))
        S.add(join(b).rot('z', ang), ox, oy, 0, l)
    # メニューの紙
    x, y, w, h = S.text()
    card = [paper(w + 12, h + 9, 4, .3, pap, 1.4), border(w + 6, h + 3, 2.5, 1.75, gold, .38)]
    card.append(border(w + 3.2, h + .2, 1.6, 1.75, gold, .16))
    S.add(join(card), x, y, 0, 1)
    E = studio([(-58, 40, 40, 34, '#FFF1DC', 15, 3), (-20, 72, 60, 16, '#FFFFFF', 3, 5), (60, 10, 40, 60, '#FFE6D2', 1.2, 10)], top=(.75, .74, .78), mid=(.62, .58, .58), low=(.45, .38, .34))
    return E, dict(exposure=1.0, sat=1.12, bloom=(.10, 1.8, 0), ref=.40)


@once
def _berry_big(red, seed, green):
    """いちご（先が +y）"""
    f = lambda p: p * np.c_[1 - .42 * p[:, 1:2].clip(0, 1) ** 1.4, np.full((len(p), 1), 1.18), 1 - .42 * p[:, 1:2].clip(0, 1) ** 1.4]
    ms = [sphere(1, red, 60).warp(f)]
    for i in range(70):
        t = -1 + 2 * (i + .5) / 70
        a = i * 2.39996
        q = np.array([[math.sqrt(1 - t * t) * math.cos(a), t, math.sqrt(1 - t * t) * math.sin(a)]])
        ms.append(sphere(.045, seed, 8).scale(.8, 1.5, .8).move(*f(q * 1.0)[0]).paint(lambda p: np.tile(lin('#FFD978'), (len(p), 1))))
    for i in range(7):
        ms.append(leaf(.85, .26, green, '#4E9A3E', '#8CCB6A', .5).rot('x', 78).rot('y', 360 / 7 * i).move(0, -1.12, 0))
    ms.append(tube2([(0, -1.1, 0), (.05, -1.4, .05), (.16, -1.6, .1)], .07, green, 20, 8).paint(lambda p: np.tile(lin('#6BAA4A'), (len(p), 1))))
    return join(ms)


# ───────── SR: レトロテレビのお部屋 ─────────
def plant(S, leafm, pot, soil):
    r = np.random.default_rng(8)
    ms = [lathe([(0, 0), (8, 0), (8.6, .6), (10.6, 15), (11.6, 15.4), (11.6, 18.4), (10.4, 18.6), (10, 16.5), (0, 16.5)], pot, 70, 35), lathe([(0, 16.6), (10.2, 16.6)][::-1], soil, 40)]
    for i in range(26):
        t = i / 25
        l = 30 - 12 * t
        g = leaf(l * r.uniform(.9, 1.1), 4.2, leafm, '#2F8F57', '#8FD79A', .9).rot('x', 62 - 58 * t).rot('y', 137.5 * i).move(0, 17 + t * 5, 0)
        ms.append(g)
    return join(ms)


def heart_flat(s, d, m, res=40):
    return extrude(heart_poly(2 * s, 60), d, d * .4, m, res)


@skin
def wg_tv(S):
    W_, H_ = S.W, S.H
    white = S.mat('paint', '#FFFDFA', rough=.4, coat=.7, coat_rough=.12)
    gold = S.mat(GOLD(.18))
    woodm = S.mat('paint', '#FFFFFF', rough=.4, coat=.8, coat_rough=.12)
    cream = S.mat('paint', '#FFF3DF', rough=.35, coat=1, coat_rough=.05)
    dark = S.mat('paint', '#2A2230', rough=.4, coat=1, coat_rough=.08)
    leafm = S.mat('petal', '#FFFFFF', thru=.25)
    pot = S.mat('paint', '#FFFFFF', rough=.4, coat=1, coat_rough=.06)
    soil = S.mat('paint', '#5A3A2A', rough=.9)
    glow = S.mat('glow', emit=(1.75, 1.62, 1.42))
    lamp = S.mat('glow', emit=(5.2, 3.4, 1.7))
    bulb = S.mat('glow', emit=(7, 4.6, 2.2))
    wire = S.mat('paint', '#7A6656', rough=.5)
    vc = S.mat('paint', '#FFFFFF', rough=.45, coat=.6, coat_rough=.12)
    table = 92 if not S.wide else 128  # 棚の天板の高さ
    # 壁紙（推し色）と、しま・小さなハート
    hs = poly_sdf(heart_poly(5.4, 60))

    def paperwall(x, y):
        u = (x / 13) % 2
        i = np.floor(x / 13)
        stripe = np.where(u < 1, 1.42, 1.72)
        yy = y - 10 * (np.floor(i / 2) % 2)
        d = hs(np.c_[(x / 13 % 1 - .5) * 13, (yy / 20 % 1 - .5) * 20])
        c = stripe + np.where(u < 1, .42, -.34) * np.clip(.5 - d / .5, 0, 1)
        return np.repeat((c + .10 * (np.abs(x / 13 % 1 - .5) > .46))[:, None], 3, 1)
    S.add(plane(W_ + 80, H_ + 60, TINT, paperwall, 1100).move(0, 0, -34).scale(1 / U))
    # 天井の回りぶちと電飾
    S.add(garland(S, wire, bulb, gold))
    # 棚（天板と、引き出し）
    f = wood('#D79A62', '#8F5730', 6, None, grain=.7)
    top = plane(W_ + 80, 9, woodm, f, 500)
    S.add(BOX(W_ + 80, 5, 40, 1.2, woodm, 120).paint(lambda p: f(p[:, 0], p[:, 1] * 2 + p[:, 2] * .8)).scale(1 / U), W_ / 2, table + 2.5, -14)
    S.add(BOX(W_ + 80, 80, 34, .6, woodm, 120).paint(lambda p: f(p[:, 0] + 40, p[:, 1]) * .8).scale(1 / U), W_ / 2, table + 45, -17)
    # テレビ
    x, y, w, h, r = S.photo()
    k = w / 76
    bw, bh, dx = w + 32 * k, h + 17 * k, 9 * k
    S.add(board(bw, bh, 13 * k, -26 * k, 5 * k, woodm, wood('#B56A3A', '#6E3A1C', 9, None, grain=.9), b=2.2 * k), x + dx, y, 0, 1)
    P, N = rrect(bw - 5 * k, bh - 5 * k, 11 * k, 400)
    S.add(tube(np.c_[P, np.full(400, 5.0 * k)], .8 * k, gold, 10, loop=True), x + dx, y, 0, 1)
    fr = rrect(w, h, r, 480)
    S.add(sweep(fr, [(-.3 * k, 5.1 * k), (.3 * k, 5.8 * k), (2.2 * k, 6.6 * k), (4.4 * k, 7.4 * k), (6.2 * k, 6.4 * k), (6.6 * k, 4.6 * k), (6.6 * k, 1), (0, -1)], cream, 60), x, y, 0, 1)
    S.add(tube(np.c_[rrect(w + 1.2 * k, h + 1.2 * k, r, 400)[0], np.full(400, 4.4 * k)], .45 * k, gold, 8, loop=True), x, y, 0, 1)
    S.hole(5.2 * k, 1.2)
    for i, yy in enumerate((-20 * k, -3 * k)):  # つまみ
        g = rmesh([(5.4 * k, 4.8 * k), (5.4 * k, 8 * k), (4.8 * k, 9.4 * k), (0, 9.6 * k)], cream, 60, 40) + ring(5.5 * k, .55 * k, gold, 60, k=8).move(0, 0, 5.4 * k) + BOX(1.1 * k, 7 * k, 1.4 * k, .3, gold, 20).rot('z', 30 - i * 74).move(0, 0, 9.8 * k)
        S.add(g, x + w / 2 + 13.4 * k, y + yy, 0, 1)
    for i in range(4):  # スピーカーの線
        S.add(BOX(11 * k, 1.5 * k, 1.6 * k, .5, dark, 24), x + w / 2 + 13.4 * k, y + (12 + i * 3.6) * k, 5 * k, 1)
    for s in (-1, 1):  # アンテナと足
        S.add(tube2([(0, 0, -8 * k), (s * 15 * k, 21 * k, -9 * k)], .75 * k, gold, seg=10), x + dx, y - bh / 2, 0, 1)
        S.add(sphere(1.9 * k, cream, 24), x + dx + s * 15 * k, y - bh / 2 - 21 * k, -9 * k, 1)
        S.add(tube2([(0, 2, -6 * k), (s * 3 * k, -(table - y - bh / 2) - 1, -3 * k)], np.linspace(2 * k, 1.2 * k, 2), gold, seg=12), x + dx + s * bw * .34, y + bh / 2, 0, 1)
    S.add(sphere(5 * k, dark, 30).scale(1, .6, 1), x + dx, y - bh / 2, -8 * k, 1)
    # 植木・ランプ・本
    if S.wide:
        S.add(plant(S, leafm, pot, soil), 14, table, -20, 1.15)
        lx, lz, ls = 316, -22, 1.05
    else:
        S.add(plant(S, leafm, pot, soil), 11, table, -16, .72)
        lx, lz, ls = 148, -20, .72
    L = lathe([(0, 0), (8, 0), (8, 1.2), (2.4, 3), (1.4, 6), (1.2, 26), (0, 26)], gold, 50, 40) + lathe([(13, 24), (7.5, 43)], lamp, 60, 60).paint(lambda p: np.tile([.55, .52, .5], (len(p), 1)) + .8 * np.exp(-((p[:, 1:2] - 30) / 7) ** 2)) + ring(13.1, .5, gold, 60, k=8).rot('x', 90).move(0, 24, 0) + ring(7.6, .4, gold, 60, k=8).rot('x', 90).move(0, 43, 0)
    S.add(L, lx, table, lz, ls)
    # 光る看板（文字の場所）
    x, y, w, h = S.text()
    bx = slab(w + 13, h + 11, 5, -6, 2.6, white, 300, 1.2)
    S.add(bx, x, y, 8, 1)
    S.add(slab(w + 6, h + 4, 2.4, 1, 2.9, glow, 240, .2), x, y, 8, 1)
    S.add(sweep(rrect(w + 6, h + 4, 2.4, 400), [(-.4, 1.5), (0, 3.6), (1, 4.2), (3.1, 4), (3.6, 2.4), (3.6, 1)], white, 40), x, y, 8, 1)
    S.add(border(w + 6.8, h + 4.8, 2.6, 4.2, gold, .4), x, y, 8, 1)
    for i in (-1, 1):  # 文字をはめる細い段
        S.add(BOX(w + 5, .55, .8, .2, white, 60), x, y + i * h * .235, 11.2, 1)
    E = studio([(-52, 46, 44, 34, '#FFF3E2', 10, 3), (48, 20, 20, 70, '#FFFFFF', 3, 4), (0, -30, 160, 40, '#FFE4D0', .4, 10)], top=(.86, .84, .88), mid=(.62, .58, .60), low=(.40, .34, .32))
    return E, dict(exposure=.92, sat=1.10, bloom=(.35, 1.5, 0), ref=.42, gloss=.16)


def garland(S, wire, bulb, gold):
    ms = []
    n = 3 if S.wide else 2
    for j in range(n):
        x0, x1 = S.W * j / n - (6 if j == 0 else 0), S.W * (j + 1) / n + (6 if j == n - 1 else 0)
        u = np.linspace(0, 1, 40)
        q = np.stack([x0 + (x1 - x0) * u, 3 + 11 * (1 - (2 * u - 1) ** 2), np.full(40, -27.)], 1)
        w = np.array([S.at(*p) for p in q])
        ms.append(tube(w, .28 / U, wire, 8))
        for i in range(1, 6 if S.wide else 5):
            p = w[int(i * 40 / (6 if S.wide else 5))]
            ms.append(sphere(1.5 / U, bulb, 16).scale(1, 1.3, 1).move(p[0], p[1] - 2.4 / U, p[2]))
            ms.append(lathe([(0, 0), (.8, 0), (.8, 1.4), (0, 1.4)], gold, 12).scale(1 / U).move(p[0], p[1] - 1.2 / U, p[2]))
    return join(ms)


# ───────── R: ときめきレター ─────────
@skin
def wg_letter(S):
    W_, H_ = S.W, S.H
    linen = S.mat('paint', '#FFFFFF', rough=.95)
    pap = S.mat('paint', '#FFFDF8', rough=.85)
    env = S.mat('paint', '#FFFFFF', rough=.85)
    gold = S.mat(GOLD(.2))
    wax = S.mat('paint', '#C81E4E', rough=.35, coat=.9, coat_rough=.18)
    petal = S.mat('petal', '#FFFFFF', thru=.3)
    stam = S.mat('paint', '#FFD36A', rough=.6)
    navy = S.mat('paint', '#22306E', rough=.25, coat=1, coat_rough=.03)
    tape = S.mat('paint', '#FFFFFF', rough=.8)
    silk = S.mat('metal', (.95, .45, .58), rough=.42)
    leafm = S.mat('petal', '#FFFFFF', thru=.25)

    def cloth(x, y):
        a, b = np.sin(x * 3.1), np.sin(y * 3.1)
        n = noise3(np.c_[x * .05, y * .05, 0 * x], 4, 3)
        sl = noise3(np.c_[x * .06, y * 1.4, 0 * x], 6, 2) + noise3(np.c_[x * 1.4, y * .06, 0 * x], 7, 2)
        return mixc(lin('#8FA9D8'), lin('#6F8BC4'), np.clip(.5 + .28 * a * b + .18 * n + .16 * sl, 0, 1))
    S.add(plane(W_ + 40, H_ + 40, linen, cloth, 1000, lambda x, y: .10 * np.sin(x * 3.1) * np.sin(y * 3.1)).move(0, 0, -.4).scale(1 / U))
    # 封筒
    def envelope(w, h):
        c = lambda c_: (lambda p: np.tile(lin(c_), (len(p), 1)))
        ms = [paper(w, h, 2, 0, env, 1.2).paint(c('#FFDCE6'))]
        v = [(-w / 2 + 1, h / 2 - 1), (w / 2 - 1, h / 2 - 1), (2.5, -h * .10), (0, -h * .135), (-2.5, -h * .10)]
        ms.append(extrude(v[::-1], .8, .25, env, 70).paint(c('#FFC9D9')).move(0, 0, 2.2))
        for s in (-1, 1):
            ms.append(tube2([(s * w / 2 - s, -h / 2 + 1, 1.3), (s * 3, -h * .06, 1.5)], .22, env, seg=6).paint(c('#F3AFC4')))
        ms.append(tube(np.array([[-w / 2 + 3, h / 2 - 2.4, 2.75], [0, -h * .085, 2.75], [w / 2 - 3, h / 2 - 2.4, 2.75]]), .22, gold, 6))
        a = np.linspace(0, TAU, 90, endpoint=False)
        r0 = 8 * (1 + .05 * np.sin(a * 5 + 1) + .035 * np.sin(a * 9))
        ms.append(extrude(np.stack([np.cos(a) * r0, np.sin(a) * r0], 1), 2.6, 1.1, wax, 60).move(0, -h * .10, 3.6))
        ms.append(ring(5.6, .5, wax, 60, k=8).move(0, -h * .10, 4.9))
        ms.append(extrude(heart_poly(6.4, 60), 1.3, .55, wax, 40, puff=.4).move(0, -h * .10, 5.0))
        return join(ms)
    if S.wide:
        S.add(envelope(92, 62).rot('z', 11), 306, 20, 0, 1)
    else:
        S.add(envelope(66, 48).rot('z', -9), 124, 36, 0, .98)
    # ポラロイド
    x, y, w, h, r = S.photo()
    k = w / 62
    b = h * .20
    fr = _sheet_hole(w + 11 * k, h + 11 * k + b, 1.6 * k, 0, b / 2, w, h, 0, 1.6, pap)
    S.add(S.turn(fr.move(0, -b / 2, 2.4)), x, y, 0, 1)
    S.hole(3.4, .8)
    hh = heart_flat(3.2 * k, .5, wax).move(0, -h / 2 - 5.5 * k - b * .36, 4.2)
    S.add(S.turn(hh), x, y, 0, 1)
    S.add(S.turn(_tape(26 * k, 8 * k, tape, 0, h / 2 + 5 * k, 7, 4.6).paint(lambda p: mixc(lin('#FFE08A'), lin('#FFF6D8'), (np.floor((p[:, 0] + p[:, 1]) / (2.2 * k)) % 2)))), x, y, 0, 1)
    # 便せん（文字の場所）
    x, y, w, h = S.text()

    def rule(px, py):
        q = np.tile(lin('#FFFDF6'), (len(px), 1))
        d = np.abs(np.abs(px) - w / 2 - 3) + 0 * py
        return q
    S.add(paper(w + 13, h + 10, 2.5, .2, pap, 1.0).rot('z', -1.2).paint(lambda p: np.tile(lin('#F6D9E2'), (len(p), 1))), x + 1.5, y + 1, 0, 1)
    S.add(paper(w + 12, h + 9, 2, 1.6, pap, 1.0).paint(lambda p: rule(p[:, 0], p[:, 1])), x, y, 0, 1)
    n = int(w / 5)
    for i in range(n):  # 縫い目のふち
        px = -w / 2 - 1 + (w + 2) * (i + .5) / n
        for s in (-1, 1):
            S.add(tube(np.array([[px - 1.3, s * (h / 2 + 1.6), 2.75], [px + 1.3, s * (h / 2 + 1.6), 2.75]]), .32, wax, 6), x, y, 0, 1)
    # 花とリボン、万年筆
    r = np.random.default_rng(3)
    F = [(148, 10, 1, 9), (161, 24, 3, 6), (143, 27, 0, 7), (330, 140, 1, 11), (315, 149, 2, 8), (333, 122, 3, 6.5)] if S.wide else [(99, 80, 1, 8.5), (111, 87, 3, 5.6), (90, 88, 0, 6), (151, 88, 2, 7)]
    for fx, fy, kd, sz in F:
        m = _flower(kd)
        m = Mesh(m.v, m.n, np.where(m.m == 1, stam, petal), m.c)
        for j in range(3):
            S.add(leaf(1.5, .42, leafm, '#6FA36A', '#BCD9A4', .3).rot('z', r.uniform(0, 360)).move(0, 0, -.1), fx, fy, 4, sz)
        S.add(m.rot('x', r.uniform(-20, 20)).rot('y', r.uniform(-20, 20)), fx, fy, 6, sz)
    pen = S.wide and lathe([(0, 0), (2.4, .2), (2.8, 3), (3.1, 20), (3.0, 34)], navy, 40, 30) + lathe([(3.15, 34), (3.35, 34.4), (3.35, 36), (3.15, 36.4)], gold, 40) + lathe([(3.0, 36.4), (2.5, 52), (2.2, 58)], navy, 40, 30) + lathe([(2.3, 58), (2.3, 59), (1.6, 60), (.4, 68), (0, 69)], gold, 40, 40) + BOX(1.1, 22, .9, .3, gold, 40).move(0, 14, 3.5)
    if pen:
        S.add(pen.rot('z', 64), 214, 150, 4, 1)
    E = studio([(-56, 42, 40, 34, '#FFF6E8', 15, 3), (-20, 72, 60, 16, '#FFFFFF', 3, 5), (60, 10, 40, 60, '#E6ECFF', 1.4, 10)], top=(.76, .76, .82), mid=(.62, .60, .64), low=(.45, .40, .42))
    return E, dict(exposure=.98, sat=1.14, bloom=(.10, 1.8, 0), ref=.40)


# ───────── R: ふわふわ気球 ─────────
def puffs(m, spots, seed=1):
    """もこもこの雲。spots: (x, y, 半径)"""
    r = np.random.default_rng(seed)
    P = np.array([(x, y, r.uniform(-.25, .25) * q, q) for x, y, q in spots])

    def f(p):
        d = np.full(len(p), 1e3)
        for x, y, z, q in P:
            d = smin(d, np.sqrt((p[:, 0] - x) ** 2 + (p[:, 1] - y) ** 2 + ((p[:, 2] - z) * 1.25) ** 2) - q, 1.6)
        return d
    lo, hi = (P[:, :3] - P[:, 3:]).min(0) - 2, (P[:, :3] + P[:, 3:]).max(0) + 2
    return sdf(f, lo, hi, int(np.clip((hi - lo).max() / 1.1, 40, 150)), m)


def cloud_spots(w, n, seed, r0=1.0):
    r = np.random.default_rng(seed)
    u = np.linspace(-1, 1, n)
    return [(x * w / 2, r.uniform(-1, 1) + 3 * (1 - x * x), r0 * (4.5 + 6.5 * (1 - x * x) ** .7 * r.uniform(.8, 1.15))) for x in u]


@skin
def wg_cloud(S):
    W_, H_ = S.W, S.H
    sky = S.mat('glow', emit=(1, 1, 1))
    cloud = S.mat('petal', '#FFFFFF', thru=.22)
    gold = S.mat(GOLD(.2))
    vc = S.mat('paint', '#FFFFFF', rough=.4, coat=.8, coat_rough=.08)
    wick = S.mat('paint', '#FFFFFF', rough=.7)
    star = S.mat('metal', (1, .78, .30), rough=.24)

    def air(x, y):
        v = np.clip(.5 - y / (H_ + 40), 0, 1)
        c = np.where((v < .5)[:, None], mixc(lin('#5DB6FF'), lin('#A9DCFF'), v / .5), mixc(lin('#A9DCFF'), lin('#FFD9EA'), np.clip((v - .5) / .4, 0, 1)))
        return c * 1.05
    S.add(plane(W_ + 90, H_ + 70, sky, air, 200).move(0, 0, -70).scale(1 / U))
    # 虹
    cx, cy, R0 = (250, 118, 92) if S.wide else (79, 112, 82)
    for i, c in enumerate(('#FF7F9E', '#FFB36B', '#FFE27A', '#8FE3A8', '#7FC4FF', '#C4A2FF')):
        S.add(ring(R0 - i * 4.6, 2.5, vc, 260, k=16).paint(lambda p, c=c: np.tile(lin(c), (len(p), 1))), cx, cy, -44, 1)
    # 遠い雲
    far = [(20, 40, 46, 1), (330, 26, 60, 2), (168, 20, 44, 3)] if S.wide else [(8, 70, 40, 1), (152, 58, 46, 2), (20, 14, 30, 3)]
    for fx, fy, fw, sd in far:
        S.add(puffs(cloud, cloud_spots(fw, 6, sd, .9), sd), fx, fy, -36, 1)
    # 気球（写真は大きな窓）
    x, y, w, h, _ = S.photo()
    k = w / 72
    R1 = w / 2 + 9 * k
    n = 16
    for i in range(n):
        a = np.linspace(TAU * i / n, TAU * (i + 1) / n, 13)
        t = np.linspace(math.asin(min(1, (w / 2 + .5) / (R1 * 1.02))), 2.2, 26)
        bul = 1 + .035 * np.sin(np.linspace(0, np.pi, 13))
        P = np.stack([np.cos(a)[None] * np.sin(t)[:, None] * R1 * 1.02 * bul, np.sin(a)[None] * np.sin(t)[:, None] * R1 * 1.02 * bul, np.repeat((np.cos(t) * R1 * .62)[:, None], 13, 1) - R1 * .20], -1)
        d = (-P[..., 1:2] / R1).clip(0, 1) * ((np.hypot(P[..., :1], P[..., 1:2]) / R1 - .86) / .16).clip(0, 1)
        P = P * np.concatenate([1 - .10 * d, 1 + .26 * d ** 1.5, np.ones_like(d)], -1)  # 下を少しすぼめて、気球の形に
        c = ('#FF7FA9', '#FFF7F0', '#FFC95C', '#FFF7F0')[i % 4]
        S.add(gridmesh(P, vc, crease=180).paint(lambda p, c=c: np.tile(lin(c), (len(p), 1))), x, y, 0, 1)
    fr = circ(w / 2, 400)
    S.add(sweep(fr, [(-.4, -4), (-.3, 3.6 * k), (.6 * k, 5 * k), (2.0 * k, 5.4 * k), (3.0 * k, 4.4 * k), (3.2 * k, 0), (3.2 * k, -4)], gold, 60), x, y, 0, 1)
    S.hole(1.2, .8)
    by = y + R1 + (17 * k if S.wide else 11.5)
    for s in (-1, 1):
        for q in (.35, 1):
            S.add(tube(np.array([[s * R1 * .52 * q, R1 * .20 + by - y - R1 * .02 - R1, -10], [s * 6.5 * k * q, 0, -8]]) * [1, 1, 1], .4 * k, wick, 8).paint(lambda p: np.tile(lin('#B98958'), (len(p), 1))), x, by, 0, 1)
    f = lambda p: mixc(lin('#E0A868'), lin('#A8703A'), .5 + .5 * np.sin(p[:, 1] * 3.2) * np.sin(np.arctan2(p[:, 0], p[:, 2]) * 22))
    bk = k if S.wide else 1.0
    S.add(lathe([(0, -9), (6, -9), (7, 0), (7.6, .8), (7.4, 1.8), (6.4, 1.6), (6, 0), (0, 0)], wick, 90, 40).scale(bk).paint(lambda p: f(p / bk)), x, by, -8 if S.wide else 9, 1)
    # 雲の看板
    tx, ty, tw, th = S.text()
    S.add(extrude(rrect(tw + 6, th + 4, 15, 90)[0], 14, 6.5, cloud, 110, puff=1.0), tx, ty, 2, 1)
    r = np.random.default_rng(6)
    P, N = rrect(tw + 4, th + 2, 14, 26 if S.wide else 22)
    w = tw
    sp = [(p[0] + n_[0] * 1.5, p[1] + n_[1] * 1.5, r.uniform(7.0, 10.5) * (1.12 if n_[1] < -.3 else 1)) for p, n_ in zip(P, N)]
    S.add(puffs(cloud, sp, 8), tx, ty, -3, 1)
    # 手前の雲と星
    near = [(66, 158, 120, 5), (330, 158, 60, 7)] if S.wide else []
    for fx, fy, fw, sd in near:
        S.add(puffs(cloud, cloud_spots(fw, 9, sd, 1.25), sd), fx, fy, 4, 1)
    for sx, sy, sz, a in ([(20, 100, 6, 12), (152, 60, 5, -16), (172, 38, 7, 10), (318, 40, 6, -14), (300, 14, 4, 8)] if S.wide else [(16, 40, 5.5, 14), (143, 24, 6, -14), (133, 88, 5, 10), (26, 92, 5.5, -12)]):
        S.add(_star3().mat(star).rot('y', 18).rot('z', a), sx, sy, 10, sz)
    E = studio([(-46, 50, 50, 34, '#FFF6EA', 7, 3), (50, 20, 30, 70, '#FFFFFF', 2, 5), (0, -46, 170, 34, '#FFB8D8', 1.5, 8)], top=(.80, .92, 1.12), mid=(.70, .76, .92), low=(.92, .62, .78))
    return E, dict(exposure=.92, sat=1.12, bloom=(.10, 1.8, 0), ref=.40)


# ───────── SR: 海の底の窓 ─────────
def fish(c1, c2, m, eye, w=1.0):
    b = sphere(1, m, 50).scale(10, 6.2, 3.6).paint(lambda p: np.where((np.abs(p[:, :1] % 7 - 3.5) < 1.1), lin('#FFFDF8'), mixc(lin(c1), lin(c2), np.clip(.5 - p[:, 1] / 12, 0, 1))))
    f = lambda P: extrude(np.array(P, float), .9, .35, m, 40).paint(lambda p: np.tile(lin(c2), (len(p), 1)))
    ms = [b, f([(-8.5, 0), (-16, 6.4), (-14, 0), (-16, -6.4)]), f([(4, 5), (-3, 10.4), (-7, 8), (-5.5, 3.6)]), f([(2, -5), (-3, -9), (-5.5, -7), (-4, -4)])]
    for s in (1, -1):
        ms += [sphere(1.5, m, 16).move(6.2, 1.4, 2.6 * s), sphere(.85, eye, 12).move(6.7, 1.4, 3.7 * s)]
    return join(ms)


def coral(m, c, seed, h=26, d=4):
    r = np.random.default_rng(seed)
    ms = []

    def grow(p, a, l, w, k):
        q = p + np.array([math.sin(a) * l, math.cos(a) * l, r.uniform(-2, 2)])
        ms.append(tube(np.array([p, (p + q) / 2 + r.uniform(-.6, .6, 3), q]), np.array([w, w * .92, w * .85]), m, 12))
        ms.append(sphere(w * .86, m, 12).move(*q))
        if k:
            for s in (-1, 1):
                grow(q, a + s * r.uniform(.28, .62), l * r.uniform(.66, .84), w * .82, k - 1)
    for i in range(3):
        grow(np.zeros(3), (i - 1) * .5 + r.uniform(-.1, .1), h * .34, 1.9, d - 1)
    return join(ms).paint(lambda p: mixc(lin(c) * .8, lin('#FFFFFF') * .5 + lin(c) * .7, np.clip(p[:, 1] / h - .1, 0, 1)))


def scallop(m, c):
    a = np.linspace(-1.25, 1.25, 140)
    u = np.linspace(.02, 1, 30)
    rib = np.abs(np.sin(a * 9))
    R0 = 1 + .05 * rib
    P = np.stack([np.sin(a)[None] * u[:, None] * R0, np.cos(a)[None] * u[:, None] * R0 - .3, (.42 * np.sin(np.pi * u ** .8 * .92)[:, None] + .07 * u[:, None] * rib[None])], -1)
    g = gridmesh(P, m, crease=180).paint(lambda p: mixc(lin('#FFF6EE'), lin(c), np.clip(np.hypot(p[:, 0], p[:, 1] + .3) * 1.1 - .1, 0, 1) * (.7 + .3 * np.sin(np.hypot(p[:, 0], p[:, 1] + .3) * 26))))
    return g + BOX(.62, .22, .16, .05, m, 24).move(0, -.30, .06).paint(lambda p: np.tile(lin('#FFE9DC'), (len(p), 1)))


@skin
def wg_aqua(S):
    W_, H_ = S.W, S.H
    sea = S.mat('glow', emit=(1, 1, 1))
    sand = S.mat('paint', '#FFFFFF', rough=.95)
    vc = S.mat('paint', '#FFFFFF', rough=.4, coat=.8, coat_rough=.1)
    brass = S.mat('metal', (1.0, .60, .24), rough=.2)
    pearl = S.mat(PEARL('#FFF6F2', 380))
    dark = S.mat('paint', '#14203A', coat=1, coat_rough=.02)
    glass = S.mat('glass', rough=0, ior=1.12, absorb=(0, 0, 0))
    wd = S.mat('paint', '#FFFFFF', rough=.75, coat=.15, coat_rough=.4)
    rope = S.mat('paint', '#D9B684', rough=.9)
    leafm = S.mat('petal', '#FFFFFF', thru=.35)

    def water(x, y):
        v = np.clip(.5 - y / (H_ + 60), 0, 1)
        c = np.where((v < .45)[:, None], mixc(lin('#7FF0EE'), lin('#1FA9DC'), v / .45), mixc(lin('#1FA9DC'), lin('#0B4FA8'), np.clip((v - .45) / .5, 0, 1)))
        X = x + (y - 100) * .32
        n = noise3(np.c_[X * .055, 0 * x + 3, 0 * x], 5, 3) + .5 * noise3(np.c_[X * .16, 0 * x + 9, 0 * x], 8, 2)
        ray = np.clip(n + .12, 0, 1) ** 1.2 * np.clip(1.15 - v * 1.25, 0, 1)
        return c + ray[:, None] * lin('#D8FFF6') * .75
    S.add(plane(W_ + 90, H_ + 70, sea, water, 500).move(0, 0, -70).scale(1 / U))
    # 砂
    a, b = np.meshgrid(np.linspace(-W_ / 2 - 40, W_ / 2 + 40, 420), np.linspace(0, 1, 150), indexing='ij')
    zz = -66 + b * 92
    yy = -H_ / 2 + 30 - b * 32 + 2.2 * noise3(np.stack([a.ravel() * .03, zz.ravel() * .05, 0 * a.ravel()], 1), 3, 3).reshape(a.shape) * 1.6 + .5 * np.sin(zz * .9 + 2 * np.sin(a * .08))
    S.add(gridmesh(np.stack([a, yy, zz], -1), sand, crease=180).paint(lambda p: mixc(lin('#FFE9BE'), lin('#E9C48A'), np.clip(.4 + .5 * noise3(p * .4, 2, 3), 0, 1))).scale(1 / U))
    # 丸い窓
    x, y, w, h, _ = S.photo()
    k = w / 74
    S.add(sweep(circ(w / 2, 480), [(-.4, 0), (-.3, 2.2 * k), (.9 * k, 3.4 * k), (2 * k, 3 * k), (2.8 * k, 4.6 * k), (4.4 * k, 6.0 * k), (7.6 * k, 6.0 * k), (9 * k, 4.6 * k), (9.6 * k, 1), (9.6 * k, -5), (0, -5)], brass, 34), x, y, 0, 1)
    for i in range(12):
        q = TAU * (i + .5) / 12
        S.add(sphere(1.75 * k, brass, 20).scale(1, 1, .7), x + math.cos(q) * (w / 2 + 6 * k), y - math.sin(q) * (w / 2 + 6 * k), 6 * k, 1)
    S.hole(.6, .8)
    # サンゴ・海草・貝
    C = [(8, 150, '#FF7FA6', 1, 1.35, -30), (150, 146, '#FF9E5E', 4, 1.15, -34), (330, 146, '#C08BFF', 7, 1.5, -30), (172, 142, '#FF7FA6', 9, .8, -44)] if S.wide else [(146, 100, '#FF7FA6', 1, 1.2, -34), (6, 108, '#C08BFF', 7, .9, -36)]
    for cx, cy, c, sd, sc, z in C:
        S.add(coral(vc, c, sd), cx, cy, z, sc)
    r = np.random.default_rng(9)
    for gx, gy in ([(158, 150), (318, 140), (20, 146)] if S.wide else [(122, 104), (156, 104)]):
        for j in range(5):
            l = r.uniform(26, 48) * (1.1 if S.wide else .95)
            u, v = np.meshgrid(np.linspace(0, 1, 30), np.linspace(-1, 1, 7), indexing='ij')
            ph = r.uniform(0, 6)
            P = np.stack([(j - 2) * 3.2 + v * 2.0 * (1 - u ** 3) + 4 * u * np.sin(u * 5 + ph), u * l, 1.6 * np.sin(u * 6 + ph) + v * .8], -1)
            S.add(gridmesh(P, leafm, crease=180).paint(lambda p, l=l: mixc(lin('#158A6A'), lin('#8CEBA0'), np.clip(p[:, 1] / l, 0, 1))), gx, gy, -38, 1)
    for fx, fy, c1, c2, sc, ry in ([(196, 20, '#FFC53D', '#FF7A2E', 1.0, 24), (300, 18, '#FF8FC0', '#E0458A', .74, 200), (232, 10, '#FFC53D', '#FF7A2E', .6, 20)] if S.wide else [(126, 24, '#FFC53D', '#FF7A2E', .98, 200), (139, 56, '#FF8FC0', '#E0458A', .70, 206)]):
        S.add(fish(c1, c2, vc, dark).rot('y', ry), fx, fy, -16, sc)
    # 泡
    for i in range(18 if S.wide else 10):
        bx, by = (r.uniform(140, W_), r.uniform(0, 40)) if S.wide else (r.uniform(98, 156), r.uniform(2, 92))
        S.add(sphere(r.uniform(1.0, 3.2), glass, 24), bx, by, -8, 1)
    # 流木の看板
    x, y, w, h = S.text()
    n = 3
    for i in range(n):
        ph = (h + 9) / n
        S.add(board(w + 14 + (i % 2) * 3, ph - .7, 2.4, -3, 2.4 + .3 * (i % 2), wd, wood('#FFFDF7', '#E8D9C2', 20 + i, None, grain=.8), 300, .8, 26), x + (i - 1) * .8, y - (h + 9) / 2 + ph * (i + .5), 4, 1)
    for s in (-1, 1):
        sx = x + s * (w / 2 + 4.6)
        for i in range(n):
            S.add(sphere(1.0, brass, 14).scale(1, 1, .6), sx, y - (h + 9) / 2 + (h + 9) / n * (i + .5), 7.2, 1)
    sf = extrude(star_poly(5, 1, .42), .34, .16, vc, 70, puff=.20).paint(lambda p: mixc(lin('#FF8A5C'), lin('#FFC49A'), np.clip(.5 + .6 * np.sin(np.hypot(p[:, 0], p[:, 1]) * 16) * .5, 0, 1)))
    S.add(sf.rot('z', 14), x + w / 2 + 3, y - h / 2 - 5, 9, 7.5)
    for sx, sy, c, sc, a in ([(x - w / 2 - 6, y + h / 2 + 8, '#FF9DB8', 8.5, 16), (x + w / 2 - 6, y + h / 2 + 14, '#FFC08A', 6.5, -18), (150, 152, '#C9A2FF', 8, 8)] if S.wide else [(x - w / 2 - 4, y - h / 2 - 4, '#FF9DB8', 7, 14)]):
        S.add(scallop(vc, c).rot('z', a), sx, sy, 9, sc)
    for i, (sx, sy) in enumerate([(x - w / 2 + 8, y + h / 2 + 10), (x - w / 2 + 14, y + h / 2 + 12), (x + 20, y + h / 2 + 13)] if S.wide else [(x - w / 2 + 6, y - h / 2 - 5.6), (x - w / 2 + 11, y - h / 2 - 5.2)]):
        S.add(sphere(2.3, pearl, 24), sx, sy, 9, 1)
    E = studio([(-30, 66, 60, 30, '#E8FFFA', 7, 3), (50, 16, 20, 80, '#BFF3FF', 3, 4), (0, -46, 160, 30, '#FFE2B0', .8, 8)], top=(.62, .98, 1.08), mid=(.36, .62, .78), low=(.36, .40, .44))
    return E, dict(exposure=.98, sat=1.10, bloom=(.18, 1.7, 0), ref=.34, gloss=.13)


# ───────── SR: クレーンゲーム ─────────
@skin
def wg_crane(S):
    W_, H_ = S.W, S.H
    back = S.mat('glow', emit=(1, 1, 1))
    chrome = S.mat(SILVER(.10))
    gold = S.mat(GOLD(.18))
    pink = S.mat('glow', emit=(7.5, 1.5, 3.9))
    cyan = S.mat('glow', emit=(1.3, 4.6, 7.4))
    warm = S.mat('glow', emit=(7, 5, 2.4))
    body = S.mat('paint', '#FF8FBE', rough=.3, coat=1, coat_rough=.04)
    plush = S.mat('petal', '#FFFFFF', thru=.12, bump=.18)
    dark = S.mat('paint', '#120E26', rough=.3, coat=1, coat_rough=.05)
    vc = S.mat('paint', '#FFFFFF', rough=.35, coat=1, coat_rough=.04)
    lid = S.mat('paint', '#FFFFFF', rough=.35, coat=1, coat_rough=.03)

    def wall(x, y):
        v = np.clip(.5 - y / (H_ + 40), 0, 1)
        c = mixc(lin('#7A4BFF'), lin('#FF8ACB'), v ** .8) * .80
        g = (np.abs((x + y) / 17 % 1 - .5) > .478) | (np.abs((x - y) / 17 % 1 - .5) > .478)
        return c * (1 + .75 * g)[:, None]
    S.add(plane(W_ + 90, H_ + 70, back, wall, 900).move(0, 0, -50).scale(1 / U))
    r = np.random.default_rng(4)
    for i in range(20 if S.wide else 10):
        S.add(_star3().mat(warm), r.uniform(0, W_), r.uniform(4, 96), -48, r.uniform(1.0, 2.4))
    # 景品の山
    cols = ['#FF7FAE', '#FFD15C', '#7FD8FF', '#B79BFF', '#8FE6B0', '#FFFFFF', '#FFA66B']
    base = 108 if not S.wide else 146
    rows = [(-38, 0, 0), (-24, 9, .5), (-9, 19, 0)]
    for z, dy, off in rows:
        n = int(W_ / 15) + 2
        for i in range(n):
            px, py = (i + off + r.uniform(-.2, .2)) * 15.5 - 6, base - 26 + dy + r.uniform(-3, 3)
            c = cols[int(r.integers(0, 7))]
            kd = int(r.integers(0, 4))
            if kd == 0:
                g = sphere(1, plush, 30)
            elif kd == 1:
                g = extrude(heart_poly(2.1, 50), .7, .33, plush, 40, puff=.30)
            elif kd == 2:
                g = extrude(star_poly(5, 1.18, .60), .7, .33, plush, 40, puff=.26)
            else:  # くま
                g = sphere(.92, plush, 30) + sphere(.36, plush, 20).move(-.66, .70, 0) + sphere(.36, plush, 20).move(.66, .70, 0)
            g = g.paint(lambda p, c=c: np.tile(lin(c), (len(p), 1)))
            if kd == 3:
                g = g + (sphere(.36, plush, 20).scale(1.1, .85, .7).move(0, -.18, .78).paint(lambda p: np.tile(lin('#FFF6EA'), (len(p), 1)))) + sphere(.10, dark, 10).move(-.33, .16, .86) + sphere(.10, dark, 10).move(.33, .16, .86) + sphere(.10, dark, 10).scale(1.3, 1, 1).move(0, -.06, 1.02)
            S.add(g.rot('y', r.uniform(-24, 24)).rot('z', r.uniform(-26, 26)), px, py, z, r.uniform(8.4, 10.4))
    # カプセル（写真）とアーム
    x, y, w, h, _ = S.photo()
    k = w / 70
    S.add(sweep(circ(w / 2, 480), [(-.4, 0), (-.3, 2.6 * k), (.8 * k, 4 * k), (2.6 * k, 4.6 * k), (4.4 * k, 3.6 * k), (5 * k, 1), (5 * k, -4), (0, -4)], lid, 60).paint(lambda p: np.where(p[:, 1:2] > 0, lin('#FF5C9A'), lin('#FFFFFF'))), x, y, 0, 1)
    for s in (-1, 1):
        S.add(slab(7 * k, 5 * k, 1.4 * k, 2, 6.6 * k, gold, 80, .5), x + s * (w / 2 + 2.4 * k), y, 0, 1)
    S.hole(.6, .8)
    top = y - h / 2
    S.add(tube(np.array([[0, 0, -4], [0, 90, -4]]), 2.0 * k, chrome, 16), x, top - 12 * k, 0, 1)
    S.add(lathe([(0, -5), (7, -5), (9.6, -2.6), (9.6, 3), (7, 5.4), (3, 6.4), (0, 6.4)], chrome, 70, 40), x, top - 8.4 * k, -2, k)
    S.add(ring(9.8, .8, pink, 70, k=8).rot('x', 90), x, top - 8.2 * k, -2, k)
    for s in (-1, 1):
        q = [(s * 8 * k, -(top - 8 * k - y), 2), (s * 24 * k, -(top - 2 * k - y), 5 * k), (s * (w / 2 + 6 * k), 16 * k, 7 * k), (s * (w / 2 + 7.6 * k), 2 * k, 8 * k), (s * (w / 2 + 3.4 * k), -13 * k, 8 * k), (s * (w / 2 - 4.5 * k), -20 * k, 8.4 * k)]
        S.add(tube2(q, np.interp(np.linspace(0, 1, 60), [0, .7, 1], [1.9 * k, 1.8 * k, .9 * k]), chrome, 60, 14), x, y, 0, 1)
        S.add(sphere(2.7 * k, gold, 20), x + s * 24 * k, top - 2 * k, 5 * k, 1)
    # 機械のわく
    for s in (0, 1):
        px = s * W_
        S.add(BOX(12, H_ + 40, 12, 2, body, 90), px, H_ / 2, 2, 1)
        S.add(tube(np.array([[0, -H_, 0], [0, H_, 0]]), 1.25, cyan if s else pink, 12), px + (-7.6 if s else 7.6), H_ / 2, 6, 1)
    S.add(BOX(W_ + 20, 9, 12, 2, body, 120), W_ / 2, -1, 2, 1)
    for i in range(int(W_ / 9)):
        S.add(sphere(1.15, warm, 12), 9 * (i + .5), 1.3, 9, 1)
    # 電光板
    tx, ty, tw, th = S.text()
    if not S.wide:
        S.add(BOX(W_ + 20, 70, 10, 2, body, 120), W_ / 2, ty + 12, 2, 1)
    S.add(slab(tw + 16, th + 13, 7, -3, 3, vc, 300, 1.2), tx, ty, 9, 1)
    S.add(slab(tw + 6, th + 4, 3.6, 2, 3.8, dark, 300, .3), tx, ty, 9, 1)
    P, _ = rrect(tw + 10.6, th + 8, 5.4, 400)
    half = len(P) // 2
    S.add(tube(np.c_[P, np.full(400, 3.9)], 1.05, pink, 12, loop=True), tx, ty, 9, 1)
    E = studio([(-44, 48, 44, 30, '#FFF0FA', 8, 2.5), (50, 16, 14, 80, '#CFEFFF', 5, 2), (0, -40, 160, 30, '#FF9AD8', 1.4, 8)], top=(.72, .62, .92), mid=(.52, .42, .66), low=(.40, .26, .42))
    return E, dict(exposure=.98, sat=1.14, bloom=(.40, 1.6, 0), ref=.34, gloss=.18)


# ───────── SSR: 雪のスノードーム ─────────
def pine(m, snow, h=1.0, seed=1):
    ms = []
    n = 5
    for i in range(n):
        y0, r0 = .12 + .74 * i / n, .36 * (1 - i / n) + .06
        a = np.linspace(0, TAU, 80, endpoint=False)
        rr = r0 * (1 + .12 * np.sin(a * 9 + i))
        P = np.stack([np.stack([np.sin(a) * rr * u, np.full(80, y0 + .30 * (1 - u) ** .8 - .02 * np.sin(a * 9 + i) * u), np.cos(a) * rr * u], -1) for u in np.linspace(.02, 1, 10)])
        ms.append(gridmesh(P, m, loop_v=True, crease=180).paint(lambda p, y0=y0: mixc(lin('#1E6A55'), lin('#FFFFFF') * 1.0, np.clip((p[:, 1] - y0 - .06) / .10 + .5 * noise3(p * 9, seed, 2), 0, 1))))
    ms.append(lathe([(0, 0), (.05, 0), (.05, .2), (0, .2)], m, 12).paint(lambda p: np.tile(lin('#7A5038'), (len(p), 1))))
    return join(ms).scale(h)


def house(vc, snow, win):
    ms = [BOX(1.2, .8, 1.0, .03, vc, 40).move(0, .4, 0).paint(lambda p: mixc(lin('#C9784E'), lin('#8F4B30'), .5 + .5 * np.sin(p[:, 1] * 46)))]
    for s in (-1, 1):
        ms.append(BOX(.98, .12, 1.24, .05, snow, 40).rot('z', -s * 42).move(s * .36, .98, 0))
    ms.append(extrude([(-.6, .78), (.6, .78), (0, 1.30)], .96, .02, vc, 40).paint(lambda p: np.tile(lin('#C9784E'), (len(p), 1))))
    ms.append(BOX(.2, .5, .2, .02, vc, 20).move(.34, 1.24, -.1).paint(lambda p: np.tile(lin('#A05A3C'), (len(p), 1))))
    ms.append(BOX(.26, .10, .26, .04, snow, 20).move(.34, 1.52, -.1))
    for x in (-.32, .32):
        ms.append(BOX(.24, .26, .04, .02, win, 20).move(x, .46, .50))
    ms.append(BOX(.24, .46, .04, .02, win, 20).move(0, .24, .50))
    return join(ms)


@skin
def wg_globe(S):
    W_, H_ = S.W, S.H
    back = S.mat('glow', emit=(1, 1, 1))
    gold = S.mat(GOLD(.18))
    snow = S.mat('petal', '#FFFFFF', thru=.2)
    vc = S.mat('paint', '#FFFFFF', rough=.45, coat=.7, coat_rough=.1)
    win = S.mat('glow', emit=(6, 3.8, 1.5))
    glass = S.mat('glass', rough=0, ior=1.5, absorb=(.06, .02, 0))
    base = S.mat('paint', '#FFFFFF', rough=.35, coat=1, coat_rough=.05)
    flake = S.mat('paint', '#FFFFFF', rough=.6, emit=(.5, .55, .65))
    red = S.mat('metal', (.95, .10, .16), rough=.26)
    cream = S.mat('paint', '#FFF8EA', rough=.4, coat=1, coat_rough=.06)
    fir = S.mat('paint', '#FFFFFF', rough=.8)
    r = np.random.default_rng(7)
    bok = [(r.uniform(-W_ / 2, W_ / 2), r.uniform(-H_ * .2, H_ / 2), r.uniform(4, 11), lin(['#FFC46B', '#FF9A6B', '#8FC2FF', '#FFE3A8', '#C7A2FF'][int(r.integers(0, 5))]) * r.uniform(.22, .65)) for _ in range(46 if S.wide else 26)]

    def nightglass(x, y):
        v = np.clip(.5 - y / (H_ + 40), 0, 1)
        c = mixc(lin('#0C1C52'), lin('#3C5FB0'), v ** 1.1) * .95
        for bx, by, br, bc in bok:
            d = np.hypot(x - bx, y - by)
            c = c + (np.clip((br - d) / .8, 0, 1) * (.72 + .5 * np.clip(d / br, 0, 1) ** 6))[:, None] * bc
        return c
    S.add(plane(W_ + 90, H_ + 70, back, nightglass, 700).move(0, 0, -66).scale(1 / U))
    # 雪のつもった台
    a, b = np.meshgrid(np.linspace(-W_ / 2 - 40, W_ / 2 + 40, 300), np.linspace(0, 1, 110), indexing='ij')
    gy = 102 if not S.wide else 128
    zz = -60 + b * 48
    yy = H_ / 2 - gy - b * 40 + 3.0 * noise3(np.stack([a.ravel() * .03, zz.ravel() * .04, 0 * a.ravel()], 1), 5, 3).reshape(a.shape)
    S.add(gridmesh(np.stack([a, yy, zz], -1), snow, crease=180).scale(1 / U))
    x, y, w, h, _ = S.photo()
    k = w / 84
    R1 = w / 2
    # ガラスの玉のふち（写真はガラスの中）
    S.add(sweep(circ(R1, 480), [(-.3, 1), (.8 * k, 3.6 * k), (2.6 * k, 4.4 * k), (4.4 * k, 3 * k), (5 * k, 0), (4.4 * k, -3 * k), (2.4 * k, -4.4 * k), (-.3, -3 * k)], glass, 180), x, y, 0, 1)
    S.add(ring(R1 + 1.0 * k, .42 * k, flake, 300, k=8), x, y, -4.5 * k, 1)
    S.hole(0, 2.4)
    # 玉の中の雪の丘と、家と木（写真の下のふちの手前）
    P, _ = circ(R1 - .4, 200)
    lo = P[P[:, 1] < -R1 * .68]
    lo = lo[np.argsort(lo[:, 0])]
    hill = np.concatenate([lo, np.stack([np.linspace(lo[-1, 0], lo[0, 0], 40), lo[0, 1] + 2.4 * k * np.sin(np.linspace(0, np.pi, 40)) + .8 * np.sin(np.linspace(0, 14, 40))], 1)])
    S.add(extrude(hill, 5 * k, 2.0 * k, snow, 90), x, y, 5.5 * k, 1)
    hy = y + R1 * .70
    S.add(house(vc, snow, win).rot('y', 20).rot('x', 6), x - R1 * .50, hy + 1 * k, 9 * k, 9.5 * k)
    for dx, sz, sd in ((.40, 21, 1), (.60, 15, 2), (-.70, 14, 3)):
        S.add(pine(fir, snow, 1, sd), x + R1 * dx, hy + (2.5 if dx > 0 else 0) * k, 8 * k, sz * k)
    for _ in range(46):
        q, t = R1 * math.sqrt(r.uniform(.38, .92)), r.uniform(0, TAU)
        S.add(sphere(r.uniform(.45, 1.0) * k, flake, 10), x + q * math.cos(t), y - q * math.sin(t), 9 * k, 1)
    # 台
    f = wood('#8F4A2A', '#4A2212', 12, None, grain=.8)
    tx, ty, tw, th = S.text()
    if S.wide:
        prof = [(0, 0), (40, 0), (43, 2), (43.5, 7), (41, 10), (39.5, 16), (41.5, 20), (40, 24), (0, 24)]
        by = 146
        S.add(lathe(prof, base, 160, 34).paint(lambda p: f(p[:, 0] * 2 + 40, p[:, 1] * 3)).scale(1, 1, .5), x, by, -4, 1.0)
        for yy_, rr in ((8.6, 43), (21.5, 41.6)):
            S.add(ring(rr, .9, gold, 160, k=10).rot('x', 90).scale(1, 1, .5), x, by - yy_, -4, 1)
    else:
        S.add(board(tw + 26, th + 14, 8, -14, 3, base, lambda p, q: f(p + 60, q * 1.4), 400, 2.4, 40), tx, ty, 2, 1)
        S.add(BOX(tw - 6, 9, 20, 3, base, 60).paint(lambda p: f(p[:, 0], p[:, 1] * 2)), tx, ty - th / 2 - 9, -6, 1)
        S.add(border(tw + 20, 1.6, .75, 3.2, gold, .75).move(0, th / 2 + 3.6, 0) if False else tube(np.array([[-tw / 2 + 4, th / 2 + 6.4, 5.4], [tw / 2 - 4, th / 2 + 6.4, 5.4]]), 1.0, gold, 12), tx, ty, 2, 1)
    # 銘板
    if S.wide:
        S.add(board(tw + 20, th + 18, 9, -8, 3, base, lambda p, q: f(p + 60, q * 1.2), 420, 2.4, 50), tx, ty, 2, 1)
    S.add(slab(tw + 9, th + 6, 4.5, 2, 5, gold, 300, .8), tx, ty, 2, 1)
    S.add(slab(tw + 5.4, th + 2.6, 3, 4, 5.5, cream, 300, .3), tx, ty, 2, 1)
    for sx in (-1, 1):
        for sy in (-1, 1):
            S.add(sphere(1.0, gold, 14), tx + sx * (tw / 2 + .6), ty + sy * (th / 2 - .8), 8, 1)
    # もみの枝・玉の飾り・贈り物
    sp = [(172, 34, 8), (322, 36, 8), (176, 136, 7.4)] if S.wide else [(8, 98, 7.5), (150, 100, 7.5)]
    for sx, sy, sz in sp:
        for j in range(7):
            an = 360 / 7 * j + r.uniform(-14, 14)
            q = [tube(np.array([[0, 0, 0], [0, 2.4, .3]]), .07, fir, 8).paint(lambda p: np.tile(lin('#7A5038'), (len(p), 1)))]
            for i in range(26):
                t = .3 + 2.1 * i / 26
                q.append(tube(np.array([[0, t, .1], [(.55 if i % 2 else -.55) * (1.15 - t * .32), t + .42, .1 + r.uniform(-.2, .3)]]), np.array([.05, .02]), fir, 6).paint(lambda p: mixc(lin('#1F7A58'), lin('#BFE8D2'), np.clip(np.abs(p[:, 0]) * 1.1, 0, 1))))
            S.add(join(q).rot('z', an), sx, sy, 10, sz)
        for dx, dy, m, q in ((0, 0, red, .82), (.95, .5, gold, .55), (-.75, .75, gold, .5)):
            S.add(sphere(q, m, 40), sx + dx * sz, sy + dy * sz, 17, sz)
    E = studio([(-42, 48, 38, 28, '#FFFFFF', 9, 2), (52, 16, 12, 80, '#CFE0FF', 6, 1.5), (-120, 0, 50, 60, '#FFB46B', 3, 5), (0, -40, 160, 30, '#9FC0FF', .9, 8)], top=(.62, .72, 1.0), mid=(.38, .42, .62), low=(.34, .32, .40))
    return E, dict(exposure=.98, sat=1.12, bloom=(.35, 1.5, 0), ref=.34, gloss=.24)


# ───────── SSR: ライブの大型ビジョン ─────────
@skin
def wg_live(S):
    W_, H_ = S.W, S.H
    back = S.mat('glow', emit=(1, 1, 1))
    steel = S.mat(SILVER(.25))
    dark = S.mat('paint', '#0D0B1E', rough=.3, coat=1, coat_rough=.05)
    pk = S.mat('glow', emit=(7.5, 1.2, 3.8))
    cy = S.mat('glow', emit=(1.0, 4.4, 8))
    wh = S.mat('glow', emit=(8, 7.6, 7.2))
    deck = S.mat('paint', '#1B1240', rough=.25, coat=1, coat_rough=.03)
    head = S.mat('paint', '#0A0718', rough=.7, coat=.4, coat_rough=.3)
    pens = [S.mat('glow', emit=e) for e in ((7.5, 1.2, 3.8), (1.2, 4.2, 8), (7.5, 4.6, 1.0), (4.0, 1.6, 8), (1.6, 7, 3.4))]
    gold = S.mat(GOLD(.18))
    x, y, w, h, r_ = S.photo()
    lamps = [(W_ * (i + .5) / (9 if S.wide else 5), 6) for i in range(9 if S.wide else 5)]

    def air(px, py):
        X, Y = px + W_ / 2, H_ / 2 - py
        v = np.clip(Y / H_, 0, 1)
        c = mixc(lin('#1A0B4A'), lin('#C02A9A') * .55, v ** 1.6)
        n = noise3(np.c_[px * .03, py * .03, 0 * px], 3, 4)
        c = c * (1 + .5 * n)[:, None]
        for i, (lx, ly) in enumerate(lamps):
            for j, tilt in enumerate((-.55, .1, .62)):
                t = tilt + .22 * math.sin(i * 2.1 + j)
                d = np.array([math.sin(t), math.cos(t)])
                u = (X - lx) * d[0] + (Y - ly) * d[1]
                q = np.abs((X - lx) * d[1] - (Y - ly) * d[0])
                g = np.exp(-(q / (1.2 + .10 * np.clip(u, 0, None))) ** 2) * np.clip(u / 4, 0, 1) * np.exp(-u / 90)
                c = c + (g * .85)[:, None] * lin(('#FF4FA6', '#4FB8FF', '#B07BFF')[(i + j) % 3])
        return c
    S.add(plane(W_ + 60, H_ + 50, back, air, 800).move(0, 0, -40).scale(1 / U))

    def truss(a, b, k=1.0):
        a, b = np.array(a, float), np.array(b, float)
        d = (b - a) / np.linalg.norm(b - a)
        s = np.cross(d, [0, 0, 1])
        o = [s * 3 * k + [0, 0, 3 * k], s * 3 * k - [0, 0, 3 * k], -s * 3 * k + [0, 0, 3 * k], -s * 3 * k - [0, 0, 3 * k]]
        ms = [tube(np.array([a + q, b + q]), .62 * k, steel, 10) for q in o]
        n = int(np.linalg.norm(b - a) / (6 * k))
        for i in range(n):
            p, q = a + (b - a) * i / n, a + (b - a) * (i + 1) / n
            ms.append(tube(np.array([p + o[0], q + o[2]]) if i % 2 else np.array([p + o[2], q + o[0]]), .4 * k, steel, 8))
            ms.append(tube(np.array([p + o[1], q + o[3]]) if i % 2 else np.array([p + o[3], q + o[1]]), .4 * k, steel, 8))
        return join(ms)
    tb = lambda x0, y0, x1, y1, z: truss((x0 - W_ / 2, H_ / 2 - y0, z), (x1 - W_ / 2, H_ / 2 - y1, z)).scale(1 / U)
    S.add(tb(-10, 4, W_ + 10, 4, -8))
    cols_ = [7, W_ - 7] + ([(x + w / 2 + S.plan['text']['x']) / 2] if S.wide else [])
    for cx in cols_:
        S.add(tb(cx, -6, cx, H_, -12))
    for i, (lx, ly) in enumerate(lamps):
        L = lathe([(0, 5), (2.8, 5), (3.6, 1), (4.2, -4), (3.6, -4), (0, -2)], dark, 40, 30) + sphere(3.4, [pk, cy, wh][i % 3], 20).scale(1, .32, 1).move(0, -3.6, 0)
        S.add(L.rot('x', -24).rot('z', 14 * math.sin(i * 2.1)), lx, ly + 7, 0, .92)

    def screen(cx, cy_, sw, sh, r0, m1, m2, fill=None):
        S.add(slab(sw + 11, sh + 11, r0 + 5, -9, .6, dark, 300, 1.2), cx, cy_, 0, 1)
        S.add(sweep(rrect(sw, sh, r0, 480), [(-.4, .7), (0, 2.6), (1.2, 3.2), (4.6, 3.2), (5.6, 2.2), (5.6, 0)], dark, 40), cx, cy_, 0, 1)
        P, _ = rrect(sw + 5.6, sh + 5.6, r0 + 2.8, 480)
        a = P[:, 0] + P[:, 1]
        for m, k in ((m1, a <= np.median(a)), (m2, a > np.median(a))):
            idx = np.where(k)[0]
            br = np.where(np.diff(idx) > 1)[0]
            if len(br):
                idx = np.r_[idx[br[0] + 1:], idx[:br[0] + 1]]
            S.add(tube(np.c_[P[idx], np.full(len(idx), 3.5)], .95, m, 12), cx, cy_, 0, 1)
        if fill is not None:
            S.add(slab(sw + 1, sh + 1, r0, .2, 1.0, fill, 240, .2), cx, cy_, 0, 1)
    screen(x, y, w, h, r_, pk, cy)
    S.hole(.8, 1.0)
    # 舞台
    by = y + h / 2 + 7
    for i, (dy, z) in enumerate(((0, -4), (5, 6)) if S.wide else ()):
        S.add(BOX(W_ + 30, 6, 40, 1, deck, 120), W_ / 2, by + dy + 4, z - 18, 1)
        S.add(tube(np.array([[-W_, 0, 0], [W_, 0, 0]]), .7, cy if i else pk, 10), W_ / 2, by + dy + 1.6, z + 2.3, 1)
    if S.wide:
        S.add(BOX(W_ + 30, 40, 20, 1, deck, 120), W_ / 2, by + 30, -10, 1)
    # 文字の画面
    tx, ty, tw, th = S.text()
    screen(tx, ty, tw + 6, th + 4, 4, cy, pk, dark) if S.wide else None
    # 客席のペンライト
    r = np.random.default_rng(12)
    rowsz = [(145, 6, .9), (152, 14, 1.0), (160, 22, 1.1)] if S.wide else [(155, 20, .74), (160, 24, .84)]
    for ry, z, sc in rowsz:
        n = int(W_ / (10.5 * sc)) + 2
        for i in range(n):
            px = (i + r.uniform(-.22, .22) + (.5 if z % 4 else 0)) * 10.5 * sc
            py = ry + r.uniform(-1.6, 1.6)
            S.add(sphere(3.6 * sc, head, 18).scale(1, 1.1, 1) + sphere(5.6 * sc, head, 18).scale(1, .7, .7).move(0, -6.2 * sc, 0), px, py, z, 1)
            if r.random() < .82:
                a = r.uniform(-24, 24)
                s = r.choice([-1, 1])
                m = pens[int(r.integers(0, 5))]
                g = tube(np.array([[0, 0, 0], [0, 8.6, 0]]), .98, m, 12) + sphere(.98, m, 12).move(0, 8.6, 0) + tube(np.array([[0, -3.6, 0], [0, -.2, 0]]), 1.1, head, 10) + tube(np.array([[0, -9, -1], [0, -3, 0]]), 1.3, head, 10)
                S.add(g.rot('z', a).scale(sc), px + s * 4.4 * sc, py - 5.4 * sc, z + 2, 1)
    if not S.wide:
        screen(tx, ty, tw + 7, th + 5, 4.4, cy, pk, dark)
    E = studio([(-46, 46, 34, 26, '#FFD2EE', 6, 2), (52, 16, 12, 80, '#9FD4FF', 6, 1.5), (0, -40, 160, 30, '#FF6AC0', 1.6, 8)], top=(.34, .28, .60), mid=(.24, .16, .42), low=(.34, .14, .34))
    return E, dict(exposure=1.05, sat=1.14, bloom=(.50, 1.5, 0), ref=.24)


# ───────── UR: 王宮の宝石箱 ─────────
def scroll(m, k=1.0):
    """金の唐草（右向き。左は裏返して使う）"""
    ms = []
    for pts, w in (([(0, 0), (7, 5), (15, 5), (20, 0), (18, -5), (13, -5), (11.5, -1.5), (14, .5)], 1.5), ([(4, 3), (9, 11), (17, 13), (22, 9), (20.5, 5.5), (17, 6.5)], 1.1), ([(15, 5), (23, 7), (29, 3), (32, -2)], 1.1)):
        q = curve(np.c_[np.array(pts, float), np.zeros(len(pts))], 70)
        ms.append(tube(q, np.interp(np.linspace(0, 1, 70), [0, .3, .8, 1], [w * .7, w, w * .8, w * .55]), m, 14))
        ms.append(sphere(w * 1.25, m, 16).move(*q[-1]))
    for (px, py), a, l in (((7, 5), 40, 7), ((20, 1), -60, 6), ((23, 7), 30, 6)):
        ms.append(leaf(l, 1.9, m, '#FFFFFF', '#FFFFFF', .2).rot('z', a - 90).move(px, py, 1))
    return Mesh(*(lambda j: (j.v, j.n, j.m, np.ones_like(j.v)))(join(ms).scale(k)))


def flipx(m):
    q = m.scale(-1, 1, 1)
    return Mesh(q.v[:, ::-1], q.n[:, ::-1], q.m, q.c[:, ::-1])


@skin
def wg_jewel(S):
    W_, H_ = S.W, S.H
    S.mats[TINT] = Mat('metal', (.60, .60, .60), rough=.52)
    gold = S.mat(GOLD(.13))
    pearl = S.mat(PEARL('#FFF7F4', 420))
    dia = S.mat('metal', (.98, .98, 1.0), rough=.03, emit=(.10, .10, .13))
    ruby = S.mat('metal', (.95, .05, .20), rough=.04, emit=(.10, .0, .01))
    blue = S.mat('metal', (.10, .32, .98), rough=.04, emit=(.0, .02, .10))
    ivory = S.mat('paint', '#FFFBF2', rough=.35, coat=1, coat_rough=.04)
    seat = S.mat(GOLD(.2))

    def folds(x, y):
        q = np.c_[x.ravel() * .013, y.ravel() * .013, 0 * x.ravel()]
        wp = noise3(q, 3, 2)
        u = (x.ravel() * .055 + y.ravel() * .085) + wp * 3.4
        z = 5.5 * np.sin(u) * (1 + .3 * noise3(q * 2 + 5, 6, 2)) + 2.2 * np.sin(u * 2.3 + wp * 5) + 3 * noise3(q * 2.2, 9, 2)
        return z.reshape(x.shape)
    S.add(plane(W_ + 50, H_ + 50, TINT, None, 620, folds).move(0, 0, -16).scale(1 / U))
    x, y, w, h, _ = S.photo()
    k = w / 72
    S.add(sweep(circ(w / 2, 520), [(-.4, -2), (-.2, 2.4 * k), (.7 * k, 3.2 * k), (1.3 * k, 2.4 * k), (1.8 * k, 1.6 * k), (6.4 * k, 1.6 * k), (7 * k, 2.6 * k), (8.2 * k, 4.2 * k), (9.8 * k, 4.0 * k), (10.8 * k, 2 * k), (11 * k, -2), (11 * k, -8), (0, -8)], gold, 34), x, y, 0, 1)
    n = 26 if not S.wide else 30
    gem = brilliant(dia, .62, .55, .30, 6).rot('x', 90)
    for i in range(n):  # ふちのダイヤ
        a = TAU * i / n
        px, py = x + math.cos(a) * (w / 2 + 4.1 * k), y - math.sin(a) * (w / 2 + 4.1 * k)
        s = TAU * (w / 2 + 4.1 * k) / n / 2 * .97
        S.add(gem.rot('z', i * 17), px, py, 3.2 * k, s)
        S.add(lathe([(0, -1), (.95, -1), (1, -.2), (0, -.2)], seat, 24).rot('x', 90), px, py, 3 * k, s)
    P = circ(w / 2 + 12.0 * k, 64 if not S.wide else 72)[0]
    for p in P:
        S.add(sphere(1.05 * k, gold, 12), x + p[0], y - p[1], .5, 1)
    S.hole(.4, .8)
    # 冠と唐草
    cr = _p_crown()
    keep = cr.m != 0
    cr = Mesh(cr.v[keep], cr.n[keep], np.choose(cr.m[keep], [gold, gold, ruby, pearl]), None)
    S.add(cr, x, y - h / 2 - 9.5 * k, 8, 20 * k)
    for s in (-1, 1):
        g = scroll(gold, .74 * k).rot('z', -18)
        g = g if s > 0 else flipx(g)
        S.add(g, x + s * 24 * k, y - h / 2 + 1 * k, 0, 1)
        g = scroll(gold, .70 * k).scale(1, -1, 1)
        g = Mesh(g.v[:, ::-1], g.n[:, ::-1], g.m, g.c[:, ::-1]).rot('z', 34)
        g = g if s > 0 else flipx(g)
        S.add(g, x + s * 32 * k, y + h / 2 - 9 * k, 0, 1)
        S.add(brilliant(blue, .36, .6, .56).rot('x', 90), x + s * (w / 2 + 11.5 * k), y, 4 * k, 5.2 * k)
        S.add(ring(5.3 * k, .9 * k, gold, 60, k=10), x + s * (w / 2 + 11.5 * k), y, 3.4 * k, 1)
    # 真珠の首飾り
    pts = [(150, 158), (164, 134), (178, 142), (196, 146), (230, 140), (270, 146), (310, 140), (344, 120)] if S.wide else [(-6, 60), (10, 80), (14, 97), (4, 112)]
    pts2 = [] if S.wide else [(164, 58), (150, 78), (145, 97), (155, 112)]
    for q0 in (pts, pts2):
        if not q0:
            continue
        q = curve(np.c_[np.array(q0, float), np.zeros(len(q0))], 500)
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]
        R0 = 3.0 if S.wide else 2.6
        for t in np.arange(0, d[-1], R0 * 1.98):
            S.add(sphere(R0, pearl, 28), np.interp(t, d, q[:, 0]), np.interp(t, d, q[:, 1]), 4, 1)
    # 散らした宝石
    r = np.random.default_rng(5)
    G = [(166, 18, ruby, 8), (322, 20, dia, 9), (182, 30, dia, 5), (306, 12, blue, 5.5), (330, 146, ruby, 7), (12, 148, dia, 7), (10, 14, ruby, 6)] if S.wide else [(14, 16, ruby, 7), (145, 17, dia, 7.6), (24, 30, dia, 4), (150, 34, blue, 4.6)]
    for gx, gy, m, s in G:
        S.add((brilliant(m, .62, .8, .32, 6) if m == dia else brilliant(m, .38, .8, .56)).rot('x', 90).rot('x', r.uniform(-28, 28)).rot('y', r.uniform(-28, 28)), gx, gy, 0, s)
    # 銘板
    tx, ty, tw, th = S.text()
    S.add(sweep(rrect(tw + 7, th + 4, 6, 480), [(-1, 0), (-.6, 4), (.4, 4.8), (1.2, 4), (2.4, 5.6), (4, 6), (5.4, 4.6), (6, 2), (6, -6), (0, -6)], gold, 34), tx, ty, 2, 1)
    S.add(slab(tw + 7.4, th + 4.4, 6, 1, 3, ivory, 300, .3), tx, ty, 2, 1)
    S.add(border(tw + 3.2, th + .4, 4, 3.1, gold, .28), tx, ty, 2, 1)
    for p in rrect(tw + 13.2, th + 10.2, 9, 70 if not S.wide else 84)[0]:
        S.add(sphere(.95, pearl, 14), tx + p[0], ty - p[1], 7, 1)
    for sx in (-1, 1):
        S.add(brilliant(ruby, .36, .6, .56).rot('x', 90), tx + sx * (tw / 2 + 6.6), ty, 8, 4.4)
        S.add(ring(4.5, .8, gold, 50, k=10), tx + sx * (tw / 2 + 6.6), ty, 7.6, 1)
        g = scroll(gold, .5)
        S.add(g if sx > 0 else flipx(g), tx + sx * 5, ty - th / 2 - 6.4, 7, 1)
    S.add(brilliant(dia, .62, .6, .32, 6).rot('x', 90), tx, ty - th / 2 - 6.4, 9, 4.8)
    S.add(ring(4.9, .8, gold, 50, k=10), tx, ty - th / 2 - 6.4, 8.6, 1)
    dots = [(r.uniform(-180, 180), r.uniform(-50, 85), r.uniform(8, 18), r.uniform(8, 18), r.choice(['#FFFFFF', '#FFF0D8', '#FFE0F0', '#E0ECFF']), r.uniform(6, 15), .6) for _ in range(34)]
    E = studio([(-44, 46, 40, 30, '#FFFFFF', 10, 1.5), (52, 14, 12, 84, '#FFF4DC', 8, 1), (-120, 0, 60, 60, '#FFB45A', 2.2, 6)] + dots, top=(.60, .56, .58), mid=(.30, .26, .30), low=(.24, .18, .18))
    return E, dict(exposure=.95, sat=1.12, bloom=(.22, 2.2, 0), ref=.86)


# ───────── UR: 夢の観覧車 ─────────
def gondola(shell, trim, win, c):
    """まるいゴンドラ。原点はつり下げる所"""
    b = lathe([(0, -17.5), (3.6, -17.2), (6.4, -15.4), (7.2, -12.6), (7.2, -11.2)], shell, 50, 60).paint(lambda p: np.tile(lin(c), (len(p), 1)))
    t = lathe([(7.6, -5.2), (7.0, -3.9), (4.2, -1.7), (1.0, -.7), (0, -.6)], shell, 50, 60).paint(lambda p: np.tile(lin(c), (len(p), 1)))
    w = lathe([(6.4, -11.2), (6.4, -5.2)], win, 40, 60)
    ms = [b, t, w, ring(7.3, .62, trim, 50, k=8).rot('x', 90).move(0, -11.2, 0), ring(7.5, .62, trim, 50, k=8).rot('x', 90).move(0, -5.0, 0), sphere(1.1, trim, 14).move(0, -.2, 0)]
    for i in range(8):
        a = TAU * (i + .5) / 8
        ms.append(tube(np.array([[math.sin(a) * 6.8, -11.2, math.cos(a) * 6.8], [math.sin(a) * 6.8, -5, math.cos(a) * 6.8]]), .42, trim, 8))
    return join(ms)


def tent(c1, c2, m, trim, bulb, w=22, h=16, base=9):
    n = 16
    ms = []
    for i in range(n):
        a = np.linspace(TAU * i / n, TAU * (i + 1) / n, 5)
        u = np.linspace(0, 1, 14)
        r = w * (u ** 1.35)
        P = np.stack([np.sin(a)[None] * r[:, None], np.broadcast_to((h * (1 - u ** .8))[:, None], (14, 5)), np.cos(a)[None] * r[:, None]], -1)
        c = lin(c1 if i % 2 else c2)
        ms.append(gridmesh(P, m, crease=180).paint(lambda p, c=c: np.tile(c, (len(p), 1))))
        P = np.stack([np.stack([np.sin(a) * w * 1.01, np.full(5, y), np.cos(a) * w * 1.01], -1) - (0 if y > -1 else np.array([0, 1, 0]) * np.sin(np.linspace(0, np.pi, 5))[:, None] * 2.4) for y in (.2, -2.2)])
        ms.append(gridmesh(P, m, crease=180).paint(lambda p, c=c: np.tile(c, (len(p), 1))))
        ms.append(sphere(.95, bulb, 10).move(math.sin(a[0]) * w * 1.03, .3, math.cos(a[0]) * w * 1.03))
    ms.append(lathe([(0, -base - 2), (w * .82, -base - 2), (w * .82, 0), (0, 0)], m, 50, 40).paint(lambda p: np.tile(lin('#FFE9C8'), (len(p), 1)) * .5))
    ms.append(sphere(1.6, trim, 16).move(0, h + 1, 0))
    ms.append(tube(np.array([[0, h, 0], [0, h + 9, 0]]), .4, trim, 8))
    ms.append(gridmesh(np.stack(np.broadcast_arrays(np.linspace(0, 9, 14)[:, None], h + 9 - np.linspace(0, 4, 5)[None] * (1 - np.linspace(0, .8, 14)[:, None]) + .5 * np.sin(np.linspace(0, 6, 14))[:, None], .8 * np.sin(np.linspace(0, 7, 14))[:, None]), -1).astype(float), m, crease=180).paint(lambda p: np.tile(lin('#FF5C9A'), (len(p), 1))))
    return join(ms)


def night(top, mid, low, seed, W_, H_, stars=160):
    """夜空の色（板の色として光らせる）"""
    r = np.random.default_rng(seed)
    T, M_, L = lin(top), lin(mid), lin(low)

    def f(x, y):
        v = np.clip(.5 - y / H_, 0, 1)
        c = np.where((v < .55)[:, None], mixc(T, M_, np.clip(v / .55, 0, 1)), mixc(M_, L, np.clip((v - .55) / .45, 0, 1)))
        n = noise3(np.c_[x * .016 + 3, y * .022 + 5, 0 * x], seed, 5)
        band = np.exp(-((y - 18 - (x * .28)) / 26) ** 2)
        c = c + (band * np.clip(.35 + n * 1.1, 0, 1.4))[:, None] * lin('#B07BFF') * .55
        return c + (np.clip(n - .15, 0, 1) * .5)[:, None] * lin('#5B7CFF') * .4
    return f


@skin
def wg_wheel(S):
    W_, H_ = S.W, S.H
    sky = S.mat('glow', emit=(1.0, 1.0, 1.0))
    star = S.mat('glow', emit=(5, 5, 5.6))
    gold = S.mat(GOLD(.16))
    pearl = S.mat('paint', '#FFF9F2', rough=.35, coat=1, coat_rough=.05)
    shell = S.mat('paint', '#FFFFFF', rough=.35, coat=1, coat_rough=.04)
    win = S.mat('glow', emit=(3.4, 2.3, 1.05))
    bulb = S.mat('glow', emit=(8.5, 5.6, 2.6))
    pk = S.mat('glow', emit=(7.5, 1.7, 4.2))
    cy = S.mat('glow', emit=(1.6, 4.6, 8))
    navy = S.mat('paint', '#141B52', rough=.35, coat=1, coat_rough=.05)
    cloth = S.mat('paint', '#FFFFFF', rough=.6, emit=(.05, .04, .05))
    gem = S.mat('glass', rough=0, ior=1.9, disp=.05, absorb=(.02, 1.0, .35), emit=(.30, .02, .12))
    tree = S.mat('paint', '#1B3A5C', rough=.9)
    S.add(plane(W_ + 90, H_ + 70, sky, night('#0A0F3C', '#3A2A8C', '#E06AA8', 4, W_, H_ + 60), 420).move(0, 0, -60).scale(1 / U))
    r = np.random.default_rng(11)
    for _ in range(150 if S.wide else 80):
        q = r.random() ** 3
        S.add(sphere(.28 + .75 * q, star, 8), r.uniform(-20, W_ + 20), r.uniform(-16, 92), -58, 1)
    # 花火
    for fx, fy, fr, m, n in ([(212, 24, 22, pk, 30), (300, 20, 27, bulb, 34), (256, 8, 14, cy, 22)] if S.wide else [(14, 16, 15, pk, 24), (146, 14, 17, cy, 24)]):
        for i in range(n):
            a = 2.39996 * i
            z = 1 - 2 * (i + .5) / n
            d = np.array([math.sqrt(1 - z * z) * math.cos(a), math.sqrt(1 - z * z) * math.sin(a), 0])
            for t in np.linspace(.35, 1, 7):
                p = d * fr * t
                S.add(sphere(.16 + .42 * t ** 2, m, 8), fx + p[0], fy - p[1] + 2.4 * t * t, -54, 1)
    x, y, w, h, _ = S.photo()
    k = w / 72
    RR, n = (61 * k * .98 if not S.wide else 72), 12 if S.wide else 10
    gk = .80 if not S.wide else 1.0
    # 支えの柱
    for s in (-1, 1):
        S.add(tube2([(0, 0, -20), (s * RR * .62, -RR * 1.6, -20)], np.array([2.2, 3.4]) * k * .8, pearl, seg=16), x, y, 0, 1)
        for t in np.linspace(.62, 1.0, 6):
            S.add(sphere(.8, bulb, 10), x + s * RR * .62 * t, y + RR * 1.6 * t, -16, 1)
    # 輪（前後の2本）と、輪の上の電球
    for z in (-14, -7):
        S.add(ring(RR, 1.25, gold, 260, k=12), x, y, z, 1)
        S.add(ring(RR * .86, .75, pearl, 260, k=10), x, y, z, 1)
    for i in range(n * 4):
        a = TAU * i / (n * 4)
        S.add(sphere(1.15 if i % 2 else .85, bulb if i % 2 else pk, 12), x + math.cos(a) * RR, y - math.sin(a) * RR, -5.4, 1)
    for i in range(n * 2):
        a = TAU * (i + .5) / (n * 2)
        d = np.array([math.cos(a), math.sin(a), 0])
        S.add(tube(np.array([d * w * .5 + [0, 0, -9], d * RR + [0, 0, -9]]), .5, pearl, 8), x, y, 0, 1)
        for t in (.66, .76):
            if RR * t > w * .60:
                S.add(sphere(.62, cy if i % 2 else pk, 8), x + d[0] * RR * t, y - d[1] * RR * t, -8.2, 1)
        b = TAU * (i + 1.5) / (n * 2)
        e = np.array([math.cos(b), math.sin(b), 0])
        S.add(tube(np.array([d * RR * .86 + [0, 0, -10], e * RR + [0, 0, -10]]), .36, pearl, 6), x, y, 0, 1)
    cols = ['#FF5C9A', '#FFC23D', '#4FD1C5', '#6C7BFF', '#FF8A5C', '#B77BFF']
    for i in range(n):
        a = TAU * (i + .5) / n + math.pi / 2
        S.add(gondola(shell, gold, win, cols[i % 6]).rot('y', 12), x + math.cos(a) * RR, y - math.sin(a) * RR, -3, gk)
    # 写真のふち: 金の額と宝石
    fr = circ(w / 2, 480)
    S.add(sweep(fr, [(-.4, 0), (-.1, 2.2), (.8, 3.0), (1.4, 2.4), (2.2, 2.6), (3.6, 4.4), (5.2, 4.2), (6.0, 2.8), (6.4, 1), (6.4, -3), (0, -3)], gold, 40), x, y, 0, 1)
    S.add(beads(circ(w / 2, 34 * (2 if S.wide else 1)), 1.8, 3.0, .95, pearl), x, y, 0, 1)
    for i in range(n):
        a = TAU * i / n
        S.add(sphere(1.7 * k, gem, 24).scale(1, 1, .7) if i % (n // 2) else brilliant(gem, .34, .5, .56).scale(3.6 * k).rot('x', 90), x + math.cos(a + math.pi / 2) * (w / 2 + 4.4), y - math.sin(a + math.pi / 2) * (w / 2 + 4.4), 4.0, 1)
        S.add(ring(1.9 * k if i % (n // 2) else 3.7 * k, .4, gold, 40, k=8), x + math.cos(a + math.pi / 2) * (w / 2 + 4.4), y - math.sin(a + math.pi / 2) * (w / 2 + 4.4), 4.2, 1)
    S.hole(.4, .8)
    # 地面のテントと木
    if S.wide:
        T = [(18, 146, .95, '#FF6FA5', -8), (176, 148, 1.0, '#6C7BFF', -30), (322, 146, 1.0, '#FF6FA5', -30)]
    else:
        T = [(8, 122, .72, '#FF6FA5', -6), (150, 122, .72, '#6C7BFF', -6)]
    for tx, ty, ts, tc, tz in T:
        S.add(tent(tc, '#FFF7EC', cloth, gold, bulb).rot('y', 8).rot('x', 7), tx, ty, tz, ts)
    for i in range(34 if S.wide else 16):
        S.add(sphere(r.uniform(7, 11), tree, 16).scale(1, 1.1, .6), W_ * (i + .5) / (34 if S.wide else 16), H_ - 12 - r.uniform(0, 7), -48, 1)
    S.add(plane(W_ + 60, 40, tree, None, 4), W_ / 2, H_ + 6, -46, 1)
    # 電球の看板
    x, y, w, h = S.text()
    S.add(slab(w + 18, h + 15, 9, -4, 3, gold, 320, 1.2), x, y, 8, 1)
    S.add(slab(w + 13, h + 10, 7, 2, 3.8, pearl, 320, .5), x, y, 8, 1)
    S.add(slab(w + 5, h + 2, 4.5, 3, 4.4, navy, 300, .3), x, y, 8, 1)
    S.add(border(w + 5.4, h + 2.4, 4.6, 4.5, gold, .5), x, y, 8, 1)
    P, _ = rrect(w + 9.2, h + 6.2, 6, 30 if not S.wide else 44)
    for i, p in enumerate(P):
        S.add(sphere(1.12, bulb, 12), x + p[0], y - p[1], 13, 1)
    cr = [(0, 0, 4.6)] + [(s * 8.6, -.6, 3.0) for s in (-1, 1)]
    for dx, dy, s in cr:
        S.add(_star3().mat(gold), x + dx, y - h / 2 - 7.6 + dy, 14, s)
    E = studio([(-46, 48, 40, 30, '#DCD6FF', 7, 2.5), (52, 14, 14, 80, '#FFC2E4', 5, 2), (-120, -8, 60, 60, '#6F7BFF', 3, 5), (0, -40, 160, 30, '#FF9ACB', 1.2, 8)], top=(.36, .34, .66), mid=(.26, .20, .44), low=(.30, .16, .28))
    E = E + studio([(-20, 30, 70, 26, '#FFD08A', 5, 4), (100, 35, 40, 40, '#FFC46B', 4, 5)], top=(0, 0, 0), mid=(0, 0, 0), low=(0, 0, 0))
    return E, dict(exposure=1.05, sat=1.14, bloom=(.55, 1.5, 0), ref=.27)


# ───────── 書き出し ─────────
def make(name, fam, spp=196, k=1.0, den=(4, 110, 12)):
    S = Stage(name, fam)
    E, o = SKINS[name](S)
    a, q = S.shoot(E, spp, k=k, den=den)
    # 写真の穴と推し色の所を、明暗だけの半透明にする
    full = tone(a, o['exposure'], sat=o['sat'], bloom=o['bloom'][0], bloom_at=o['bloom'][1], halo=0, fade=False)
    lum = (a[..., :3] * [.2126, .7152, .0722]).sum(-1, keepdims=True)
    hole, tint = q[..., :1].clip(0, 1), q[..., 1:2].clip(0, 1)
    # 写真の上: 額の影だけをのせる。まん中の明るさを「影なし」とし、ざらつきはならす
    r = a.shape[0] / 510
    w = np.where(hole > .97, 1., 0)
    b = blur(lum * w, 2.6 * r) / blur(w, 2.6 * r).clip(1e-3)
    clear = np.percentile(b[w > 0], 62)
    dark = 1 - np.sqrt((b / clear).clip(0, 1))
    dark = np.clip(dark - .03, 0, 1) * .9
    # 推し色の所: 明暗だけ
    L = lum / o['ref']
    ta = np.where(L < 1, 1 - np.sqrt(L.clip(0, 1)), np.clip((np.sqrt(L.clip(1, None)) - 1) * .75, 0, .9))
    solid = (1 - hole - tint).clip(0, 1)
    pre = full[..., :3] * solid + np.where(L < 1, 0., 1.) * ta * tint
    al = solid + ta * tint + dark * hole
    out = np.concatenate([pre / al.clip(1e-4), al], -1)
    if o.get('gloss'):  # 写真の上のガラスの、ななめの映り込み
        out = over(sheen(S, a.shape, hole[..., 0], o['gloss']), out)
    return out


def sheen(S, shape, hole, k):
    H, W = shape[:2]
    x, y, w, h, _ = S.photo()
    u = ((np.arange(W) + .5) / W * S.W - x) / w * 2
    v = ((np.arange(H) + .5) / H * S.H - y) / h * 2
    u, v = np.meshgrid(u, v)
    d = u * .86 + v * .5
    sm = lambda a, b, t: np.clip((t - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((t - a) / (b - a), 0, 1))
    g = (sm(-1.05, -.98, d) * (1 - sm(-.62, -.55, d)) + .6 * sm(-.48, -.43, d) * (1 - sm(-.38, -.33, d))) * np.clip(.9 - v * .55, 0, 1)
    return np.concatenate([np.ones((H, W, 3)), (g * k * hole)[..., None]], -1)


def save(a, name, fam):
    """半透明のふちがにじまないよう、色に不透明度をかけてから縮めて書き出す"""
    w, h = OUT[fam]
    pre = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], -1).astype(np.float32)
    q = np.stack([np.asarray(Image.fromarray(pre[..., i], 'F').resize((w, h), Image.LANCZOS)) for i in range(4)], -1).clip(0, 1)
    q = np.concatenate([q[..., :3] / q[..., 3:].clip(1e-3), q[..., 3:]], -1)
    out = f'{ROOT}/assets/widget'
    os.makedirs(out, exist_ok=True)
    img(q).save(f'{out}/{name}-{fam}.webp', quality=88, alpha_quality=70, method=6)


def show(a, fam, name, color=('#1E9BFF', '#0A1633'), photo=None):
    """たしかめ用: 推し色と写真を敷き、文字ものせる"""
    from PIL import ImageDraw
    H, W = a.shape[:2]
    k = H / 158
    bg = Image.new('RGBA', (W, H), color[0])
    p = PLAN[name][fam]['photo']
    im = Image.open(photo or f'{ROOT}/assets/chara/ryusei_icon.jpg').convert('RGBA')
    b = 2
    w, h = int((p['w'] + b * 2) * k), int((p['h'] + b * 2) * k)
    s = max(w / im.width, h / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    im = im.crop(((im.width - w) // 2, (im.height - h) // 2, (im.width - w) // 2 + w, (im.height - h) // 2 + h))
    ma = Image.new('L', im.size, 0)
    ImageDraw.Draw(ma).rounded_rectangle([0, 0, w - 1, h - 1], (w / 2 if 'r' not in p else (p['r'] + b) * k), fill=255)
    im.putalpha(ma)
    im = im.rotate(-p.get('rot', 0), Image.BICUBIC, expand=True)
    bg.alpha_composite(im, (max(0, int((p['x'] + p['w'] / 2) * k - im.width / 2)), max(0, int((p['y'] + p['h'] / 2) * k - im.height / 2))))
    bg.alpha_composite(img(a))
    return bg


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('names', nargs='+')
    ap.add_argument('--fam', default='sm')
    ap.add_argument('--spp', type=int, default=196)
    ap.add_argument('--k', type=float, default=1.0)
    ap.add_argument('--test', action='store_true')
    ap.add_argument('--pack', action='store_true')  # 描いてある絵を、書き出し直すだけ
    o = ap.parse_args()
    os.makedirs('/tmp/widget', exist_ok=True)
    for n in o.names:
        for f in o.fam:
            a = np.load(f'/tmp/widget/{n}-{f}.npy') if o.pack else make(n, f, o.spp, o.k)
            np.save(f'/tmp/widget/{n}-{f}.npy', a)
            show(a, f, n).save(f'/tmp/widget/{n}-{f}.png')
            if not o.test:
                save(a, n, f)
            print(n, f, flush=True)
