"""推しグッズ（トレカ・缶バッジ・チェキ・うちわ・デコシール・お祝いカード）の立体。
推しの写真と推し色はアプリで入るので、絵を次の層に分けて書き出す:
  under … 写真の後ろ / over … 写真の前（ふち・飾り・ガラスの映り込み） / tint … 推し色で塗る所
カードの幅を 1 とし、原点はカードのまん中（カードは 1×1.4）。絵の範囲は VIEW。"""
from scenes import *
from scenes import _bead_ring, _blossom, _heart, _leaf, _petal, _star3
from frames import DOME, _flower, hue
from objects import BOX, PEARL, _bouquet

SKIP_BACK = False  # 動く絵を描くとき、後ろが動かない物では後ろを描かない
VIEW = (1.28, 1.72)
CAM = 14.0
ASSETS = os.path.join(HERE, '..', '..', 'assets')


def shoot(ms, mats, env, spp=64, px=512, seed=1, den=(3, 150, 14), depth=8):
    """正面から、望遠で写す"""
    h = int(round(px * VIEW[1] / VIEW[0]))
    return render(join(ms) if isinstance(ms, list) else ms, mats, env, cam=(0, 0, CAM), fov=2 * math.degrees(math.atan(VIEW[1] / 2 / CAM)), size=(px, h), spp=spp, depth=depth, seed=seed, den=den)


GLOSS = Mat('metal', (.075, .075, .08), rough=.05)


def gloss(ms, mats, env, g, **k):
    """写真の上のガラスの映り込みだけ。明るさをそのまま不透明度にする"""
    hidden = []
    for m in mats:
        m = list(m)
        m[16] = 0
        hidden.append(m)
    n = len(mats)
    a = shoot((ms if isinstance(ms, list) else [ms]) + [g.mat(n)], hidden + [GLOSS], env, **{**k, 'spp': max(36, k.get('spp', 64) // 2)})
    c = srgb(np.maximum(a[..., :3] * .62 - .035, 0)).clip(0, .62)
    al = c.max(-1, keepdims=True)
    return np.concatenate([c / al.clip(1e-4), al], -1)


def mask(ms, mats, tinted, px):
    """推し色で塗る材質の形"""
    M = [Mat('glow', emit=(1., 1, 1) if i in tinted else (0, 0, 0)) for i in range(len(mats))]
    a = shoot(ms, M, np.zeros((4, 8, 3), np.float32) + 1e-3, spp=16, px=px, den=None, depth=1)
    return a[..., 0].clip(0, 1)


def over(a, b):
    """a を b の上に重ねる（色はそのままの RGBA）"""
    al = a[..., 3:] + b[..., 3:] * (1 - a[..., 3:])
    return np.concatenate([(a[..., :3] * a[..., 3:] + b[..., :3] * b[..., 3:] * (1 - a[..., 3:])) / al.clip(1e-5), al], -1)


def split(a, m):
    """灰色で描いた所(m)を、推し色の上に重ねる明暗（白か黒のうすい層）に直す"""
    g = a[..., :3].mean(-1, keepdims=True) ** 1.45
    al = a[..., 3:]
    m = np.minimum(m[..., None] / al.clip(1e-4), 1) * (al > 0)
    ta = np.abs(2 * g - 1)
    pre = a[..., :3] * al * (1 - m) + (g > .5) * ta * al * m
    oa = al * (1 - m) + ta * al * m
    return np.concatenate([pre / oa.clip(1e-5), oa], -1)


def pack(a, ms, M, E, tinted, px, shine=None, **rest):
    tint = None
    if tinted:
        tint = mask(ms, M, tinted, px)
        a = split(a, tint)
    return dict(over=over(a, shine) if shine is not None else a, tint=tint, **rest)


# ───────── 形 ─────────
def rrect(w, h, r, n=480):
    """角丸の四角の線と外向き"""
    s = np.linspace(0, 2 * (w + h - 4 * r) + TAU * r, n, endpoint=False)
    seg = [w - 2 * r, TAU * r / 4, h - 2 * r, TAU * r / 4] * 2
    c = [(1, 1), (1, -1), (-1, -1), (-1, 1)]
    P, N = [], []
    for x in s:
        k = 0
        while x >= seg[k] and k < 7:
            x -= seg[k]
            k += 1
        q = k // 2
        a0 = q * np.pi / 2
        d, nn = np.array([math.cos(a0), -math.sin(a0)]), np.array([math.sin(a0), math.cos(a0)])
        cc = np.array(c[q]) * [w / 2 - r, h / 2 - r]
        if k % 2 == 0:
            p = cc + nn * r - d * (seg[k] - x)
            N.append(nn)
        else:
            a = a0 + x / r
            nn = np.array([math.sin(a), math.cos(a)])
            p = cc + nn * r
            N.append(nn)
        P.append(p)
    return np.array(P), np.array(N)


def circ(r, n=360):
    a = np.linspace(0, TAU, n, endpoint=False)
    N = np.stack([np.sin(a), np.cos(a)], 1)
    return N * r, N


def sweep(PN, prof, m, crease=32):
    P, N = PN
    p = np.asarray(prof, float)
    G = np.concatenate([P[:, None] + N[:, None] * p[None, :, :1], np.broadcast_to(p[None, :, 1:], (len(P), len(p), 1))], -1)
    return gridmesh(G, m, loop_u=True, loop_v=True, crease=crease)


def beads(PN, off, z, r, m):
    P, N = PN
    return _bead_ring(np.c_[P + N * off, np.full(len(P), z)], r, m, 16)


def dome(r, h, m=0, p=4, seg=120):
    q = np.linspace(0, 1, 40)
    return lathe(np.stack([q[::-1] * r, h * (1 - q[::-1] ** p)], 1), m, seg, 180).rot('x', 90)


def slab(w, h, r, z0, z1, m, n=240, b=.006):
    """角丸の板（ふちを少し落とす）"""
    P, N = rrect(w, h, r, n)
    rows = [np.c_[P * 0, np.full(n, z0)], np.c_[P - N * b, np.full(n, z0)], np.c_[P, np.full(n, z0 + b)], np.c_[P, np.full(n, z1 - b)], np.c_[P - N * b, np.full(n, z1)], np.c_[P * 0, np.full(n, z1)]]
    return gridmesh(np.array(rows), m, loop_v=True, crease=30)


@functools.lru_cache(None)
def relief(name, h, depth, m, x=0, y=0, z=0, kind='fill', res=150, round_=.5, grow=0):
    assert os.path.exists(f'{ASSETS}/gacha3d/{name}_fill.png')
    """文字の画像（assets/gacha3d、OFLの書体）から、ふっくらした文字を作る"""
    im = Image.open(f'{ASSETS}/gacha3d/{name}_{kind}.png').convert('RGBA').getchannel('A')
    fl = Image.open(f'{ASSETS}/gacha3d/{name}_fill.png')
    w = h * fl.width / fl.height
    H = res
    W = int(res * im.width / im.height)
    A = np.pad(np.asarray(im.resize((W, H), Image.LANCZOS), float) / 255, 6)
    A = blur(A[..., None], .8 + grow)[..., 0] * (1 + grow)
    ins = A > .5
    d = np.zeros(A.shape)
    e = ins.copy()
    for i in range(1, 40):  # ふちからの深さ
        d += e
        q = e.copy()
        q[1:] &= e[:-1]; q[:-1] &= e[1:]; q[:, 1:] &= e[:, :-1]; q[:, :-1] &= e[:, 1:]
        if i % 2:
            q[1:, 1:] &= e[:-1, :-1]; q[:-1, :-1] &= e[1:, 1:]; q[1:, :-1] &= e[:-1, 1:]; q[:-1, 1:] &= e[1:, :-1]
        e = q
    s = h / H
    dd = np.clip(blur(d[..., None], 1.0)[..., 0] * s / (depth * round_), 0, 1)
    Z = depth * np.sqrt(np.clip(1 - (1 - dd) ** 2, 0, 1))
    gy, gx = np.mgrid[0:A.shape[0], 0:A.shape[1]].astype(float)
    X, Y = (gx - (A.shape[1] - 1) / 2) * s, -(gy - (A.shape[0] - 1) / 2) * s
    # 境目の点を、文字のふちの線の上へ寄せる
    Gy, Gx = np.gradient(A)
    g2 = (Gx ** 2 + Gy ** 2).clip(1e-4)
    k = np.clip((.5 - A) / g2, -1.4, 1.4) * (np.abs(A - .5) < .49)
    out = (~ins) & (blur(ins[..., None].astype(float), .6)[..., 0] > .02)
    X = np.where(out, X + np.clip(k * Gx, -1, 1) * s, X)
    Y = np.where(out, Y - np.clip(k * Gy, -1, 1) * s, Y)
    use = ins | out
    V = np.stack([X + x, Y + y, z + np.where(ins, Z, -.004)], -1)
    n0, n1 = A.shape
    i, j = np.mgrid[0:n0 - 1, 0:n1 - 1]
    i, j = i.ravel(), j.ravel()
    ok = use[i, j] & use[i + 1, j] & use[i, j + 1] & use[i + 1, j + 1]
    i, j = i[ok], j[ok]
    I = lambda a, b: a * n1 + b
    f = np.concatenate([np.stack([I(i, j), I(i + 1, j), I(i + 1, j + 1)], 1), np.stack([I(i, j), I(i + 1, j + 1), I(i, j + 1)], 1)])
    return smooth(V.reshape(-1, 3), f, m, 75)


def crackle(w, h, z, m, seed=3, n=150, tilt=.16):
    """割れた氷のようなホロ箔（多角形の小さな面が、少しずつ違う向きを向く）"""
    r = np.random.default_rng(seed)
    P = np.c_[r.uniform(-w / 2, w / 2, n), r.uniform(-h / 2, h / 2, n)]
    ms = []
    box = np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]])
    for i in range(n):  # それぞれの点にいちばん近い範囲を切り出す
        poly = box
        o = np.argsort(((P - P[i]) ** 2).sum(1))[1:22]
        for j in o:
            mid, nn = (P[i] + P[j]) / 2, P[j] - P[i]
            s = (poly - mid) @ nn
            q = []
            for a in range(len(poly)):
                b = (a + 1) % len(poly)
                if s[a] <= 0:
                    q.append(poly[a])
                if (s[a] < 0) != (s[b] < 0):
                    q.append(poly[a] + (poly[b] - poly[a]) * s[a] / (s[a] - s[b]))
            poly = np.array(q)
        c = poly.mean(0)
        v = np.r_[[c], poly]
        a = r.normal(0, tilt, 2)
        nrm = np.array([a[0], a[1], 1]) / math.sqrt(1 + a @ a)
        f = np.array([[0, k, k % len(poly) + 1] for k in range(1, len(poly) + 1)])
        t = np.c_[v, np.full(len(v), z)][f]
        ms.append(Mesh(t, np.broadcast_to(nrm, t.shape), m))
    return join(ms)


def booth(t, k=1.0, warm=False, ang=22):
    """グッズの撮影台の光。1周で、窓の光が左右へゆっくり動いてもどる"""
    d = ang * math.sin(TAU * t)
    w = '#FFF3DC' if warm else '#FFFFFF'
    return studio([(-36 + d, 47, 30, 22, '#FFFFFF', 12 * k, 1.2), (38 + d, 22, 7, 60, w, 9 * k, 1), (-70 + d * .6, 0, 9, 90, w, 7 * k, 1.2), (82 + d * .6, 5, 16, 80, '#EAF0FF', 6 * k, 2), (0, 80, 120, 18, '#FFFFFF', 3 * k, 4), (180, 10, 90, 60, '#FFFFFF', 1.5 * k, 6)], top=(.62, .63, .70), mid=(.24, .24, .29), low=(.14, .12, .16))


