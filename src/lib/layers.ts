import type { Decor, Layer } from './types';

/** 飾り付けの初期配置（推しの写真を中央に、旧スタンプを角に） */
export function defaultOshiLayers(oshiId: string, decor?: Decor): Layer[] {
  const out: Layer[] = [{ key: 'main', kind: 'oshi', ref: oshiId, x: 0.5, y: 0.5, s: 1.9, r: 0, frame: decor?.frame }];
  (decor?.stickers ?? []).forEach((id, i) => out.push({ key: `st${i}`, kind: 'item', ref: id, x: [0.82, 0.18, 0.2][i] ?? 0.5, y: [0.18, 0.82, 0.2][i] ?? 0.5, s: 0.7, r: [12, -10, -15][i] ?? 0 }));
  return out;
}

