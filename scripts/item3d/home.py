"""ホームの見た目の立体（推しの窓・カードの飾り・ボタン）。
窓の壁は推し色で染まる: 色のない明るさだけを、白と黒の半透明にして書き出し、アプリで推し色の上に重ねる"""
from scenes import *
from scenes import _star3
from objects import BOX

CAM = dict(cam=(0, .80, 3.4), at=(0, .80, 0), fov=2 * math.degrees(math.atan(.90 / 3.4)))
SIZE = (1100, 900)  # 絵の横は窓の幅の1.1倍、縦は0.9倍（窓の下のふちが、絵の下から10/180の高さ）
STRAIGHT = .56  # 窓のまっすぐな所の高さ（幅の半分=1）


def arch(r, n=96, y0=0., k=24):
    """窓の形の線（左下 → 上 → 右下）と、外向きの向き。r は半円の半径"""
    a = np.linspace(np.pi, 0, n)
    p = np.concatenate([np.stack([np.full(k, -r), np.linspace(y0, STRAIGHT, k, endpoint=False)], 1), np.stack([np.cos(a) * r, np.sin(a) * r + STRAIGHT], 1), np.stack([np.full(k, r), np.linspace(STRAIGHT, y0, k + 1)[1:]], 1)])
    d = np.concatenate([np.tile([-1., 0], (k, 1)), np.stack([np.cos(a), np.sin(a)], 1), np.tile([1., 0], (k, 1))])
    return p, d


def molding(r, prof, m, y0=0.):
    """断面 prof [(外へ, 手前へ)] を窓の形にそって通す"""
    p, d = arch(r, y0=y0)
    f = np.asarray(prof, float)
    P = np.stack([np.c_[p + d * o, np.full(len(p), z)] for o, z in f], 1)
    return gridmesh(P, m, crease=35)


def facing(m, z, r):
    """窓の形の平らな板"""
    p, _ = arch(r)
    p = np.concatenate([p, np.stack([np.linspace(r, -r, 30), np.zeros(30)], 1)])
    c = np.array([0, STRAIGHT])
    P = np.stack([np.c_[c + (p - c) * k, np.full(len(p), z)] for k in np.linspace(0.001, 1, 24)], 1)
    return gridmesh(P, m, crease=180)


def drape(side, m, z=-.16, w=.40, folds=7):
    """わきに寄せたカーテン。まん中あたりで束ねる"""
    u, v = np.meshgrid(np.linspace(0, 1, 160), np.linspace(0, 1, 90), indexing='ij')
    y = 1.50 - v * 1.50
    tie = np.exp(-((y - .52) / .20) ** 2)
    wide = w * (1.0 + .55 * np.clip((y - .5) / 1., 0, 1)) * (1 - .52 * tie) + .02 * np.sin(v * 9)
    amp = .040 * (1 - .45 * tie)
    x = -.98 + u * wide
    zz = z + amp * np.sin(u * folds * TAU + 1.2 * np.sin(v * 3)) + .015 * np.sin(u * folds * 2.3 * TAU + 1)
    P = np.stack([x * (-side), y, zz], -1)
    return gridmesh(P, m, crease=180)


LAMP_N = 17


def lamp_spots():
    """電飾の玉の場所"""
    out = []
    for i in range(LAMP_N):
        u = i / (LAMP_N - 1)
        a = np.pi * (1 - u)
        sag = .028 * abs(math.sin(u * np.pi * 6))
        r = .815 - sag
        out.append((math.cos(a) * r, STRAIGHT + math.sin(a) * r - .02, -.05))
    return out


