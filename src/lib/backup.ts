import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { strFromU8, strToU8 } from 'fflate';

import { fileUris } from './backup-uris';
import { readZip, writeZip } from './backup-zip';
import { APP_GROUP } from './config';
import { normalizeGachaState } from './gacha/engine';
import { writeImageBytes } from './safe-image';
import type { AppData } from './types';

/**
 * バックアップ: アプリのデータ（JSON）と、そこから参照している写真・画像を1つの zip にまとめる。
 * 復元時は写真を新しい場所に書き戻し、データ内のパスを付け替える（機種変更でも使える）。
 */
const DATA_ENTRY = 'oshibiyori.json';
const MARK = 'oshibiyori-backup';

function widgetDir(): Directory | null {
  const c = Paths.appleSharedContainers?.[APP_GROUP];
  if (!c) return null;
  const d = new Directory(c, 'widget');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

function photosDir(): Directory {
  const d = new Directory(Paths.document, 'photos');
  if (!d.exists) d.create({ intermediates: true });
  return d;
}


export async function createBackup(data: AppData): Promise<{ uri: string; photos: number }> {
  const json = JSON.stringify(data);
  const map: Record<string, { entry: string; widget: boolean }> = {};
  const d = new Date();
  const name = `oshibiyori-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.zip`;
  const out = new File(Paths.cache, name);
  if (out.exists) out.delete();
  out.create();
  // 写真を1枚ずつ読んで、そのまま zip に書き足す（全部をメモリに載せない）
  async function* entries() {
    let n = 0;
    for (const uri of fileUris(json)) {
      let bytes: Uint8Array;
      let fname: string;
      try {
        const f = new File(uri);
        if (!f.exists) continue;
        fname = f.name;
        bytes = await f.bytes();
      } catch {
        continue; // 読めない写真は飛ばす
      }
      const entry = `files/${n++}-${fname}`;
      map[uri] = { entry, widget: uri.includes(APP_GROUP) };
      yield { name: entry, bytes };
    }
    // データは最後に（写真の対応表をいっしょに入れるため）
    yield { name: DATA_ENTRY, bytes: strToU8(JSON.stringify({ kind: MARK, version: 1, createdAt: new Date().toISOString(), data, files: map })) };
  }
  const h = out.open(FileMode.WriteOnly);
  try {
    await writeZip(entries(), (chunk) => h.writeBytesSync(chunk));
  } finally {
    h.close();
  }
  return { uri: out.uri, photos: Object.keys(map).length };
}

/** zip を開いて少しずつ読む */
async function eachEntry(uri: string, onEntry: (name: string, bytes: Uint8Array) => void | Promise<void>, keep?: (name: string) => boolean) {
  const h = new File(uri).open(FileMode.ReadOnly);
  try {
    await readZip((n) => h.readBytesSync(n), onEntry, keep);
  } finally {
    h.close();
  }
}

/** unreadable: AVIF で、JPEG にできなかったので書かなかった写真の枚数（記録の行は残す。写真は出ない） */
export type BackupInfo = { data: AppData; createdAt: string; photos: number; apply: () => Promise<{ data: AppData; unreadable: number }> };

/** zip を読んで中身を確認する（まだ書き戻さない） */
export async function readBackup(uri: string): Promise<BackupInfo> {
  // まずデータだけを読む（写真は読み飛ばす。書き戻すときにもう一度1枚ずつ読む）
  let head: Uint8Array | undefined;
  await eachEntry(uri, (name, bytes) => {
    if (name === DATA_ENTRY) head = bytes;
  }, (name) => name === DATA_ENTRY);
  if (!head) throw new Error('推し日和のバックアップではありません');
  const meta = JSON.parse(strFromU8(head)) as { kind: string; createdAt: string; data: AppData; files: Record<string, { entry: string; widget: boolean }> };
  if (meta.kind !== MARK || !meta.data?.oshis) throw new Error('推し日和のバックアップではありません');
  return {
    data: meta.data,
    createdAt: meta.createdAt,
    photos: Object.keys(meta.files).length,
    apply: async () => {
      let json = JSON.stringify(meta.data);
      const wdir = widgetDir();
      let unreadable = 0;
      const byEntry = new Map(Object.entries(meta.files).map(([oldUri, v]) => [v.entry, { oldUri, widget: v.widget }]));
      // 写真を1枚ずつ読んで書き戻す
      await eachEntry(
        uri,
        async (entry, bytes) => {
          const hit = byEntry.get(entry);
          if (!hit) return;
          const dir = hit.widget && wdir ? wdir : photosDir();
          const f = new File(dir, entry.replace(/^files\/\d+-/, 'r-'));
          if (f.exists) f.delete();
          // AVIF は JPEG にしてから置く（expo-image が古い libavif で開かないように）。できなければ書かない
          if (!(await writeImageBytes(f, bytes))) {
            unreadable++;
            return;
          }
          json = json.split(hit.oldUri).join(f.uri);
        },
        (entry) => byEntry.has(entry),
      );
      const restored = JSON.parse(json) as AppData;
      // ガチャの数（天井の回数など）が欠けたり壊れたりしていても動くように整える
      if (restored.gacha != null) restored.gacha = normalizeGachaState(restored.gacha);
      return { data: restored, unreadable };
    },
  };
}
