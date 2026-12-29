// iPhone の3D（expo-gl）に渡す画像の決まり（画面から切り離した計算。node --test で確認）。
// expo-gl は「file:// で始まる JPEG か PNG」だけを自分で読む。それ以外は空のまま iPhone の描画に渡り、
// アプリごと落ちる（JavaScript の例外にはならない）ので、渡す前に必ずここを通す。

/** 端末のファイルの場所を file:// の形にする（画面を写した画像は「/private/…」の形で返ってくる） */
export function glFileUri(uri: string): string {
  const u = uri.startsWith('/') ? `file://${encodeURI(uri)}` : uri;
  // expo-gl は + を空白に読み替えてしまう
  return u.startsWith('file://') ? u.replace(/\+/g, '%2B') : u;
}

export type ImageHead = { width: number; height: number };

const JPEG_SIZE = new Set([0xc0, 0xc1, 0xc2]);
/** ファイルの先頭から大きさを読む。expo-gl が読めない形式（HEIC・WebP など）や、途中で切れたファイルは null */
export function imageHead(b: Uint8Array): ImageHead | null {
  const u16 = (i: number) => (b[i] << 8) | b[i + 1];
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const width = u16(16) * 65536 + u16(18);
    const height = u16(20) * 65536 + u16(22);
    return width && height ? { width, height } : null;
  }
  if (b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const mark = b[i + 1];
    if (mark === 0xff) {
      i++;
      continue;
    }
    if (JPEG_SIZE.has(mark)) {
      const height = u16(i + 5);
      const width = u16(i + 7);
      return width && height ? { width, height } : null;
    }
    // 大きさの前に絵の中身が来たら、読める形ではない
    if (mark === 0xda || mark === 0xd9) return null;
    i += 2 + u16(i + 2);
  }
  return null;
}

type Upload = (...args: unknown[]) => unknown;
type Uploads = { texImage2D: Upload; texSubImage2D: Upload };

/**
 * 画像ファイルを描画に渡す直前に、読めるかをもう一度確かめる。読めなければその1枚を渡さず、onSkip で知らせる（呼び出し側で代わりの絵にする）。
 * 読み込んだあとにファイルが消えることと、眺める画面が同じ画像を読み直すことがあるため。
 */
export function guardUploads(gl: Uploads, readable: (uri: string, width: number, height: number) => boolean, onSkip: (uri: string) => void) {
  for (const name of ['texImage2D', 'texSubImage2D'] as const) {
    const send = gl[name];
    gl[name] = function (this: unknown, ...args: unknown[]) {
      const uri = (args[args.length - 1] as { localUri?: unknown } | null | undefined)?.localUri;
      // three は幅・高さ・形式・型・画像の順に渡す
      const [w, h] = args.slice(-5, -3).map(Number);
      if (typeof uri === 'string' && !(uri.startsWith('file://') && readable(uri, w, h))) {
        onSkip(uri);
        return undefined;
      }
      return send.apply(gl, args);
    };
  }
}
