// 外から来る画像のうち AVIF を、expo-image（中の libavif）に渡す前に JPEG にする。
// JPEG にするのは expo-image-manipulator。端末の中のファイルは iOS 標準の読み込み（CGImageSource / UIImage）で開き、
// SDWebImage や libavif は通らない（node_modules/expo-image-manipulator/ios/ImageManipulatorUtils.swift の loadImage）。
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { APP_GROUP } from './config';
import { isAvif, READ_LIMIT } from './image-format';

/** ファイルの先頭（最大 READ_LIMIT バイト）と、ファイル全体の大きさを読む。読めなければ null */
function readHead(file: File): { head: Uint8Array; size: number } | null {
  let handle: ReturnType<File['open']> | null = null;
  try {
    handle = file.open(FileMode.ReadOnly);
    const size = handle.size ?? file.size;
    return { head: handle.readBytesSync(READ_LIMIT), size };
  } catch {
    return null;
  } finally {
    try {
      handle?.close();
    } catch {}
  }
}

/** 端末の中のファイルが AVIF か */
export function isAvifFile(uri: string): boolean {
  if (!uri.startsWith('file:')) return false;
  const r = readHead(new File(uri));
  return !!r && isAvif(r.head, r.size);
}

/** iOS 標準の読み込みで開いて JPEG にする。開けなければ null */
async function toJpeg(uri: string): Promise<string | null> {
  try {
    const ref = await ImageManipulator.manipulate(uri).renderAsync();
    const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
    return out.uri;
  } catch {
    return null;
  }
}

/** 選んだ写真が AVIF なら JPEG にした一時ファイルを返す。それ以外はそのまま。JPEG にできなければ null */
export async function safePickedImage(uri: string): Promise<string | null> {
  return isAvifFile(uri) ? toJpeg(uri) : uri;
}

/**
 * AVIF のバイト列を、同じ場所に JPEG として置く。置けたら true。
 * 置けなかったときは何も書かない（AVIF のまま置くと、あとで expo-image が libavif で開いてしまう）。
 */
export async function writeImageBytes(dest: File, bytes: Uint8Array): Promise<boolean> {
  if (!isAvif(bytes.subarray(0, READ_LIMIT), bytes.length)) {
    await dest.write(bytes);
    return true;
  }
  const tmp = new File(Paths.cache, `avif-${Date.now()}-${Math.random().toString(36).slice(2)}.avif`);
  try {
    await tmp.write(bytes);
    const jpg = await toJpeg(tmp.uri);
    if (!jpg) return false;
    await new File(jpg).move(dest, { overwrite: true });
    return true;
  } finally {
    try {
      if (tmp.exists) tmp.delete();
    } catch {}
  }
}

const photoDirs = (): Directory[] => {
  const dirs = [new Directory(Paths.document, 'photos')];
  const container = Paths.appleSharedContainers?.[APP_GROUP];
  if (container) dirs.push(new Directory(container, 'widget'));
  return dirs.filter((d) => d.exists);
};

/**
 * すでに端末に入っている写真のうち AVIF のものを、同じ場所で JPEG にする（起動のたびに1回。名前は変えないので記録はそのまま）。
 * JPEG にできなかった写真は、expo-image が開かないように名前の後ろに .blocked を足して残す（記録の行は消さない。写真は出なくなる）。
 * 戻り値は、JPEG にした枚数と、出せなくなった枚数。
 */
export async function convertStoredAvif(): Promise<{ converted: number; blocked: number }> {
  let converted = 0;
  let blocked = 0;
  for (const dir of photoDirs()) {
    for (const entry of dir.list()) {
      if (!(entry instanceof File) || entry.name.endsWith('.blocked') || !isAvifFile(entry.uri)) continue;
      const jpg = await toJpeg(entry.uri);
      if (jpg) {
        // 上書きで置き換える（先に消すと、置けなかったときに写真が失われる）
        await new File(jpg).move(new File(dir, entry.name), { overwrite: true });
        converted++;
      } else {
        await entry.move(new File(dir, `${entry.name}.blocked`));
        blocked++;
      }
    }
  }
  return { converted, blocked };
}