#  0 壁（推し色） 1 白い木 2 金 3 床 4 光 5 台 6 カーテン 7 玉 8 線 9 ふち（窓枠） 10 宝石 11 布の帯
@once
def _bay(style):
    ms = []
    R0, D = .90, -.95
    # 奥の壁と、丸い天井
    back = facing(0, D, 1.02)
    ms.append(back)
    p, d = arch(R0 + .06)
    ms.append(gridmesh(np.stack([np.c_[p, np.full(len(p), z)] for z in np.linspace(0, D, 12)], 1), 0, crease=180))
    for z in (-.34, -.66):
        ms.append(molding(R0 + .06, [(0.01, z - .035), (-.03, z - .03), (-.045, z - .012), (-.045, z + .012), (-.03, z + .03), (0.01, z + .035)], 1))
        ms.append(molding(R0 + .013, [(.006, z - .008), (-.007, z - .006), (-.007, z + .006), (.006, z + .008)], 2))
    # 奥の壁の飾り: 細い金の線と、窓の形の縁どり
    for r, w, m in ((.80, .020, 1), (.755, .007, 2)):
        ms.append(molding(r, [(-w, D), (-w * .8, D + w), (w * .8, D + w), (w, D)], m, y0=.42))
    # 壁紙: 少し浮いたしま模様と、金の小さなひし形
    for i in range(-7, 8):
        x = i * .105
        h = math.sqrt(max(.752 ** 2 - x * x, 0)) + STRAIGHT
        if h - .39 > .05 and abs(x) < .73:
            ms.append(BOX(.050, h - .40, .012, .004, 0, 60).move(x, .39 + (h - .40) / 2, D + .004))
        for j in range(9):
            y = .50 + j * .13 + (.065 if i % 2 else 0)
            x2 = x + .0525
            if math.hypot(x2, max(y - STRAIGHT, 0)) < .70:
                ms.append(extrude([(0, -.013), (.008, 0), (0, .013), (-.008, 0)], .010, .003, 2, 14).move(x2, y, D + .006))
    # 腰壁
    ms.append(BOX(1.96, .36, .05, .008, 1, 90).move(0, .18, D + .01))
    ms.append(BOX(1.98, .035, .085, .012, 1, 90).move(0, .375, D + .03))
    ms.append(tube(np.array([[-.99, .352, D + .062], [.99, .352, D + .062]]), .006, 2, 8))
    for x in (-.76, -.38, 0, .38, .76):
        for w, h, z, m in ((.30, .235, .040, 1),):
            q = np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2], [-w / 2, -h / 2]])
            for a, b in zip(q[:-1], q[1:]):
                ms.append(tube(np.array([[x + a[0], .185 + a[1], D + z], [x + b[0], .185 + b[1], D + z]]), .009, m, 10))
    # 床
    if style == 'room':
        r = np.random.default_rng(4)
        z = .02
        for j in range(9):
            x = -1.1 + r.uniform(-.4, 0)
            while x < 1.1:
                L = r.uniform(.42, .62)
                c = np.array(lin('#E3BE92')) * r.uniform(.80, 1.08) * np.array([1, r.uniform(.97, 1.02), r.uniform(.94, 1.03)])
                ms.append(BOX(L - .004, .03, .108, .003, 3, 24).move(x + L / 2, -.015, z - .055 - j * .111).paint(lambda q, c=c: np.tile(c, (len(q), 1)) * (1 + .10 * noise3(np.c_[q[:, 0] * 2.2 + c[0] * 40, q[:, 1] * 0, q[:, 2] * 34 + 7], 2, 3))[:, None]))
                x += L
    else:
        ms.append(BOX(2.2, .03, 1.02, .003, 3, 30).move(0, -.015, -.49))
    # 丸い台（推しが立つ）
    ms.append(lathe([(0, 0), (.50, 0), (.505, .012), (.505, .030), (.49, .040), (.455, .042), (.455, .058), (.44, .066), (0, .066)], 5, 140, 30).move(0, 0, -.44))
    ms.append(ring(.507, .0085, 2, 140, k=10).rot('x', 90).move(0, .012, -.44))
    ms.append(ring(.457, .0070, 4, 140, k=10).rot('x', 90).move(0, .046, -.44))
    # カーテン
    for s in (-1, 1):
        ms.append(drape(s, 6))
        ms.append(tube(curve([(s * .99, .56, -.10), (s * .80, .49, -.075), (s * .745, .52, -.10), (s * .80, .57, -.18), (s * .99, .60, -.18)], 40), .016, 2, 12, sect=np.stack([np.cos(np.linspace(0, TAU, 12, endpoint=False)) * .6, np.sin(np.linspace(0, TAU, 12, endpoint=False)) * 1.7], 1)))
        ms.append(sphere(.024, 2, 20).move(s * .755, .505, -.062))
        for j in range(3):  # 房
            ms.append(lathe([(0, 0), (.008, 0), (.017, -.04), (.020, -.11), (0, -.11)][::-1], 2, 20, 40).rot('z', (j - 1) * 5).move(s * .755 + (j - 1) * .012, .485, -.058))
    # 見えない所の灯り（窓枠の裏の上半分）
    ms.append(molding(R0 + .045, [(0, -.03), (0, -.115)], 4, y0=.30))
    # 電飾
    pts = lamp_spots()
    for i in range(LAMP_N - 1):
        a, b = np.array(pts[i]), np.array(pts[i + 1])
        q = np.linspace(0, 1, 14)[:, None]
        c = a + (b - a) * q
        ms.append(tube(c + [0, .030, 0], .0032, 8, 6))
    for x, y, z in pts:
        ms.append(sphere(.0185, 7, 20).scale(1, 1.25, 1).move(x, y, z))
        ms.append(lathe([(0, 0), (.010, 0), (.011, .018), (0, .02)], 2, 12).move(x, y + .018, z))
    return join(ms)


