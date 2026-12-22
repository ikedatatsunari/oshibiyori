# 3D 祭壇・痛バ用の文字テクスチャを作る（白い文字＋白いフチ、透過PNG）。
# 3D の中では文字を描けないので、決まった文字だけ前もって画像にしておき、色はアプリ側で付ける。
# フォントは @expo-google-fonts の同梱フォント（SIL OFL 1.1、商用可）。
# 使い方: python3 -I scripts/gen-gacha3d-text.py  （リポジトリの一番上で）
import json, os, sys
from PIL import Image, ImageDraw, ImageFont

ROOT = os.getcwd()
NM = os.path.join(ROOT, 'node_modules', '@expo-google-fonts')
FONTS = {
    'pop': os.path.join(NM, 'mochiy-pop-one/400Regular/MochiyPopOne_400Regular.ttf'),
    'hand': os.path.join(NM, 'hachi-maru-pop/400Regular/HachiMaruPop_400Regular.ttf'),
    'dela': os.path.join(NM, 'dela-gothic-one/400Regular/DelaGothicOne_400Regular.ttf'),
    'maru': os.path.join(NM, 'zen-maru-gothic/900Black/ZenMaruGothic_900Black.ttf'),
    'magic': os.path.join(NM, 'yusei-magic/400Regular/YuseiMagic_400Regular.ttf'),
}
# key: (文字, フォント, 文字の高さpx, フチの太さpx, 斜体)
TEXTS = {
    'u_kocchi': ('こっち', 'pop', 150, 16, False),
    'u_mite': ('見て', 'pop', 150, 16, False),
    'u_peace': ('ピース', 'pop', 150, 16, False),
    'u_shite': ('して', 'pop', 150, 16, False),
    'u_wink': ('ウインク', 'pop', 150, 16, False),
    'u_dai': ('だい', 'pop', 150, 16, False),
    'u_suki': ('すき', 'pop', 150, 16, False),
    'c_toutoi': ('今日も推しが尊い', 'hand', 96, 0, False),
    'c_ouen': ('ずっと応援してる', 'hand', 96, 0, False),
    'c_deaete': ('出会えてよかった', 'hand', 96, 0, False),
    'c_arigato': ('いつもありがとう', 'hand', 96, 0, False),
    'r_R': ('R', 'dela', 120, 10, True),
    'r_SR': ('SR', 'dela', 120, 10, True),
    'r_SSR': ('SSR', 'dela', 120, 10, True),
    'r_UR': ('UR', 'dela', 120, 10, True),
    'brand': ('推し日和', 'maru', 110, 0, False),
    'deco': ('OSHI DECO', 'maru', 90, 0, False),
    'heart': ('♡', 'magic', 150, 0, False),
}
SS = 2  # 2倍で描いて縮める（ふちをなめらかに）

def render(text, font, size, stroke, italic):
    f = ImageFont.truetype(FONTS[font], size * SS)
    pad = (stroke + 12) * SS
    l, t, r, b = f.getbbox(text, stroke_width=stroke * SS)
    w, h = r - l + pad * 2, b - t + pad * 2
    if italic:
        w += int(h * 0.22)
    out = {}
    for layer, sw in (('fill', 0), ('line', stroke)):
        if layer == 'line' and not stroke:
            continue
        im = Image.new('L', (w, h), 0)
        ImageDraw.Draw(im).text((pad - l, pad - t), text, font=f, fill=255, stroke_width=sw * SS, stroke_fill=255)
        if italic:
            im = im.transform(im.size, Image.AFFINE, (1, 0.22, -h * 0.22, 0, 1, 0), resample=Image.BICUBIC)
        im = im.resize((w // SS, h // SS), Image.LANCZOS)
        rgba = Image.new('RGBA', im.size, (255, 255, 255, 0))
        rgba.putalpha(im)
        out[layer] = rgba
    return out

def main():
    dst = os.path.join(ROOT, 'assets', 'gacha3d')
    os.makedirs(dst, exist_ok=True)
    meta = {}
    for key, (text, font, size, stroke, italic) in TEXTS.items():
        layers = render(text, font, size, stroke, italic)
        for layer, im in layers.items():
            im.save(os.path.join(dst, f'{key}_{layer}.png'), optimize=True)
        w, h = layers['fill'].size
        meta[key] = {'text': text, 'aspect': round(w / h, 4), 'line': 'line' in layers}
    lines = [
        '// 3D 祭壇・痛バの文字テクスチャ（scripts/gen-gacha3d-text.py で自動生成。手で編集しない）',
        '// フォント: Mochiy Pop One / Hachi Maru Pop / Dela Gothic One / Zen Maru Gothic / Yusei Magic（SIL OFL 1.1、商用可）',
        'export const TEXT3D = {',
    ]
    for key, m in meta.items():
        fill = f"require('../../assets/gacha3d/{key}_fill.png')"
        line = f"require('../../assets/gacha3d/{key}_line.png')" if m['line'] else 'undefined'
        lines.append(f"  {key}: {{ text: {json.dumps(m['text'], ensure_ascii=False)}, aspect: {m['aspect']}, fill: {fill}, line: {line} }},")
    lines.append('} as const;')
    lines.append('')
    lines.append('export type Text3DKey = keyof typeof TEXT3D;')
    lines.append('')
    open(os.path.join(ROOT, 'src', 'lib', 'text3d.ts'), 'w').write('\n'.join(lines))
    print('ok', len(meta))

main()
