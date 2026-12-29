"""SSR・URのアイテムの、動く立体の絵を作る。
使い方: python3 scripts/item3d/gen.py 名前 [--test] [--at 0.0]
  --test は1コマだけ描いて /tmp/item3d/名前.png に置く。なしは assets/item3d に全コマを書き出す。
どの絵も、0コマ目を「いちばんきれいな瞬間」にする（止めて見せるとき・画像に保存するときに使う）。"""
import argparse
from scenes import *
import objects, frames, backs, effects, rooms  # noqa: F401 場面を足す

ROOM = ('st-gem', 'prop-crystal', 'st-ryusei', 'st-unicorn', 'st-trophy', 'st-planet', 'st-rocket', 'st-medal', 'prop-guitar', 'prop-flowers')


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
        img(s['f'](0, size=s['still'], spp=o.spp or 144)).save(f'{out}/{name}.webp', quality=90, method=6)
        fr = [s['f'](i / s['frames'], size=s['size'], spp=o.spp or s['spp']) for i in range(s['frames'])]
        sheet(fr, s['cols']).save(f'{out}/{name}-loop.webp', quality=s['q'], method=6)
        if name in ROOM:  # 3Dの部屋に置く小さい絵（iPhoneの3Dは PNG だけ読める。色数をしぼって軽くする）
            room_sheet(name)
        print(name, os.path.getsize(f'{out}/{name}.webp') // 1024, os.path.getsize(f'{out}/{name}-loop.webp') // 1024, 'KB', flush=True)