@once
def _frame(style):
    ms = []
    prof = [(-.018, -.06), (-.020, .015), (-.012, .034), (.004, .040), (.012, .028), (.022, .030), (.040, .052), (.062, .060), (.082, .052), (.092, .034), (.102, .030), (.110, .012), (.112, -.05)]
    ms.append(molding(.90, prof, 9, y0=-.02))
    ms.append(molding(.914, [(.008, .025), (-.004, .044), (-.011, .040), (-.014, .028)][::-1], 2, y0=-.02))
    p, d = arch(.90 + .096, 150, y0=.05)
    # 外がわの金の粒
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    n = 118
    for t in np.linspace(0, s[-1], n):
        q = np.array([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])])
        ms.append(sphere(.0098, 2, 12).move(q[0], q[1], .040))
    # 下の台: 2段の棚板
    ms.append(BOX(2.10, .062, .20, .016, 9, 100).move(0, -.022, .02))
    ms.append(BOX(2.02, .040, .15, .012, 9, 100).move(0, -.066, .015))
    ms.append(tube(np.array([[-1.045, .004, .122], [1.045, .004, .122]]), .0065, 2, 8))
    ms.append(tube(np.array([[-1.005, -.052, .092], [1.005, -.052, .092]]), .005, 2, 8))
    for s_ in (-1, 1):  # 左右の付け根の飾り
        ms.append(BOX(.150, .150, .10, .014, 9, 50).move(s_ * .955, .080, .035))
        ms.append(ring(.044, .0085, 2, 60, k=10).move(s_ * .955, .080, .088))
        ms.append(sphere(.034, 10, 30).scale(1, 1, .55).move(s_ * .955, .080, .086))
    # てっぺんの飾り
    ms.append(sphere(.052, 10, 40).scale(1, 1.05, .55).move(0, STRAIGHT + .955, .070))
    ms.append(ring(.060, .012, 2, 70, k=12).scale(1, 1.05, 1).move(0, STRAIGHT + .955, .070))
    for s_ in (-1, 1):
        for j, (l, a) in enumerate(((.17, 74), (.125, 48), (.105, 104))):
            u = np.linspace(0, 1, 30)
            w = np.sin(u * np.pi) ** .8 * .024 + .001
            P = np.stack([np.c_[-w * c, u * l, .012 + .012 * (1 - c * c) * np.sin(u * np.pi)] for c in np.linspace(-1, 1, 11)], 1)
            ms.append(gridmesh(P, 2, crease=180).rot('z', -s_ * a).move(s_ * .058, STRAIGHT + .952, .052))
    return join(ms)


def mats(style):
    warm = np.array(lin('#FFE2B0'))
    if style == 'room':
        return [Mat('paint', (.5, .5, .5), rough=.6), Mat('paint', '#FBF6F0', rough=.4, coat=.6, coat_rough=.15), GOLD(.20), Mat('paint', '#FFFFFF', rough=.45, coat=.8, coat_rough=.10), Mat('glow', emit=tuple(warm * 7.0)), Mat('paint', '#FFFDFB', rough=.4, coat=1, coat_rough=.05), Mat('paint', '#FFF9F4', rough=.75), Mat('glow', emit=tuple(warm * 9)), Mat('paint', '#8A7A66', rough=.5), Mat('paint', '#FFFCF8', rough=.35, coat=1, coat_rough=.05), Mat('paint', (.5, .5, .5), coat=1, coat_rough=.02), GOLD(.25)]
    cool = np.array(lin('#CFE2FF'))
    return [Mat('paint', (.5, .5, .5), rough=.35, coat=.7, coat_rough=.12), Mat('paint', '#171B36', rough=.35, coat=1, coat_rough=.06), GOLD(.16), Mat('paint', '#0A0C1E', rough=.2, coat=1, coat_rough=.02), Mat('glow', emit=tuple(cool * 13.0)), Mat('paint', '#10142C', rough=.3, coat=1, coat_rough=.03), Mat('paint', (.42, .42, .42), rough=.55, coat=.25, coat_rough=.4), Mat('glow', emit=tuple(warm * 12)), Mat('paint', '#14172C', rough=.5), Mat('paint', '#1A1F42', rough=.3, coat=1, coat_rough=.04), Mat('paint', (.5, .5, .5), coat=1, coat_rough=.02, emit=(.12, .12, .12)), GOLD(.2)]


