"""SSR・URのアイテムの、動く立体の絵を作る。
使い方: python3 scripts/item3d/gen.py 名前 [--test] [--at 0.0]
  --test は1コマだけ描いて /tmp/item3d/名前.png に置く。なしは assets/item3d に全コマを書き出す。
どの絵も、0コマ目を「いちばんきれいな瞬間」にする（止めて見せるとき・画像に保存するときに使う）。"""
import argparse, functools
from kit import *

SCENES = {}


def scene(frames=36, size=320, spp=144, still=640, cols=6, q=84):
    def deco(f):
        SCENES[f.__name__.replace('_', '-')] = dict(f=f, frames=frames, size=size, spp=spp, still=still, cols=cols, q=q)
        return f
    return deco


once = functools.lru_cache(None)
TAU = 2 * math.pi


def finish(a, exposure=1.0, sat=1.1, bloom=(.25, 2.0, .4), pts=()):
    return glints(tone(a, exposure, sat=sat, bloom=bloom[0], bloom_at=bloom[1], halo=bloom[2]), pts)


# ───────── 宝石 ─────────
@once
def _gem_env():
    r = np.random.default_rng(11)
    dots = [(r.uniform(-180, 180), r.uniform(-40, 85), r.uniform(8, 20), r.uniform(8, 20), r.choice(['#FFFFFF', '#FFFFFF', '#D8F0FF', '#FFD6F0']), r.uniform(5, 13), .5) for _ in range(30)]
    return studio([(-42, 35, 30, 26, '#FFFFFF', 9, 1), (50, 8, 10, 70, '#FFFFFF', 6, 1)] + dots, top=(.35, .75, 1.5), mid=(.05, .16, .55), low=(.02, .04, .22))


@scene()
def st_gem(t, **k):
    g = brilliant(0, .42, .95, .58).rot('y', 11 + 45 * t).rot('x', 17)
    a = render(g, [Mat('glass', rough=0, ior=2.25, disp=.06, absorb=(.62, .13, .0))], _gem_env(), cam=(0, 0, 6.2), at=(0, -.24, 0), fov=19.6, depth=16, den=(3, 160, 10), **k)
    return finish(a, .92, 1.15, (.2, 2.6, .4), [(.19, .235, .15, pulse(t, 0, .24)), (.85, .385, .10, pulse(t, .36, .2)), (.52, .73, .08, pulse(t, .68, .2))])


# ───────── 水晶玉 ─────────
@once
def _galaxy():
    n = 72
    q = (np.arange(n) + .5) / n * 2 - 1
    z, y, x = np.meshgrid(q, q, q, indexing='ij')
    r, a = np.hypot(x, z), np.arctan2(x, z)
    # 3回まわすと重なる渦（120度でつながる動きになる）
    w = 0
    for s in range(3):
        b = a + s * TAU / 3
        w = w + noise3(np.stack([r * np.sin(b) * 3 + 9, y * 5 + 9, r * np.cos(b) * 3 + 9], -1), 3, 4) / 3
    arm = .5 + .5 * np.cos(3 * (a + 2.6 * np.log(r + .16)) + w * 3)
    disk = np.exp(-(y / (.10 + .12 * r)) ** 2) * np.exp(-(r / .52) ** 2.6)
    core = np.exp(-(r ** 2 + (y * 1.7) ** 2) / .018)
    mist = np.exp(-((r ** 2 + y ** 2) / .5) ** 2) * np.clip(.35 + w * 1.6, 0, 1)
    d = disk * (.12 + arm ** 2 * 1.5) * np.clip(1 + w * 2, .1, 3)
    k = np.clip(r / .6, 0, 1)[..., None]
    c = lin('#FF9AD6') * (1 - k) ** 1.2 + lin('#5B7CFF') * k + lin('#9A4DFF') * (k * (1 - k) * 3)
    E = d[..., None] * c * 9 + core[..., None] * lin('#FFE6B8') * 26 + mist[..., None] * lin('#4A2FD8') * 1.5
    return np.concatenate([E, ((1.0 + d * .6 + mist * 1.0) * (r ** 2 + y ** 2 < .97))[..., None]], -1).astype(np.float32)


@once
def _stand():
    p = [(0, -1.42), (.80, -1.42), (.86, -1.39), (.86, -1.33), (.80, -1.30), (.76, -1.29), (.72, -1.24), (.62, -1.17), (.56, -1.11), (.545, -1.06), (.60, -1.02), (.66, -.99), (.665, -.95), (.62, -.92), (.55, -.90), (.50, -.93), (0, -.99)]
    ms = [lathe(p, 1, 96, 40)]
    for i in range(24):  # 粒のふち
        a = TAU * i / 24
        ms.append(sphere(.047, 1, 16).move(math.sin(a) * .815, -1.265, math.cos(a) * .815))
    for i in range(6):  # 球を支える葉
        q = curve([(.60, -1.02, 0), (.80, -.86, 0), (.93, -.68, 0), (1.0, -.54, 0), (1.09, -.50, 0), (1.10, -.58, 0), (1.05, -.61, 0)], 40)
        ms.append(tube(q, np.interp(np.linspace(0, 1, 40), [0, .3, .75, 1], [.06, .075, .04, .035]), 1, 14, sect=np.stack([np.cos(np.linspace(0, TAU, 14, endpoint=False)) * .55, np.sin(np.linspace(0, TAU, 14, endpoint=False)) * 1.5], 1)).rot('y', 60 * i + 30))
    for i in range(6):
        a = 60 * i
        ms.append(sphere(.085, 2, 24).scale(1, 1.15, .6).move(0, -1.20, .69).rot('y', a))
        ms.append(ring(.09, .018, 1, 40, k=10).scale(1, 1.15, 1).move(0, -1.20, .69).rot('y', a))
    return join(ms)


