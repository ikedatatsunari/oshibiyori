"""フォントの見本の絵を作る（assets/studio/font-*.webp と src/lib/font-samples.ts）。
一覧やガチャのカードで、2〜10MBのフォントを読み込まずに形を見せるため。白い文字の透過画像で、色はアプリで付ける。
SIL Open Font License 1.1 は、フォントで作った文字の画像の利用・配布を制限していない。
使い方: npm ci のあと python3 scripts/gen-font-samples.py（Pillow が必要）"""
import os, re
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'assets', 'studio')
fonts = dict(re.findall(r"^  (\w+): require\('(@expo-google-fonts/[^']+)'\)", open(f'{ROOT}/src/lib/fonts.ts').read(), re.M))
defs = re.findall(r"\{ id: '([\w-]+)', label: '([^']+)', family: '(\w+)'(?:, item: '([\w-]+)')? \}", open(f'{ROOT}/src/lib/studio.ts').read())


def render(path, lines, w, h, pad, name, gap=1.12):
    size = 400
    while True:
        f = ImageFont.truetype(path, size)
        boxes = [f.getbbox(t) for t in lines]
        tw = max(b[2] - b[0] for b in boxes)
        th = size * gap * (len(lines) - 1) + (boxes[-1][3] - boxes[-1][1])
        if tw <= w - pad * 2 and th <= h - pad * 2:
            break
        size = int(size * .96)
    im = Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)
    y = (h - th) / 2
    for t, b in zip(lines, boxes):
        d.text(((w - (b[2] - b[0])) / 2 - b[0], y - b[1]), t, font=f, fill=255)
        y += size * gap
    rgba = Image.merge('RGBA', [Image.new('L', (w, h), 255)] * 3 + [im])
    rgba.save(f'{OUT}/{name}.webp', quality=60, alpha_quality=70, method=6)


rows = []
for fid, label, family, item in defs:
    if family not in fonts:
        continue
    p = f'{ROOT}/node_modules/{fonts[family]}'
    render(p, ['推し活'], 240, 96, 6, f'font-{fid}-chip')
    row = f"  {fid}: {{ chip: require('../../assets/studio/font-{fid}-chip.webp')"
    if item:
        render(p, ['推し', '日和'], 360, 333, 8, f'font-{fid}-big')
        render(p, ['あいうアイウ', 'ABC 123'], 360, 90, 2, f'font-{fid}-line')
        row += f", big: require('../../assets/studio/font-{fid}-big.webp'), line: require('../../assets/studio/font-{fid}-line.webp')"
    rows.append(row + ' },')
open(f'{ROOT}/src/lib/font-samples.ts', 'w').write(
    '// scripts/gen-font-samples.py が作るファイル（手で直さない）。フォントの見本の絵（白い文字。色は tintColor で付ける）\n'
    'export const FONT_SAMPLES: Record<string, { chip: number; big?: number; line?: number }> = {\n' + '\n'.join(rows) + '\n};\n')
print(len(rows), 'fonts')
