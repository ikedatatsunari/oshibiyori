# 見本グッズ「星形チャーム」の絵を、図形の計算だけで描く（外の素材は使わない）
import math, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
S = 1200; K = 2; N = S * K
MINT = (126, 224, 200)

def star(cx, cy, R, r, rnd, rot=-90):
    """角を丸めた星の面（内側に縮めた星をぼかさずに太らせる）"""
    m = Image.new('L', (N, N), 0); d = ImageDraw.Draw(m)
    p = [(cx + (R if i % 2 == 0 else r) * math.cos(math.radians(rot + i * 36)), cy + (R if i % 2 == 0 else r) * math.sin(math.radians(rot + i * 36))) for i in range(10)]
    d.polygon(p, fill=255); d.line(p + p[:2], fill=255, width=rnd * 2, joint='curve')
    for x, y in p: d.ellipse((x - rnd, y - rnd, x + rnd, y + rnd), fill=255)
    return m

def grad(a, b, y0, y1):
    g = Image.new('RGB', (1, N))
    for y in range(N):
        t = min(1, max(0, (y - y0) / (y1 - y0)))
        g.putpixel((0, y), tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3)))
    return g.resize((N, N))

img = Image.new('RGB', (N, N), MINT)
cx, cy = N // 2, int(N * .575)
body = star(cx, cy, 640, 372, 120)
# 影
sh = ImageChops.offset(body, 0, 46).filter(ImageFilter.GaussianBlur(40)).point(lambda v: int(v * .30))
img.paste((30, 110, 96), mask=sh)
# 金具の輪
d = ImageDraw.Draw(img)
def ring(x, y, r, w, c1, c2):
    d.ellipse((x - r, y - r, x + r, y + r), outline=c1, width=w)
    d.arc((x - r + 8, y - r + 8, x + r - 8, y + r - 8), 190, 300, fill=c2, width=w // 3)
ring(cx, int(cy - 905), 150, 44, (214, 168, 72), (255, 240, 190))
ring(cx, int(cy - 735), 92, 36, (196, 148, 58), (255, 236, 180))
# ふち・本体・内側の面
img.paste((255, 255, 255), mask=body)
img.paste(grad((255, 226, 92), (255, 168, 40), cy - 620, cy + 560), mask=star(cx, cy, 590, 338, 104))
img.paste(grad((255, 241, 150), (255, 196, 66), cy - 520, cy + 460), mask=star(cx, cy, 470, 268, 90))
# つや
hl = Image.new('L', (N, N), 0); h = ImageDraw.Draw(hl)
h.ellipse((cx - 250, cy - 420, cx - 30, cy - 130), fill=190)
hl = ImageChops.multiply(hl.rotate(24, center=(cx - 140, cy - 275)).filter(ImageFilter.GaussianBlur(26)), star(cx, cy, 470, 268, 90))
img.paste((255, 255, 255), mask=hl)
d = ImageDraw.Draw(img)
# 小さなハートと粒のかざり（顔は付けない＝どのキャラクターにも似せない）
def heart(x, y, s, c):
    pts = []
    for i in range(120):
        t = i / 120 * 2 * math.pi
        pts.append((x + s * 16 * math.sin(t) ** 3, y - s * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t))))
    d.polygon(pts, fill=c)
heart(cx, cy + 50, 11.5, (255, 255, 255)); heart(cx, cy + 50, 9, (255, 104, 156))
for x, y, r in [(-250, -60, 20), (262, -70, 20), (-170, 250, 16), (180, 245, 16)]:
    d.ellipse((cx + x - r, cy + y - r, cx + x + r, cy + y + r), fill=(255, 255, 255))
def spark(x, y, r):
    d.polygon([(x, y - r), (x + r * .2, y - r * .2), (x + r, y), (x + r * .2, y + r * .2), (x, y + r), (x - r * .2, y + r * .2), (x - r, y), (x - r * .2, y - r * .2)], fill=(255, 255, 255))
spark(380, 620, 120); spark(2010, 760, 90); spark(1960, 1990, 110); spark(430, 2050, 70)
img.resize((S, S), Image.LANCZOS).save(sys.argv[1])
