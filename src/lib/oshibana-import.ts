// Oshibana の書き出し zip を「推測して」読み込む。
// 推し単位の正確な形式は未確認のため、キー名と値の形から名前・色・日付・写真を探す。
// この関数群は React Native に依存しない（Node のテストで検証できる）。
import { strFromU8, unzipSync } from 'fflate';

import type { AnniversaryKind } from './types';

export type ImportedAnniversary = { kind: AnniversaryKind; title: string; date: string; repeatYearly: boolean; include: boolean };
export type ImportedOshi = {
  sourceId: string;
  name: string;
  colors: string[];
  photo?: { path: string; bytes: Uint8Array };
  anniversaries: ImportedAnniversary[];
  include: boolean;
};
export type ImportResult = {
  isOshibana: boolean;
  oshis: ImportedOshi[];
  /** 読めなかった・推測できなかった点（ユーザー向けの説明） */
  warnings: string[];
  /** 値を伏せた「形」だけの JSON。形式の調査用にユーザーがコピーできる */
  shape: string;
};

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Files = Record<string, Uint8Array>;

const IMAGE_RE = /\.(jpe?g|png|heic|heif|webp)$/i;
const NAME_KEYS = ['name', 'oshiname', 'displayname', 'nickname', 'title', 'label'];
const SKIP_KEYS_FOR_DATE = ['createdat', 'updatedat', 'exportedat', 'modifiedat', 'deletedat', 'timestamp'];

