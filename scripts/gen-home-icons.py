# ホームの4つのボタンの絵（assets/home/*.png）を作る。外部の素材は使わず、図形と光の計算だけで描く。
# 使い方: python3 scripts/gen-home-icons.py   （Pillow が必要）
# どれも透過PNG（240×240）。大きく描いてから縮めて、ふちをなめらかにする。
import math
import os

from PIL import Image, ImageChops, ImageDraw, ImageFilter

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'home')
N = 240  # 書き出す大きさ
S = 4  # 何倍で描いてから縮めるか
W = N * S


def hexrgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i : i + 2], 16) for i in (0, 2, 4))


def mask():
    return Image.new('L', (W, W), 0)


def grad(colors, angle=90.0, box=None):
    """colors を angle（度、90=上から下）の向きに並べたグラデーションの画像"""
    im = Image.new('RGB', (W, W))
    px = im.load()
    x0, y0, x1, y1 = box or (0, 0, W, W)
    a = math.radians(angle)
    dx, dy = math.cos(a), math.sin(a)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    half = (abs(dx) * (x1 - x0) + abs(dy) * (y1 - y0)) / 2 or 1
    cs = [hexrgb(c) for c in colors]
    for y in range(0, W, 2):
        for x in range(0, W, 2):
            t = ((x - cx) * dx + (y - cy) * dy) / half * 0.5 + 0.5
            t = min(1.0, max(0.0, t)) * (len(cs) - 1)
            i = min(len(cs) - 2, int(t))
            f = t - i
            c = tuple(round(cs[i][k] + (cs[i + 1][k] - cs[i][k]) * f) for k in range(3))
            px[x, y] = c
            if x + 1 < W:
                px[x + 1, y] = c
            if y + 1 < W:
                px[x, y + 1] = c
                if x + 1 < W:
                    px[x + 1, y + 1] = c
    return im


def radial(colors, cx, cy, r):
    """中心 (cx,cy) から半径 r へ colors が並ぶ丸いグラデーション"""
    im = Image.new('RGB', (W, W))
    px = im.load()
    cs = [hexrgb(c) for c in colors]
    for y in range(0, W, 2):
        for x in range(0, W, 2):
            t = min(1.0, math.hypot(x - cx, y - cy) / r) * (len(cs) - 1)
            i = min(len(cs) - 2, int(t))
            f = t - i
            c = tuple(round(cs[i][k] + (cs[i + 1][k] - cs[i][k]) * f) for k in range(3))
            for ox in (0, 1):
                for oy in (0, 1):
                    if x + ox < W and y + oy < W:
                        px[x + ox, y + oy] = c
    return im