TINTED = {'room': (0, 10), 'stage': (0, 6, 10)}


def env(style):
    if style == 'room':
        return studio([(-35, 42, 50, 40, '#FFF6EA', 5.0, 4), (45, 25, 26, 80, '#FFFFFF', 3.2, 4), (0, -30, 160, 40, '#FFE4D0', .5, 10)], top=(1.0, .98, 1.0), mid=(.62, .59, .60), low=(.40, .34, .32))
    return studio([(-35, 42, 40, 34, '#DDE8FF', 5.5, 3), (48, 20, 16, 80, '#C9B8FF', 5, 3), (0, 80, 160, 14, '#FFFFFF', 2, 5)], top=(.42, .44, .70), mid=(.20, .21, .38), low=(.08, .08, .16))


def _mask(mesh, idx, size, **k):
    m = [Mat('glow', emit=(1, 1, 1) if i in idx else (0, 0, 0)) for i in range(16)]
    return render(mesh, m, np.zeros((8, 16, 3), np.float32), size=size, spp=36, depth=2, den=None, **k)


def tintable(a, mask, ref):
    """推し色の所だけ、明るさを白と黒の半透明に置きかえる。a: 描いた光の量 [h,w,4]"""
    full = tone(a, 1, sat=1.05, fade=False)
    k = (mask[..., 0] / mask[..., 3].clip(1e-4)).clip(0, 1)[..., None]
    L = (a[..., :3] * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True) / a[..., 3:].clip(1e-4) / ref
    s = np.where(L < 1, np.sqrt(L.clip(0, 1)), 1.)  # 暗い所: 黒を重ねる濃さ（画面の色で考える）
    dark = 1 - s
    lite = np.clip((np.sqrt(L.clip(1, None)) - 1) * .75, 0, .92)
    ta = np.where(L < 1, dark, lite)
    tc = np.where(L < 1, 0., 1.)
    ca, oa = k * ta + (1 - k), None
    col = (tc * k * ta + full[..., :3] * (1 - k)) / ca.clip(1e-4)
    return np.concatenate([col, ca * a[..., 3:].clip(0, 1)], -1)


def window(style, spp=200, scale=1.0):
    size = (int(SIZE[0] * scale), int(SIZE[1] * scale))
    M, E = mats(style), env(style)
    bay, fr = _bay(style), _frame(style)
    both = bay + fr
    a = render(both, M, E, size=size, spp=spp, depth=7, den=(4, 90, 14), **CAM)
    mt = _mask(both, TINTED[style], size, **CAM)
    ex = {'room': .84, 'stage': 1.25}[style]
    a[..., :3] *= ex
    full = tintable(a, mt, {'room': .33, 'stage': .20}[style])
    # 窓の外（壁の裏・カーテンの外がわ）は消す
    from PIL import ImageDraw
    k, S = size[1] / 1.8, 4
    p, _ = arch(.95)
    im = Image.new('L', (size[0] * S, size[1] * S))
    ImageDraw.Draw(im).polygon([((size[0] / 2 + x * k) * S, (size[1] - (y + .10) * k) * S) for x, y in p], fill=255)
    hole = np.asarray(im.resize(size, Image.LANCZOS), np.float32) / 255
    fa = _mask(fr, (0,), size, **CAM)[..., 3]
    full[..., 3] *= np.maximum(hole, fa.clip(0, 1))
    # 窓枠だけの絵（作った画像をホームに飾ったとき、写真の上に重ねる）
    frame = full.copy()
    frame[..., 3] = np.minimum(frame[..., 3], fa)
    return full, frame, a



