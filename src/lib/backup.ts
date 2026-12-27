import { Directory, File, Paths } from 'expo-file-system';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

import { fileUris } from './backup-uris';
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
  const files: Record<string, Uint8Array> = {};
  const map: Record<string, { entry: string; widget: boolean }> = {};
  let n = 0;
  for (const uri of fileUris(json)) {
    try {
      const f = new File(uri);
      if (!f.exists) continue;
      const entry = `files/${n++}-${f.name}`;
      files[entry] = await f.bytes();
      map[uri] = { entry, widget: uri.includes(APP_GROUP) };
    } catch {
      // 読めない写真は飛ばす
    }
  }
  files[DATA_ENTRY] = strToU8(JSON.stringify({ kind: MARK, version: 1, createdAt: new Date().toISOString(), data, files: map }));
  const zipped = zipSync(files, { level: 0 });
  const d = new Date();
  const name = `oshibiyori-backup-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.zip`;
  const out = new File(Paths.cache, name);
  if (out.exists) out.delete();
  await out.write(zipped);
  return { uri: out.uri, photos: Object.keys(map).length };
}

/** unreadable: AVIF で、JPEG にできなかったので書かなかった写真の枚数（記録の行は残す。写真は出ない） */
export type BackupInfo = { data: AppData; createdAt: string; photos: number; apply: () => Promise<{ data: AppData; unreadable: number }> };

/** zip を読んで中身を確認する（まだ書き戻さない） */
export async function readBackup(uri: string): Promise<BackupInfo> {
  const all = unzipSync(await new File(uri).bytes());
  const head = all[DATA_ENTRY];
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
      for (const [oldUri, { entry, widget }] of Object.entries(meta.files)) {
        const bytes = all[entry];
        if (!bytes) continue;
        const dir = widget && wdir ? wdir : photosDir();
        const f = new File(dir, entry.replace(/^files\/\d+-/, 'r-'));
        if (f.exists) f.delete();
        // AVIF は JPEG にしてから置く（expo-image が古い libavif で開かないように）。できなければ書かない
        if (!(await writeImageBytes(f, bytes))) {
          unreadable++;
          continue;
        }
        json = json.split(oldUri).join(f.uri);
      }
      const restored = JSON.parse(json) as AppData;
      // ガチャの数（天井の回数など）が欠けたり壊れたりしていても動くように整える
      if (restored.gacha != null) restored.gacha = normalizeGachaState(restored.gacha);
      return { data: restored, unreadable };
    },
  };
}