GREY = lambda r=.2: Mat('metal', (.60, .60, .60), rough=r)


# ───────── 缶バッジ ─────────
BR = .43  # 写真の丸の半径


@once
def _rosette(n=26):
    """プリーツをたたんだリボンの輪と、下がるリボン"""
    a = np.linspace(0, TAU, n * 16, endpoint=False)
    ms = []
    for k, (r0, r1, z, am, ph) in enumerate(((.40, .625, -.10, .030, 0), (.40, .545, -.045, .024, .5))):
        u = np.linspace(0, 1, 9)
        s = np.abs(((a * n / TAU + ph) % 1) * 2 - 1)  # 折り目
        zz = am * (s * 2 - 1)
        sw = .010 * np.sin(a * n + ph * TAU)
        R1 = r1 + .010 * np.cos(a * n)
        P = np.stack([np.stack([np.sin(a + sw * q * 3) * (r0 + (R1 - r0) * q), np.cos(a + sw * q * 3) * (r0 + (R1 - r0) * q), z + zz * (.25 + q) - .02 * q], -1) for q in u])
        g = gridmesh(P, 2, loop_v=True, crease=28)

        def pal(p, k=k):
            h = np.arctan2(p[:, 0], p[:, 1]) / TAU + .14 * k
            e = np.clip((np.hypot(p[:, 0], p[:, 1]) - r1 + .022) / .006, 0, 1)[:, None]
            c = hue(h) * .55 + .45 * lin('#FFE9F6')
            return c * (1 - e) + e * lin('#FFF7DE')
        ms.append(g.paint(pal))
    for s in (-1, 1):
        L = 40
        v = np.linspace(-1, 1, 11)
        c = curve([(s * .15, -.44, -.14), (s * .19, -.55, -.12), (s * .25, -.70, -.13), (s * .31, -.82, -.10)], L)
        P = np.zeros((L, 11, 3))
        for i in range(L):
            P[i] = c[i] + np.c_[v * .078, v * s * .02 - (np.abs(v) * -.05 + .025) * (i / L) ** 6, .012 * np.cos(v * 2.4) + .012 * np.sin(i * .28)]
        ms.append(gridmesh(P, 2, crease=180).paint(lambda p, s=s: np.where((np.abs(np.abs((p[:, :1] - s * .20) + (p[:, 1:2] + .55) * s * .42) - .05) < .010), lin('#FFF7DE'), hue(.62 + s * .16 + p[:, 1] * .4) * .55 + .45 * lin('#FFE9F6'))))
    return join(ms)


def _rope(PN, off, z, r, m, turns=64):
    P, N = PN
    s = np.linspace(0, TAU, len(P), endpoint=False)
    ms = []
    for ph in (0, np.pi):
        a = s * turns + ph
        ms.append(tube(np.c_[P + N * (off + r * .55 * np.cos(a))[:, None], z + r * .55 * np.sin(a)], r * .62, m, 9, loop=True))
    return join(ms)


def g_badge(t, tier, px=512, spp=64):
    face = dome(BR + .005, .085, 0, 3.2)
    lip = [(-.012, .000), (-.004, .012), (.006, .016), (.020, .012), (.034, -.004), (.040, -.03), (.036, -.07), (.0, -.09)]
    M = [None, GOLD(.12), Mat('petal', '#FFFFFF', thru=.25), GREY(.16), SILVER(.10), Mat('paint', '#FFFDF8', coat=1, coat_rough=.03, film=0), Mat('glass', rough=0, ior=2.0, disp=.06, absorb=(.1, .05, .0)), Mat('metal', '#FFFFFF', rough=.14, coat=1, coat_rough=.02)]
    M[0] = GREY()
    E = booth(t, warm=tier == 2)
    tinted = ()
    pts = []
    if tier == 0:  # 推し色の金属を巻き込んだ、つやつやの缶
        ms, tinted = [sweep(circ(BR, 360), lip, 3)], (3,)
    elif tier == 1:  # ラメ入りのホロのふちに、銀の粒
        ms = [sweep(circ(BR, 360), lip, 4), sweep(circ(BR, 360), [(.030, -.02)] + DOME(.066, .036, .040, -.02) + [(.102, -.07), (.03, -.07)], 7).paint(lambda p: hue(np.arctan2(p[:, 0], p[:, 1]) / TAU * 2 + t) * .5 + .5), beads(circ(BR + .112, 88), 0, -.02, .0135, 4)]
        M[7] = Mat('metal', '#FFFFFF', rough=.22, coat=1, coat_rough=.02, bump=.55)
    elif tier == 2:  # 金の縄目と粒、四方に小さなダイヤ
        ms = [sweep(circ(BR, 360), lip, 1), _rope(circ(BR, 900), .068, -.005, .034, 1, 44), beads(circ(BR + .122, 84), 0, -.03, .0155, 1), sweep(circ(BR, 360), [(.03, -.03), (.13, -.045), (.145, -.06), (.13, -.08), (.03, -.08)], 1)]
        for i in range(4):
            a = 45 + 90 * i
            ms += [brilliant(6, .36, .5, .56).scale(.052).rot('x', 90).rot('y', 20 * math.sin(TAU * t)).move(0, BR + .07, .045).rot('z', a), ring(.056, .010, 1, 48, k=8).move(0, BR + .07, .045).rot('z', a)]
            for s in (-1, 1):
                ms.append(_leaf().scale(.085).mat(1).rot('x', 12).rot('z', -s * 90).move(s * .055, BR + .068, .042).rot('z', a))
        pts = [(.80, .27, .11, pulse(t, 0, .25)), (.20, .73, .08, pulse(t, .5, .22))]
    else:  # オーロラのロゼット。真珠と、回るダイヤの粒
        ms = [_rosette(), sweep(circ(BR, 360), lip, 7).paint(lambda p: hue(np.arctan2(p[:, 0], p[:, 1]) / TAU + t) * .75 + .25), sweep(circ(BR, 360), [(.034, -.05), (.036, .004), (.050, .012), (.064, .004), (.066, -.05)], 1)]
        P, N = circ(BR + .050, 48)
        for i in range(48):
            ms.append(sphere(.0185, 5 if i % 2 else 6, 18).move(*P[i], .018))
        for s in (-1, 1):
            ms.append(_star3().scale(.085).rot('y', 40 * math.sin(TAU * t) * s).rot('z', 12 * s).mat(1).move(s * .30, -.37, .09))
        ms.append(_heart().scale(.115).rot('y', 24 * math.sin(TAU * t)).mat(8).move(0, -.47, .10))
        M.append(Mat('paint', '#FF5FA2', coat=1, coat_rough=.02))
        pts = [(.77, .22, .13, pulse(t, 0, .25)), (.30, .74, .09, pulse(t, .36, .2)), (.86, .60, .08, pulse(t, .68, .2))]
    k = dict(px=px, spp=spp, depth=10 if tier > 1 else 6)
    a = tone(shoot(ms, M, E, **k), 1.0, sat=1.08, bloom=.16, bloom_at=2.4, halo=.3, fade=False)
    return pack(a, ms, M, E, tinted, px, gloss(ms, M, E, face, **k), photo=[('disc', 0, 0, BR)], pts=pts)


# ───────── トレカ ─────────
CW, CH = .90, 1.28  # 絵の窓


def _window(bw, bh, r=.045, n=480):
    return rrect(bw, bh, r, n)


@once
def _lace():
    """銀の透かし編み: ふちに沿う小さなアーチと花"""
    P, N = rrect(1.0, 1.4, .07, 54)
    ms = []
    for i in range(54):
        a = math.degrees(math.atan2(-N[i][0], N[i][1]))
        g = [ring(.030, .0055, 1, 28, k=8).scale(1.15, 1, 1), ring(.013, .0045, 1, 20, k=7), sphere(.0085, 3, 12).move(0, .042, .004)]
        for k in range(5):
            b = math.radians(-70 + 35 * k)
            g.append(tube([[math.sin(b) * .013, math.cos(b) * .013, 0], [math.sin(b) * .031, math.cos(b) * .029, 0]], .0035, 1, 6))
        ms.append(join(g).rot('z', a).move(*(P[i] - N[i] * .012), .035))
    return join(ms)


@once
def _bloom6():
    """銀の小さな花（まん中は推し色の石）"""
    ms = []
    for i in range(6):
        ms.append(_leaf().scale(.60, .62, 1).rot('x', 20).rot('z', 60 * i))
    return join(ms)


def _corner(m4):
    return [(m4 * sx, sy) for sx in (1, -1) for sy in (1, -1)]


# ショップの色違い: もとの形とふちの金属
SHOP = {
    'pearl': (0, lambda: Mat('paint', '#FFFFFF', rough=.35, coat=1, coat_rough=.02, film=390)),
    'rose': (0, lambda: ROSE(.15)),
    'mint': (1, lambda: Mat('metal', (.42, .88, .70), rough=.12, coat=1, coat_rough=.03)),
    'lavender': (1, lambda: Mat('metal', (.68, .52, .96), rough=.12, coat=1, coat_rough=.03)),
    'noir': (2, lambda: Mat('paint', '#0B0A0E', rough=.3, coat=1, coat_rough=.02)),
}