# ───────── ボタンと小物 ─────────
def rrect(w, h, r, n=14):
    q = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for a in np.radians(np.linspace(a0, a0 + 90, n)):
            q.append((cx + math.cos(a) * r, cy + math.sin(a) * r))
    return np.array(q)


def slab(w, h, d, r, bevel, m, res=70, puff=0):
    return extrude(rrect(w, h, r), d, bevel, m, res, puff)


@once
def _tile():
    """金の額に、うるしのような色の板"""
    ms = [slab(2.0, 2.0, .26, .62, .10, 1, 110)]
    ms.append(slab(1.80, 1.80, .10, .53, .045, 0, 100, puff=.035).move(0, 0, .115))
    p = rrect(1.80, 1.80, .53, 30)
    ms.append(tube(np.c_[p, np.full(len(p), .142)], .020, 1, 10, loop=True))
    return join(ms)


HEART = lambda s, d, m, res=50: extrude(heart_poly(2 * s), d, d * .45, m, res, puff=d * .35)


@once
def _camera():
    ms = [slab(1.30, .86, .44, .17, .06, 2, 80), slab(1.31, .30, .45, .10, .05, 3, 80).move(0, .26, 0), slab(.46, .20, .34, .06, .04, 3, 40).move(.02, .48, 0)]
    ms.append(slab(.30, .13, .06, .04, .02, 5, 30).move(.02, .49, .165))
    ms.append(lathe([(0, 0), (.10, 0), (.105, .02), (.10, .07), (0, .07)], 1, 40).move(-.42, .41, 0))
    L = lathe([(0, .30), (.17, .30), (.20, .28), (.225, .33), (.27, .33), (.28, .30), (.28, .18), (.33, .16), (.34, .12), (.34, 0), (0, 0)][::-1], 1, 100, 30).rot('x', 90)
    ms.append(L.move(0, -.05, .20))
    ms.append(sphere(.19, 4, 50).scale(1, 1, .42).move(0, -.05, .485))
    ms.append(HEART(.085, .05, 1, 30).move(.46, .26, .235))
    return join(ms)


@once
def _bag():
    ms = [slab(1.02, 1.0, .48, .05, .03, 2, 80).warp(lambda q: np.c_[q[:, 0] * (1 - .05 * q[:, 1]), q[:, 1], q[:, 2] * (1 - .10 * q[:, 1])]).move(0, -.14, 0)]
    ms.append(slab(1.00, .07, .50, .02, .015, 1, 60).move(0, .34, 0))
    for z in (-.16, .20):
        ms.append(tube(curve([(-.24, .34, z), (-.25, .56, z), (-.13, .74, z), (.13, .74, z), (.25, .56, z), (.24, .34, z)], 60), .032, 1, 14))
    r = np.random.default_rng(2)
    for i in range(5):  # うす紙
        ms.append(extrude([(-.13, -.12), (.13, -.12), (.05, .17), (-.06, .13)], .03, .01, 3, 20).rot('z', r.uniform(-24, 24)).rot('x', r.uniform(-14, 14)).move(-.36 + i * .18, .44, .02 + .06 * (i % 2)))
    ms.append(HEART(.30, .16, 5, 60).move(0, -.13, .27))
    return join(ms)


@once
def _mic():
    ms = [lathe([(0, -.98), (.085, -.98), (.10, -.95), (.15, .20), (.165, .24), (0, .26)], 2, 50, 30), sphere(.29, 4, 60).move(0, .46, 0), ring(.235, .038, 1, 70, k=10).rot('x', 90).move(0, .30, 0), ring(.292, .022, 1, 70, k=10).rot('x', 90).move(0, .46, 0)]
    for i in range(12):
        for j in range(5):
            a, b = TAU * (i + j % 2 * .5) / 12, math.radians(-10 + j * 20)
            ms.append(sphere(.024, 3, 8).move(math.cos(b) * math.sin(a) * .282, .46 + math.sin(b) * .282, math.cos(b) * math.cos(a) * .282))
    ms.append(slab(.05, .16, .05, .02, .015, 1, 20).move(0, -.10, .13))
    m = join(ms).scale(.92).rot('z', -28).move(-.16, .02, 0)
    note = [sphere(.13, 5, 30).scale(1, .78, .6).rot('z', 20).move(.42, -.30, .16), sphere(.13, 5, 30).scale(1, .78, .6).rot('z', 20).move(.76, -.20, .16), slab(.05, .50, .07, .02, .015, 5, 24).move(.525, -.06, .16), slab(.05, .50, .07, .02, .015, 5, 24).move(.865, .04, .16), slab(.39, .12, .07, .02, .02, 5, 30).rot('z', 16).move(.695, .19, .16)]
    return m + join(note)