@once
def _star3():
    return extrude(star_poly(5, 1, .5), .30, .10, 0, 64, puff=.22)


@scene()
def prop_crystal(t, **k):
    E = studio([(-48, 48, 34, 26, '#FFFFFF', 11, 1.5), (58, 20, 9, 80, '#BFD0FF', 8, 1), (-120, 10, 30, 70, '#FF8AD8', 4, 4), (130, 5, 40, 60, '#6F7BFF', 4, 4), (10, -40, 90, 20, '#FFC98A', 1.2, 8), (0, 85, 90, 10, '#FFFFFF', 3, 4)], top=(.35, .33, .5), mid=(.12, .10, .22), low=(.10, .06, .12))
    ms = [sphere(1, 0, 128), _stand().rot('y', 30)]
    for i, (h, rr, s) in enumerate([(.30, .52, .15), (-.24, .60, .115), (.02, .50, .10)]):
        for j in range(3):  # 120度ずつ3組。1周の3分の1で元の並びに戻る
            if (i + j) % 3 == 0 or i == 2:
                pass
            a = 120 * j + i * 47 + 120 * t
            ms.append(_star3().scale(s).rot('y', 180 * t * (1 if i % 2 else -1) * 2 + i * 30).mat(3).move(0, h, rr).rot('y', a) if i < 2 else None)
    r = R('x', 30) @ R('z', -10) @ R('y', 120 * t)
    gm = np.concatenate([r.T / 1.96, np.full((3, 1), .5)], 1).ravel()
    M = [Mat('glass', rough=0, ior=1.18, absorb=(.10, .16, .0), vol=1), GOLD(.17), Mat('paint', '#8A1FD0', coat=1, coat_rough=.02), Mat('metal', (1, .78, .36), rough=.22, emit=(.95, .50, .12))]
    a = render(join(ms).rot('x', 7), M, E, cam=(0, .35, 8), at=(0, -.24, 0), fov=20.5, depth=12, grid=_galaxy(), gm=gm, den=(3, 140, 12), **k)
    return finish(a, 1.0, 1.12, (.3, 1.8, .45), [(.31, .185, .11, pulse(t, 0, .26)), (.70, .86, .08, pulse(t, .5, .2))])


# ───────── ハート ─────────
@once
def _heart():
    # ふちの線から、まん中へふっくらと盛り上げる（表と裏で同じ形）
    q = heart_poly(1.9, 240)
    q[:, 1] = np.where(q[:, 1] < -.35, -.35 + (q[:, 1] + .35) * .86, q[:, 1])
    c = np.array([0, -.02])
    s = np.sin(np.linspace(0, np.pi / 2, 40))
    P = [np.concatenate([c + (q - c) * k, np.full((240, 1), .52 * (1 - k ** 2.4) ** .55 * z)], 1) for z in (1, -1) for k in (s if z > 0 else s[-2::-1])]
    return gridmesh(np.array(P), 0, loop_v=True, crease=65)


@scene(frames=24, size=200, still=400)
def fx_heart(t, **k):
    E = studio([(-40, 45, 40, 24, '#FFFFFF', 12, 1.5), (55, 10, 12, 80, '#FFFFFF', 7, 1), (170, 20, 60, 50, '#FFB0E8', 5, 4), (-120, -10, 40, 50, '#FF6AB0', 3, 4)], top=(1, .75, .95), mid=(.5, .22, .42), low=(.4, .08, .25))
    g = _heart().rot('y', 44 * math.cos(TAU * t) - 18).rot('x', 10 * math.sin(TAU * t)).rot('z', -8)
    M = [Mat('glass', rough=0, ior=1.45, disp=.03, absorb=(.02, 1.15, .42), alpha=.94)]
    return finish(render(g, M, E, cam=(0, 0, 6.2), fov=20.5, depth=12, den=(3, 140, 10), **k), 1.0, 1.12, (.25, 2.4, .4))


# ───────── 金の額 ─────────
def _bead_ring(P, r, m, seg=12):
    s = sphere(r, m, seg)
    return join([s.move(*p) for p in P])