class Canvas:
    def __init__(self):
        self.im = Image.new('RGBA', (W, W), (0, 0, 0, 0))

    def paint(self, fill, m, alpha=1.0):
        """m の形に fill（色か画像）を塗る"""
        if isinstance(fill, str):
            fill = Image.new('RGB', (W, W), hexrgb(fill))
        a = m if alpha >= 1 else m.point(lambda v: int(v * alpha))
        # 色はそのまま、透明度だけを形にする（paste で混ぜると、ぼかしたふちが黒ずむ）
        layer = fill.convert('RGBA')
        layer.putalpha(a)
        self.im = Image.alpha_composite(self.im, layer)

    def shade(self, m, top='#FFFFFF', top_a=0.55, bottom='#000000', bottom_a=0.28, box=None):
        """形の上側を明るく、下側を暗くして丸みを出す"""
        x0, y0, x1, y1 = box or m.getbbox()
        hi = mask()
        d = ImageDraw.Draw(hi)
        h = y1 - y0
        for i in range(h):
            v = max(0.0, 1 - i / (h * 0.55))
            d.line([(x0, y0 + i), (x1, y0 + i)], fill=int(255 * v * top_a))
        self.paint(top, ImageChops.multiply(hi, m))
        lo = mask()
        d = ImageDraw.Draw(lo)
        for i in range(h):
            v = max(0.0, (i - h * 0.55) / (h * 0.45))
            d.line([(x0, y0 + i), (x1, y0 + i)], fill=int(255 * v * bottom_a))
        self.paint(bottom, ImageChops.multiply(lo, m))

    def rim(self, m, color='#FFFFFF', width=6, alpha=0.9, inner=True):
        """形のふちに沿った細い光（inner=True なら内側）"""
        er = m.filter(ImageFilter.MinFilter(width * 2 + 1))
        ring = ImageChops.subtract(m, er) if inner else ImageChops.subtract(m.filter(ImageFilter.MaxFilter(width * 2 + 1)), m)
        self.paint(color, ring, alpha)

    def bevel(self, m, d=6, light=0.7, dark=0.35, dark_color='#000000'):
        """面取り: 左上のふちを明るく、右下のふちを暗くして、ふくらんで見せる"""
        dd = d * S
        hi = ImageChops.subtract(m, ImageChops.offset(m, dd, dd)).filter(ImageFilter.GaussianBlur(dd * 0.6))
        lo = ImageChops.subtract(m, ImageChops.offset(m, -dd, -dd)).filter(ImageFilter.GaussianBlur(dd * 0.6))
        self.paint('#FFFFFF', ImageChops.multiply(hi, m), light)
        self.paint(dark_color, ImageChops.multiply(lo, m), dark)

    def outline(self, m, color, width):
        dil = m.filter(ImageFilter.MaxFilter(width * 2 + 1))
        self.paint(color, ImageChops.subtract(dil, m))

    def spec(self, box, alpha=0.85, blur=10, clip=None):
        """つやの白い光（ぼかした楕円）。clip の形の外にははみ出さない"""
        m = mask()
        ImageDraw.Draw(m).ellipse(box, fill=255)
        m = m.filter(ImageFilter.GaussianBlur(blur * S / 4))
        if clip is not None:
            m = ImageChops.multiply(m, clip)
        self.paint('#FFFFFF', m, alpha)

    def sparkle(self, cx, cy, r, color='#FFFFFF'):
        """四方に光る星"""
        m = mask()
        d = ImageDraw.Draw(m)
        k = r * 0.22
        d.polygon([(cx, cy - r), (cx + k, cy - k), (cx + r, cy), (cx + k, cy + k), (cx, cy + r), (cx - k, cy + k), (cx - r, cy), (cx - k, cy - k)], fill=255)
        glow = m.filter(ImageFilter.GaussianBlur(r * 0.35))
        self.paint(color, glow, 0.6)
        self.paint(color, m)

    def save(self, name):
        # 絵のまわりに白いふち（シールのように。小さくしても色の地に沈まない）
        a = self.im.split()[3].point(lambda v: 255 if v > 40 else 0)
        edge = a.filter(ImageFilter.MaxFilter(5 * S + 1)).filter(ImageFilter.GaussianBlur(S))
        white = Image.new('RGBA', (W, W), (255, 255, 255, 0))
        white.putalpha(edge)
        self.im = Image.alpha_composite(white, self.im)
        sh = self.im.split()[3].filter(ImageFilter.GaussianBlur(5 * S))
        # 足もとのやわらかい影（ボタンの上で浮いて見える）
        shadow = Image.new('RGBA', (W, W), (40, 10, 40, 0))
        shadow.putalpha(ImageChops.offset(sh, 0, 6 * S).point(lambda v: int(v * 0.35)))
        out = Image.alpha_composite(shadow, self.im)
        out = out.resize((N, N), Image.LANCZOS)
        out.save(os.path.join(OUT, name))


def rrect(box, r):
    m = mask()
    ImageDraw.Draw(m).rounded_rectangle(box, r, fill=255)
    return m


def ellipse(box):
    m = mask()
    ImageDraw.Draw(m).ellipse(box, fill=255)
    return m


def poly(points):
    m = mask()
    ImageDraw.Draw(m).polygon(points, fill=255)
    return m


def u(v):
    """240基準の座標を描く大きさに"""
    return v * S


def heart(cx, cy, s):
    m = mask()
    d = ImageDraw.Draw(m)
    pts = []
    for i in range(200):
        t = i / 200 * 2 * math.pi
        x = 16 * math.sin(t) ** 3
        y = -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))
        pts.append((cx + x * s, cy + y * s))
    d.polygon(pts, fill=255)
    return m


