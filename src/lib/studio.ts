// 「画像を作る」で使えるテンプレートとフォントの一覧、書き出しの大きさ、文字を収める計算。
// 画面から切り離した計算だけを置く（node --test で確認）

import { graphemes, splitName, textUnits } from './gacha/text-fit.ts';

export type TemplateKind =
  | 'celebrate'
  | 'countdown'
  | 'wallpaper'
  | 'polaroid'
  | 'ticket'
  | 'header'
  | 'tcg'
  | 'magazine'
  | 'uchiwa'
  | 'neon'
  | 'film'
  | 'letter'
  | 'story'
  | 'icon'
  | 'bday'
  | 'stage'
  | 'ryusei'
  | 'ryusei-wall'
  | 'scrap'
  | 'calendar'
  | 'news'
  | 'fourcut'
  | 'record'
  | 'pass'
  | 'acsta'
  | 'poster'
  | 'billboard'
  | 'museum';

export type TemplateDef = {
  kind: TemplateKind;
  label: string;
  /** 配置を決める大きさ（この数字を単位に描く） */
  size: { w: number; h: number };
  /** 書き出す画像の幅（ピクセル） */
  px: number;
  /** ガチャの景品なら、そのアイテムID（lib/items.ts） */
  item?: string;
  /** 写真や場面が全面を覆う（背景アイテムを選んでも見えない） */
  full?: true;
  /** 写真の中心の高さ（0〜1）。写真を囲むエフェクトの位置 */
  focus?: number;
};

export const TEMPLATES: TemplateDef[] = [
  { kind: 'celebrate', label: 'お祝い', size: { w: 320, h: 320 }, px: 1280, focus: 0.45 },
  { kind: 'ryusei', label: '💙龍青コラボ', size: { w: 320, h: 400 }, px: 1280, full: true, focus: 0.39 },
  { kind: 'ryusei-wall', label: '💙龍青コラボ壁紙', size: { w: 300, h: 650 }, px: 1290, full: true, focus: 0.4 },
  { kind: 'countdown', label: 'カウントダウン', size: { w: 320, h: 400 }, px: 1280, focus: 0.3 },
  { kind: 'wallpaper', label: '壁紙', size: { w: 300, h: 650 }, px: 1290, focus: 0.6 },
  { kind: 'polaroid', label: 'チェキ風', size: { w: 300, h: 370 }, px: 1200, focus: 0.45 },
  { kind: 'ticket', label: 'チケット風', size: { w: 360, h: 180 }, px: 1440 },
  { kind: 'header', label: 'Xヘッダー', size: { w: 375, h: 125 }, px: 1500 },
  { kind: 'tcg', label: 'トレカ風', size: { w: 300, h: 420 }, px: 1200, focus: 0.4 },
  { kind: 'magazine', label: '雑誌の表紙風', size: { w: 300, h: 400 }, px: 1200, full: true },
  { kind: 'uchiwa', label: 'うちわ風', size: { w: 340, h: 360 }, px: 1360, focus: 0.45 },
  { kind: 'neon', label: 'ネオン', size: { w: 320, h: 320 }, px: 1280, focus: 0.38 },
  { kind: 'film', label: 'フィルム風', size: { w: 360, h: 210 }, px: 1440 },
  { kind: 'letter', label: 'お手紙', size: { w: 320, h: 400 }, px: 1280 },
  { kind: 'story', label: 'ストーリー', size: { w: 270, h: 480 }, px: 1080, focus: 0.4 },
  { kind: 'icon', label: 'アイコン', size: { w: 300, h: 300 }, px: 1200 },
  { kind: 'bday', label: 'バースデー', size: { w: 320, h: 380 }, px: 1280, focus: 0.46 },
  { kind: 'stage', label: 'ステージ', size: { w: 320, h: 400 }, px: 1280, focus: 0.38 },
  // ───── ここから下はガチャ「画像づくりコレクション」の景品 ─────
  { kind: 'scrap', label: 'スクラップブック', size: { w: 320, h: 400 }, px: 1280, item: 'tpl-scrap', focus: 0.42 },
  { kind: 'calendar', label: '記念日カレンダー', size: { w: 320, h: 400 }, px: 1280, item: 'tpl-calendar', full: true, focus: 0.25 },
  { kind: 'news', label: '号外しんぶん', size: { w: 320, h: 420 }, px: 1280, item: 'tpl-news', full: true, focus: 0.5 },
  { kind: 'fourcut', label: '4コマフォト', size: { w: 260, h: 640 }, px: 1040, item: 'tpl-fourcut' },
  { kind: 'record', label: 'レコードジャケット', size: { w: 320, h: 400 }, px: 1280, item: 'tpl-record', focus: 0.36 },
  { kind: 'pass', label: 'バックステージパス', size: { w: 300, h: 440 }, px: 1200, item: 'tpl-pass', focus: 0.47 },
  { kind: 'acsta', label: 'アクリルスタンド', size: { w: 320, h: 400 }, px: 1280, item: 'tpl-acsta', focus: 0.45 },
  { kind: 'poster', label: '映画ポスター', size: { w: 300, h: 420 }, px: 1200, item: 'tpl-poster', full: true, focus: 0.4 },
  { kind: 'billboard', label: '駅の応援広告', size: { w: 320, h: 400 }, px: 1280, item: 'tpl-billboard', full: true, focus: 0.42 },
  { kind: 'museum', label: '美術館の名画', size: { w: 320, h: 400 }, px: 1280, item: 'tpl-museum', full: true, focus: 0.43 },
];

