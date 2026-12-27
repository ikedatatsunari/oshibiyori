// できた app.ipa の中の画像の部品を調べる。libwebp が 1.3.2 より古ければ失敗にする（CVE-2023-4863）。
// Podfile.lock ではなく、アプリの中の実物（アプリ本体・Frameworks・PlugIns の中の実行ファイル）を見る。
//   node scripts/check-ipa-libs.mjs <app.ipa> [--static-libs <ビルドの作業フォルダ>]
// 部品がアプリ本体に組み込まれて名前（シンボル）が消えているときは、同じビルドで作った libwebp*.a の版を読む。
// 版が読めないときも失敗にする（分からないまま通さない）。
import { execFileSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, readSync, readdirSync, rmSync, statSync } from 'node:fs';
import { Buffer } from 'node:buffer';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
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
    let stripped = [];
    for (const b of bins) {
      const name = b.slice(dir.length + 1);
      const body = readFileSync(b).toString('latin1');
      if (body.includes(DAV1D_MARK)) notes.push(`libdav1d（またはそれを使う部分）: ${name}`);
      if (body.includes(AVIF_MARK)) notes.push(`libavif（またはそれを使う部分）: ${name}`);
      if (!WEBP_MARKS.every((m) => body.includes(m))) continue;
      const v = readVersion(objdump, nm, b);
      if (!v) {
        stripped.push(name);
        continue;
      }
      notes.push(`libwebp ${versionString(v)}: ${name}`);
      if (isOlder(v)) problems.push(`libwebp ${versionString(v)} は ${versionString(MIN_LIBWEBP)} より古い: ${name}`);
    }
    if (stripped.length) {
      // アプリ本体に組み込まれて名前が消えている。同じビルドで作った libwebp の静的ライブラリの版を読む
      const libs = staticLibsDir ? walk(staticLibsDir).filter((p) => /\/(?:lib)?libwebp[^/]*\.a$/.test(p)) : [];
      if (!libs.length) problems.push(`libwebp は入っていますが、版を読めませんでした（ビルドの作業フォルダに libwebp の .a がない）: ${stripped.join(', ')}`);
      for (const lib of libs) {
        const v = readVersion(objdump, nm, lib);
        if (!v) {
          problems.push(`libwebp の版を読めませんでした: ${lib}`);
          continue;
        }
        notes.push(`libwebp ${versionString(v)}（${stripped.join(', ')} に組み込み。版は ${lib.split('/').slice(-2).join('/')} から）`);
        if (isOlder(v)) problems.push(`libwebp ${versionString(v)} は ${versionString(MIN_LIBWEBP)} より古い: ${lib}`);
      }
    }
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