def camera():
    c = Canvas()
    body = rrect((u(28), u(78), u(212), u(196)), u(30))
    bump = rrect((u(70), u(56), u(140), u(96)), u(14))
    shape = ImageChops.lighter(body, bump)
    c.outline(shape, '#7A2C55', u(4))
    c.paint(grad(['#FFFFFF', '#FFE9F2', '#F9C4DA', '#EFA3C4'], 70), shape)
    c.shade(shape, top_a=0.5, bottom='#B03C76', bottom_a=0.3)
    # 帯（革張り）
    band = ImageChops.multiply(rrect((u(28), u(118), u(212), u(176)), u(4)), body)
    c.paint(grad(['#FF7AB0', '#E0457F', '#B42D66'], 90), band)
    c.bevel(shape, 7, 0.75, 0.4, '#7A1E4A')
    c.rim(shape, '#FFFFFF', u(3), 0.9)
    # レンズ
    for r, col in [(56, ['#FFF6C9', '#E2B65C', '#8A5A12']), (48, ['#2B2F5A', '#0D0F2A']), (36, ['#7F6CFF', '#2A2370', '#0B0B24'])]:
        e = ellipse((u(120 - r), u(132 - r), u(120 + r), u(132 + r)))
        c.paint(radial(col, u(108), u(118), u(r * 1.4)) if len(col) == 3 else grad(col, 90), e)
    c.rim(ellipse((u(64), u(76), u(176), u(188))), '#FFFFFF', u(2), 0.8)
    c.paint(radial(['#E9D8FF', '#8EF0C4', '#3B6FB8', '#0B0B24'], u(110), u(120), u(40)), ellipse((u(94), u(106), u(146), u(158))), 0.55)
    c.spec((u(96), u(104), u(122), u(124)), 0.95, 3)
    c.spec((u(128), u(140), u(138), u(150)), 0.7, 2)
    # フラッシュとボタン
    c.paint(grad(['#FFFFFF', '#CFE8FF'], 90), rrect((u(160), u(90), u(196), u(110)), u(6)))
    c.paint(grad(['#FFE27A', '#F2A93B'], 90), ellipse((u(42), u(88), u(62), u(108))))
    c.spec((u(34), u(82), u(130), u(100)), 0.55, 8, shape)
    c.save('create.png')


def bag():
    c = Canvas()
    # 奥の持ち手（暗い）
    back = mask()
    d = ImageDraw.Draw(back)
    d.arc((u(96), u(34), u(186), u(124)), 180, 360, fill=255, width=u(12))
    c.outline(back, '#5A3000', u(4))
    c.paint(grad(['#E2B65C', '#9A6A1E'], 0), back)
    # 横のまち（奥行き）
    side = poly([(u(170), u(88)), (u(206), u(76)), (u(214), u(196)), (u(180), u(212))])
    # 正面
    front = poly([(u(40), u(88)), (u(170), u(88)), (u(180), u(212)), (u(30), u(212))])
    whole = ImageChops.lighter(side, front)
    c.outline(whole, '#6A3800', u(4))
    c.paint(grad(['#E89A3A', '#B8641A', '#7A3E08'], 0), side)
    c.shade(side, top_a=0.25, bottom='#4A2200', bottom_a=0.3)
    c.paint(grad(['#FFF0C2', '#FFC85E', '#F59A2E', '#E07A12'], 75), front)
    c.shade(front, top_a=0.45, bottom='#8A4300', bottom_a=0.2)
    # 口の内側（暗い）と折り返し
    c.paint('#5A2E06', poly([(u(42), u(88)), (u(170), u(88)), (u(206), u(76)), (u(76), u(76))]), 0.9)
    c.paint(grad(['#FFF3C9', '#FFD36E'], 90), poly([(u(40), u(88)), (u(170), u(88)), (u(172), u(108)), (u(38), u(108))]))
    c.bevel(front, 7, 0.7, 0.4, '#7A3A00')
    c.rim(front, '#FFFFFF', u(3), 0.85)
    c.rim(side, '#FFFFFF', u(2), 0.35)
    # 手前の持ち手
    hand = mask()
    d = ImageDraw.Draw(hand)
    d.arc((u(60), u(40), u(150), u(130)), 180, 360, fill=255, width=u(13))
    c.outline(hand, '#6A3800', u(4))
    c.paint(grad(['#FFF6C9', '#F2C75C', '#B8841F'], 0), hand)
    c.bevel(hand, 4, 0.7, 0.35, '#5A3000')
    # 金具
    for x in (68, 142):
        c.paint(grad(['#FFFFFF', '#C9D2E0', '#8A96AC'], 90), ellipse((u(x - 8), u(90), u(x + 8), u(106))))
    # 推し色のハート
    h = heart(u(106), u(156), u(2.6))
    c.outline(h, '#FFFFFF', u(4))
    c.paint(grad(['#FF9EC4', '#FF3D87', '#C21E62'], 80), h)
    c.shade(h, top_a=0.5, bottom_a=0.2)
    c.bevel(h, 5, 0.7, 0.35, '#6A0A30')
    c.spec((u(82), u(134), u(102), u(148)), 0.85, 3)
    c.spec((u(48), u(112), u(80), u(196)), 0.35, 10, front)
    c.save('goods.png')