def g_card(t, tier, px=512, spp=64, shop=None):
    inner = rrect(CW, CH, .045)
    M = [GOLD(.16), SILVER(.10), GOLD(.08), Mat('paint', '#FFFFFF', coat=1, coat_rough=.02), GREY(.20), Mat('metal', '#FFFFFF', rough=.12, coat=1, coat_rough=.02), Mat('glass', rough=0, ior=1.55, disp=.09, absorb=(.0, .0, .0)), GREY(.03), Mat('metal', '#FFFFFF', rough=.12, film=0)]
    E = booth(t, warm=tier == 2)
    q = math.sin(TAU * t)
    pts, tinted = [], ()
    back = slab(1.0, 1.4, .07, -.05, -.03, 4 if tier == 0 else 1 if tier == 1 else 0 if tier == 2 else 5)
    if tier == 0:  # 推し色の金属。二段の面取り
        ms = [sweep(inner, [(-.004, -.03), (-.004, .012), (.006, .020), (.016, .014), (.022, .014), (.034, .034), (.040, .034), (.050, .010), (.054, -.03)], 4)]
        tinted = (4,)
    elif tier == 1:  # 銀のレース
        ms = [_lace(), sweep(inner, [(-.004, -.03), (-.004, .016), (.004, .026), (.014, .016), (.014, -.03)], 1), sweep(rrect(1.0, 1.4, .07), [(-.045, -.03), (-.04, .0), (.0, .0), (.004, -.03)], 1), beads(rrect(CW, CH, .045, 120), .016, .02, .0065, 3)]
        for x, y in _corner(.465):
            ms.append(_bloom6().scale(.062).mat(1).move(x, y * .665, .05))
            ms.append(brilliant(7, .4, .5, .56).scale(.020).rot('x', 90).rot('y', 14 * q).move(x, y * .665, .068))
        tinted = (7,)
        pts = [(.86, .155, .08, pulse(t, 0, .25))]
    elif tier == 2:  # 金の額縁。月桂樹と、稜線のある星
        ms = [sweep(inner, [(-.006, -.03), (-.006, .020), (.004, .030), (.012, .020), (.018, .014), (.030, .040), (.044, .048), (.056, .040), (.064, .014), (.074, .012), (.080, -.03)], 0), beads(rrect(CW, CH, .045, 150), .010, .030, .0062, 2)]
        P, N = rrect(CW + .088, CH + .088, .08, 116)
        for i in range(116):
            a = math.degrees(math.atan2(-N[i][0], N[i][1]))
            d = 90 if P[i][1] * N[i][0] + -P[i][0] * N[i][1] > 0 else -90
            for o in (-1, 1):
                ms.append(_leaf().scale(.046).mat(2).rot('x', 20).rot('z', d + o * 30).move(0, 0, .046).rot('z', a).move(*P[i], 0))
        for j, (x, y) in enumerate(_corner(.475)):
            big = .115 if x * y > 0 else .088
            ms.append(star3d(8, 0).scale(big).rot('z', 12 * x / .475).rot('y', 26 * math.sin(TAU * (t + j / 4))).move(x, y * .672, .10))
        for i, (x, y) in enumerate(((.0, .672), (0, -.672), (.475, 0), (-.475, 0))):
            ms.append(brilliant(7, .4, .5, .56).scale(.030).rot('x', 90).rot('y', 16 * q).move(x, y, .062))
            ms.append(ring(.033, .007, 2, 40, k=8).move(x, y, .062))
        M[8] = Mat('metal', (1.0, .80, .40), rough=.12)
        tinted = (7,)
        pts = [(.875, .11, .13, pulse(t, 0, .24)), (.125, .885, .10, pulse(t, .5, .22))]
    else:  # プリズムの額。中で光が虹に分かれる。角は推し色の大きな宝石
        ms = [sweep(inner, [(-.002, -.03), (-.002, .012), (.004, .020), (.012, .012), (.012, -.03)], 5).paint(lambda p: hue(np.arctan2(p[:, 0], p[:, 1]) / TAU + t) * .6 + .4), sweep(rrect(1.0, 1.4, .07), [(.012, -.03), (.012, .014), (.004, .022), (-.006, .012), (-.006, -.03)], 5).paint(lambda p: hue(np.arctan2(p[:, 0], p[:, 1]) / TAU + .3 + t) * .6 + .4)]
        r = np.random.default_rng(5)
        P, N = rrect(CW + .062, CH + .062, .06, 64)
        cols = []
        for i in range(64):  # 並べた細長いカット石
            a = math.degrees(math.atan2(-N[i][0], N[i][1]))
            ms.append(baguette().scale(.0352, .030, .013).rot('y', 9 * math.sin(TAU * (t + i / 64 * 4))).rot('x', 5 * (-1) ** i).move(0, 0, .020).rot('z', a).move(*P[i], 0).paint(lambda p, i=i: np.broadcast_to(hue(i / 64 * 2 + t) * .5 + .5, p.shape)).mat(9))
        M.append(Mat('metal', '#FFFFFF', rough=.10, coat=1, coat_rough=.01))
        E = E + .45
        for j, (x, y) in enumerate(_corner(.468)):
            ms.append(brilliant(7, .42, .5, .54).scale(.062).rot('x', 90).rot('y', 18 * math.sin(TAU * (t + j / 4))).move(x, y * .668, .06))
            ms.append(ring(.066, .011, 2, 56, k=9).move(x, y * .668, .056))
            for k in range(8):
                b = TAU * k / 8
                ms.append(sphere(.0105, 3, 12).move(x + math.sin(b) * .083, y * .668 + math.cos(b) * .083, .05))
        tinted = (7,)
        pts = [(.875, .095, .15, pulse(t, 0, .24)), (.12, .88, .10, pulse(t, .36, .2)), (.88, .62, .08, pulse(t, .68, .2))]
    if shop:
        M[(4, 1, 0)[tier]] = SHOP[shop][1]()
        tinted = tuple(x for x in tinted if x != 4)
        if shop == 'pearl':
            E = E + .35
    ms.append(sweep(rrect(1.0, 1.4, .07), [(-.05, -.045), (.002, -.045), (.002, -.02), (-.05, -.02)], 4 if tier == 0 else 1 if tier == 1 else 0 if tier == 2 else 5))
    k = dict(px=px, spp=spp, depth=6)
    a = tone(shoot(ms, M, E, **k), 1.0, sat=1.08, bloom=.16, bloom_at=2.4, halo=.3, fade=False)
    pane = slab(CW, CH, .04, .000, .004, 0).warp(lambda p: p + np.c_[p[:, :1] * 0, p[:, :1] * 0, .05 * p[:, :1] ** 2 + .02 * p[:, 1:2] ** 2])
    return pack(a, ms, M, E, tinted, px, gloss(ms, M, E, pane, **k), photo=[('rect', 0, 0, CW, CH, 0)], back=None if shop or SKIP_BACK else back_card(t, tier, px, spp), plate=tier, pts=pts)


@once
def star3d(m, e):
    p = star_poly(5, 1, .46)
    v = np.concatenate([np.c_[p, np.zeros(10)], [[0, 0, .42], [0, 0, -.42]]])
    f = [[i, (i + 1) % 10, 10] for i in range(10)] + [[(i + 1) % 10, i, 11] for i in range(10)]
    return flat(v, f, m) + tube(np.c_[p * 1.02, np.zeros(10)], .028, e, 10, loop=True)


@once
def baguette():
    s = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
    v = [(x, y, 0) for x, y in s] + [(x * .80, y * .55, 1) for x, y in s]
    f = []
    for i in range(4):
        j = (i + 1) % 4
        f += [[i, j, j + 4], [i, j + 4, i + 4]]
    return flat(v, f + [[4, 5, 6], [4, 6, 7]], 0)


@once
def _foil(seed, n, tilt):
    return crackle(1.0, 1.4, 0, 0, seed, n, tilt)


def back_card(t, tier, px, spp):
    """切り抜きの推しの後ろの背景（窓より少し大きい不透明な絵）"""
    E = booth(t)
    if tier == 0:  # 推し色のサテン（白黒で描いて推し色を重ねる）
        g = satin(t, 1.0, 1.4)
        a = tone(shoot([g], [GREY(.42)], E, px=px, spp=spp, depth=4), .95, fade=False)
        return dict(img=split(a, np.ones(a.shape[:2])), full=True)
    if tier == 1:  # 銀に、推し色の光
        a = tone(shoot([satin(t, 1.0, 1.4)], [SILVER(.30)], E, px=px, spp=spp, depth=4), .85, fade=False)
        return dict(img=a, glow=.55)
    if tier == 2:  # 金の放射
        ms = []
        for i in range(48):
            a0, a1 = TAU * i / 48, TAU * (i + 1) / 48
            z = [.0, .02] if i % 2 else [.02, .0]
            v = np.array([[0, .12, 0], [math.sin(a0) * 1.3, .12 + math.cos(a0) * 1.3, z[0] * 2.2], [math.sin(a1) * 1.3, .12 + math.cos(a1) * 1.3, z[1] * 2.2]])
            ms.append(flat(v, [[0, 2, 1]], 0))
        g = join(ms).paint(lambda p: (lin('#FFE48A') * (1 - np.hypot(p[:, :1], p[:, 1:2] - .12)).clip(0, 1) + lin('#E07F08') * np.hypot(p[:, :1], p[:, 1:2] - .12).clip(0, 1)))
        a = tone(shoot([g], [Mat('metal', '#FFFFFF', rough=.34)], booth(t, warm=True), px=px, spp=spp, depth=4), .95, fade=False)
        return dict(img=a)
    g = _foil(3, 190, .15).paint(lambda p: hue(p[:, 0] * .55 + p[:, 1] * .45 + t) * .62 + .38)
    a = tone(shoot([g], [Mat('metal', '#FFFFFF', rough=.16, coat=1, coat_rough=.03)], E + .55, px=px, spp=spp, depth=4), 1.0, sat=1.25, bloom=.2, bloom_at=2, fade=False)
    return dict(img=a)


def satin(t, w, h):
    n = 120
    x, y = np.meshgrid(np.linspace(-w / 2, w / 2, n), np.linspace(-h / 2, h / 2, int(n * h / w)), indexing='ij')
    q = noise3(np.stack([x * 1.3 + 5, y * 1.1 + 5, 0 * x + .3], -1), 9, 2)
    z = .05 * np.sin(9 * (x * .8 + y * .5) + 5 * q) + .03 * q
    return gridmesh(np.stack([x, y, z], -1), 0, crease=180)


# ───────── チェキ ─────────
QW, QH = .80, .80 * 86 / 54  # チェキの大きさ
QP = (0, QH / 2 - QW * .09 - QW * .85 * 62 / 46 / 2, QW * .85, QW * .85 * 62 / 46)  # 写真の窓


def _sheet_hole(w, h, r, hx, hy, hw, hh, z0, z1, m, curl=0):
    """窓のあいた紙"""
    n = 240
    P, _ = rrect(w, h, r, n)
    c = np.array([hx, hy])
    a = np.arctan2(P[:, 0] - hx, P[:, 1] - hy)
    d = np.stack([np.sin(a), np.cos(a)], 1)
    k = np.minimum(hw / 2 / np.abs(d[:, 0]).clip(1e-6), hh / 2 / np.abs(d[:, 1]).clip(1e-6))
    I = c + d * k[:, None]
    # 角をきっちり出す
    for sx in (-1, 1):
        for sy in (-1, 1):
            q = c + [sx * hw / 2, sy * hh / 2]
            I[np.argmin(((I - q) ** 2).sum(1))] = q
    z = lambda Q, v: np.c_[Q, np.full(n, v)]
    rows = [z(P * .5 + I * .5, z0), z(P, z0), z(P, z1), z(P * .5 + I * .5, z1), z(I, z1), z(I, z1 - .006)]
    return gridmesh(np.array(rows), m, loop_v=True, crease=30)


def _tape(w, h, m, x, y, rot, z=.03, n=26):
    """マスキングテープ（両はしがぎざぎざ、少しうねる）"""
    u, v = np.meshgrid(np.linspace(-w / 2, w / 2, 40), np.linspace(-h / 2, h / 2, n * 2 + 1), indexing='ij')
    e = np.abs((np.arange(n * 2 + 1) % 2) * 1.) * .012
    u = u * (1 - e[None] / w * 2)
    zz = z + .004 * np.sin(u * 40) * np.cos(v * 20) + .006 * np.abs(u / w * 2) ** 3
    return gridmesh(np.stack([u, v, zz], -1), m, crease=180).rot('z', rot).move(x, y, 0)


def plain(m):
    return Mesh(m.v, m.n, m.m)


@once
def _bow3():
    """ふっくらしたリボン"""
    ms = []
    for s in (-1, 1):
        u, a = np.meshgrid(np.linspace(0, 1, 30), np.linspace(0, TAU, 40, endpoint=False), indexing='ij')
        w = .10 + .42 * np.sin(np.pi * u ** .72) ** .9 * (1 - .15 * u)
        d = .08 + .17 * np.sin(np.pi * u ** .8)
        g = .03 * np.sin(a * 7 + u * 3) * np.sin(np.pi * u)
        P = np.stack([s * (u * 1.0 + .02), (w + g) * np.sin(a) + .10 * u, (d + g * .4) * np.cos(a)], -1)
        ms.append(gridmesh(P, 0, loop_v=True, crease=180))
        L = curve([(s * .06, -.05, -.02), (s * .22, -.42, .02), (s * .34, -.80, -.02), (s * .52, -1.10, .02)], 30)
        v = np.linspace(-1, 1, 9)
        T = np.array([L[i] + np.c_[v * (.11 + .11 * i / 29), -np.abs(v) * .12 * (i / 29) ** 8 * -1 - .10 * (i / 29) ** 8, .05 * np.cos(v * 3 + i * .1)] for i in range(30)])
        ms.append(gridmesh(T, 0, crease=180))
    ms.append(sphere(1, 0, 32).scale(.17, .20, .19).move(0, 0, .04))
    return join(ms)