def _outline(shape, r, n):
    """額の中心の線（丸か角丸）と、外向き"""
    if shape == 'round':
        a = np.linspace(0, TAU, n, endpoint=False)
        return np.stack([np.sin(a), np.cos(a)], 1) * r, np.stack([np.sin(a), np.cos(a)], 1)
    c = .24 * r + (r - 1) * .8  # 角の丸み
    L = [4 * (r - c) * 2, TAU * c]
    s = np.linspace(0, sum(L), n, endpoint=False)
    e, q = 2 * (r - c), TAU * c / 4
    P, N = [], []
    for x in s:
        k, x = int(x // (e + q)), x % (e + q)
        if x < e:
            p, nn = np.array([-(r - c) + x, r]), np.array([0, 1.0])
        else:
            a = (x - e) / c
            nn = np.array([math.sin(a), math.cos(a)])
            p = np.array([r - c, r - c]) + nn * c
        for _ in range(k):
            p, nn = np.array([p[1], -p[0]]), np.array([nn[1], -nn[0]])
        P.append(p), N.append(nn)
    return np.array(P), np.array(N)


def _sweep(shape, prof, m, n=360, r=1.0):
    """額のふち。prof は (外へ, 手前へ) の断面"""
    p = np.asarray(prof, float)
    P, N = _outline(shape, r, n)
    G = np.concatenate([P[:, None] + N[:, None] * p[None, :, :1], np.broadcast_to(p[None, :, 1:], (n, len(p), 1))], -1)
    return gridmesh(G, m, loop_u=True, loop_v=True, crease=32)


@once
def _leaf():
    # 月桂樹の葉
    u, v = np.meshgrid(np.linspace(0, 1, 15), np.linspace(-1, 1, 9), indexing='ij')
    w = .30 * np.sin(np.pi * u ** .8) ** .9
    P = np.stack([v * w, u, .16 * np.sin(np.pi * u) + .05 * (1 - np.abs(v)) - .10 * v ** 2 * np.sin(np.pi * u)], -1)
    B = P.copy()
    B[..., 2] -= .05
    return gridmesh(P, 0, crease=70) + gridmesh(B[:, ::-1], 0, crease=70)


@once
def _gold_frame(shape):
    a = np.linspace(0, np.pi, 14)
    dome = [(math.cos(x) * .052 + .0, math.sin(x) * .06 + .045) for x in a]
    prof = [(.135, -.05), (.135, .02), (.125, .035), (.105, .04), (.10, .03), (.085, .03)] + [(x + .028, z) for x, z in dome] + [(-.03, .03), (-.045, .035), (-.06, .05), (-.075, .05), (-.085, .03), (-.085, -.05)]
    ms = [_sweep(shape, prof, 0)]
    n = 72 if shape == 'round' else 80
    P, N = _outline(shape, 1.0, n)
    ms.append(_bead_ring(np.c_[P + N * .117, np.full(n, .05)], .0165, 0))
    P, N = _outline(shape, 1.0, n + 8)
    ms.append(_bead_ring(np.c_[P - N * .068, np.full(n + 8, .058)], .0125, 1))
    # ふちに沿う月桂樹。右上と左下の星へ向かって両側からのびる
    k = 56
    P, N = _outline(shape, 1.0, k)
    ang = np.arctan2(P[:, 0], P[:, 1])
    for i in range(k):
        d = (math.degrees(ang[i]) - 45 + 90) % 180 - 90  # 星からの角度
        if abs(d) < 13 or abs(d) > 74:
            continue
        s = .15 * (1 - abs(d) / 74 * .45)
        t = math.degrees(math.atan2(-N[i][0], N[i][1]))
        for o in (-1, 1):
            ms.append(_leaf().scale(s).rot('x', 18).rot('z', (90 if d > 0 else -90) + o * 32).move(0, .028, .10).rot('z', t).move(*P[i], 0))
        ms.append(sphere(.017, 1, 12).move(*(P[i] + N[i] * .028), .135))
    return join(ms)


@once
def _frame_star():
    # 稜線のある星（面ごとに光が変わる）
    p = star_poly(5, 1, .46)
    v = np.concatenate([np.c_[p, np.zeros(10)], [[0, 0, .42], [0, 0, -.42]]])
    f = [[i, (i + 1) % 10, 10] for i in range(10)] + [[(i + 1) % 10, i, 11] for i in range(10)]
    e = .12
    return flat(v, f, 2) + tube(np.c_[p * 1.02, np.zeros(10)][np.r_[0:10]], e * .22, 0, 10, loop=True)


def frame_env(t, extra=()):
    E = studio([(-40, 50, 30, 34, '#FFFFFF', 8, 2), (140, 50, 30, 34, '#FFFFFF', 8, 2), (30, 10, 10, 90, '#FFF4DC', 9, 1.5), (-150, 10, 10, 90, '#FFF4DC', 9, 1.5), (85, -20, 40, 40, '#FFB45A', 2.2, 5), (-95, -20, 40, 40, '#FFB45A', 2.2, 5)] + list(extra), top=(.55, .52, .52), mid=(.10, .08, .08), low=(.10, .05, .02))
    # 光を1周の半分だけ回す。向かい合わせに同じ光があるので、つながって見える
    return np.roll(E, int(round(E.shape[1] / 2 * t)), 1)


def _frame_cam(k):
    return dict(cam=(0, 0, 9), at=(0, 0, 0), fov=2 * math.degrees(math.atan(1.30 / 9)), depth=6, den=(3, 160, 14), **k)


def frame_gold(t, shape, **k):
    ms = [_gold_frame(shape)]
    c = .705 if shape == 'round' else .93
    for s, z, ph in ((1, .30, 0), (-1, .235, .5)):
        q = math.sin(TAU * (t + ph)) * 24
        ms.append(_frame_star().scale(z).rot('z', -14 * s).rot('y', q).move(c * s * 1.02, c * s * 1.02, .22))
        ms.append(_frame_star().scale(z * .42).rot('z', 20).rot('y', -q).move(c * s * 1.02 + (.30 * s if shape == 'round' else .02), c * s * 1.02 - .33 * s, .16))
    # 光が正面の上から下へ流れるよう、映り込みの向きを寝かせる
    m = join(ms).rot('x', 0)
    M = [GOLD(.20), GOLD(.10), Mat('metal', (1.0, .80, .40), rough=.12)]
    a = render(m, M, frame_env(t), **_frame_cam(k))
    w = .5 + c * 1.02 / 2.6
    return finish(a, 1.02, 1.02, (.18, 2.6, .3), [(w - .015, 1 - w - .02, .13, pulse(t, 0, .22)), (1 - w, w - .01, .10, pulse(t, .5, .2))])


for _s in ('round', 'square'):
    SCENES[f'frame-gold-{_s}'] = dict(f=functools.partial(frame_gold, shape=_s), frames=30, size=400, spp=100, still=800, cols=5, q=82)


# ───────── 星空（空・雲の海・月・星を別々に作り、アプリで奥行きをつけて重ねる） ─────────
def noise2(w, h, cell, seed, oct=5, wrap=False):
    r, out, amp = np.random.default_rng(seed), np.zeros((h, w)), 1.
    for o in range(oct):
        c = max(2, cell / 2 ** o)
        gx, gy = max(2, round(w / c)), max(2, round(h / c)) + 2
        g = r.random((gy + 2, gx + 3)).astype(np.float32)
        if wrap:
            g[:, gx:gx + 3] = g[:, :3]
        x, y = np.arange(w) / w * gx, np.arange(h) / h * (gy - 2)
        i, j = x.astype(int), y.astype(int)
        f = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
        u, v = f(x - i)[None], f(y - j)[:, None]
        out += amp * ((g[j][:, i] * (1 - u) + g[j][:, i + 1] * u) * (1 - v) + (g[j + 1][:, i] * (1 - u) + g[j + 1][:, i + 1] * u) * v)
        amp *= .5
    out -= out.min()
    return out / out.max()


def bg_starry_sky(W=864, H=1536):
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    v = y / H
    stops = [(0, '#070620'), (.30, '#15104A'), (.58, '#3A1F86'), (.80, '#7A3FB8'), (1, '#D77BC4')]
    C = np.stack([np.interp(v, [s[0] for s in stops], [lin(s[1])[i] for s in stops]) for i in range(3)], -1)
    # 天の川: ななめの帯を雑音でゆがめ、明るい雲と暗い筋を重ねる
    wx, wy = noise2(W, H, 420, 5) - .5, noise2(W, H, 420, 6) - .5
    d = (x / W - .52) * .80 + (v - .40) * 1.18 + wx * .34
    n1, n2, n3 = noise2(W, H, 300, 7, 7), noise2(W, H, 170, 8, 7), noise2(W, H, 520, 9, 6)
    band = np.exp(-(d / .20) ** 2)
    core = np.exp(-(d / .075) ** 2)
    dust = np.clip((n2 - .52) * 4.2, 0, 1) * np.exp(-((d + .01) / .10) ** 2)
    g = (band * np.clip(n1 * 1.5 - .25, 0, 1) ** 1.4 * .55 + core * np.clip(n1 * 1.6 - .2, 0, 1) * .8) * (1 - dust * .82)
    C += g[..., None] * (lin('#8E7BFF') * (1 - n3[..., None]) + lin('#FF8FD0') * n3[..., None]) * 1.15
    C += (core * np.clip(n1 * 2 - .9, 0, 1) * (1 - dust))[..., None] * lin('#FFE9D2') * .55
    for cx, cy, q, k in ((.22, .12, .30, .10), (.80, .60, .26, .07), (.52, .22, .28, .05)):
        C += (np.exp(-(((x / W - cx) + wx * .3) ** 2 + ((v - cy) * 1.5 + wy * .3) ** 2) / q ** 2) * k)[..., None] * lin('#2F6BFF')
    # 星: 小さい星は帯に多く、明るい星はまわりがにじむ
    r = np.random.default_rng(21)
    S = np.zeros((H, W, 3), np.float32)
    k = 0
    while k < 3600:
        a, b = r.integers(0, W), int(r.random() ** 1.25 * H * .93)
        if r.random() > .22 + g[b, a] * 1.6:
            continue
        S[b, a] += np.asarray(lin(r.choice(['#FFFFFF', '#CFDCFF', '#FFE6CC', '#E6CCFF']))) * r.random() ** 9 * 7 + .035
        k += 1
    C += blur(S, .75) * 2.6 + blur(S, 2.4) * 1.6
    for _ in range(16):
        a, b, s = r.uniform(.03, .97) * W, r.uniform(.02, .66) * H, r.uniform(5, 13)
        q = np.hypot(x - a, y - b)
        C += (np.exp(-(q / (s * .17)) ** 2) * 3 + np.exp(-q / s) * .22)[..., None] * lin(r.choice(['#FFFFFF', '#CFE0FF', '#FFE2F4']))
    a = C * 1.12
    m = a.max(-1, keepdims=True).clip(1e-6)
    f = lambda t: 1 - np.exp(-t * 1.25)
    a = srgb(.5 * f(a) + .5 * a / m * f(m)) + (r.random((H, W, 1)) - .5) / 200
    return Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGB')


def _pnoise(X, Y, Z, period, seed, oct):
    """x が period 格子でつながる3Dの雑音（0〜1くらい）"""
    rs = np.random.default_rng(seed).random((64, 32, 32)).astype(np.float32)
    out, amp, f, tot = 0, 1., 1, 0
    for _ in range(oct):
        p = period * f
        ax = [(X * f, p, 0), (Y * f, 32, 1), (Z * f, 32, 2)]
        i, t = [], []
        for q, m, _k in ax:
            j = np.floor(q).astype(int)
            u = (q - j).astype(np.float32)
            i.append((j, m)), t.append(u * u * (3 - 2 * u))
        r = 0
        for d in range(8):
            o = d & 1, (d >> 1) & 1, d >> 2
            k = [((j + o[n]) % m) % (64 if n == 0 else 32) for n, (j, m) in enumerate(i)]
            w = [t[n] if o[n] else 1 - t[n] for n in range(3)]
            r = r + rs[np.ix_(*k)] * w[0][:, None, None] * w[1][None, :, None] * w[2][None, None]
        out, tot, amp, f = out + r * amp, tot + amp, amp * .52, f * 2
    return out / tot


def cloud_strip(seed, W, H, near):
    """横につながる雲の海。濃さの立体の中を、月の光が弱まりながら進むようすを計算する"""
    r = np.random.default_rng(seed)
    K = W // 2 if not near else W // 2  # 横の細かさ（最後に2倍へ）
    h, D = H // 2, 120
    X, Y, Z = np.arange(K) / K, np.arange(h) / K, np.arange(D) / K  # 横1.0 の長さで表す
    top = h / K
    den = np.full((K, h, D), -9, np.float32)
    n = 7
    for i in range(n):
        cx, big, cz = (i + r.uniform(.2, .8)) / n, r.uniform(.45, 1), r.uniform(.3, .7) * D / K
        for _ in range(26):
            a = r.normal(0, .038)
            R0 = r.uniform(.018, .045) * (.75 + .5 * big)
            y = top * .52 * big * math.exp(-(a / .05) ** 2) * r.uniform(.35, 1)
            z = cz + r.normal(0, .025)
            dx = (X - cx - a + .5) % 1 - .5
            d = 1 - np.sqrt(dx[:, None, None] ** 2 + ((top - Y - y - .01) ** 2 * 1.25)[None, :, None] + ((Z - z) ** 2)[None, None]) / R0
            den = np.maximum(den, d.astype(np.float32))
    # 下に広がる雲
    base = .055 + .018 * np.sin(TAU * (X * 2 + .3)) + .012 * np.sin(TAU * (X * 5 + .1))
    den = np.maximum(den, ((base[:, None, None] - (top - Y)[None, :, None] + (Z[None, None] - D / K * .5) * .15) / .035).clip(-9, 1.2).astype(np.float32))
    f1 = _pnoise(X * 14, Y * 14, Z * 14, 14, seed, 5)
    bil = 1 - np.abs(_pnoise(X * 24, Y * 24, Z * 24, 24, seed + 1, 4) * 2 - 1) * 1.6
    dens = np.clip(den + (f1 - .52) * 2.0 + (bil - .55) * .55, 0, 1) ** .7
    dens = dens * 46 / K * 2.2
    # 光: 右上の手前から（列をずらしながら上から下へ積む）
    def light(sx, sz, k):
        T, acc = np.empty_like(dens), np.zeros((K, D), np.float32)
        px = pz = 0.
        for j in range(h):
            q = dens[:, j]
            T[:, j] = acc
            px += sx
            pz += sz
            ix, iz = int(px), int(pz)
            px -= ix
            pz -= iz
            acc = (acc + q) if not (ix or iz) else np.roll(acc + q, (ix, iz), (0, 1))
            if iz > 0:
                acc[:, :iz] = 0
        for ax in (1, 1, 1, 0):  # 段々に見えないよう、となりとならす
            T = (T + .5 * np.roll(T, 1, ax) + .5 * np.roll(T, -1, ax)) / 2
        return np.exp(-T * k)
    key, soft, back = light(-.9, .55, 1.0), light(-.2, .2, .30), light(1.3, -.2, .9)
    fade = (Y / top)[None, :, None]
    amb = lin('#6E4BE0') * .42, lin('#3A1C9A') * .5
    out, tr = np.zeros((K, h, 3), np.float32), np.ones((K, h), np.float32)
    for z in range(D - 1, -1, -1):  # 手前から奥へ
        q = 1 - np.exp(-dens[:, :, z])
        c = key[:, :, z, None] * lin('#FFEFFA') * 1.05 + back[:, :, z, None] * lin('#FF8FD6') * .42 + soft[:, :, z, None] * lin('#9C86FF') * .5 + amb[0] * (1 - fade[:, :, 0, None]) + amb[1] * fade[:, :, 0, None]
        out += c * (tr * q)[..., None]
        tr *= 1 - q
    a = np.concatenate([out, 1 - tr[..., None]], -1).transpose(1, 0, 2)
    if not near:  # 奥の雲は、下を手前の雲へ溶けこませる
        a *= np.clip((h - np.arange(h)) / (h * .24), 0, 1)[:, None, None] ** 1.3
    o = tone(a, 1.0, 1.15, fade=False)
    im = img(o)
    w = Image.new('RGBA', (K + 16, h))  # つなぎ目をまたいで大きくする
    w.paste(im, (8, 0)), w.paste(im.crop((K - 8, 0, K, h)), (0, 0)), w.paste(im.crop((0, 0, 8, h)), (K + 8, 0))
    return w.resize((W + 32, H), Image.BICUBIC).crop((16, 0, 16 + W, H))


@scene(frames=24, size=200, still=400)
def bg_starry_star(t, **k):
    # 稜線のある、ガラスの星
    p = star_poly(5, 1, .48)
    v = np.concatenate([np.c_[p, np.zeros(10)], [[0, 0, .46], [0, 0, -.46]]])
    f = [[i, (i + 1) % 10, 10] for i in range(10)] + [[(i + 1) % 10, i, 11] for i in range(10)]
    r = np.random.default_rng(3)
    dots = [(r.uniform(-180, 180), r.uniform(-40, 85), r.uniform(10, 24), r.uniform(10, 24), r.choice(['#FFFFFF', '#FFE6B0', '#FFC8F0']), r.uniform(3, 9), .6) for _ in range(22)]
    E = studio([(-40, 40, 30, 30, '#FFFFFF', 9, 1)] + dots, top=(1.1, .8, .5), mid=(.6, .35, .5), low=(.35, .12, .4))
    a = render(flat(v, f).rot('z', 10).rot('y', 180 * t + 26), [Mat('glass', rough=0, ior=1.7, disp=.05, absorb=(.0, .35, 1.25))], E, cam=(0, 0, 6.2), fov=23, depth=14, den=(3, 160, 10), **k)
    return finish(a, .95, 1.15, (.25, 2.2, .5), [(.36, .30, .16, pulse(t, 0, .3)), (.66, .62, .1, pulse(t, .5, .25))])


@once
def _moon():
    # 細めの三日月。外と内の2つの円弧のあいだを、だ円の断面でつなぐ
    c, r1 = np.array([.40, .10]), .86
    tips = np.array([[.2994, .9541], [.7133, -.7009]])
    A = lambda q: math.atan2(q[1], q[0])
    n = 200
    k = (1 - np.cos(np.linspace(0, np.pi, n))) / 2
    a0, a1 = A(tips[0]), A(tips[1]) + TAU
    b0, b1 = A(tips[0] - c), A(tips[1] - c) + TAU
    O = np.stack([np.cos(a0 + (a1 - a0) * k), np.sin(a0 + (a1 - a0) * k)], 1)
    I = c + r1 * np.stack([np.cos(b0 + (b1 - b0) * k), np.sin(b0 + (b1 - b0) * k)], 1)
    m, w = (O + I) / 2, (O - I) / 2 + (O - c * .5) * .008
    z = np.linalg.norm(w, axis=1) * 1.0 + .004
    q = np.linspace(0, TAU, 48, endpoint=False)
    P = np.concatenate([m[:, None] + w[:, None] * np.cos(q)[None, :, None], (z[:, None] * np.sin(q))[..., None]], -1)
    return gridmesh(P, 0, loop_v=True, crease=80)


@scene(frames=24, size=300, still=600)
def bg_starry_moon(t, **k):
    r = np.random.default_rng(5)
    dots = [(r.uniform(-180, 180), r.uniform(-40, 85), r.uniform(10, 24), r.uniform(10, 24), r.choice(['#FFFFFF', '#FFE6B0', '#FFC8F0']), r.uniform(3, 8), .6) for _ in range(16)]
    E = studio([(-40, 45, 44, 40, '#FFFFFF', 7, 3), (100, 20, 30, 70, '#D9A8FF', 5, 3), (-120, 0, 40, 70, '#7FA0FF', 3, 4), (40, -30, 70, 30, '#FF9AD8', 2, 6)] + dots, top=(.5, .42, .6), mid=(.16, .11, .24), low=(.12, .05, .18))
    M = [Mat('metal', (1.0, .84, .58), rough=.36, coat=.8, coat_rough=.06), GOLD(.14), Mat('glass', rough=0, ior=1.7, disp=.05, absorb=(.0, .5, 1.6))]
    q = math.sin(TAU * t)
    p = star_poly(5, 1, .48)
    v = np.concatenate([np.c_[p, np.zeros(10)], [[0, 0, .46], [0, 0, -.46]]])
    st = flat(v, [[i, (i + 1) % 10, 10] for i in range(10)] + [[(i + 1) % 10, i, 11] for i in range(10)], 2)
    tip = np.array([.150, .925, 0])
    ms = [_moon().rot('y', q * 12).rot('z', 8)]
    for i in range(9):  # くさり
        ms.append(ring(.026, .007, 1, 20, k=8).scale(.75, 1.3, 1).rot('y', 90 * (i % 2)).move(0, -.055 * i, 0).rot('z', q * 5).move(*tip))
    ms.append(st.scale(.24).rot('y', 180 * t + 30).move(0, -.055 * 9 - .23, 0).rot('z', q * 5).move(*tip))
    a = render(join(ms).rot('x', 4), M, E, cam=(0, 0, 6.2), at=(-.1, 0, 0), fov=22.5, depth=9, den=(3, 150, 14), **k)
    return finish(a, 1.05, 1.1, (.35, 1.5, .5), [(.24, .27, .13, pulse(t, 0, .28)), (.72, .43, .09, pulse(t, .5, .22))])


# ───────── 桜のお部屋（一覧・カードで見せる小さな部屋。マイホームの中は room-theme3d.tsx がその場で描く） ─────────
def _petal(m=0, cup=.35, n=8):
    """先に切れ込みのある花びら（根もとが原点、+y へのびる）。色は根もとが濃い"""
    u, v = np.meshgrid(np.linspace(0, 1, n + 1), np.linspace(-1, 1, n + 1), indexing='ij')
    w = .46 * np.sin(np.pi * np.clip(u * .80 + .06, 0, 1)) ** .8
    y = u - .16 * np.exp(-(v / .28) ** 2) * u ** 6
    P = np.stack([v * w, y, cup * (u ** 2 * .55 + (v * w) ** 2 * 1.6)], -1)
    g = gridmesh(P, m, crease=180)
    t = np.clip(g.v[..., 1:2], 0, 1)
    g.c = (lin('#F0709F') * (1 - t) ** 2 + lin('#FFE3EC') * (1 - (1 - t) ** 2)).astype(np.float32)
    return g


@once
def _blossom():
    ms = [_petal(0).move(0, .06, 0).rot('z', 72 * i) for i in range(5)]
    r = np.random.default_rng(2)
    for i in range(9):  # しべ
        a, l = 40 * i, r.uniform(.22, .34)
        ms.append(tube(np.array([[0, 0, 0], [l * .4, 0, .16], [l, 0, .26]]), .008, 1, 5).rot('z', a))
        ms.append(sphere(.026, 1, 8).move(l, 0, .26).rot('z', a))
    return join(ms)


def _aim(m, n, roll):
    """+z を n の向きへ"""
    n = np.asarray(n, float) / np.linalg.norm(n)
    u = np.cross([0, 1, 0] if abs(n[1]) < .95 else [1, 0, 0], n)
    u /= np.linalg.norm(u)
    r = np.stack([u, np.cross(n, u), n], 1) @ R('z', roll)
    return Mesh(m.v @ r.T, m.n @ r.T, m.m, m.c)


@once
def _sakura_room():
    r = np.random.default_rng(6)
    ms = []
    box = lambda w, h, d, x, y, z, m, b=.03: ms.append(extrude([(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)], d, b, m, 40).move(x, y, z))
    # 部屋の角: 壁2面・床・畳の小上がり・丸い窓
    box(2.5, 2.3, .12, 0, .05, -1.21, 2), ms.append(extrude([(-1.25, -1.15), (1.25, -1.15), (1.25, 1.15), (-1.25, 1.15)], .12, .03, 2, 40).rot('y', 90).move(-1.21, .05, 0))
    box(2.62, .14, 2.62, 0, -1.16, 0, 3, .04)
    box(1.55, .16, 1.35, -.28, -1.02, -.36, 4, .03), box(1.45, .03, 1.25, -.28, -.93, -.36, 5, .01)
    ms.append(ring(.52, .055, 4, 96, k=14).move(.36, .22, -1.12))
    ms.append(lathe([(0, 0), (.5, 0)], 6, 64).rot('x', 90).move(.36, .22, -1.135))
    for q in (-.17, .17):
        box(.025, 1.0, .03, .36 + q, .22, -1.115, 4, .008), box(1.0, .025, .03, .36, .22 + q, -1.115, 4, .008)
    # 座布団と、ちゃぶ台の上の花びん
    cu = _cushion()
    ms += [cu.move(.62, -.98, .42), cu.rot('y', 30).move(-.62, -.80, .05)]
    ms.append(lathe([(0, .0), (.34, .0), (.36, .02), (.36, .045), (.34, .06), (0, .06)], 4, 64).move(-.05, -.72, -.45))
    for a in range(4):
        ms.append(tube(np.array([[.2, 0, 0], [.24, -.2, 0]]), .02, 4, 10).rot('y', 45 + 90 * a).move(-.05, -.71, -.45))
    ms.append(lathe([(0, 0), (.06, 0), (.10, .07), (.08, .16), (.035, .2), (.045, .24)], 7, 40, 60).move(-.05, -.66, -.45))
    # 桜の枝
    br = [[(-1.15, .15, -1.05), (-.95, .72, -.92), (-.45, 1.05, -.72), (.25, 1.12, -.60), (.95, 1.30, -.35)], [(-.95, .72, -.92), (-.92, 1.08, -.35), (-.78, 1.18, .35), (-.85, 1.32, 1.0)], [(-.45, 1.05, -.72), (-.15, 1.30, -.30), (.25, 1.40, .10)], [(-.92, 1.08, -.35), (-.5, 1.32, -.05), (-.25, 1.5, .4)], [(-.05, -.45, -.45), (0, -.2, -.42), (.12, 0, -.36)]]
    fl = _blossom()
    for k, q in enumerate(br):
        c = curve(q, 40)
        ms.append(tube(c, np.linspace([.07, .05, .035, .035, .012][k], .012, 40), 8, 10))
        for _ in range([64, 52, 34, 34, 9][k]):
            p = c[int(r.integers(8 if k != 4 else 22, 40))]
            d = r.normal(0, 1, 3)
            d /= np.linalg.norm(d)
            d = d + [.35, .1, .55]
            ms.append(_aim(fl, d, r.uniform(0, 72)).scale(r.uniform(.085, .13)).move(*(p + d / np.linalg.norm(d) * r.uniform(.03, .14))))
    pt = _petal(0)
    for _ in range(60):  # 散った花びら
        x, z = r.uniform(-1.05, 1.2, 2)
        on = -1.06 < x < .48 and -1.04 < z < .3
        ms.append(pt.rot('x', -90 + r.uniform(-14, 14)).rot('y', r.uniform(0, 360)).scale(r.uniform(.07, .10)).move(x, -.905 if on else -1.08, z))
    return join(ms)


@once
def _cushion():
    u = np.linspace(-1, 1, 25)
    x, z = np.meshgrid(u, u, indexing='ij')
    h = .11 * ((1 - x ** 4) * (1 - z ** 4)).clip(0) ** .45
    q = 1 - .07 * (1 - np.abs(x)) * np.abs(z) ** 3, 1 - .07 * (1 - np.abs(z)) * np.abs(x) ** 3
    T = np.stack([x * .27 * q[1], h, z * .27 * q[0]], -1)
    return gridmesh(T, 9, crease=180) + gridmesh(T * [1, -.6, 1], 9, crease=180)


@once
def _lantern():
    # ぼんぼり: たてのひだのある灯り
    t = np.linspace(0, np.pi, 60)
    p = np.stack([.17 * np.sin(t) ** .55 * (1 + .03 * np.cos(t * 22)), -.19 * np.cos(t)], 1)
    return join([lathe(p, 10, 48, 60), lathe([(0, .18), (.075, .18), (.08, .2), (.075, .225), (0, .225)], 4, 32), lathe([(0, -.225), (.075, -.225), (.08, -.2), (.075, -.18), (0, -.18)], 4, 32), tube(np.array([[0, .22, 0], [0, .60, 0]]), .006, 4, 6), tube(np.array([[0, -.22, 0], [0, -.40, 0]]), np.array([.012, .03]), 11, 8)])


@scene(frames=36, size=320, spp=100, still=640)
def room_sakura(t, **k):
    r = np.random.default_rng(14)
    ms = [_sakura_room()]
    for i, (x, y, z, s) in enumerate([(.74, .62, -.42, 1.0), (-.80, .52, .62, .85)]):
        ms.append(_lantern().scale(s).move(0, -.6 * s, 0).rot('z', 5 * math.sin(TAU * (t + i * .3))).move(x, y + .6 * s, z))
    pt = _petal(0, .5)
    for i in range(20):  # 舞う花びら（1周で同じ所にもどる）
        q = (t + r.random()) % 1
        x, z, a, sp = r.uniform(-1.0, 1.25), r.uniform(-.8, 1.25), r.uniform(0, 360), r.choice([-1, 1, 2])
        y = 1.35 - 2.38 * q
        s = r.uniform(.085, .125) * min(1, q * 9, (1 - q) * 9)
        ms.append(pt.scale(max(s, .001)).rot('x', a + 360 * sp * t).rot('z', 40 * math.sin(TAU * (t + a / 360))).rot('y', a * 2).move(x + .16 * math.sin(TAU * (q * 1 + a / 360)), y, z))
    E = studio([(52, 44, 34, 34, '#FFE6CC', 17, 2), (-60, 30, 40, 60, '#FFD0E4', 3, 6)], top=(.50, .42, .62), mid=(.34, .23, .36), low=(.25, .14, .22))
    wood = Mat('paint', '#8A4A35', coat=.6, coat_rough=.15)
    M = [Mat('petal', '#FFFFFF', thru=.38), Mat('paint', '#FFD36B'), Mat('paint', '#FFD9E4', rough=.6), Mat('paint', '#C98A63', coat=.7, coat_rough=.12), wood, Mat('paint', '#C9D49A'), Mat('glow', emit=(2.0, 1.35, 1.25)), Mat('paint', '#F4F6FF', coat=1, coat_rough=.02), Mat('paint', '#4A2A28'), Mat('paint', '#F06A9A', coat=.15, coat_rough=.4), Mat('glow', emit=(3.4, 1.7, .75)), Mat('paint', '#E8447E')]
    a = render(join(ms), M, E, cam=(5.6, 3.7, 6.2), at=(-.02, -.13, 0), fov=25.2, depth=7, den=(3, 110, 12), **k)
    return finish(a, 1.0, 1.1, (.45, 1.5, .3))


STILLS = {
    'bg-starry-sky': (bg_starry_sky, dict(quality=86)),
    'bg-starry-cloud-far': (lambda: cloud_strip(3, 1200, 400, False), dict(quality=84)),
    'bg-starry-cloud-near': (lambda: cloud_strip(9, 1200, 400, True), dict(quality=84)),
}


ROOM = ('st-gem', 'prop-crystal')


def room_sheet(name, px=160):
    out = os.path.join(HERE, '..', '..', 'assets', 'item3d')
    s = SCENES[name]
    im = Image.open(f'{out}/{name}-loop.webp').convert('RGBA')
    im = im.resize((s['cols'] * px, im.height * s['cols'] * px // im.width), Image.LANCZOS)
    im.quantize(256, method=Image.Quantize.FASTOCTREE, dither=Image.Dither.FLOYDSTEINBERG).save(f'{out}/{name}-room.png', optimize=True)


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('names', nargs='+')
    p.add_argument('--test', action='store_true')
    p.add_argument('--at', type=float, default=0)
    p.add_argument('--size', type=int)
    p.add_argument('--spp', type=int)
    o = p.parse_args()
    out = os.path.join(HERE, '..', '..', 'assets', 'item3d')
    os.makedirs('/tmp/item3d', exist_ok=True)
    os.makedirs(out, exist_ok=True)
    for name in o.names:
        if name in STILLS:
            im = STILLS[name][0]()
            im.save(f'/tmp/item3d/{name}.png') if o.test else im.save(f'{out}/{name}.webp', method=6, **STILLS[name][1])
            continue
        s = SCENES[name]
        if o.test:
            img(s['f'](o.at, size=o.size or 360, spp=o.spp or 81)).save(f'/tmp/item3d/{name}.png')
            continue
        img(s['f'](0, size=s['still'], spp=o.spp or 196)).save(f'{out}/{name}.webp', quality=90, method=6)
        fr = [s['f'](i / s['frames'], size=s['size'], spp=o.spp or s['spp']) for i in range(s['frames'])]
        sheet(fr, s['cols']).save(f'{out}/{name}-loop.webp', quality=s['q'], method=6)
        if name in ROOM:  # 3Dの部屋に置く小さい絵（iPhoneの3Dは PNG だけ読める。色数をしぼって軽くする）
            room_sheet(name)
        print(name, os.path.getsize(f'{out}/{name}.webp') // 1024, os.path.getsize(f'{out}/{name}-loop.webp') // 1024, 'KB', flush=True)