export function unzip(bytes: Uint8Array): Files {
  const out = unzipSync(bytes);
  const files: Files = {};
  for (const [p, b] of Object.entries(out)) {
    if (p.endsWith('/') || p.startsWith('__MACOSX/') || p.split('/').includes('..')) continue;
    files[p.replace(/^\.?\//, '')] = b;
  }
  return files;
}

/** zip の最上位に1つだけフォルダがある場合は、それを取り除く */
function stripCommonRoot(files: Files): Files {
  const paths = Object.keys(files);
  const tops = new Set(paths.map((p) => p.split('/')[0]));
  if (tops.size === 1 && paths.every((p) => p.includes('/')) && !files['index.json']) {
    const root = [...tops][0] + '/';
    const next: Files = {};
    for (const p of paths) next[p.slice(root.length)] = files[p];
    return next;
  }
  return files;
}

function parseJson(b: Uint8Array): Json | undefined {
  try {
    return JSON.parse(strFromU8(b)) as Json;
  } catch {
    return undefined;
  }
}

// ---------- 値の判定 ----------

function norm(k: string): string {
  return k.toLowerCase().replace(/[_\-\s]/g, '');
}

export function toHex(v: Json): string | null {
  if (typeof v === 'string') {
    const m = v.trim().match(/^(?:#|0x)?([0-9a-f]{8}|[0-9a-f]{6})$/i);
    if (!m) return null;
    const h = m[1].length === 8 ? m[1].slice(2) : m[1]; // AARRGGBB → RRGGBB
    return '#' + h.toUpperCase();
  }
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffffffff) {
    // Flutter の Color.value（0xAARRGGBB）を想定
    return '#' + (v & 0xffffff).toString(16).padStart(6, '0').toUpperCase();
  }
  return null;
}

/** ISO 文字列・YYYY/MM/DD・エポック秒/ミリ秒・{year,month,day} を YYYY-MM-DD に */
export function toYMD(v: Json): string | null {
  const fmt = (y: number, m: number, d: number) =>
    // その月に無い日（2/31 など）は受け付けない
    y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= new Date(y, m, 0).getDate()
      ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      : null;
  if (typeof v === 'string') {
    const m = v.trim().match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
    if (m) return fmt(+m[1], +m[2], +m[3]);
    return null;
  }
  if (typeof v === 'number' && v > 1e8) {
    const ms = v > 1e11 ? v : v * 1000;
    const d = new Date(ms);
    return fmt(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const y = v.year ?? v.y;
    const mo = v.month ?? v.m;
    const d = v.day ?? v.d;
    if (typeof y === 'number' && typeof mo === 'number' && typeof d === 'number') return fmt(y, mo, d);
    // Firestore Timestamp {_seconds} / {seconds}
    const sec = v._seconds ?? v.seconds;
    if (typeof sec === 'number') return toYMD(sec);
  }
  return null;
}

export function guessKind(key: string, label: string): { kind: AnniversaryKind; title: string; repeatYearly: boolean } {
  const s = norm(key) + ' ' + label;
  if (/birth|誕生|生誕/.test(s)) return { kind: 'birthday', title: label || '誕生日', repeatYearly: true };
  if (/debut|デビュー|結成/.test(s)) return { kind: 'debut', title: label || 'デビュー記念日', repeatYearly: true };
  if (/oshistart|start|since|began|推し始|推しはじ|出会/.test(s)) return { kind: 'oshi-start', title: label || '推し始めた日', repeatYearly: true };
  if (/anniv|記念/.test(s)) return { kind: 'debut', title: label || '記念日', repeatYearly: true };
  return { kind: 'event', title: label || 'イベント', repeatYearly: false };
}

// ---------- 推し1人分の推測 ----------

function findName(obj: Json): string | null {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
  for (const want of NAME_KEYS) {
    for (const [k, v] of Object.entries(obj)) {
      if (norm(k) === want && typeof v === 'string' && v.trim()) return v.trim();
    }
  }
  return null;
}

function collectColors(node: Json, out: string[], keyHint = '') {
  if (Array.isArray(node)) {
    for (const x of node) collectColors(x, out, keyHint);
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) collectColors(v, out, norm(k));
    return;
  }
  if (/colou?r|カラー/.test(keyHint)) {
    const hex = toHex(node);
    if (hex && !out.includes(hex)) out.push(hex);
  }
}

function collectDates(node: Json, out: ImportedAnniversary[], key = '', parent: Json = null, root: Json = node) {
  if (Array.isArray(node)) {
    for (const x of node) collectDates(x, out, key, node, root);
    return;
  }
  const ymd = SKIP_KEYS_FOR_DATE.includes(norm(key)) ? null : toYMD(node);
  if (ymd && key) {
    // 推し本体の名前を記念日名と取り違えないよう、入れ子のオブジェクトの名前だけを使う
    const label = parent && parent !== root && typeof parent === 'object' && !Array.isArray(parent) ? findName(parent) ?? '' : '';
    const g = guessKind(key, label);
    const repeatFlag =
      parent && typeof parent === 'object' && !Array.isArray(parent)
        ? Object.entries(parent).find(([k]) => /repeat|yearly|annual|毎年/.test(norm(k)))?.[1]
        : undefined;
    const repeatYearly = typeof repeatFlag === 'boolean' ? repeatFlag : g.repeatYearly;
    if (!out.some((a) => a.date === ymd && a.title === g.title)) {
      out.push({ ...g, repeatYearly, date: ymd, include: true });
    }
    return;
  }
  if (node && typeof node === 'object' && !Array.isArray(node)) {
    for (const [k, v] of Object.entries(node)) collectDates(v, out, k, node, root);
  }
}

function pickPhoto(files: Files, paths: string[]) {
  const imgs = paths.filter((p) => IMAGE_RE.test(p));
  if (!imgs.length) return undefined;
  const best = imgs.find((p) => /avatar|icon|profile|main|thumb/i.test(p)) ?? imgs[0];
  return { path: best, bytes: files[best] };
}

export function guessOshi(sourceId: string, files: Files, paths: string[], warnings: string[]): ImportedOshi | null {
  const jsons = paths.filter((p) => p.endsWith('.json'));
  const merged: Json[] = [];
  for (const p of jsons) {
    const j = parseJson(files[p]);
    if (j !== undefined) merged.push(j);
  }
  if (!merged.length) return null;
  const root = merged[0];
  const name = findName(root) ?? merged.map(findName).find(Boolean) ?? null;
  const colors: string[] = [];
  merged.forEach((j) => collectColors(j, colors));
  const anniversaries: ImportedAnniversary[] = [];
  merged.forEach((j) => collectDates(j, anniversaries));
  if (!name) warnings.push(`ID ${sourceId.slice(0, 6)}… の名前が見つかりませんでした`);
  return {
    sourceId,
    name: name ?? '名前未設定',
    colors: colors.slice(0, 5),
    photo: pickPhoto(files, paths),
    anniversaries,
    include: true,
  };
}

// ---------- 形だけを取り出す ----------

export function shapeOf(node: Json, depth = 0): Json {
  if (depth > 8) return '…';
  if (Array.isArray(node)) return node.length ? [shapeOf(node[0], depth + 1), `(${node.length}件)`] : [];
  if (node && typeof node === 'object') {
    const o: Record<string, Json> = {};
    for (const [k, v] of Object.entries(node)) o[k] = shapeOf(v, depth + 1);
    return o;
  }
  if (typeof node === 'string') {
    if (toYMD(node)) return '<日付>';
    if (toHex(node)) return '<色>';
    return `<文字${node.length}>`;
  }
  if (typeof node === 'number') return toHex(node) && node > 0xffffff ? '<数値:色?>' : '<数値>';
  return node === null ? null : '<真偽>';
}

function buildShape(files: Files, idMap: Map<string, string>): string {
  const masked: Record<string, Json> = {};
  for (const p of Object.keys(files).sort()) {
    let mp = p;
    idMap.forEach((alias, id) => (mp = mp.split(id).join(alias)));
    if (p.endsWith('.json')) {
      const j = parseJson(files[p]);
      masked[mp] = j === undefined ? '<読めないJSON>' : shapeOf(j);
    } else {
      masked[mp] = `<ファイル ${files[p].length}バイト>`;
    }
  }
  return JSON.stringify(masked, null, 1);
}

// ---------- 入口 ----------

export function importOshibana(zipBytes: Uint8Array): ImportResult {
  const files = stripCommonRoot(unzip(zipBytes));
  const warnings: string[] = [];
  const index = files['index.json'] ? parseJson(files['index.json']) : undefined;
  const isOshibana = !!index && typeof index === 'object' && !Array.isArray(index) && 'oshiIds' in index;

  const oshiIds: string[] =
    isOshibana && Array.isArray((index as Record<string, Json>).oshiIds)
      ? ((index as Record<string, Json>).oshiIds as Json[]).filter((x): x is string => typeof x === 'string')
      : [];

  // ID を「推し1」などに置き換えて、形の共有時に ID が漏れないようにする
  const idMap = new Map<string, string>();
  oshiIds.forEach((id, i) => idMap.set(id, `推し${i + 1}`));
  for (const key of ['galleryIds', 'galleryItemIds', 'groupIds'] as const) {
    const arr = isOshibana ? (index as Record<string, Json>)[key] : null;
    if (Array.isArray(arr)) arr.forEach((id, i) => typeof id === 'string' && idMap.set(id, `${key}${i + 1}`));
  }

  const oshis: ImportedOshi[] = [];
  const paths = Object.keys(files);
  for (const id of oshiIds) {
    const mine = paths.filter((p) => p.split('/').some((seg) => seg === id || seg.startsWith(id + '.')));
    if (!mine.length) {
      warnings.push(`推し${oshiIds.indexOf(id) + 1}のデータが見つかりませんでした`);
      continue;
    }
    const o = guessOshi(id, files, mine, warnings);
    if (o) oshis.push(o);
  }

  // 目次に推しがないが、推しらしいフォルダがある場合の予備
  if (!oshis.length) {
    const dirs = new Set(paths.filter((p) => /^oshis?\//i.test(p)).map((p) => p.split('/').slice(0, 2).join('/')));
    for (const d of dirs) {
      const mine = paths.filter((p) => p.startsWith(d + '/') || p.startsWith(d + '.'));
      const o = guessOshi(d.split('/')[1].replace(/\.json$/, ''), files, mine, warnings);
      if (o) oshis.push(o);
    }
  }

  if (!isOshibana) warnings.push('Oshibana の書き出しファイルではない可能性があります');
  else if (!oshiIds.length && !oshis.length) warnings.push('このファイルには推しが登録されていません');

  return { isOshibana, oshis, warnings, shape: buildShape(files, idMap) };
}