export const templateDef = (kind: TemplateKind): TemplateDef => TEMPLATES.find((t) => t.kind === kind)!;

/** 書き出しの倍率。画面の細かさ（ピクセル比）が低い端末でも、決めた幅の画像になる */
export function exportScale(t: TemplateDef, pixelRatio: number): number {
  return t.px / (t.size.w * Math.max(1, pixelRatio));
}

export type FontDef = { id: string; label: string; family?: string; /** ガチャの景品なら、そのアイテムID */ item?: string };

/** iOS 標準搭載のフォントと、同梱のフォント（lib/fonts.ts）。英字専用のものは日本語部分が標準フォントになる */
export const FONTS: FontDef[] = [
  { id: 'default', label: '標準' },
  { id: 'maru', label: '丸ゴシック', family: 'HiraMaruProN-W4' },
  { id: 'bold', label: '極太', family: 'HiraginoSans-W8' },
  { id: 'mincho', label: '明朝', family: 'HiraMinProN-W6' },
  { id: 'pop', label: 'ポップ（英字）', family: 'ChalkboardSE-Bold' },
  { id: 'script', label: '筆記体（英字）', family: 'SnellRoundhand-Bold' },
  { id: 'elegant', label: 'エレガント（英字）', family: 'Didot-Bold' },
  { id: 'zenmaru', label: 'ふんわり丸', family: 'ZenMaruGothic' },
  { id: 'mplus', label: 'まるもじ太', family: 'MPLUSRounded' },
  { id: 'dela', label: 'デラゴシック', family: 'DelaGothicOne' },
  { id: 'reggae', label: 'レゲエ', family: 'ReggaeOne' },
  { id: 'rocknroll', label: 'ロックンロール', family: 'RocknRollOne' },
  { id: 'yusei', label: 'マジック手書き', family: 'YuseiMagic' },
  { id: 'hachimaru', label: 'はちまるポップ', family: 'HachiMaruPop' },
  { id: 'dot', label: 'ドット', family: 'DotGothic16' },
  { id: 'mochiy', label: 'もちっとポップ', family: 'MochiyPopOne' },
  { id: 'rampart', label: '立体', family: 'RampartOne' },
  // ───── ここから下はガチャ「画像づくりコレクション」の景品 ─────
  { id: 'yomogi', label: 'よもぎ', family: 'Yomogi', item: 'font-yomogi' },
  { id: 'kiwi', label: 'キウイ丸', family: 'KiwiMaru', item: 'font-kiwi' },
  { id: 'stick', label: 'ステッキ', family: 'Stick', item: 'font-stick' },
  { id: 'antique', label: 'アンティーク', family: 'ZenAntique', item: 'font-antique' },
  { id: 'potta', label: 'ぽってり筆', family: 'PottaOne', item: 'font-potta' },
  { id: 'decol', label: '解星デコール', family: 'KaiseiDecol', item: 'font-decol' },
  { id: 'hina', label: 'ひな明朝', family: 'HinaMincho', item: 'font-hina' },
  { id: 'tegomin', label: 'テゴミン', family: 'NewTegomin', item: 'font-tegomin' },
  { id: 'yuji', label: '佑字 朴', family: 'YujiBoku', item: 'font-yuji' },
  { id: 'lubri', label: 'ルブリフォント', family: 'WDXLLubrifont', item: 'font-lubri' },
];

