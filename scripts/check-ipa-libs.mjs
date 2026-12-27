// できた app.ipa の中の画像の部品を調べる。libwebp が 1.3.2 より古ければ失敗にする（CVE-2023-4863）。
// Podfile.lock ではなく、アプリの中の実物（アプリ本体・Frameworks・PlugIns の中の実行ファイル）を見る。
//   node scripts/check-ipa-libs.mjs <app.ipa> [--static-libs <ビルドの作業フォルダ>]
// 部品がアプリ本体に組み込まれて名前（シンボル）が消えているときは、
//   1. アプリ本体のコードから、版を返す小さな関数の形を探す（使われない関数はリンクで消えるので、ないこともある）
//   2. 同じビルドで作った libwebp*.a の版を読み、その .a の関数のコードがアプリ本体の中に同じバイトであるかを数える
//      （.a が今回のアプリに入った物で、ほかの古い libwebp ではないことを、アプリの中身で確かめる）
// 版が読めないとき・コードが一致しないときも失敗にする（分からないまま通さない）。
import { execFileSync } from 'node:child_process';
import { closeSync, lstatSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { arMembers, parseMachO, stableFunctions, textOf, versionFunctions } from './macho.mjs';

export const MIN_LIBWEBP = [1, 3, 2];
const VERSION_SYMBOLS = ['_WebPGetDecoderVersion', '_WebPGetEncoderVersion', '_WebPGetDemuxVersion', '_WebPGetMuxVersion'];
/** libwebp の VP8 デコーダーにだけある文。これがあれば、その実行ファイルに libwebp が入っている */
const WEBP_MARKS = ['Truncated header.', 'Incorrect keyframe parameters.'];
const DAV1D_MARK = 'dav1d_data_wrap_internal';
const AVIF_MARK = 'avifDecoderParse';

/** libwebp の版の関数（例: mov w0, #0x100 / movk w0, #0x1, lsl #16 / ret）の逆アセンブルから版を読む。読めなければ null */
export function versionFromDisassembly(text) {
  let value = null;
  for (const line of text.split('\n')) {
    const m = line.match(/\b(movz?|movk|orr)\s+w0,\s*(?:wzr,\s*)?#(0x[0-9a-f]+|\d+)(?:,\s*lsl\s*#(\d+))?/i);
    if (!m) continue;
    const imm = Number(m[2]) * 2 ** Number(m[3] ?? 0);
    value = m[1].toLowerCase() === 'movk' ? ((value ?? 0) & ~(0xffff * 2 ** Number(m[3] ?? 0))) + imm : imm;
  }
  if (value === null || value <= 0 || value > 0xffffff) return null;
  return [value >> 16, (value >> 8) & 0xff, value & 0xff];
}

export const versionString = (v) => v.join('.');
export const isOlder = (v, min = MIN_LIBWEBP) => {
  for (let i = 0; i < 3; i++) if (v[i] !== min[i]) return v[i] < min[i];
  return false;
};

const MACHO = new Set(['feedfacf', 'cffaedfe', 'feedface', 'cefaedfe', 'cafebabe', 'bebafeca']);
function isMachO(path) {
  const fd = openSync(path, 'r');
  try {
    const b = Buffer.alloc(4);
    return readSync(fd, b, 0, 4, 0) === 4 && MACHO.has(b.toString('hex'));
  } finally {
    closeSync(fd);
  }
}

/** フォルダの中のファイル。リンク（指す先のないものも）はたどらず、読めない所は飛ばす */
export function walk(dir, out = []) {
  let names = [];
  try {
    names = readdirSync(dir);
  } catch {
    return out;
  }
  for (const name of names) {
    const p = join(dir, name);
    let st;
    try {
      st = lstatSync(p);
    } catch {
      continue;
    }
    if (st.isSymbolicLink()) continue;
    if (st.isDirectory()) walk(p, out);
    else if (st.isFile()) out.push(p);
  }
  return out;
}

/** Xcode の Mac でも、ふつうの Linux でも動く道具を探す */
function tool(names) {
  for (const n of names) {
    try {
      execFileSync(n[0], [...n.slice(1), '--version'], { stdio: 'ignore' });
      return n;
    } catch {}
  }
  throw new Error(`道具が見つかりません: ${names.map((n) => n.join(' ')).join(' / ')}`);
}

function readVersion(objdump, nm, file) {
  const defined = execFileSync(nm[0], [...nm.slice(1), '--defined-only', '-j', file], { encoding: 'utf8', maxBuffer: 256 << 20 }).split('\n');
  const found = VERSION_SYMBOLS.filter((s) => defined.includes(s));
  if (!found.length) return null;
  const versions = found.map((s) => {
    const text = execFileSync(objdump[0], [...objdump.slice(1), `--disassemble-symbols=${s}`, file], { encoding: 'utf8', maxBuffer: 256 << 20 });
    const v = versionFromDisassembly(text);
    if (!v) throw new Error(`${s} の版を読めませんでした: ${file}`);
    return v;
  });
  // いちばん古い版を、そのファイルの版とする
  return versions.reduce((a, b) => (isOlder(b, a) ? b : a));
}

/** 版を返す関数の形から読んだ値のうち、libwebp の版らしいもの（1.x.y） */
const webpLike = (v) => v >> 16 === 1 && ((v >> 8) & 0xff) < 32;
const toVersion = (v) => [v >> 16, (v >> 8) & 0xff, v & 0xff];
/**
 * .a の関数のうち、アプリ本体の中に同じバイトで見つかった数がこれ以上で、かつ8割以上なら、その .a が入っていると見る。
 * 同じビルドで作った .a なら、ほぼ全部が一致する（リンクで消えた関数の分だけ減る）
 */
export const MIN_TIE = 10;
export function tiedEnough(matched, candidates) {
  return candidates > 0 && matched >= Math.min(MIN_TIE, candidates) && matched * 5 >= candidates * 4;
}

/** 名前の消えた実行ファイルに入っている libwebp を、コードの形と、同じビルドの .a との一致で確かめる */
function checkStripped(root, stripped, staticLibsDir, objdump, nm, notes, problems) {
  const label = (b) => b.slice(root.length + 1);
  const texts = new Map(stripped.map((b) => [b, textOf(parseMachO(readFileSync(b))) ?? Buffer.alloc(0)]));
  // 1. 版を返す小さな関数がリンクで消えずに残っていれば、そこから読む（古い版が残っていれば失敗）
  for (const [b, text] of texts) {
    for (const [v, n] of versionFunctions(text)) {
      if (!webpLike(v) || n < 2) continue;
      notes.push(`libwebp ${versionString(toVersion(v))} らしい版の関数が${n}個: ${label(b)}`);
      if (isOlder(toVersion(v))) problems.push(`libwebp ${versionString(toVersion(v))} らしい古い版の関数が残っています: ${label(b)}`);
    }
  }
  // 2. 同じビルドで作った libwebp の .a の版と、その関数のコードがアプリの中にあるか
  const libs = staticLibsDir ? walk(staticLibsDir).filter((p) => /\/(?:lib)?libwebp[^/]*\.a$/.test(p)) : [];
  if (!libs.length) {
    problems.push(`libwebp は入っていますが、版を読めませんでした（ビルドの作業フォルダに libwebp の .a がない）: ${stripped.map(label).join(', ')}`);
    return;
  }
  const funcs = [];
  for (const lib of libs) {
    const v = readVersion(objdump, nm, lib);
    if (!v) {
      problems.push(`libwebp の版を読めませんでした: ${lib}`);
      continue;
    }
    notes.push(`libwebp ${versionString(v)}: ${lib.split('/').slice(-2).join('/')}（同じビルドで作った部品）`);
    if (isOlder(v)) problems.push(`libwebp ${versionString(v)} は ${versionString(MIN_LIBWEBP)} より古い: ${lib}`);
    for (const m of arMembers(readFileSync(lib))) {
      const obj = parseMachO(m.data);
      if (obj) funcs.push(...stableFunctions(obj));
    }
  }
  const unique = [...new Map(funcs.map((f) => [f.toString('hex'), f])).values()];
  for (const [b, text] of texts) {
    const matched = unique.filter((f) => text.indexOf(f) >= 0).length;
    if (tiedEnough(matched, unique.length)) notes.push(`${label(b)} の中の libwebp は、その部品と同じコード（関数 ${matched}/${unique.length} 個が一致）`);
    else problems.push(`${label(b)} の中の libwebp のコードが、同じビルドの libwebp の部品と一致しません（関数 ${matched}/${unique.length} 個）。別の libwebp が入っているかもしれません`);
  }
}

export function checkIpa(ipa, staticLibsDir) {
  const objdump = tool([['llvm-objdump'], ['xcrun', 'llvm-objdump'], ['objdump']]);
  const nm = tool([['llvm-nm'], ['xcrun', 'llvm-nm'], ['nm']]);
  const dir = mkdtempSync(join(tmpdir(), 'ipa-libs-'));
  const problems = [];
  const notes = [];
  try {
    execFileSync('unzip', ['-q', ipa, '-d', dir]);
    const bins = walk(join(dir, 'Payload')).filter(isMachO);
    if (!bins.length) problems.push('ipa の中に実行ファイルが見つかりません');
    const stripped = [];
    for (const b of bins) {
      const name = b.slice(dir.length + 1);
      const body = readFileSync(b).toString('latin1');
      if (body.includes(DAV1D_MARK)) notes.push(`libdav1d（またはそれを使う部分）: ${name}`);
      if (body.includes(AVIF_MARK)) notes.push(`libavif（またはそれを使う部分）: ${name}`);
      if (!WEBP_MARKS.every((m) => body.includes(m))) continue;
      const v = readVersion(objdump, nm, b);
      if (!v) {
        stripped.push(b);
        continue;
      }
      notes.push(`libwebp ${versionString(v)}: ${name}`);
      if (isOlder(v)) problems.push(`libwebp ${versionString(v)} は ${versionString(MIN_LIBWEBP)} より古い: ${name}`);
    }
    if (stripped.length) checkStripped(dir, stripped, staticLibsDir, objdump, nm, notes, problems);
    if (!notes.some((n) => n.startsWith('libwebp')) && !problems.length) notes.push('libwebp は入っていません');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return { problems, notes };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [ipa, ...rest] = process.argv.slice(2);
  const i = rest.indexOf('--static-libs');
  const staticLibs = i >= 0 ? rest[i + 1] : undefined;
  if (!ipa) {
    console.error('使い方: node scripts/check-ipa-libs.mjs <app.ipa> [--static-libs <フォルダ>]');
    process.exit(2);
  }
  let result;
  try {
    result = checkIpa(ipa, staticLibs);
  } catch (e) {
    console.error(`確認できませんでした: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
  for (const n of result.notes) console.log(n);
  for (const p of result.problems) console.error(`NG: ${p}`);
  if (result.problems.length) process.exit(1);
  console.log(`OK: libwebp は ${versionString(MIN_LIBWEBP)} 以上（または入っていない）`);
}