@once
def _altar():
    ms = []
    for i, (w, y, z) in enumerate(((1.50, -.62, .22), (1.14, -.40, .02), (.80, -.18, -.18))):
        ms.append(slab(w, .22, .44, .03, .02, 3, 70).move(0, y, z))
        ms.append(tube(np.array([[-w / 2 + .01, y + .100, z + .218], [w / 2 - .01, y + .100, z + .218]]), .018, 1, 8))
        ms.append(slab(w * .92, .09, .02, .02, .008, 2, 50).move(0, y - .02, z + .222))
    ms.append(slab(.52, .70, .08, .07, .03, 1, 60).move(0, .28, -.16))
    ms.append(slab(.42, .60, .06, .05, .02, 2, 50).move(0, .28, -.135))
    ms.append(_star3().scale(.15).mat(1).move(0, .28, -.09))
    for s_ in (-1, 1):  # ペンライト
        ms.append(tube(np.array([[s_ * .47, -.29, .06], [s_ * .50, -.08, .05]]), .045, 3, 16))
        ms.append(tube(np.array([[s_ * .50, -.08, .05], [s_ * .57, .34, .03]]), .042, 6 if s_ > 0 else 7, 16))
        ms.append(sphere(.09, 5, 24).move(s_ * .52, -.42, .36))
    ms.append(HEART(.10, .07, 5, 30).move(0, -.40, .30))
    return join(ms)