/** 使えるもの（はじめからの物 ＋ 持っている景品） */
export function unlocked<X extends { item?: string }>(list: X[], owned: ReadonlySet<string>): X[] {
  return list.filter((x) => !x.item || owned.has(x.item));
}

/** 持っている物を前に、まだの物を後ろに並べる */
export function ownedFirst<X extends { item?: string }>(list: X[], owned: ReadonlySet<string>): X[] {
  return [...unlocked(list, owned), ...list.filter((x) => x.item && !owned.has(x.item))];
}

/**
 * 1行の文字が幅に収まる大きさ。フォントで幅が変わるので少し余裕を見る。
 * 長い文字は、lines=2 なら2行に分ける（1行のままだと半分より小さくなるときだけ）
 */
export function fitText(text: string, size: number, width: number, maxLines: 1 | 2 = 1): { lines: string[]; size: number } {
  const one = Math.min(size, width / (Math.max(1, textUnits(text)) * 1.06));
  if (maxLines === 1 || one >= size * 0.62) return { lines: [text], size: one };
  const lines = splitName(text).filter((l) => l.length > 0);
  const widest = Math.max(1, ...lines.map(textUnits));
  return { lines, size: Math.min(size * 0.72, width / (widest * 1.06)) };
}

/** たて書きの見出しなどで、1文字ずつに分ける（絵文字は1文字のまま） */
export function verticalChars(text: string, max: number): string[] {
  const g = graphemes(text.trim()).filter((c) => c.trim());
  return g.length <= max ? g : [...g.slice(0, max - 1), '…'];
}

/** カレンダーの週ごとの日付（日曜はじまり。前後の月のところは 0） */
export function monthGrid(year: number, month: number): number[][] {
  const first = new Date(year, month - 1, 1).getDay();
  const last = new Date(year, month, 0).getDate();
  const cells = [...Array.from({ length: first }, () => 0), ...Array.from({ length: last }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(0);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
}

/** 写真の位置と大きさ。x・y は −1〜1（0 が真ん中）、zoom は 1〜3 */
export type PhotoView = { x: number; y: number; zoom: number };
/** はじめは、顔が切れにくいよう少し上を見せる */
export const PHOTO_VIEW: PhotoView = { x: 0, y: -0.3, zoom: 1 };

export function movePhoto(v: PhotoView, d: Partial<Record<'x' | 'y' | 'zoom', number>>): PhotoView {
  const lim = (n: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, n)) * 100) / 100;
  return { x: lim(v.x + (d.x ?? 0), -1, 1), y: lim(v.y + (d.y ?? 0), -1, 1), zoom: lim(v.zoom + (d.zoom ?? 0), 1, 3) };
}

/** 画像に使っている物のうち、まだ持っていない物（お試し中の物）の id */
export function trialIds(used: (string | undefined)[], owned: ReadonlySet<string>): string[] {
  return used.filter((id): id is string => !!id && !owned.has(id));
}

/**
 * 画像を書き出す。お試し中の物があれば、何もせずに案内（guide）だけを出して null を返す。
 * 書き出しの用意（prepare。写真の許可や、選択枠を外す待ち時間）の間にお試しの物へ替えられることもあるので、写す直前にもう一度確かめる。
 * prepare が false を返したときも null（写さない）
 */
export async function exportOwned<T>(o: { trying: () => readonly unknown[]; guide: () => void; prepare: () => Promise<boolean>; shoot: () => Promise<T> }): Promise<T | null> {
  const stop = () => {
    if (!o.trying().length) return false;
    o.guide();
    return true;
  };
  if (stop()) return null;
  if (!(await o.prepare())) return null;
  if (stop()) return null;
  return o.shoot();
}