def g_cheki(t, tier, px=512, spp=64):
    q = math.sin(TAU * t)
    M = [Mat('paint', '#FFFEFA', rough=.6, coat=.55, coat_rough=.12), Mat('paint', '#FFFFFF', rough=.7, coat=.3, coat_rough=.3, alpha=.86), Mat('paint', '#FFF8F2', coat=1, coat_rough=.03), GOLD(.14), GREY(.05), Mat('paint', '#FF7DB4', coat=1, coat_rough=.03), Mat('glass', rough=0, ior=1.45, absorb=(.03, .01, .0)), Mat('paint', '#9FD8FF', coat=1, coat_rough=.03), Mat('paint', '#C7A6FF', coat=1, coat_rough=.03), Mat('paint', '#FFF0A8', coat=1, coat_rough=.03), Mat('paint', '#BFBFBF', coat=1, coat_rough=.03)]
    E = booth(t, .9, warm=tier == 2) + (.35 if tier != 2 else 0)
    rot, tinted, pts, cut = -3, (1,), [], None
    if tier == 2:
        M[0] = GOLD(.24)
        E = E + .30
    body = [_sheet_hole(QW, QH, .018, *QP, .0, .014, 0)]
    ms = []
    if tier == 0:
        ms = [_tape(.30, .092, 1, 0, QH / 2 + .002, 4)]
    elif tier == 1:  # 推し色のぷっくりドット
        for i in range(8):
            for j in range(13):
                x, y = (i + .5 + (j % 2) * .5) * QW / 8.2 - QW / 2, QH / 2 - (j + .5) * QH / 13
                if abs(x) > QW / 2 - .022 or (abs(x - QP[0]) < QP[2] / 2 + .018 and abs(y - QP[1]) < QP[3] / 2 + .018) or (y < -.43 and y > -.57 and abs(x) < .34):
                    continue
                ms.append(sphere(.0165, 10, 18).scale(1, 1, .55).move(x, y, .014))
        ms += [_tape(.30, .092, 1, -.02, QH / 2 + .002, -5), _heart().scale(.075).mat(10).rot('z', 14).move(.30, QP[1] - QP[3] / 2 - .005, .05), _heart().scale(.048).mat(10).rot('z', -10).move(.375, QP[1] - QP[3] / 2 + .075, .05)]
        tinted = (1, 10)
    elif tier == 2:  # 箔押し。金の額と、立体の花
        ms = [_rope(rrect(QW - .034, QH - .034, .016, 1200), 0, .016, .011, 3, 90), beads(rrect(QP[2] + .024, QP[3] + .024, .006, 130), 0, .016, .0062, 3) .move(QP[0], QP[1], 0)]
        for x, y, s in ((-.33, -.36, 1), (.355, .60, .82)):
            for k, (dx, dy, z, kind) in enumerate(((0, 0, .115, 2), (.13, -.035, .075, 1), (-.02, -.13, .07, 1), (.115, .07, .05, 3), (-.09, .09, .055, 3))):
                sx = 1 if x < 0 else -1
                ms.append(plain(_flower(kind)).mat(3).rot('x', -10 + 6 * q).rot('z', 50 * k).scale(z * s).move(x + dx * sx * s, y + dy * s, .045))
            for k in range(5):
                ms.append(plain(_leaf()).mat(3).scale(.12 * s).rot('x', 18).rot('z', (-100 + 50 * k) if x < 0 else (80 + 50 * k)).move(x, y, .03))
        tinted = ()
        pts = [(.86, .17, .11, pulse(t, 0, .25)), (.22, .74, .09, pulse(t, .5, .22))]
    else:  # 硬質ケースのデコ。真珠・ハート・リボン・宝石をいっぱいに
        rot = -3
        r = np.random.default_rng(12)
        ms = [sweep(rrect(QW + .10, QH + .10, .05), [(-.030, -.03), (-.030, .050), (.0, .060), (.012, .045), (.012, -.03)], 6)]
        ms += [sweep(rrect(QP[2] + .012, QP[3] + .012, .008), [(-.004, .0), (-.004, .022), (.004, .028), (.012, .022), (.012, .0)], 3).move(QP[0], QP[1], 0)]
        put = []

        def add(g, x, y, R0, z=.05):
            put.append((x, y, R0))
            ms.append(g.move(x, y, z))
        add(_bow3().mat(5).scale(.17).rot('x', -6).rot('y', 7 * q), -.24, QH / 2 + .015, .17, .10)
        add(brilliant(4, .4, .5, .56).scale(.050).rot('x', 90).rot('y', 16 * q), -.24, QH / 2 + .02, .0, .175)
        add(_heart().mat(4).scale(.115).rot('z', 10), .40, -.44, .115, .09)
        add(_star3().mat(9).scale(.090).rot('y', -16 * q).rot('z', -14), -.41, -.55, .085, .09)
        add(_heart().mat(8).scale(.070).rot('z', -12), .43, .22, .07, .08)
        add(_star3().mat(7).scale(.066).rot('z', 16).rot('y', 14 * q), -.43, .13, .06, .08)
        add(_flower(0).scale(.085).rot('y', 12 * q).mat(2), .30, -.63, .075, .08)
        add(brilliant(4, .4, .5, .56).scale(.046).rot('x', 90).rot('y', -16 * q), .43, .52, .05, .08)
        P, N = rrect(QW + .055, QH + .055, .045, 1000)
        for i in r.permutation(1000):  # すき間を真珠と粒でうめる
            R0 = r.choice([.030, .024, .018, .013])
            o = r.uniform(-.020, .026)
            p = P[i] + N[i] * o
            if all(math.hypot(p[0] - a, p[1] - b) > (c + R0) * .93 for a, b, c in put):
                put.append((p[0], p[1], R0))
                ms.append(sphere(R0, int(r.choice([2, 2, 2, 3, 5, 7])) if R0 > .014 else 3, 24).move(p[0], p[1], .045 + R0 * .4))
        tinted = (4,)
        pts = [(.87, .74, .12, pulse(t, 0, .25)), (.31, .085, .10, pulse(t, .36, .2)), (.14, .82, .08, pulse(t, .68, .2))]
    g = join(body + ms).rot('z', rot)
    k = dict(px=px, spp=spp, depth=8, den=(4, 70, 14))
    a = tone(shoot(g, M, E, **k), 1.12 if tier != 2 else 1.0, sat=1.08, bloom=.10, bloom_at=2.6, halo=.25, fade=False)
    c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
    pane = slab(QP[2], QP[3], .002, .0, .003, 0).warp(lambda p: p + np.c_[p[:, :2] * 0, .08 * p[:, 0] ** 2 + .05 * p[:, 1] ** 2]).move(QP[0], QP[1], 0).rot('z', rot)
    return pack(a, g, M, E, tinted, px, gloss(g, M, E, pane, **k), photo=[('rect', QP[0] * c - QP[1] * s, QP[0] * s + QP[1] * c, QP[2], QP[3], rot)], text=('c', tier, 0, -.50, .066, rot), pts=pts)


# ───────── うちわ ─────────
UY, UR_ = .215, .47
LINES = [('kocchi', 'mite'), ('peace', 'shite'), ('wink', 'shite'), ('dai', 'suki')]


