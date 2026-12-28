"""assets/goods3d の絵から、アプリの対応表 src/components/goods3d-assets.ts を作る（goods.py のあとに動かす）"""
import os
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
OUT = os.path.join(ROOT, 'assets/goods3d')
IDS = [f'{k}-{i}' for k in ('card', 'badge', 'cheki', 'uchiwa', 'sticker', 'bday') for i in range(4)] + ['anniv'] + [f'shop-{k}' for k in ('pearl', 'rose', 'mint', 'lavender', 'noir')]
has = lambda f: os.path.exists(os.path.join(OUT, f))
req = lambda f: f"require('../../assets/goods3d/{f}')"

rows = []
for i in IDS:
    for f in (f'{i}-tint.webp', f'{i}-tint3d.png'):  # 推し色の部分がない品の、からの絵は入れない
        p = os.path.join(OUT, f)
        if os.path.exists(p) and np.asarray(Image.open(p).convert('RGBA'))[..., 3].max() < 16:
            os.remove(p)
    al = np.asarray(Image.open(os.path.join(OUT, f'{i}.webp')).convert('RGBA'))[..., 3]
    if i.startswith('sticker'):  # シールは台紙までが見えている範囲
        al = np.maximum(al, np.asarray(Image.open(os.path.join(OUT, f'{i}-back.webp')).convert('RGBA'))[..., 3])
    h, w = al.shape
    u = w / 1.28
    ys, xs = np.where(al > 90)
    box = [(xs.min() - w / 2) / u, (h / 2 - ys.max() - 1) / u, (xs.max() + 1 - w / 2) / u, (h / 2 - ys.min()) / u]
    two = lambda k: f"{{ still: {req(f'{i}{k}.webp')}" + (f", loop: {req(f'{i}{k}-loop.webp')}" if has(f'{i}{k}-loop.webp') else '') + ' }'
    r = [f"box: [{', '.join(f'{v:.3f}' for v in box)}]", f"over: {two('')}", f"over3d: {req(f'{i}-3d.png')}"]
    if has(f'{i}-tint.webp'):
        r += [f"tint: {req(f'{i}-tint.webp')}", f"tint3d: {req(f'{i}-tint3d.png')}"]
    if has(f'{i}-back.webp'):
        r += [f"back: {two('-back')}", f"back3d: {req(f'{i}-back3d.png')}"]
    if has(f'{i}-halo.webp'):
        r += [f"halo: {req(f'{i}-halo.webp')}", f"halo3d: {req(f'{i}-halo3d.png')}"]
    rows.append(f"  '{i}': {{ {', '.join(r)} }},")
open(os.path.join(ROOT, 'src/components/goods3d-assets.ts'), 'w').write("""// scripts/item3d/goods_assets.py が作るファイル。手で直さない
import type { GoodsArtId } from '@/lib/goods3d';

/** 止まった絵と、コマを並べた動く絵（24コマ・6列） */
type Art = { still: number; loop?: number };
/**
 * グッズ1つの絵。box: 見えている範囲 [左, 下, 右, 上]。over: 手前（ふち・飾り・つや）。tint: 推し色を塗る所。back: 写真の後ろ。halo: 推し色のにじみ。
 * 3d の付く絵は祭壇・痛バの3D用（iPhoneの3Dは WebP を読めないので PNG）
 */
export type GoodsAsset = { box: readonly [number, number, number, number]; over: Art; over3d: number; tint?: number; tint3d?: number; back?: Art; back3d?: number; halo?: number; halo3d?: number };

export const GOODS_ASSETS: Record<GoodsArtId, GoodsAsset> = {
""" + '\n'.join(rows) + '\n};\n')
print(sum(os.path.getsize(os.path.join(OUT, f)) for f in os.listdir(OUT)) / 1e6, 'MB')