@once
def _itabag():
    ms = [slab(1.30, 1.0, .40, .20, .08, 2, 90).move(0, -.16, 0), slab(1.08, .74, .06, .10, .025, 1, 80).move(0, -.18, .205), slab(1.00, .66, .06, .08, .02, 3, 70).move(0, -.18, .216)]
    ms.append(tube(curve([(-.30, .32, .05), (-.32, .60, .05), (-.16, .80, .05), (.16, .80, .05), (.32, .60, .05), (.30, .32, .05)], 60), .046, 2, 14))
    for x in (-.30, .30):
        ms.append(ring(.055, .018, 1, 30, k=8).move(x, .33, .10))
    for i in range(6):
        x, y = -.32 + (i % 3) * .32, -.02 - (i // 3) * .32
        ms.append(lathe([(0, .055), (.09, .045), (.138, .012), (.138, 0), (0, 0)][::-1], (5, 6, 7, 7, 5, 6)[i] + 3, 40, 40).rot('x', 90).move(x, y, .245))
        ms.append((HEART(.055, .03, 3, 20) if i % 2 else _star3().scale(.062).mat(3)).move(x, y, .305))
    for s_ in (-1, 1):  # リボン
        ms.append(sphere(1, 5, 40).scale(.17, .115, .07).rot('z', s_ * 22).move(s_ * .17, .02, 0).move(.44, .34, .26))
        ms.append(extrude([(0, 0), (.07, 0), (.10, -.24), (.03, -.20), (-.03, -.25)], .035, .012, 5, 20).rot('z', s_ * 18).move(.44 + s_ * .03, .33, .24))
    ms.append(sphere(.065, 5, 20).move(.44, .36, .30))
    return join(ms)


BUTTONS = {
    # 名前: (形, 板の色, 主な色, 大きさ, 傾き)
    'create': (_camera, '#D81B6A', '#FF7FB2', 1.10, (12, -20, 4), (0, .06)),
    'goods': (_bag, '#C46A08', '#FFB648', 1.12, (8, -24, 3), (0, .06)),
    'live': (_mic, '#4A22B8', '#7A55F0', 1.06, (4, -12, 0), (-.04, .08)),
    'altar': (_altar, '#0F55C0', '#5AA9FF', 1.02, (20, -24, 0), (0, .08)),
    'itabag': (_itabag, '#0B7A64', '#5FE0C2', 1.08, (6, -20, 3), (0, .02)),
}


def emblem(size=240, spp=144):
    """推し証の「推し認定」の下じき: 金のふちの勲章。まん中は推し色で染まる"""
    ms = []
    n = 24
    a = np.linspace(0, TAU, n * 8, endpoint=False)
    q = np.stack([np.cos(a) * (1 + .035 * np.cos(a * n)), np.sin(a) * (1 + .035 * np.cos(a * n))], 1)
    ms.append(extrude(q, .20, .07, 1, 100))
    ms.append(ring(.80, .035, 1, 120, k=10).move(0, 0, .11))
    ms.append(lathe([(0, .09), (.55, .085), (.76, .05), (.78, 0), (0, 0)][::-1], 0, 100, 40).rot('x', 90).move(0, 0, .09))
    for i in range(36):
        t = TAU * i / 36
        ms.append(sphere(.022, 1, 10).move(math.cos(t) * .885, math.sin(t) * .885, .105))
    m = join(ms).rot('x', -8).rot('y', -8)
    E = studio([(-40, 50, 50, 34, '#FFFFFF', 6, 2), (52, 14, 12, 90, '#FFFFFF', 4, 1)], top=(.95, .93, 1.0), mid=(.42, .40, .46), low=(.22, .20, .26))
    k = dict(cam=(0, 0, 9), at=(0, 0, 0), fov=13.8)
    b = render(m, [Mat('paint', (.5, .5, .5), rough=.35, coat=1, coat_rough=.05), GOLD(.18)], E, size=size, spp=spp, depth=6, den=(3, 120, 12), **k)
    return tintable(b, _mask(m, (0,), (size, size), **k), .36)


def clock(size=160, spp=144):
    """締切の目覚まし時計"""
    ms = [lathe([(0, .18), (.70, .18), (.80, .16), (.86, .08), (.86, -.12), (.76, -.22), (0, -.22)][::-1], 2, 100, 30).rot('x', 90), ring(.78, .065, 1, 100, k=12).move(0, 0, .16), lathe([(0, .02), (.72, .02), (.72, 0), (0, 0)][::-1], 0, 80, 30).rot('x', 90).move(0, 0, .175)]
    for i in range(12):
        t = TAU * i / 12
        ms.append(sphere(.030 if i % 3 else .050, 1, 10).move(math.sin(t) * .58, math.cos(t) * .58, .20))
    ms.append(tube(np.array([[0, 0, .23], [-.25, .20, .23]]), .038, 4, 10)), ms.append(tube(np.array([[0, 0, .24], [.10, .44, .24]]), .028, 4, 10)), ms.append(sphere(.06, 1, 12).move(0, 0, .24))
    for s_ in (-1, 1):
        ms.append(sphere(.30, 1, 40).scale(1, .72, 1).rot('z', -s_ * 38).move(s_ * .56, .80, 0))
        ms.append(tube(np.array([[s_ * .50, -.66, 0], [s_ * .66, -.95, .05]]), .07, 1, 12))
    ms.append(tube(np.array([[0, .84, 0], [0, 1.04, 0]]), .05, 1, 10)), ms.append(sphere(.09, 1, 14).move(0, 1.08, 0))
    E = studio([(-40, 50, 44, 30, '#FFFFFF', 8, 1.5), (52, 14, 12, 90, '#FFFFFF', 5, 1)], top=(.95, .93, 1.0), mid=(.42, .40, .46), low=(.22, .20, .26))
    M = [Mat('paint', '#FFFDFA', rough=.4, coat=1), GOLD(.18), Mat('paint', '#FF5C9A', rough=.3, coat=1, coat_rough=.04), SILVER(), Mat('paint', '#3A2C4A', rough=.4)]
    return tone(render(join(ms).rot('y', -16).rot('x', 6).rot('z', 5), M, E, cam=(0, .1, 9), at=(0, .06, 0), fov=15.6, size=size, spp=spp, depth=6, den=(3, 120, 12)), 1.0, sat=1.12, fade=False)


def corner(size=200, spp=144):
    """カードの角の金の飾り（左上。ほかの角は裏返して使う）"""
    ms = []
    for s_ in (0, 1):
        f = lambda P: np.c_[P[:, 1], P[:, 0], P[:, 2]] if s_ else P
        for pts, w in (([(.06, .06, 0), (.30, .02, 0), (.62, .05, .02), (.92, .02, 0), (1.30, .035, 0), (1.75, .02, 0)], .030), ([(.10, .10, 0), (.34, .26, .02), (.58, .27, .03), (.70, .15, .02), (.60, .09, 0), (.52, .14, 0)], .026), ([(.60, .06, 0), (.86, .17, .02), (1.06, .16, .02), (1.12, .07, 0), (1.05, .05, 0)], .018)):
            q = f(curve(np.array(pts, float), 60))
            ms.append(tube(q, np.interp(np.linspace(0, 1, 60), [0, .25, .8, 1], [w * .8, w, w * .7, w * .25]), 0, 12))
    ms.append(sphere(.085, 1, 30).scale(1, 1, .6).move(.10, .10, .03)), ms.append(ring(.095, .022, 0, 40, k=10).move(.10, .10, .03))
    m = join(ms).scale(1, -1, 1).move(-.9, .9, 0)
    m = Mesh(m.v[:, ::-1], m.n[:, ::-1], m.m[:, ::-1] if m.m.ndim > 1 else m.m, m.c[:, ::-1])
    E = studio([(-40, 50, 50, 34, '#FFFFFF', 7, 2), (52, 14, 12, 90, '#FFFFFF', 5, 1)], top=(.95, .93, 1.0), mid=(.42, .40, .46), low=(.22, .20, .26))
    k = dict(cam=(0, 0, 12), at=(0, 0, 0), fov=2 * math.degrees(math.atan(1.0 / 12)))
    b = render(m, [GOLD(.20), Mat('paint', (.5, .5, .5), rough=.2, coat=1, coat_rough=.02)], E, size=size, spp=spp, depth=6, den=(3, 120, 12), **k)
    return tintable(b, _mask(m, (1,), (size, size), **k), .36)


SMALL = {'emblem': emblem, 'clock': clock, 'corner': corner}


def button(name, size=300, spp=144):
    f, base, main, z, (rx, ry, rz), (dx, dy) = BUTTONS[name]
    ob = f().scale(z * .92).rot('y', ry).rot('x', rx).rot('z', rz).move(dx, dy, .62)
    E = studio([(-40, 50, 44, 30, '#FFFFFF', 9, 1.5), (52, 14, 12, 90, '#FFFFFF', 6, 1), (-130, 10, 40, 70, '#FFD9EC', 3, 4), (130, 10, 40, 70, '#CFE0FF', 3, 4)], top=(.95, .93, 1.0), mid=(.42, .40, .46), low=(.22, .20, .26))
    M = [Mat('paint', base, rough=.3, coat=1, coat_rough=.03), GOLD(.17), Mat('paint', main, rough=.35, coat=1, coat_rough=.05), Mat('paint', '#FFFDFA', rough=.4, coat=1, coat_rough=.08), Mat('paint', '#0B1230', rough=.2, coat=1, coat_rough=.01) if name == 'create' else SILVER(.28), Mat('paint', '#FF4F8E', rough=.35, coat=1, coat_rough=.04), Mat('glow', emit=(3.2, .7, 1.7)), Mat('glow', emit=(.6, 1.6, 3.4)), Mat('paint', '#FF6FA5', coat=1, coat_rough=.04), Mat('paint', '#FFC93F', coat=1, coat_rough=.04), Mat('paint', '#6FA8FF', coat=1, coat_rough=.04)]
    a = render(_tile() + ob, M, E, cam=(0, .5, 9), at=(0, .06, .1), fov=15.4, size=size, spp=spp, depth=7, den=(3, 120, 12))
    return tone(a, 1.02, sat=1.12, bloom=.15, bloom_at=1.8, halo=.3, fade=False)


if __name__ == '__main__':
    import sys, time
    os.makedirs('/tmp/home', exist_ok=True)
    st, sc, sp = sys.argv[1], float(sys.argv[2]), int(sys.argv[3])
    if st in SMALL:
        img(SMALL[st](spp=sp)).save(f'/tmp/home/{st}.png')
        sys.exit()
    if st in BUTTONS:
        img(button(st, int(300 * sc), sp)).save(f'/tmp/home/btn-{st}.png')
        sys.exit()
    t = time.time()
    full, frame, a = window(st, sp, sc)
    img(full).save(f'/tmp/home/{st}-full.png')
    img(frame).save(f'/tmp/home/{st}-frame.png')
    print(time.time() - t)