def g_uchiwa(t, tier, px=512, spp=64):
    q = math.sin(TAU * t)
    neon = tier == 3
    M = [Mat('paint', '#FFFFFF', rough=.45, coat=.8, coat_rough=.08), Mat('paint', '#8F8F8F', rough=.3, coat=1, coat_rough=.03), Mat('paint', '#FFFFFF', rough=.4, coat=1, coat_rough=.04), GOLD(.16), Mat('paint', '#6E6E6E' if tier == 2 else '#A0A0A0', coat=1, coat_rough=.02), Mat('metal', '#FFFFFF', rough=.2, bump=.5, coat=1, coat_rough=.02), Mat('metal', (.10, .08, .20), rough=.25, bump=.75, coat=1, coat_rough=.03), Mat('glow', emit=(1, 1, 1)), GOLD(.08), Mat('paint', '#17112E', coat=1, coat_rough=.04), SILVER(.12)]
    E = booth(t, .9, warm=tier == 2) + (0 if neon else .30)
    r = .43
    tinted = (1, 4)
    pts = []
    # 骨: 要から放射に。面は骨のところで少し盛り上がる
    n = 160
    pr = .162
    a, u = np.meshgrid(np.linspace(0, TAU, 720, endpoint=False), np.linspace(pr / r, 1, n), indexing='xy')
    X, Y = np.sin(a) * u * r, np.cos(a) * u * r
    th = np.degrees(np.arctan2(X, Y + r * 1.02))
    rib = np.exp(-(((th / 7.5 + .5) % 1 - .5) * 7.5 / 1.0) ** 2) * np.clip((Y + r) / .3, 0, 1)
    face = gridmesh(np.stack([X, Y, .010 * rib], -1)[::-1], 6 if neon else 0, loop_v=True, crease=180)
    ms = [face, sweep(circ(r, 360), [(.03, -.03), (-.01, -.03), (-.01, -.05), (.02, -.05)], 0)]
    PN = circ(r, 360)
    if tier == 0:
        ms.append(sweep(PN, [(-.008, -.04)] + DOME(.008, .020, .026, .0) + [(.028, -.04)], 1))
    elif tier == 1:
        ms += [sweep(PN, [(-.008, -.04)] + DOME(.010, .022, .028, .0) + [(.032, -.04)], 1), sweep(circ(r - .050, 360), DOME(.0, .008, .012, .004), 1), beads(circ(r - .025, 72), 0, .012, .0095, 2)]
    elif tier == 2:
        ms += [sweep(PN, [(-.012, -.04)] + DOME(.004, .018, .022, .004) + [(.05, .0), (.05, -.04)], 3), _rope(circ(r, 900), .034, .008, .020, 3, 52), beads(circ(r - .026, 96), 0, .010, .0075, 8)]
    else:
        ms += [sweep(PN, [(-.014, -.04), (-.014, .012), (-.006, .022), (.046, .022), (.052, .012), (.052, -.04)], 9), sweep(PN, DOME(-.022, .009, .012, .012), 7)]
        P, N = circ(r + .020, 32)
        for i in range(32):  # 電球が順に光る
            f = .25 + .75 * max(0, math.cos(TAU * (i / 32 * 4 - t * 2))) ** 2
            g = sphere(.0165, 7, 16).move(*P[i], .026)
            g.c[:] = np.asarray(lin('#FFE9B0')) * f * 2.4
            ms += [g, ring(.0195, .005, 8, 20, k=8).move(*P[i], .022)]
    # 推しの写真の丸
    ms += [sweep(circ(pr, 200), [(-.004, .0), (-.004, .020)] + DOME(.010, .013, .014, .018) + [(.026, .0)], 2 if tier < 2 else 3 if tier == 2 else 8)]
    if tier > 1:
        ms.append(beads(circ(pr + .032, 54), 0, .014, .0075, 8 if tier == 2 else 10))
    # 文字: 白い台紙の上に、ふっくらした文字
    for i, (k, y) in enumerate(zip(LINES[tier], (.272, -.272))):
        nm = 'u_' + k
        H = .185 if k == 'wink' else .222
        if neon:
            L = relief(nm, H, .016, 7, 0, y, .030, res=170)
            L.c[:] = 1.6
            ms += [relief(nm, H, .018, 9, 0, y, .012, kind='line', res=130), L]
        else:
            ms += [relief(nm, H, .022, 3 if tier == 2 else 2, 0, y, .012, kind='line', res=130, round_=.25), relief(nm, H, .028, 4, 0, y, .030, res=250, round_=.7)]
    # 持ち手
    hp = [(-.058, .02), (.058, .02), (.046, -.10), (.040, -.40), (.036, -.46), (.018, -.485), (-.018, -.485), (-.036, -.46), (-.040, -.40), (-.046, -.10)]
    ms.append(extrude(hp, .05, .016, 1 if tier != 3 else 9, 90).move(0, -r - .005, -.02))
    for i in range(5):
        ms.append(tube([[-.030, -r - .16 - i * .032, .010], [.030, -r - .16 - i * .032, .010]], .0055, 1 if tier != 3 else 8, 8))
    ms.append(ring(.014, .005, 10, 24, k=8).move(0, -r - .425, .008))
    if tier >= 1:  # 持ち手のリボン
        ms.append(_bow3().scale(.125 + .02 * tier).mat({1: 2, 2: 3, 3: 5}[tier]).rot('y', 8 * q).move(0, -r - .045, .06))
        ms.append(brilliant(4 if tier != 2 else 8, .4, .5, .56).scale(.03).rot('x', 90).move(0, -r - .045, .125))
    if neon:
        ms[-2] = ms[-2].paint(lambda p: hue(p[:, 0] * 1.6 + .75 + t * 0) * .6 + .4)
    if tier == 2:
        for s in (-1, 1):
            ms.append(star3d(3, 8).scale(.075).rot('z', 12 * s).rot('y', 26 * q * s).move(s * .300, -.0, .07))
        pts = [(.86, .30, .11, pulse(t, 0, .25)), (.18, .50, .08, pulse(t, .5, .22))]
    if neon:
        pts = [(.83, .20, .12, pulse(t, 0, .25)), (.17, .56, .08, pulse(t, .5, .2))]
    g = join(ms).move(0, UY, 0)
    k = dict(px=px, spp=spp, depth=7, den=(4, 70, 14))
    raw = shoot(g, M, E, **k)
    a = tone(raw, 1.0 if neon else 1.12, sat=1.08, bloom=.12, bloom_at=2.6, halo=.25, fade=False)
    pane = dome(pr, .03, 0, 3).move(0, UY, .006)
    out = pack(a, g, M, E, tinted, px, gloss(g, M, E, pane, **k), photo=[('disc', 0, UY, pr)], pts=pts)
    if neon:  # 推し色のネオンのにじみ（形だけを書き出し、色はアプリでつける）
        W = shoot(g, [Mat('glow', emit=(1., 1, 1) if i == 7 else (0, 0, 0)) for i in range(len(M))], np.full((4, 8, 3), 1e-3, np.float32), spp=16, px=px, den=None, depth=1)[..., :1].clip(0, 1)
        f = px / 420
        h = blur(W, 3 * f) * .9 + blur(W, 8 * f) * .9 + blur(W, 20 * f) * .8
        out['halo'] = h[..., 0].clip(0, 1) * (1 - W[..., 0] * .75)
        out['breath'] = .82 + .18 * math.cos(TAU * t)
    return out


# ───────── デコシール ─────────
SW, SH = .88, 1.12


def _puff(poly, s, z=.16):
    """ぷっくりシール: 白いふちの上に、ふくらんだ形。材質は 0=台紙の白 1=色"""
    P = np.asarray(poly, float)
    return extrude(P, .06, .03, 1, 90, puff=z).scale(s).move(0, 0, .03 * s)


def _die(poly, off, m=0):
    """形より off だけ外側を、角を丸くして抜いた白い台"""
    P = np.asarray(poly, float)
    f2 = poly_sdf(P)
    f = lambda p: np.maximum(f2(p[:, :2]) - off, np.abs(p[:, 2]) - .015)
    return sdf(f, (*(P.min(0) - off - .05), -.05), (*(P.max(0) + off + .05), .05), 90, m).move(0, 0, -.02)


@once
def _p_heart():
    return _heart().scale(.5, .5, .34).mat(1) + _die(heart_poly(1.0, 90), .085)


@once
def _p_star():
    a = extrude(star_poly(5, .56, .56), .10, .05, 1, 80, puff=.13)
    return a.move(0, 0, .05) + _die(star_poly(5, .56, .56), .085)


@once
def _p_gem():
    return brilliant(2, .34, .4, .56).scale(.44).rot('x', 90).move(0, 0, .16) + lathe([(0, -.03), (.52, -.03), (.53, -.01), (.52, .01), (0, .01)], 0, 64).rot('x', 90)


@once
def _p_crown():
    n = 5
    pts = [(-.50, -.34), (.50, -.34)]
    for i in range(n):
        x = .56 - i * 1.12 / (n - 1)
        pts.append((x, .20 + .16 * (1 - abs(x) / .56)))
        if i < n - 1:
            pts.append((x - .14, -.02))
    g = [extrude(pts, .10, .035, 1, 100, puff=.06)]
    for i in range(n):
        x = .56 - i * 1.12 / (n - 1)
        g.append(sphere(.065, 3, 20).move(x, .26 + .16 * (1 - abs(x) / .56), .02))
    g.append(BOX(1.02, .14, .16, .04, 1, 70).move(0, -.30, .02))
    for i in range(5):
        g.append(sphere(.05, 2 if i % 2 == 0 else 3, 18).move(-.40 + .2 * i, -.30, .11))
    b = [(-.51, -.37), (.51, -.37), (.58, .28), (.28, .38), (0, .44), (-.28, .38), (-.58, .28)]
    return join(g).move(0, 0, .08) + _die(b, .085)


@once
def _p_rainbow():
    g = []
    for i, c in enumerate(('#FF6F91', '#FFB05C', '#FFE66B', '#7FE3A1', '#74C5FF', '#B794FF')):
        a = np.linspace(0, np.pi, 40)
        R0 = .56 - i * .062
        t = tube(np.stack([np.cos(a) * R0, np.sin(a) * R0 - .18, 0 * a + .05], 1), .037, 4, 14)
        t.c[:] = lin(c)
        g.append(t)
    for s in (-1, 1):
        for x, y, r in ((0, 0, .13), (.12, -.03, .10), (-.12, -.03, .10), (.04, .06, .10)):
            g.append(sphere(r, 0, 28).move(s * .40 + x, -.22 + y, .10))
    a = np.linspace(0, np.pi, 30)
    b = np.r_[np.stack([np.cos(a) * .66, np.sin(a) * .64 - .18], 1), [[-.68, -.36], [.68, -.36]]]
    return join(g) + _die(b, .03)


@once
def _p_ring():
    g = [ring(.27, .055, 1, 64, k=14).move(0, -.12, .06), brilliant(2, .36, .5, .56).scale(.22).rot('x', 90).move(0, .24, .14), ring(.225, .03, 1, 48, k=8).move(0, .24, .10)]
    return join(g) + extrude([(math.cos(a) * .44, math.sin(a) * .56) for a in np.linspace(0, TAU, 40, endpoint=False)], .03, .012, 0, 80).move(0, .02, -.02)


STICK = [(-.265, -.20, .255, -12), (.272, -.13, .245, 10), (.270, .395, .215, 14), (-.275, .405, .205, -8), (.015, -.410, .20, 4)]
SMALL = [(-.35, .16, .085, 20), (.36, .145, .075, -16), (-.20, -.42, .075, 14), (.23, -.40, .08, -10), (.10, .485, .07, 8), (-.10, .475, .06, -14)]


def g_sticker(t, tier, px=512, spp=64):
    """under = 台紙。そのあいだに推しのシールが入り、over = ぷっくりシール"""
    q = math.sin(TAU * t)
    W = Mat('paint', '#FFFFFF', rough=.4, coat=1, coat_rough=.05)
    col = lambda c: Mat('paint', c, rough=.35, coat=1, coat_rough=.015)
    GEM = Mat('metal', (.62, .62, .62), rough=.03)
    M = [W, col('#FF5E9C'), GEM, GOLD(.10), Mat('paint', '#FFFFFF', rough=.35, coat=1, coat_rough=.015), GOLD(.14), col('#A0A0A0'), col('#FFD94F'), col('#FF9BC4'), Mat('metal', '#FFFFFF', rough=.14, coat=1, coat_rough=.02)]
    E = booth(t, .95, ang=22 if tier < 2 else 7) + .22  # 宝石は光を大きく動かすと、面の明暗が消えて平らに見える
    tinted = (2, 6)
    H, S, C, G, B, I = _p_heart(), _p_star(), _p_crown(), _p_gem(), _p_rainbow(), _p_ring()
    m = lambda g, k: Mesh(g.v, g.n, np.where(g.m == 1, k, g.m), g.c)
    holo = lambda g, o: m(g, 9).paint(lambda p: hue(p[:, 0] * 1.1 + p[:, 1] * .8 + o + t) * .55 + .45) if g is not B else g
    if tier == 0:
        big, small = [m(H, 1), m(H, 6), m(H, 8), m(H, 6), m(H, 1)], [m(H, 8), m(H, 1), m(H, 6), m(H, 8), m(H, 1), m(H, 6)]
    elif tier == 1:
        big, small = [m(S, 7), m(S, 6), m(S, 7), m(S, 8), m(S, 6)], [m(S, 6), m(S, 7), m(S, 8), m(S, 7), m(S, 6), m(S, 8)]
    elif tier == 2:
        big, small = [m(C, 5), G, I, m(H, 5), m(C, 5)], [G, m(S, 5), m(S, 5), G, m(H, 5), G]
    else:
        big, small = [B, holo(H, 0), G, holo(S, .3), holo(C, .6)], [holo(S, .1), G, holo(H, .5), holo(S, .8), holo(H, .2), G]
    if tier == 2:
        big = [m(b, 5) for b in big]
    ms = []
    for i, ((x, y, s, r), g) in enumerate(zip(STICK + SMALL, big + small)):
        if g is B:
            s *= 1.12
        ms.append(g.scale(s).rot('z', r).rot('y', 0).move(x, y, .012 + .001 * i))
    rot = 2
    g = join(ms).rot('z', rot)
    k = dict(px=px, spp=spp, depth=6, den=(4, 70, 14))
    a = tone(shoot(g, M, E, **k), 1.08, sat=1.1, bloom=.12, bloom_at=2.6, halo=.25, fade=False)
    # 台紙
    base = [slab(SW, SH, .05, -.03, -.012, 0)]
    if tier == 3:
        f = crackle(SW - .05, SH - .05, -.011, 1, 8, 170, .15).paint(lambda p: hue(p[:, 0] * .7 + p[:, 1] * .5 + t) * .45 + .55)
        base.append(f)
    elif tier == 2:
        base.append(sweep(rrect(SW - .035, SH - .035, .04), [(-.006, -.012), (0, -.006), (.006, -.012)], 2))
    else:
        base.append(sweep(rrect(SW - .05, SH - .05, .035), [(-.003, -.012), (0, -.009), (.003, -.012)], 3))
    if tier == 1:
        base += [sphere(.007, 3, 10).scale(1, 1, .4).move((i + .5 + j % 2 * .5) * .075 - .43, (j + .5) * .065 - .53, -.012) for i in range(11) for j in range(17) if (i + .5 + j % 2 * .5) * .075 < .81]
    BM = [Mat('paint', '#FFFFFF', rough=.35, coat=1, coat_rough=.06), Mat('metal', '#FFFFFF', rough=.18, coat=1, coat_rough=.03), GOLD(.14), Mat('paint', '#B4B4B4', coat=1)]
    bg = join(base).rot('z', rot)
    hid = [[*m_[:16], 0, *m_[17:]] for m_ in M]
    u = tone(shoot(bg + Mesh(g.v, g.n, g.m + 4, g.c), BM + hid, E + (.25 if tier == 3 else .2), **k), 1.1, sat=1.15, fade=False)
    # シールにかくれた所は、まわりの色で埋める（上に重なるので見えない）
    al = u[..., 3:]
    fill_ = blur(u[..., :3] * al, px / 60) / blur(al, px / 60).clip(1e-3)
    full = tone(shoot(slab(SW, SH, .05, -.03, -.012, 0).rot('z', rot), BM, E + .2, px=px, spp=9, depth=2, den=None), 1.0, fade=False)[..., 3:]
    u = np.concatenate([u[..., :3] * al + fill_ * (1 - al), full], -1)
    o = pack(a, g, M, E, tinted, px)
    pts = [[], [], [(.80, .27, .10, pulse(t, 0, .25))], [(.80, .27, .12, pulse(t, 0, .25)), (.26, .66, .08, pulse(t, .5, .2))]][tier]
    return dict(**o, under=u, photo=[('disc', 0, .06, .27)], die=(0, .06, .60, .62), pts=pts)


