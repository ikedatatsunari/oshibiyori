// Mach-O（iPhone の実行ファイル）と ar（.a の静的ライブラリ）を、外の道具なしで読む小さな部品。
// check-ipa-libs.mjs が、名前の消えたアプリ本体の中に、同じビルドで作った libwebp のコードがあるかを調べるのに使う。

const MH_MAGIC_64 = 0xfeedfacf;
const FAT_MAGIC = 0xcafebabe;
const CPU_ARM64 = 0x0100000c;
const LC_SEGMENT_64 = 0x19;
const LC_SYMTAB = 0x2;
const N_TYPE = 0x0e;
const N_SECT = 0x0e;
const N_STAB = 0xe0;

/** 太った（複数の CPU 用の）ファイルなら arm64 の部分を、そうでなければそのまま返す。Mach-O でなければ null */
export function arm64Slice(buf) {
  if (buf.length < 8) return null;
  if (buf.readUInt32BE(0) === FAT_MAGIC) {
    const n = buf.readUInt32BE(4);
    for (let i = 0; i < n; i++) {
      const at = 8 + i * 20;
      if (buf.readUInt32BE(at) === CPU_ARM64) {
        const off = buf.readUInt32BE(at + 8);
        const size = buf.readUInt32BE(at + 12);
        return buf.subarray(off, off + size);
      }
    }
    return null;
  }
  return buf.readUInt32LE(0) === MH_MAGIC_64 ? buf : null;
}

const cstr = (buf, at, max) => {
  const end = buf.indexOf(0, at);
  return buf.toString('latin1', at, end < 0 || end > at + max ? at + max : end);
};

/** 64ビットの Mach-O の節（section）と記号（symbol）。section の番号は 1 から */
export function parseMachO(buf) {
  const m = arm64Slice(buf);
  if (!m) return null;
  const ncmds = m.readUInt32LE(16);
  const sections = [];
  let symtab = null;
  let at = 32;
  for (let i = 0; i < ncmds && at + 8 <= m.length; i++) {
    const cmd = m.readUInt32LE(at);
    const size = m.readUInt32LE(at + 4);
    if (cmd === LC_SEGMENT_64) {
      const nsects = m.readUInt32LE(at + 64);
      for (let s = 0; s < nsects; s++) {
        const p = at + 72 + s * 80;
        sections.push({
          sect: cstr(m, p, 16),
          seg: cstr(m, p + 16, 16),
          addr: Number(m.readBigUInt64LE(p + 32)),
          size: Number(m.readBigUInt64LE(p + 40)),
          offset: m.readUInt32LE(p + 48),
          reloff: m.readUInt32LE(p + 56),
          nreloc: m.readUInt32LE(p + 60),
        });
      }
    } else if (cmd === LC_SYMTAB) {
      symtab = { symoff: m.readUInt32LE(at + 8), nsyms: m.readUInt32LE(at + 12), stroff: m.readUInt32LE(at + 16) };
    }
    if (size <= 0) break;
    at += size;
  }
  const symbols = [];
  if (symtab) {
    for (let i = 0; i < symtab.nsyms; i++) {
      const p = symtab.symoff + i * 16;
      if (p + 16 > m.length) break;
      const type = m[p + 4];
      if (type & N_STAB || (type & N_TYPE) !== N_SECT) continue;
      symbols.push({ name: cstr(m, symtab.stroff + m.readUInt32LE(p), 512), sect: m[p + 5], value: Number(m.readBigUInt64LE(p + 8)) });
    }
  }
  return { buf: m, sections, symbols };
}

/** __TEXT,__text の中身 */
export function textOf(macho) {
  const s = macho.sections.find((x) => x.seg === '__TEXT' && x.sect === '__text');
  return s ? macho.buf.subarray(s.offset, s.offset + s.size) : null;
}

/** ar（.a）の中の各ファイル（BSD の長い名前 #1/n にも対応） */
export function arMembers(buf) {
  if (buf.toString('latin1', 0, 8) !== '!<arch>\n') return [];
  const out = [];
  let at = 8;
  while (at + 60 <= buf.length) {
    let name = buf.toString('latin1', at, at + 16).trim();
    const size = parseInt(buf.toString('latin1', at + 48, at + 58).trim(), 10);
    if (!Number.isFinite(size)) break;
    let start = at + 60;
    let len = size;
    const long = name.match(/^#1\/(\d+)$/);
    if (long) {
      const n = Number(long[1]);
      name = cstr(buf, start, n);
      start += n;
      len -= n;
    }
    out.push({ name, data: buf.subarray(start, start + len) });
    at += 60 + size + (size % 2);
  }
  return out;
}

/**
 * 置き換え（リロケーション）を含まない関数のコード。リンクしてもバイトが変わらないので、アプリ本体の中から探せる。
 * minBytes より短いものは、ほかの部品と偶然そろうことがあるので使わない
 */
export function stableFunctions(obj, minBytes = 48) {
  const idx = obj.sections.findIndex((x) => x.seg === '__TEXT' && x.sect === '__text');
  if (idx < 0) return [];
  const s = obj.sections[idx];
  const relocs = [];
  for (let i = 0; i < s.nreloc; i++) relocs.push(obj.buf.readInt32LE(s.reloff + i * 8) & 0x00ffffff);
  const starts = [...new Set(obj.symbols.filter((y) => y.sect === idx + 1).map((y) => y.value - s.addr))].filter((v) => v >= 0 && v < s.size).sort((a, b) => a - b);
  const out = [];
  starts.forEach((from, i) => {
    const to = starts[i + 1] ?? s.size;
    if (to - from < minBytes) return;
    if (relocs.some((r) => r >= from && r < to)) return;
    out.push(obj.buf.subarray(s.offset + from, s.offset + to));
  });
  return out;
}

/**
 * 版を返す小さな関数（mov w0, #下位 / movk w0, #上位, lsl #16 / ret）を、名前なしでコードから探す。
 * libwebp は WebPGetDecoderVersion などがこの形。見つかった値（0x010600 のような数）と、その数を返す
 */
export function versionFunctions(text) {
  const found = new Map();
  for (let at = 0; at + 12 <= text.length; at += 4) {
    if (text.readUInt32LE(at + 8) !== 0xd65f03c0) continue;
    const a = text.readUInt32LE(at);
    const b = text.readUInt32LE(at + 4);
    if ((a & 0xffe0001f) !== 0x52800000 || (b & 0xffe0001f) !== 0x72a00000) continue;
    const v = (((b >>> 5) & 0xffff) << 16) | ((a >>> 5) & 0xffff);
    found.set(v, (found.get(v) ?? 0) + 1);
  }
  return found;
}
