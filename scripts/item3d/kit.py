"""SSR・URのアイテムの立体を作って描くための道具（numpy と Pillow と gcc だけ。外の素材・モデル・AIは使わない）。
形はどれも計算で作り、trace.c（自作の光線追跡）で描く。"""
import ctypes, math, os, subprocess
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
_so = None


def lib():
    global _so
    if _so is None:
        so = os.path.join(os.environ.get('ITEM3D_TMP', '/tmp'), 'item3d_trace.so')
        src = os.path.join(HERE, 'trace.c')
        if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
            subprocess.check_call(['gcc', '-O3', '-march=native', '-ffast-math', '-fopenmp', '-shared', '-fPIC', src, '-o', so, '-lm'])
        _so = ctypes.CDLL(so)
    return _so


def lin(c):
    """'#RRGGBB' → 光の量"""
    if not isinstance(c, str):
        return np.asarray(c, np.float32)
    v = np.array([int(c[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


# ───────── 材質 ─────────
KINDS = dict(paint=0, metal=1, glass=2, glow=3, petal=4)


def Mat(kind, color='#FFFFFF', rough=0.3, ior=1.5, disp=0, absorb=(0, 0, 0), coat=0, coat_rough=0.05, film=0, emit=(0, 0, 0), alpha=1, vol=0, thru=0.35, bump=0):
    c, a, e = lin(color), np.asarray(absorb, float), lin(emit) if isinstance(emit, str) else np.asarray(emit, float)
    return [KINDS[kind], *c, rough, ior, disp, *a, coat, coat_rough, film, *e, alpha, vol, thru, bump]


GOLD = lambda r=0.16: Mat('metal', (1.0, 0.70, 0.27), rough=r)
ROSE = lambda r=0.16: Mat('metal', (0.98, 0.60, 0.48), rough=r)
SILVER = lambda r=0.16: Mat('metal', (0.93, 0.94, 0.96), rough=r)


# ───────── 形 ─────────
class Mesh:
    def __init__(self, v, n, m=0, c=None):
        self.v, self.n = np.asarray(v, np.float32), np.asarray(n, np.float32)
        k = len(self.v)
        self.m = np.full(k, m, np.int32) if np.isscalar(m) else np.asarray(m, np.int32)
        self.c = np.ones_like(self.v) if c is None else np.asarray(c, np.float32)

    def move(self, x=0, y=0, z=0):
        return Mesh(self.v + np.array([x, y, z], np.float32), self.n, self.m, self.c)

    def scale(self, x, y=None, z=None):
        s = np.array([x, x if y is None else y, x if z is None else z], np.float32)
        n = self.n / s
        v = self.v * s
        return Mesh(v, n / np.linalg.norm(n, axis=-1, keepdims=True).clip(1e-9), self.m, self.c)

    def rot(self, axis, deg):
        r = R(axis, deg)
        return Mesh(self.v @ r.T, self.n @ r.T, self.m, self.c)

    def mat(self, m):
        return Mesh(self.v, self.n, m, self.c)

    def paint(self, f):
        """場所から色を決める f(p[n,3]) → rgb[n,3]"""
        return Mesh(self.v, self.n, self.m, np.asarray(f(self.v.reshape(-1, 3)), np.float32).reshape(self.v.shape))

    def warp(self, f):
        """形をゆがめる（法線はまわりの点から作り直す）"""
        e = 1e-3
        p, n = self.v.reshape(-1, 3), self.n.reshape(-1, 3)
        t = np.cross(n, np.where(np.abs(n[:, :1]) < 0.7, [[1, 0, 0]], [[0, 1, 0]]))
        t /= np.linalg.norm(t, axis=1, keepdims=True)
        b = np.cross(n, t)
        q = f(p)
        nn = np.cross(f(p + t * e) - q, f(p + b * e) - q)
        nn /= np.linalg.norm(nn, axis=1, keepdims=True).clip(1e-12)
        s = self.v.shape
        return Mesh(q.reshape(s), nn.reshape(s), self.m, self.c)

    def __add__(self, o):
        return join([self, o])


def join(ms):
    ms = [m for m in ms if m is not None and len(m.v)]
    return Mesh(*(np.concatenate([getattr(m, k) for m in ms]) for k in ('v', 'n', 'm', 'c')))


def R(axis, deg):
    a = math.radians(deg)
    c, s = math.cos(a), math.sin(a)
    if isinstance(axis, str):
        axis = dict(x=(1, 0, 0), y=(0, 1, 0), z=(0, 0, 1))[axis]
    x, y, z = np.asarray(axis, float) / np.linalg.norm(axis)
    return np.array([[c + x * x * (1 - c), x * y * (1 - c) - z * s, x * z * (1 - c) + y * s], [y * x * (1 - c) + z * s, c + y * y * (1 - c), y * z * (1 - c) - x * s], [z * x * (1 - c) - y * s, z * y * (1 - c) + x * s, c + z * z * (1 - c)]])


def flat(v, f, m=0):
    """角のある形（面ごとに平ら）"""
    t = np.asarray(v, float)[np.asarray(f)]
    n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    l = np.linalg.norm(n, axis=1, keepdims=True)
    ok = l[:, 0] > 1e-12
    t, n = t[ok], (n / l.clip(1e-12))[ok]
    return Mesh(t, np.repeat(n[:, None], 3, 1), m)


def smooth(v, f, m=0, crease=40):
    """なめらかな形（crease 度より曲がった角は残す）"""
    v, f = np.asarray(v, float), np.asarray(f)
    t = v[f]
    fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
    ok = np.linalg.norm(fn, axis=1) > 1e-14
    f, t, fn = f[ok], t[ok], fn[ok]
    if (t[:, 0] * fn).sum() < 0:  # 閉じた形は外向きにそろえる（ガラスの内と外を見分けるため）
        f, t, fn = f[:, ::-1], t[:, ::-1], -fn
    key = np.unique(np.round(v, 6), axis=0, return_inverse=True)[1].reshape(-1)[f]
    acc = np.zeros((key.max() + 1, 3))
    for i in range(3):
        np.add.at(acc, key[:, i], fn)
    un = fn / np.linalg.norm(fn, axis=1, keepdims=True)
    n = acc[key]
    n /= np.linalg.norm(n, axis=2, keepdims=True).clip(1e-12)
    sharp = (n * un[:, None]).sum(2) < math.cos(math.radians(crease))
    n[sharp] = np.repeat(un[:, None], 3, 1)[sharp]
    return Mesh(t, n, m)


def gridmesh(P, m=0, loop_u=False, loop_v=False, crease=60):
    """点の網 P[a,b,3] を面にする"""
    a, b = P.shape[:2]
    i, j = np.meshgrid(np.arange(a if loop_u else a - 1), np.arange(b if loop_v else b - 1), indexing='ij')
    i, j = i.ravel(), j.ravel()
    k = lambda x, y: (x % a) * b + (y % b)
    f = np.concatenate([np.stack([k(i, j), k(i + 1, j), k(i + 1, j + 1)], 1), np.stack([k(i, j), k(i + 1, j + 1), k(i, j + 1)], 1)])
    return smooth(P.reshape(-1, 3), f, m, crease)


def lathe(prof, m=0, seg=96, crease=35):
    """(半径, 高さ) の線を y 軸のまわりに回す"""
    p = np.asarray(prof, float)
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    P = np.stack([p[:, None, 0] * np.sin(a), np.repeat(p[:, None, 1], seg, 1), p[:, None, 0] * np.cos(a)], -1)
    return gridmesh(P, m, loop_v=True, crease=crease)


def sphere(r=1, m=0, seg=64):
    t = np.linspace(-np.pi / 2, np.pi / 2, seg // 2 + 1)
    return lathe(np.stack([np.cos(t) * r, np.sin(t) * r], 1), m, seg, 180)


def curve(pts, n=80, loop=False):
    """通る点をなめらかにつなぐ（Catmull-Rom）"""
    p = np.asarray(pts, float)
    k = len(p)
    t = np.linspace(0, k if loop else k - 1, n, endpoint=not loop)
    i = np.minimum(t.astype(int), k - 1 if loop else k - 2)
    f = (t - i)[:, None]
    g = (lambda j: p[j % k]) if loop else (lambda j: np.where((j < 0)[:, None], 2 * p[0] - p[1], np.where((j >= k)[:, None], 2 * p[-1] - p[-2], p[j.clip(0, k - 1)])))
    a, b, c, d = g(i - 1), g(i), g(i + 1), g(i + 2)
    return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f ** 2 + (3 * b - a - 3 * c + d) * f ** 3)


def tube(path, r, m=0, seg=20, loop=False, sect=None, twist=0, caps=True):
    """線に沿って太さ r（数か、点ごとの列）の管。sect は断面の形 [k,2]"""
    p = np.asarray(path, float)
    n = len(p)
    r = np.broadcast_to(np.asarray(r, float), (n,))
    t = (np.roll(p, -1, 0) - np.roll(p, 1, 0)) if loop else np.gradient(p, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True).clip(1e-12)
    u = np.cross(t[0], [0, 0, 1.0] if abs(t[0][2]) < 0.9 else [0, 1.0, 0])
    U = []
    for k in range(n):
        u = u - t[k] * (u @ t[k])
        u /= np.linalg.norm(u)
        U.append(u.copy())
    U = np.array(U)
    W = np.cross(t, U)
    if loop:  # 1周したときのねじれをならす
        e = U[0] - t[-1] * (U[0] @ t[-1])
        a = math.atan2(e @ W[-1], e @ U[-1])
        k = np.linspace(0, a, n)[:, None]
        U, W = U * np.cos(k) + W * np.sin(k), W * np.cos(k) - U * np.sin(k)
    if sect is None:
        q = np.linspace(0, 2 * np.pi, seg, endpoint=False)
        sect = np.stack([np.cos(q), np.sin(q)], 1)
    q = np.linspace(0, twist, n)[:, None]
    U, W = U * np.cos(q) + W * np.sin(q), W * np.cos(q) - U * np.sin(q)
    P = p[:, None] + (U[:, None] * sect[None, :, :1] + W[:, None] * sect[None, :, 1:]) * r[:, None, None]
    if caps and not loop:
        P = np.concatenate([np.repeat(p[:1, None], P.shape[1], 1), P, np.repeat(p[-1:, None], P.shape[1], 1)])
    return gridmesh(P, m, loop_u=loop, loop_v=True, crease=50)


def ring(R0, r, m=0, seg=160, sect=None, k=24):
    a = np.linspace(0, 2 * np.pi, seg, endpoint=False)
    return tube(np.stack([np.cos(a) * R0, np.sin(a) * R0, 0 * a], 1), r, m, k, loop=True, sect=sect)


def polytope(planes, m=0):
    """平らな面で切り出した宝石。planes: (向きx,y,z, 中心からの距離)"""
    P = np.asarray(planes, float)
    N = P[:, :3] / np.linalg.norm(P[:, :3], axis=1, keepdims=True)
    D = P[:, 3]
    out = []
    for i in range(len(N)):
        a = np.cross(N[i], [0, 1.0, 0] if abs(N[i][1]) < 0.9 else [1.0, 0, 0])
        a /= np.linalg.norm(a)
        b = np.cross(N[i], a)
        poly = np.array([[-9, -9], [9, -9], [9, 9], [-9, 9.0]])
        for j in range(len(N)):  # ほかの面で順に切る
            if j == i or len(poly) < 3:
                continue
            g = np.array([N[j] @ a, N[j] @ b])
            h = D[j] - D[i] * (N[j] @ N[i])
            if np.linalg.norm(g) < 1e-9:
                if h < -1e-9:
                    poly = np.zeros((0, 2))
                continue
            s = poly @ g - h
            q = []
            for k in range(len(poly)):
                p0, p1, s0, s1 = poly[k], poly[(k + 1) % len(poly)], s[k], s[(k + 1) % len(poly)]
                if s0 <= 0:
                    q.append(p0)
                if (s0 < 0) != (s1 < 0) and abs(s0 - s1) > 1e-12:
                    q.append(p0 + (p1 - p0) * s0 / (s0 - s1))
            poly = np.array(q) if q else np.zeros((0, 2))
        if len(poly) < 3:
            continue
        v = N[i] * D[i] + poly[:, :1] * a + poly[:, 1:] * b
        f = [[0, k, k + 1] for k in range(1, len(v) - 1)]
        t = v[np.array(f)]
        out.append(Mesh(t, np.broadcast_to(N[i], t.shape), m))
    return join(out)


def brilliant(m=0, crown=0.34, pav=0.86, table=0.56, k=8):
    """ブリリアントカットの宝石（半径1、上が +y）"""
    pl = [(0, 1, 0, crown)]
    A = lambda i, o=0: 2 * np.pi * (i + o) / k
    def face(ang, r0, y0, r1, y1):  # 半径 r0 の高さ y0 から r1・y1 を通る面
        ny, nr = (r0 - r1), (y1 - y0)
        l = math.hypot(ny, nr)
        ny, nr = ny / l, nr / l
        if nr < 0:
            ny, nr = -ny, -nr
        return (math.sin(ang) * nr, ny, math.cos(ang) * nr, nr * r0 + ny * y0)
    g = 0.02
    c8 = math.cos(math.pi / k)
    for i in range(k):
        pl.append(face(A(i), 1.0, g, table, crown))
        pl.append(face(A(i, .5), 1.0 * c8 * 1.03, g * 1.3, table * 1.14, crown * 0.93))
        pl.append(face(A(i), 1.0, -g, 0.0, -pav))
        for s in (-.25, .25):
            pl.append(face(A(i, .5 + s), 0.985, g, table * 1.33, crown * 0.78))
            pl.append(face(A(i, .5 + s), 0.985, -g, 0.16, -pav * 0.90))
    for i in range(k * 4):
        a = 2 * np.pi * i / (k * 4)
        pl.append((math.sin(a), 0, math.cos(a), 0.975))
    return polytope(pl, m)


def sdf(f, lo, hi, res=96, m=0):
    """距離の式から形を作る（面の網）。f(p[n,3]) → 距離"""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    h = (hi - lo).max() / res
    n = np.ceil((hi - lo) / h).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * h for i in range(3)]
    G = np.stack(np.meshgrid(*ax, indexing='ij'), -1)
    D = np.concatenate([f(s.reshape(-1, 3)) for s in np.array_split(G, max(1, n[0] // 16))]).reshape(n)
    s = D < 0
    cell = np.zeros(n - 1, int)
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                cell += s[dx:n[0] - 1 + dx, dy:n[1] - 1 + dy, dz:n[2] - 1 + dz]
    act = (cell > 0) & (cell < 8)
    idx = -np.ones(n - 1, int)
    I = np.argwhere(act)
    idx[act] = np.arange(len(I))
    p = lo + (I + 0.5) * h
    e = h * 0.05
    for _ in range(6):  # 面の上へ寄せる
        d = f(p)
        g = np.stack([f(p + np.eye(3)[k] * e) - f(p - np.eye(3)[k] * e) for k in range(3)], 1) / (2 * e)
        p = p - np.clip(d / (g ** 2).sum(1).clip(1e-6), -h, h)[:, None] * g * 0.9
    F = []
    for a in range(3):
        b, c = (a + 1) % 3, (a + 2) % 3
        sl = [slice(1, -1)] * 3
        sl[a] = slice(0, -1)
        s0 = s[tuple(sl)]
        sl[a] = slice(1, None)
        s1 = s[tuple(sl)]
        J = np.argwhere(s0 != s1)
        fl = s0[tuple(J.T)]
        J = J + 1
        J[:, a] -= 1
        q = []
        for db, dc in ((1, 1), (0, 1), (0, 0), (1, 0)):
            K = J.copy()
            K[:, b] -= db
            K[:, c] -= dc
            q.append(idx[tuple(K.T)])
        q = np.stack(q, 1)
        q[~fl] = q[~fl][:, ::-1]
        F += [q[:, [0, 1, 2]], q[:, [0, 2, 3]]]
    F = np.concatenate(F)
    F = F[(F >= 0).all(1)]
    e = h * 0.3
    g = np.stack([f(p + np.eye(3)[k] * e) - f(p - np.eye(3)[k] * e) for k in range(3)], 1)
    g /= np.linalg.norm(g, axis=1, keepdims=True).clip(1e-12)
    return Mesh(p[F], g[F], m)


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b + (a - b) * h - k * h * (1 - h)


def poly_sdf(poly):
    """2Dの多角形への距離（内側がマイナス）"""
    P = np.asarray(poly, float)
    Q = np.roll(P, -1, 0)

    def f(p):
        d = np.full(len(p), 1e9)
        ins = np.zeros(len(p), bool)
        for a, b in zip(P, Q):
            e, w = b - a, p - a
            t = np.clip((w @ e) / (e @ e), 0, 1)
            d = np.minimum(d, ((w - t[:, None] * e) ** 2).sum(1))
            c = (a[1] > p[:, 1]) != (b[1] > p[:, 1])
            with np.errstate(divide='ignore', invalid='ignore'):
                ins ^= c & (p[:, 0] < (b[0] - a[0]) * (p[:, 1] - a[1]) / (b[1] - a[1]) + a[0])
        d = np.sqrt(d)
        return np.where(ins, -d, d)
    return f


def extrude(poly, depth, bevel, m=0, res=80, puff=0):
    """2Dの形に厚みと丸い角をつける。puff はまん中のふくらみ"""
    P = np.asarray(poly, float)
    f2 = poly_sdf(P)

    def f(p):
        d = f2(p[:, :2]) + bevel
        z = np.abs(p[:, 2]) - depth / 2 + bevel - (puff * (1 - np.exp(np.minimum(d, 0) * 6)) if puff else 0)
        return np.minimum(np.maximum(d, z), 0) + np.hypot(np.maximum(d, 0), np.maximum(z, 0)) - bevel
    lo, hi = P.min(0) - 0.06, P.max(0) + 0.06
    k = depth / 2 + puff + 0.06
    return sdf(f, (*lo, -k), (*hi, k), res, m)


def star_poly(n=5, r=1, inner=0.45, turn=90):
    a = np.radians(turn) + np.arange(n * 2) * np.pi / n
    q = np.where(np.arange(n * 2) % 2, r * inner, r)
    return np.stack([np.cos(a) * q, np.sin(a) * q], 1)


def heart_poly(w=2, n=90):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    x, y = 16 * np.sin(t) ** 3, 13 * np.cos(t) - 5 * np.cos(2 * t) - 2 * np.cos(3 * t) - np.cos(4 * t)
    return np.stack([x, y + 2.5], 1) * w / 32


# ───────── 光（撮影スタジオ） ─────────
def studio(boxes, top=(0.9, 0.92, 1.0), mid=(0.35, 0.36, 0.42), low=(0.12, 0.11, 0.16), w=512):
    """boxes: (向き角, 高さ角, 横幅, 縦幅, 色, 強さ, ぼかし) 度。向き角0が手前（カメラ側）"""
    h = w // 2
    y, x = np.mgrid[0:h, 0:w]
    az, el = (x + .5) / w * 360 - 180, 90 - (y + .5) / h * 180
    t = (el / 90)[..., None]
    E = np.where(t > 0, np.asarray(mid) * (1 - t) + np.asarray(top) * t, np.asarray(mid) * (1 + t) - np.asarray(low) * t).astype(np.float32)
    for a, e, bw, bh, c, k, s in boxes:
        d = (az - a + 180) % 360 - 180
        # 高い所ほど横にのびるので、向きのずれは高さに合わせて縮める
        d = d * np.cos(np.radians(e * 0.9 + el * 0.1))
        q = 1 / (1 + np.exp((np.abs(d) - bw / 2) / s)) / (1 + np.exp((np.abs(el - e) - bh / 2) / s))
        E += (q * k)[..., None].astype(np.float32) * lin(c)
    return E


# ───────── 描く ─────────
def render(mesh, mats, env, cam=(0, 0, 6), at=(0, 0, 0), fov=24, size=320, spp=100, depth=10, lens=0, focus=1, seed=1, den=(4, 90, 14), grid=None, gm=None, up=(0, 1, 0)):
    """→ 色（光の量×不透明度）と不透明度 [h,w,4]"""
    W, H = (size, size) if np.isscalar(size) else size
    p = lambda a: a.ctypes.data_as(ctypes.c_void_p)
    v, n, c = (np.ascontiguousarray(a, np.float32) for a in (mesh.v, mesh.n, mesh.c))
    m = np.ascontiguousarray(mesh.m, np.int32)
    M = np.asarray(mats, np.float32)
    env = np.ascontiguousarray(env, np.float32)
    k = np.array([*cam, *at, *up, fov, lens, focus], np.float32)
    out, aux = np.zeros((H, W, 4), np.float32), np.zeros((H, W, 6), np.float32)
    g = np.zeros((1, 1, 1, 4), np.float32) if grid is None else np.ascontiguousarray(grid, np.float32)
    gm = np.zeros(12, np.float32) if gm is None else np.ascontiguousarray(gm, np.float32)
    lib().render(len(v), p(v), p(n), p(c), p(m), p(M), env.shape[1], env.shape[0], p(env), 0 if grid is None else g.shape[0], p(g), p(gm), p(k), W, H, spp, depth, seed, p(out), p(aux))
    if den:
        o = np.zeros_like(out)
        f = lib().denoise
        f.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int, ctypes.c_float, ctypes.c_float]
        f(W, H, p(out), p(aux), p(o), int(den[0]), float(den[1]), float(den[2]))
        out = o
    return out


def tone(a, exposure=1.0, sat=1.08, bloom=0.0, bloom_at=1.0, halo=0.0, fade=True):
    """光の量 → 8bit の RGBA。強い光は白くとばさず、にじませて残す"""
    al = a[..., 3:].clip(0, 1)
    c = a[..., :3] * exposure
    if bloom:
        b = np.maximum(c - bloom_at, 0)
        g = sum(blur(b, s * a.shape[0] / 320) for s in (2.5, 7, 16)) / 3 * bloom
        c = c + g
        lum = g.max(-1, keepdims=True)
        al = al + (1 - al) * (1 - np.exp(-lum * halo)) if halo else al
    e = [np.clip((1 - np.abs((np.arange(n) + .5) / n * 2 - 1)) / .06, 0, 1) for n in a.shape[:2]]
    edge = np.minimum(e[0][:, None], e[1][None])[..., None]
    solid = a[..., 3:] > .99
    k = np.where(solid, 1, edge) if fade else 1
    c, al = c * k, al * k
    u = c / al.clip(1e-4)
    l = (u * [0.2126, 0.7152, 0.0722]).sum(-1, keepdims=True)
    u = np.maximum(l + (u - l) * sat, 0)
    # フィルムのような階調（ACES に近い式）を、色ごとと明るさで半分ずつ
    f = lambda x: (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14)
    m = u.max(-1, keepdims=True).clip(1e-6)
    x = 0.62 * f(u * 0.8) + 0.38 * u / m * f(m * 0.8)
    return np.concatenate([srgb(x), al], -1)


def blur(a, s):
    if s < 0.3:
        return a
    n = int(s * 3) + 1
    k = np.exp(-(np.arange(-n, n + 1) ** 2) / (2 * s * s))
    k /= k.sum()
    for ax in (0, 1):
        p = np.pad(a, [(n, n) if i == ax else (0, 0) for i in range(a.ndim)])
        a = sum(w * np.take(p, np.arange(i, i + a.shape[ax]), ax) for i, w in enumerate(k))
    return a


def img(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')


def noise3(p, seed=0, oct=4):
    """なめらかな雑音（およそ -1〜1）"""
    rs = np.random.default_rng(seed).random((32, 32, 32)).astype(np.float32) * 2 - 1
    out, amp, f = 0, 1.0, 1.0
    for _ in range(oct):
        q = p * f
        i = np.floor(q).astype(int)
        t = q - i
        t = t * t * (3 - 2 * t)
        r = 0
        for d in range(8):
            o = np.array([d & 1, (d >> 1) & 1, d >> 2])
            w = np.prod(np.where(o, t, 1 - t), -1)
            j = (i + o) % 32
            r = r + w * rs[j[..., 0], j[..., 1], j[..., 2]]
        out = out + r * amp
        amp *= 0.5
        f *= 2.03
    return out


def glints(a, pts, color=(1, .97, .9)):
    """決めた所だけで光る、細い十字のきらめき。pts: (x, y, 大きさ, 強さ) x・y・大きさは絵に対する割合。描き終えた RGBA に重ねる"""
    n = a.shape[0]
    q = (np.arange(n) + .5) / n
    x, y = np.meshgrid(q, q)
    g = np.zeros((n, n))
    for cx, cy, s, k in pts:
        if k <= .01:
            continue
        s = s * (.55 + .45 * k)
        u, v = np.abs(x - cx) / s, np.abs(y - cy) / s
        w = 1.2 / n / s + .012
        ray = lambda p, o: np.clip(1 - p, 0, 1) ** 2.2 * np.exp(-(o / (w + .035 * np.clip(1 - p, 0, 1) ** 2)) ** 2)
        d = (u + v) / 1.414, np.abs(u - v) / 1.414
        g += k * (ray(u, v) + ray(v, u) + .5 * ray(d[0] * 2.6, d[1] * 2) * (u < .4) + np.exp(-(u * u + v * v) / .012) + .20 * np.exp(-(u * u + v * v) / .10))
    g = np.clip(g, 0, 1)[..., None]
    al = a[..., 3:]
    oa = g + al * (1 - g)
    c = (np.asarray(color) * g + a[..., :3] * al * (1 - g)) / oa.clip(1e-5)
    return np.concatenate([c, oa], -1)


def pulse(t, at, width=.16):
    """1周のうち at のころだけ 0→1→0 になる"""
    d = abs((t - at + .5) % 1 - .5) / width
    return float(max(0, 1 - d) ** 1.5) if d < 1 else 0.


def sheet(frames, cols):
    """コマを並べた1枚の絵"""
    h, w = frames[0].shape[:2]
    rows = math.ceil(len(frames) / cols)
    o = Image.new('RGBA', (w * cols, h * rows))
    for i, f in enumerate(frames):
        o.paste(img(f), (i % cols * w, i // cols * h))
    return o