# ───────── お祝いカード（UR: バースデーステージ） ─────────
@once
def _cake(tiers=3):
    """0=スポンジのクリーム 1=推し色のクリーム 2=金 3=いちご 4=ろうそくの白 5=真珠 6=しま 7=お皿"""
    ms = [lathe([(0, -.02), (.40, -.02), (.42, .0), (.41, .012), (0, .012)], 7, 96)]
    y = .012
    for k, (r, h) in enumerate(((.325, .15), (.235, .135), (.145, .12))[3 - tiers:]):
        ms.append(lathe([(0, y), (r - .008, y), (r, y + .01), (r, y + h - .025), (r - .008, y + h - .006), (r - .025, y + h), (0, y + h)], 0, 96, 60))
        n = max(9, int(r * 46))
        a = np.linspace(0, TAU, 300, endpoint=False)  # 上のクリームの、たれ
        d = .028 + .034 * (.5 + .5 * np.cos(a * n)) ** 1.6 * (1 + .35 * np.sin(a * 3 + k))
        rows = []
        for u in np.linspace(0, np.pi, 11):
            rr = r + .014 * np.sin(u) + .002
            rows.append(np.stack([np.sin(a) * rr, y + h - .006 - d * (u / np.pi), np.cos(a) * rr], -1))
        ms.append(gridmesh(np.array(rows), 1, loop_v=True, crease=180))
        ms.append(lathe([(r + .003, y + h - .008), (r - .006, y + h + .008), (0, y + h + .008)], 1, 96, 60))
        m = max(12, int(r * 62))
        for i in range(m):  # すそに絞ったクリーム
            b = TAU * i / m
            ms.append(sphere(.0185, 0 if i % 2 else 1, 14).scale(1, .9, 1).move(math.sin(b) * (r + .008), y + .013, math.cos(b) * (r + .008)))
        for i in range(m // 2):
            b = TAU * (i + .5) / (m // 2)
            ms.append(sphere(.0075, 2 if i % 2 else 5, 10).move(math.sin(b) * (r + .001), y + h * .42, math.cos(b) * (r + .001)))
        y += h + .008
        if k < tiers - 1:
            r2 = ((.325, .15), (.235, .135), (.145, .12))[3 - tiers + k + 1][0]
            for i in range(9):
                b = TAU * i / 9 + .2 * k
                q = (r + r2) / 2 - .003
                ms.append(_berry().move(math.sin(b) * q, y + .022, math.cos(b) * q))
    return join(ms), y


@once
def _berry():
    s = sphere(1, 3, 28).warp(lambda p: p * np.c_[1 - .28 * (-p[:, 1:2]).clip(0, 1), np.full((len(p), 1), 1.12), 1 - .28 * (-p[:, 1:2]).clip(0, 1)]).scale(.027)
    return s.rot('x', 180) + sphere(.010, 0, 10).scale(1.6, .5, 1.6).move(0, -.024, 0)


@once
def _ruffle(n=92):
    """カードを囲む、オーロラ色のプリーツリボン"""
    P, N = rrect(.93, 1.31, .05, n * 14)
    s = np.arange(n * 14) / 14
    ms = []
    for w, z, am, ph in ((.098, -.02, .020, 0), (.052, .012, .015, .5)):
        f = np.abs(((s + ph) % 1) * 2 - 1)
        rows = []
        for u in np.linspace(0, 1, 7):
            o = u * w * (1 + .07 * np.cos((s + ph) * TAU))
            rows.append(np.c_[P + N * (o - .008)[:, None], z + am * (f * 2 - 1) * (.35 + u)])
        ms.append(gridmesh(np.array(rows), 8, loop_v=True, crease=30))
    return join(ms)


def _balloon(m, c, x, y, s, q):
    b = sphere(1, m, 48).warp(lambda p: p * np.c_[1 - .20 * (-p[:, 1:2]).clip(0, 1) ** 1.5, 1 + .12 * (-p[:, 1:2]).clip(0, 1), 1 - .20 * (-p[:, 1:2]).clip(0, 1) ** 1.5]) + lathe([(0, 0), (.10, -.10), (0, -.10)], m, 20).move(0, -1.10, 0)
    if c is not None:
        b.c[:] = c
    L = tube(curve([(0, -1.18, 0), (.10 * q, -1.7, 0), (-.10, -2.2, 0), (.04, -2.8, 0)], 30), .018, 2, 6)
    return (b + L).scale(s).rot('z', 5 * q).move(x, y, -.02)


PLATE = {'bday': (-.572, .235), 'anniv': (-.552, .275)}


def _flame(x, y, z, t, i, s=1.0):
    """ゆれる火"""
    fl = .9 + .12 * math.sin(TAU * (2 * t + i * .33)) + .06 * math.sin(TAU * (3 * t + i * .5))
    lean = .010 * math.sin(TAU * (2 * t + i * .4))
    f = sphere(1, 9, 24).warp(lambda p: np.c_[p[:, 0] * (1 - .55 * p[:, 1].clip(0, 1)), p[:, 1], p[:, 2] * (1 - .55 * p[:, 1].clip(0, 1))]).scale(.016, .034 * fl, .016)
    f = f.paint(lambda p: (lin('#FF7A1E') * np.clip(p[:, 1:2] / .05 + .45, 0, 1) + lin('#FFE9A0') * (1 - np.clip(p[:, 1:2] / .05 + .45, 0, 1))) * 4.2)
    return f.warp(lambda p: p + np.c_[lean * (p[:, 1:2] + .03) / .06, p[:, 1:] * 0]).scale(s).move(x, y + .036 * s, z)


def _candle(x, y, z, h, r, m):
    a = np.linspace(0, 14 * h / .085, int(80 * h / .085))
    st = tube(np.stack([x + r * 1.03 * np.cos(a), y + np.linspace(.002, h - .002, len(a)), z + r * 1.03 * np.sin(a)], 1), r * .28, m, 6)
    return tube([[x, y, z], [x, y + h, z]], r, 4, 14) + st


def g_bday(t, kind=3, px=512, spp=64):
    """kind: 0=リボン 1=ろうそく 2=ケーキ 3=ステージ 'anniv'=記念日（花束）"""
    q = math.sin(TAU * t)
    anniv = kind == 'anniv'
    M = [Mat('paint', '#FFF6E6', rough=.5, coat=.6, coat_rough=.2), Mat('paint', '#A8A8A8', rough=.4, coat=1, coat_rough=.06), {0: ROSE(.14), 1: SILVER(.12), 'anniv': ROSE(.12)}.get(kind, GOLD(.12)), Mat('paint', '#E0142F', coat=1, coat_rough=.05), Mat('paint', '#FFFFFF', coat=.8), PEARL('#FFFFFF'), Mat('paint', '#FF7DB4', coat=.8), Mat('paint', '#FFFFFF', coat=1, coat_rough=.02), Mat('petal', '#FFFFFF', thru=.2), Mat('glow', emit=(1, 1, 1)), Mat('paint', '#FFFFFF', coat=1, coat_rough=.02), Mat('metal', '#FFFFFF', rough=.12, coat=1),
         Mat('paint', {0: '#C2336E', 1: '#5B3B9C', 2: '#7A4B08', 3: '#231152', 'anniv': '#5A1533'}[kind], coat=1, coat_rough=.04)]
    E = booth(t, .95, ang=22 if tier < 2 else 7) + .22  # 宝石は光を大きく動かすと、面の明暗が消えて平らに見える
    solid = {0: ('#FFB9D3', '#FF86B4'), 1: ('#E3D2FF', '#B897F0'), 2: ('#FFF0C8', '#F3CB78'), 'anniv': ('#FFE9D6', '#E99DB4')}.get(kind)
    if solid:
        a_, b_ = lin(solid[0]), lin(solid[1])
        pal = lambda p: a_ + (b_ - a_) * (.5 + .5 * np.sin(np.arctan2(p[:, 0], p[:, 1]) * 2 + .6))[:, None]
        bow = lambda p: a_ + (b_ - a_) * np.clip(.55 - p[:, 1:2] * .7, 0, 1)
    else:
        pal = lambda p: hue(np.arctan2(p[:, 0], p[:, 1]) / TAU + .05) * .55 + .45 * lin('#FFEFFA')
        bow = lambda p: hue(p[:, 0] * .35 + .9) * .62 + .30
    ms = [_ruffle().paint(pal), sweep(rrect(CW, CH, .045), [(-.006, -.02), (-.006, .030), (.004, .040), (.016, .030), (.018, -.02)], 2), beads(rrect(CW, CH, .045, 110), .026, .030, .0105, 5)]
    r = np.random.default_rng(6)
    if kind in (2, 3):
        cake, top = _cake(3) if kind == 3 else _cake1()
        c = [cake]
        for i, x in enumerate((-.075, 0, .075)):
            z = .06 if i % 2 else .03
            c += [_candle(x, top, z, .085, .0115, 6 if i % 2 else 1), _flame(x, top + .085, z, t, i)]
        ms.append(join(c).rot('x', 13).scale(.66 if kind == 3 else .98).move(0, -.36, .20))
    if kind == 1:  # 手前に並ぶ5本のろうそく
        for i, x in enumerate((-.32, -.17, 0, .17, .32)):
            h = (.15, .21, .17, .21, .15)[i]
            ms += [lathe([(0, 0), (.040, 0), (.044, .010), (.030, .022), (.026, .034), (0, .034)], 2, 40).move(x, -.448, .24), _candle(x, -.42, .24, h, .019, 6 if i % 2 else 1), _flame(x, -.42 + h, .24, t, i, 1.7)]
    if kind == 0:  # ふっくらしたハート
        for i, (x, y, z, m) in enumerate(((-.355, .40, .085, 6), (.350, .30, .070, 1), (-.350, .10, .055, 1), (.365, .02, .080, 6), (.330, .50, .052, 6), (-.300, .545, .046, 1))):
            ms.append(_heart().scale(z).mat(m).rot('y', 0 if m == 1 else 18 * math.sin(TAU * (t + i * .2))).rot('z', (-1) ** i * 12).move(x, y, .08))
    if anniv:
        n0 = len(M)
        M += [Mat('petal', '#FFFFFF', thru=.30), Mat('paint', '#FFFFFF', rough=.5, coat=.4), Mat('paint', '#3F8F5A', rough=.4, coat=.8, coat_rough=.1), Mat('petal', '#FFF1E2', thru=.45), Mat('petal', '#FFD9C4', thru=.5), Mat('paint', '#F0508E', rough=.35, coat=.9, coat_rough=.12), Mat('glass', rough=0, ior=1.7, disp=.04, absorb=(.1, 1.4, .5))]
        b = _bouquet().rot('y', 9 * q).scale(.235)
        ms.append(Mesh(b.v, b.n, b.m + n0, b.c).move(0, -.125, .26))
        for i in range(12):  # 舞う花びら（両はし）
            u = (t + r.random()) % 1
            z = r.uniform(.028, .040) * min(1, u * 7, (1 - u) * 7) + 1e-4
            x = r.uniform(.27, .42) * (-1) ** i
            ms.append(_petal(8, .5).paint(lambda p, i=i: np.broadcast_to(lin(('#FFB3C7', '#FFD9A8', '#F6A5C0')[i % 3]), p.shape)).scale(z).rot('x', 360 * t + 40 * i).rot('y', 57 * i).move(x + .015 * math.sin(TAU * u + i), .60 - .85 * u, .10))
    if kind == 3:  # 風船。推し色の風船だけは動かさない（色を塗る形を1枚ですませるため）
        for m, cc, x, y, z, ph in ((1, None, -.350, .40, .082, None), (10, hue(.93) * .6 + .1, -.250, .515, .066, .3), (11, hue(.14) * .5 + .4, .355, .38, .084, .5), (10, hue(.72) * .6 + .15, .255, .505, .066, .8)):
            w = 0 if ph is None else math.sin(TAU * (t + ph))
            ms.append(_balloon(m, cc, x, y + .012 * w, z, w))
    if kind in (2, 3):  # 紙吹雪（ひらひら落ちて、1周でもどる）
        for i in range(26 if kind == 3 else 16):
            u = (t + r.random()) % 1
            x, sp = r.uniform(.27, .43) * (-1) ** i, min(1, u * 8, (1 - u) * 8)
            g = BOX(1, .55, .05, .02, 10 if kind == 3 else 2, 14).scale(.026 * sp + 1e-4).rot('x', 360 * t + i * 70).rot('z', i * 47)
            if kind == 3:
                g.c[:] = hue(i * .37) * .8 + .1
            ms.append(g.move(x + .012 * math.sin(TAU * u * 2 + i), .60 - u * .75, .10))
    ms.append(_bow3().mat(8).paint(bow).scale(.185, .165, .185).rot('x', -8).rot('y', 7 * q).move(0, .690, .10))
    ms.append(brilliant(1, .4, .5, .56).scale(.044).rot('x', 90).move(0, .695, .17))
    # 名前の帯
    py, ph = PLATE['anniv' if anniv else 'bday']
    ms += [sweep(rrect(.98, ph, .05), [(-.012, .23), (-.012, .262), (.0, .272), (.012, .262), (.012, .23)], 2).move(0, py, 0), slab(.97, ph - .010, .045, .22, .245, 12).move(0, py, 0)]
    for s in (-1, 1):
        g = star3d(11, 2).scale(.062) if kind == 3 or kind == 2 else _heart().mat(2).scale(.052) if kind == 0 else brilliant(11, .4, .5, .56).scale(.040).rot('x', 90) if kind == 1 else _heart().mat(2).scale(.052)
        ms.append(g.rot('z', 10 * s).rot('y', 24 * q * s).move(s * .485, py, .32))
    k = dict(px=px, spp=spp, depth=6)
    a = tone(shoot(ms, M, E, **k), 1.05, sat=1.1, bloom=.25, bloom_at=1.6, halo=.4, fade=False)
    pts = [(.86, .10, .12, pulse(t, 0, .25)), (.15, .62, .09, pulse(t, .36, .2)), (.88, .56, .08, pulse(t, .68, .2))][:{0: 0, 1: 0, 2: 2}.get(kind, 3)]
    if kind == 3 or anniv:
        g = _foil(4, 150, .16).paint((lambda p: hue(.62 + p[:, 1] * .22 + p[:, 0] * .15) * .42 + .03) if kind == 3 else (lambda p: lin('#C2456E') * (.45 + .45 * np.clip(p[:, 1:2] / 1.4 + .5, 0, 1)) + .02))
        m_ = Mat('metal', '#FFFFFF', rough=.20, coat=1, coat_rough=.03)
    else:
        g = satin(t, 1.0, 1.4)
        m_ = Mat('metal', {0: (1, .50, .70), 1: (.68, .52, 1), 2: (1, .74, .34)}[kind], rough=.32)
    b = None if SKIP_BACK else tone(shoot([g], [m_], booth(t) + (.1 if kind == 3 or anniv else .35), px=px, spp=spp, depth=4), .9, sat=1.2 if kind == 3 or anniv else 1.0, bloom=.2, bloom_at=2, fade=False)
    return pack(a, ms, M, E, (1,), px, photo=[('rect', 0, 0, CW, CH, 0)], round=(0, .23, .27) if not anniv else (0, .30, .24), back=dict(img=b), cut={0: (.17, .83), 1: (.17, .83), 'anniv': (.27, .73)}.get(kind, (.22, .78)), name=(py, ph), sub='HAPPY ANNIVERSARY' if anniv else 'HAPPY BIRTHDAY 7.7', label='推し始めた日 3周年' if anniv else None, pts=pts)


@once
def _cake1():
    """1段の、少し背の高いケーキ"""
    r, h = .30, .17
    ms = [lathe([(0, -.02), (.38, -.02), (.40, .0), (.39, .012), (0, .012)], 7, 96), lathe([(0, .012), (r - .008, .012), (r, .022), (r, .012 + h - .025), (r - .008, .012 + h - .006), (0, .012 + h)], 0, 96, 60)]
    a = np.linspace(0, TAU, 300, endpoint=False)
    d = .034 + .042 * (.5 + .5 * np.cos(a * 13)) ** 1.6 * (1 + .35 * np.sin(a * 3))
    rows = []
    for u in np.linspace(0, np.pi, 11):
        rr = r + .014 * np.sin(u) + .002
        rows.append(np.stack([np.sin(a) * rr, .012 + h - .006 - d * (u / np.pi), np.cos(a) * rr], -1))
    ms += [gridmesh(np.array(rows), 1, loop_v=True, crease=180), lathe([(r + .003, h + .004), (r - .006, h + .020), (0, h + .020)], 1, 96, 60)]
    for i in range(20):
        b = TAU * i / 20
        ms.append(sphere(.0185, 0 if i % 2 else 1, 14).move(math.sin(b) * (r + .008), .025, math.cos(b) * (r + .008)))
        ms.append(sphere(.0075, 2, 10).move(math.sin(b) * (r + .001), .012 + h * .36, math.cos(b) * (r + .001)))
    for i in range(12):
        b = TAU * i / 12
        ms.append(_berry().move(math.sin(b) * (r - .045), h + .035, math.cos(b) * (r - .045)))
    return join(ms), h + .020


ITEMS = {f'badge-{i}': functools.partial(g_badge, tier=i) for i in range(4)}
ITEMS |= {f'cheki-{i}': functools.partial(g_cheki, tier=i) for i in range(4)}
ITEMS |= {f'uchiwa-{i}': functools.partial(g_uchiwa, tier=i) for i in range(4)}
ITEMS |= {f'sticker-{i}': functools.partial(g_sticker, tier=i) for i in range(4)}
ITEMS |= {f'bday-{i}': functools.partial(g_bday, kind=i) for i in range(4)}
ITEMS |= {'anniv': functools.partial(g_bday, kind='anniv')}
ITEMS |= {f'shop-{k}': functools.partial(g_card, tier=v[0], shop=k) for k, v in SHOP.items()}
ITEMS |= {f'card-{i}': functools.partial(g_card, tier=i) for i in range(4)}


# ───────── 確かめ用: アプリと同じ順に重ねた1枚 ─────────
def compose(L, photo, cutout=None, color='#1E9BFF', name='水ノ都 龍青'):
    h, w = L['over'].shape[:2]
    u = w / VIEW[0]
    y, x = np.mgrid[0:h, 0:w]
    X, Y = (x + .5 - w / 2) / u, (h / 2 - y - .5) / u
    out = np.concatenate([np.zeros((h, w, 3)), np.zeros((h, w, 1))], -1)
    col = np.array([int(color[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    if L.get('under') is not None:
        out = over(L['under'], out)
    B = L.get('back')
    if B is not None and (cutout is not None or L.get('round')):
        _, cx, cy, pw, ph, rot = L['photo'][0]
        a = np.clip((pw / 2 - np.abs(X)) * u + .5, 0, 1) * np.clip((ph / 2 - np.abs(Y)) * u + .5, 0, 1)
        im = B['img']
        if B.get('full'):
            im = over(im, np.concatenate([np.broadcast_to(col, (h, w, 3)), np.ones((h, w, 1))], -1))
        c = im[..., :3]
        if B.get('glow'):
            g = B['glow'] * np.clip((.35 - Y) / 1.1, 0, 1)[..., None]
            c = c * (1 - g) + c * col * g * 1.25
        out = over(np.concatenate([c, a[..., None]], -1), out)
    if B is not None and cutout is None and L.get('round'):  # 切り抜きのない推しは、丸い写真にする（顔がケーキにかくれない）
        cx, cy, r0 = L['round']
        ring_ = np.clip((r0 + .016 - np.hypot(X - cx, Y - cy)) * u + .5, 0, 1)[..., None]
        out = over(np.concatenate([np.broadcast_to([1, .93, .72], (h, w, 3)), ring_], -1), out)
        L = {**L, 'photo': [('disc', cx, cy, r0)]}
    if B is not None and cutout is not None:
        W = pw * 1.02 * u
        by, bh = L.get('cut', (0, .95))
        z = min(W / cutout.width, ph * bh * u / cutout.height)
        q = cutout.resize((round(cutout.width * z), round(cutout.height * z)), Image.LANCZOS)
        lay = Image.new('RGBA', (w, h))
        lay.paste(q, (round(w / 2 - q.width / 2), round(h / 2 + (ph / 2 - by * ph) * u - q.height)))
        la = np.asarray(lay) / 255.
        sh = blur(np.pad(la[..., 3:], ((0, 0), (0, 0), (0, 0))), u * .018)
        sh = np.roll(sh, int(u * .012), 0) * .45
        out = over(np.concatenate([np.zeros((h, w, 3)), sh * a[..., None]], -1), out)
        la = la.copy()
        la[..., 3] *= a
        out = over(la, out)
    if L.get('die') and cutout is not None:  # 推しの形に抜いたシール（白いふちとつや）
        cx, cy, mw, mh = L['die']
        z = min(mw * u / cutout.width, mh * u / cutout.height)
        q = cutout.resize((round(cutout.width * z), round(cutout.height * z)), Image.LANCZOS)
        lay = Image.new('RGBA', (w, h))
        lay.paste(q, (round(w / 2 + cx * u - q.width / 2), round(h / 2 - cy * u - q.height / 2)))
        la = np.asarray(lay) / 255.
        e = u * .020
        ol = np.max([np.roll(la[..., 3], (round(math.sin(b) * e), round(math.cos(b) * e)), (0, 1)) for b in np.linspace(0, TAU, 24, endpoint=False)], 0)[..., None]
        sh = np.roll(blur(ol, u * .012), int(u * .010), 0) * .35
        out = over(np.concatenate([np.zeros((h, w, 3)), sh], -1), out)
        out = over(np.concatenate([np.ones((h, w, 3)) * .99, ol], -1), out)
        out = over(la, out)
    for kind, cx, cy, *r in ([] if L.get('die') and cutout is not None or B is not None and cutout is not None else L['photo']):
        if kind == 'disc':
            a = np.clip((r[0] - np.hypot(X - cx, Y - cy)) * u + .5, 0, 1)
            pw, ph = r[0] * 2, r[0] * 2
        else:
            pw, ph, rot = r
            c, s = math.cos(math.radians(rot)), math.sin(math.radians(rot))
            qx, qy = (X - cx) * c + (Y - cy) * s, -(X - cx) * s + (Y - cy) * c
            a = np.clip((pw / 2 - np.abs(qx)) * u + .5, 0, 1) * np.clip((ph / 2 - np.abs(qy)) * u + .5, 0, 1)
        W, H = max(1, round(pw * u)), max(1, round(ph * u))
        z = max(W / photo.width, H / photo.height)
        im = photo.convert('RGB').resize((round(photo.width * z) + 1, round(photo.height * z) + 1), Image.LANCZOS)
        im = im.crop(((im.width - W) // 2, 0 if im.height > H * 1.05 else (im.height - H) // 2, (im.width - W) // 2 + W, H + (0 if im.height > H * 1.05 else (im.height - H) // 2)))
        big = Image.new('RGB', (w, h))
        px, py = round(w / 2 + (cx - pw / 2) * u), round(h / 2 - (cy + ph / 2) * u)
        big.paste(im, (px, py))
        if kind != 'disc' and rot:
            big = big.rotate(rot, Image.BICUBIC, center=(w / 2 + cx * u, h / 2 - cy * u))
        out = over(np.concatenate([np.asarray(big) / 255, a[..., None]], -1), out)
    if L.get('tint') is not None:
        out = over(np.concatenate([np.broadcast_to(col, (h, w, 3)), L['tint'][..., None]], -1), out)
    out = over(L['over'], out)
    if L.get('plate') is not None:  # 名前の札（アプリでは文字と同じ部品で描く）
        from PIL import ImageDraw, ImageFont
        c0, c1 = [((255, 255, 255), tuple(int(v * 255) for v in col)), ((255, 255, 255), (150, 162, 186)), ((255, 246, 201), (190, 132, 30)), ((255, 190, 224), (150, 190, 255))][L['plate']]
        lay = Image.new('RGBA', (w * 2, h * 2))
        d = ImageDraw.Draw(lay)
        U = u * 2
        b = [w - .39 * U, h + .465 * U, w + .39 * U, h + .595 * U]
        for i in range(int(b[3] - b[1])):
            k = i / (b[3] - b[1])
            d.line([b[0], b[1] + i, b[2], b[1] + i], fill=(*[int(p * (1 - k) + q * k) for p, q in zip(c0, c1)], 255))
        m_ = Image.new('L', lay.size)
        ImageDraw.Draw(m_).rounded_rectangle(b, .035 * U, fill=255)
        lay.putalpha(m_)
        d = ImageDraw.Draw(lay)
        d.rounded_rectangle([b[0] + .009 * U, b[1] + .009 * U, b[2] - .009 * U, b[3] - .009 * U], .028 * U, fill=(16, 13, 36, 255))
        z = min(.074, .72 / max(1, len(name)))
        d.text((w, h + .530 * U), name, (255, 240, 200) if L['plate'] == 2 else (255, 255, 255), ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf', max(4, round(z * U))), anchor='mm', stroke_width=round(U * .0025), stroke_fill=(255, 240, 200) if L['plate'] == 2 else (255, 255, 255))
        out = over(np.asarray(lay.resize((w, h), Image.LANCZOS)) / 255., out)
    if L.get('name'):
        from PIL import ImageDraw, ImageFont
        lay = Image.new('L', (w, h))
        d = ImageDraw.Draw(lay)
        fnt = lambda z: ImageFont.truetype('/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf', max(4, round(z * u)))
        py, ph = L['name']
        ls = [(L['sub'], .040, .0012)] + ([(L['label'], .036, .001)] if L['label'] else []) + [(name, min(.066, .84 / max(1, len(name))), .0028)]
        yy = py + sum(z for _, z, _ in ls) * 1.28 / 2
        for tx, z, b in ls:
            yy -= z * .64
            d.text((w / 2, h / 2 - yy * u), tx, 255, fnt(z), anchor='mm', stroke_width=max(0, round(u * b)), stroke_fill=255)
            yy -= z * .64
        out = over(np.concatenate([np.broadcast_to([1, .95, .82], (h, w, 3)), np.asarray(lay)[..., None] / 255.], -1), out)
    if L.get('text'):
        _, tier, tx, ty, th, rot = L['text']
        f = Image.open(f"{ASSETS}/gacha3d/c_{['toutoi', 'ouen', 'deaete', 'arigato'][tier]}_fill.png").getchannel('A')
        hh = max(1, round(th * u))
        f = f.resize((round(hh * f.width / f.height), hh), Image.LANCZOS)
        lay = Image.new('L', (w, h))
        lay.paste(f, (round(w / 2 + tx * u - f.width / 2), round(h / 2 - ty * u - hh / 2)))
        lay = np.asarray(lay.rotate(rot, Image.BICUBIC)) / 255.
        c = [.35, .21, 0] if tier == 2 else col
        out = over(np.concatenate([np.broadcast_to(c, (h, w, 3)), lay[..., None]], -1), out)
    if L.get('halo') is not None:
        g = (L['halo'] * L['breath'])[..., None]
        al = out[..., 3:]
        pre = out[..., :3] * al + col * g + .25 * g ** 2
        oa = np.maximum(al, g * .9)
        out = np.concatenate([(pre / oa.clip(1e-4)).clip(0, 1), oa], -1)
    if L.get('pts'):  # きらめき（たて長の絵なので、正方形に広げてから重ねる）
        p = (h - w) // 2
        sq = np.pad(out, ((0, 0), (p, h - w - p), (0, 0)))
        out = glints(sq, [((x * w + p) / h, y, z * w / h, k) for x, y, z, k in L['pts']])[:, p:p + w]
    return out


# ───────── 書き出し（アプリに入れる絵） ─────────
OUT = os.path.join(ASSETS, 'goods3d')
CELL = (400, 538)  # 動く絵の1コマ（SSR・UR）
CELL_SMALL = (320, 430)  # 同じ（R・SR）
BACK_MOVES = ('card-2', 'card-3', 'bday-3', 'anniv')  # 写真の後ろも動かす物
FRAMES, COLS = 24, 6
BACK_CELL = (240, 322)
TIER = {**{f'{k}-{i}': i for k in ('card', 'badge', 'cheki', 'uchiwa', 'sticker', 'bday') for i in range(4)}, 'anniv': 3, 'shop-pearl': 0, 'shop-rose': 0, 'shop-mint': 1, 'shop-lavender': 1, 'shop-noir': 2}


def _size(a, wh):
    """RGBA を、ふちがにじまないよう不透明度をかけてから縮める"""
    p = np.concatenate([a[..., :3] * a[..., 3:], a[..., 3:]], -1).clip(0, 1)
    ch = [np.asarray(Image.fromarray(p[..., i].astype(np.float32), 'F').resize(wh, Image.LANCZOS)) for i in range(4)]
    p = np.stack(ch, -1)
    return np.concatenate([p[..., :3] / p[..., 3:].clip(1e-4), p[..., 3:]], -1).clip(0, 1)


def _white(m):
    return np.concatenate([np.ones((*m.shape, 3)), m[..., None]], -1)


def _png(a, path, colors=256):
    im = img(a)
    im.quantize(colors, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(path, optimize=True)


def _with_glints(a, pts):
    if not pts:
        return a
    h, w = a.shape[:2]
    p = (h - w) // 2
    sq = np.pad(a, ((0, 0), (p, h - w - p), (0, 0)))
    return glints(sq, [((x * w + p) / h, y, z * w / h, k) for x, y, z, k in pts])[:, p:p + w]


def _back(L):
    """写真の後ろの絵。推し色を塗るサテンだけは、すき間（推し色が見える所）がある"""
    return (L.get('back') or {}).get('img') if L.get('under') is None else L['under']


def export_still(name):
    f = lambda k: os.path.join(OUT, f'{name}{k}')
    L = ITEMS[name](0, px=800, spp=100)
    o = _with_glints(L['over'], L.get('pts'))
    img(o).save(f('.webp'), quality=88, method=6)
    _png(_size(o, CELL), f('-3d.png'))
    if L['tint'] is not None:
        img(_white(L['tint'])).resize(CELL, Image.LANCZOS).save(f('-tint.webp'), quality=80, method=6)
        _png(_size(_white(L['tint']), CELL), f('-tint3d.png'), 32)
    b = _back(L)
    if b is not None:
        img(b).save(f('-back.webp'), quality=86, method=6)
        _png(_size(b, CELL), f('-back3d.png'))
    if L.get('halo') is not None:
        h = _size(_white(L['halo']), (256, 344))
        img(h).save(f('-halo.webp'), quality=80, method=6)
    al = o[..., 3]
    ys, xs = np.where(al > .35)
    H, W = al.shape
    u = W / VIEW[0]
    box = [round(float(v), 3) for v in ((xs.min() - W / 2) / u, (H / 2 - ys.max() - 1) / u, (xs.max() + 1 - W / 2) / u, (H / 2 - ys.min()) / u)]
    print(name, 'box', box, flush=True)


def export_loop(name):
    global SKIP_BACK
    SKIP_BACK = name not in BACK_MOVES
    fr, bk = [], []
    for i in range(FRAMES):
        L = ITEMS[name](i / FRAMES, px=CELL[0] if TIER[name] > 1 else CELL_SMALL[0], spp=36 if TIER[name] > 1 else 64)
        fr.append(_with_glints(L['over'], L.get('pts')))
        if name in BACK_MOVES:
            bk.append(_size(_back(L), BACK_CELL))
    sheet(fr, COLS).save(os.path.join(OUT, f'{name}-loop.webp'), quality=80, method=6)
    if bk:
        sheet(bk, COLS).save(os.path.join(OUT, f'{name}-back-loop.webp'), quality=78, method=6)


if __name__ == '__main__':
    import sys
    os.makedirs(OUT, exist_ok=True)
    what, names = sys.argv[1], sys.argv[2:] or list(ITEMS)
    for n in names:
        if what == 'still':
            export_still(n)
        elif what == 'move':
            export_loop(n)
        print(n, what, 'ok', flush=True)
