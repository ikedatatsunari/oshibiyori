import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { APP_GROUP } from './config';

/**
 * 写真はシステムのピッカーで選ぶ（写真ライブラリ全体へのアクセス許可は求めない）。
 * 戻り値はピッカーの一時ファイル URI。キャンセル時は null。
 */
export async function pickPhoto(square = true): Promise<string | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: square,
    aspect: square ? [1, 1] : undefined,
    quality: 0.9,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  return res.assets[0].uri;
}

function photosDir(): Directory {
  const dir = new Directory(Paths.document, 'photos');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

/** ウィジェットから読める App Group 内のフォルダ。取れなければ null */
function widgetDir(): Directory | null {
  const container = Paths.appleSharedContainers?.[APP_GROUP];
  if (!container) return null;
  const dir = new Directory(container, 'widget');
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
}

async function resizeTo(uri: string, width: number, compress: number): Promise<string> {
  const ref = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress });
  return out.uri;
}

/**
 * 選んだ写真をアプリ内（1200px）とウィジェット用（360px）の2サイズで保存する。
 * ウィジェットはメモリ制限が厳しく、大きな画像だと真っ白になるため必ず縮小する。
 */
export async function storeOshiPhoto(oshiId: string, pickedUri: string) {
  const stamp = Date.now();
  const appTmp = await resizeTo(pickedUri, 1200, 0.85);
  const appFile = new File(photosDir(), `${oshiId}-${stamp}.jpg`);
  await new File(appTmp).copy(appFile);

  let widgetPhotoUri: string | undefined;
  const wdir = widgetDir();
  if (wdir) {
    const wTmp = await resizeTo(pickedUri, 360, 0.8);
    const wFile = new File(wdir, `${oshiId}-${stamp}.jpg`);
    await new File(wTmp).copy(wFile);
    widgetPhotoUri = wFile.uri;
  }
  return { photoUri: appFile.uri, widgetPhotoUri };
}

export function deleteFileQuietly(uri?: string) {
  if (!uri) return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // 失敗しても致命的ではない
  }
}

/** 推し活ログの写真（アプリ内のみ、1200px） */
export async function storeLogPhoto(logId: string, pickedUri: string): Promise<string> {
  const tmp = await resizeTo(pickedUri, 1200, 0.85);
  const file = new File(photosDir(), `log-${logId}-${Date.now()}.jpg`);
  await new File(tmp).copy(file);
  return file.uri;
}
