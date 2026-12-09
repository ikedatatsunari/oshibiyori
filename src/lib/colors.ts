// メンバーカラーでよく使われる色のプリセット（名前は一般的な色名のみ。特定グループ名は使わない）
export const PRESET_COLORS: { name: string; hex: string }[] = [
  { name: 'レッド', hex: '#E53950' },
  { name: 'ピンク', hex: '#FF6FA5' },
  { name: 'ローズ', hex: '#F7A1C4' },
  { name: 'オレンジ', hex: '#FF8A3D' },
  { name: 'イエロー', hex: '#FFD23F' },
  { name: 'ライム', hex: '#B5E655' },
  { name: 'グリーン', hex: '#2FBF71' },
  { name: 'ミント', hex: '#7FDCC0' },
  { name: '水色', hex: '#5CC8F5' },
  { name: 'ブルー', hex: '#3A6FF2' },
  { name: 'ネイビー', hex: '#24305E' },
  { name: 'パープル', hex: '#9B5DE5' },
  { name: 'ラベンダー', hex: '#C3A6F7' },
  { name: 'ホワイト', hex: '#F7F7F7' },
  { name: 'シルバー', hex: '#B8BEC9' },
  { name: 'ブラック', hex: '#222222' },
  { name: 'ゴールド', hex: '#D4AF37' },
  { name: 'ブラウン', hex: '#8B5A3C' },
];

export const MAX_COLORS = 5;

/** 背景色に対して読みやすい文字色（白 or 濃いグレー） */
export function readableTextColor(hex: string): string {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return L > 0.45 ? '#2B2233' : '#FFFFFF';
}

/** グラデーション用に2色以上を返す（1色なら明るめの同系色を足す） */
export function gradientColors(colors: string[]): [string, string, ...string[]] {
  if (colors.length >= 2) return colors as [string, string, ...string[]];
  const base = colors[0] ?? '#FF6FA5';
  return [base, lighten(base, 0.45)];
}

export function lighten(hex: string, amount: number): string {
  const h = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const out = ch.map((c) => Math.round(c + (255 - c) * amount));
  return '#' + out.map((c) => c.toString(16).padStart(2, '0')).join('');
}

export function isHex(s: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(s);
}