def mic():
    c = Canvas()
    # 持ち手
    handle = poly([(u(104), u(124)), (u(136), u(124)), (u(128), u(218)), (u(112), u(218))])
    handle = ImageChops.lighter(handle, ellipse((u(110), u(208), u(130), u(226))))
    c.outline(handle, '#3A1470', u(4))
    c.paint(grad(['#C9B0F2', '#7A4FE0', '#3A1F8A', '#6E48D6'], 0), handle)
    c.bevel(handle, 5, 0.6, 0.4, '#1A0840')
    c.rim(handle, '#FFFFFF', u(2), 0.6)
    # 首の金の輪
    collar = rrect((u(92), u(112), u(148), u(134)), u(8))
    c.outline(collar, '#6A4200', u(3))
    c.paint(grad(['#FFF6C9', '#F2C75C', '#B8841F', '#FFE9A3'], 0), collar)
    # 頭（網）
    head = ellipse((u(66), u(22), u(174), u(130)))
    c.outline(head, '#2B3448', u(4))
    c.paint(radial(['#FFFFFF', '#DCE3EE', '#9AA6BC', '#5E6A84'], u(100), u(54), u(96)), head)
    net = mask()
    d = ImageDraw.Draw(net)
    for i in range(-6, 7):
        d.line([(u(120 + i * 12) - u(60), u(22)), (u(120 + i * 12) + u(60), u(130))], fill=255, width=u(2))
        d.line([(u(120 + i * 12) + u(60), u(22)), (u(120 + i * 12) - u(60), u(130))], fill=255, width=u(2))
    c.paint('#3A4560', ImageChops.multiply(net, head), 0.35)
    c.shade(head, top_a=0.35, bottom_a=0.25)
    c.bevel(head, 6, 0.6, 0.35, '#1E2436')
    c.rim(head, '#FFFFFF', u(3), 0.9)
    c.spec((u(84), u(36), u(116), u(62)), 0.95, 4, head)
    # 音符
    note = mask()
    d = ImageDraw.Draw(note)
    d.ellipse((u(168), u(116), u(196), u(138)), fill=255)
    d.rectangle((u(188), u(56), u(195), u(128)), fill=255)
    d.polygon([(u(188), u(56)), (u(222), u(70)), (u(222), u(86)), (u(195), u(74))], fill=255)
    c.outline(note, '#FFFFFF', u(4))
    c.paint(grad(['#FF9EC4', '#FF3D87'], 90), note)
    c.save('live.png')


def diary():
    c = Canvas()
    # 本
    book = rrect((u(38), u(40), u(186), u(206)), u(16))
    c.outline(book, '#0E5A4B', u(4))
    c.paint(grad(['#C9FFF1', '#4FD9BC', '#1FA88C'], 80), book)
    c.shade(book, top_a=0.45, bottom='#063D33', bottom_a=0.18)
    # 背の部分
    spine = ImageChops.multiply(rrect((u(38), u(40), u(66), u(206)), u(10)), book)
    c.paint(grad(['#1FA88C', '#0E6E5B'], 0), spine)
    c.bevel(book, 7, 0.7, 0.45, '#04362C')
    c.rim(book, '#FFFFFF', u(3), 0.85)
    # ページの小口
    pages = rrect((u(176), u(52), u(194), u(196)), u(6))
    c.paint(grad(['#FFFFFF', '#F1ECE4'], 0), pages)
    # 表紙の金の枠とハート
    frame = rrect((u(84), u(70), u(164), u(150)), u(14))
    c.paint(grad(['#FFF6C9', '#E2B65C'], 90), ImageChops.subtract(frame, rrect((u(90), u(76), u(158), u(144)), u(10))))
    h = heart(u(124), u(112), u(1.9))
    c.paint(grad(['#FF9EC4', '#FF3D87', '#C21E62'], 80), h)
    c.spec((u(108), u(98), u(122), u(108)), 0.8, 2)
    # しおりのリボン
    rib = poly([(u(142), u(196)), (u(158), u(196)), (u(158), u(226)), (u(150), u(218)), (u(142), u(226))])
    c.paint(grad(['#FF7AB0', '#C21E62'], 90), rib)
    # ペン
    pen = poly([(u(150), u(200)), (u(214), u(96)), (u(228), u(106)), (u(164), u(210))])
    c.outline(pen, '#4A2E00', u(3))
    c.paint(grad(['#FFF6C9', '#F2C75C', '#B8841F'], 0), pen)
    tip = poly([(u(150), u(200)), (u(164), u(210)), (u(146), u(222))])
    c.paint('#3A2A1A', tip)
    c.spec((u(52), u(56), u(110), u(84)), 0.5, 8, book)
    c.save('log.png')


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    camera()
    bag()
    mic()
    diary()
