import { Asset } from 'expo-asset';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';

import { APP_GROUP } from './config';
import { fitLong, GOODS_PHOTO_PX, GOODS_PHOTO_SMALL, type GoodsPhoto } from './goods-photo';
import { safePickedImage } from './safe-image';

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
  return safePicked(res.assets[0].uri);
}

/**
 * 写真ライブラリの写真は、AVIF だとそのまま渡される。expo-image が古い libavif で開かないよう、ここで JPEG にする。
 * JPEG にできなければ知らせて null（選ばなかったのと同じ）
 */
async function safePicked(uri: string): Promise<string | null> {
  const safe = await safePickedImage(uri);
  if (!safe) Alert.alert('この写真は読み込めませんでした', '別の写真を選んでください。');
  return safe;
}

/** カメラで撮る。許可がなければ null */
export async function takePhoto(): Promise<string | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) return null;
  const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.9 });
  if (res.canceled || !res.assets?.[0]) return null;
  return safePicked(res.assets[0].uri);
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

/**
 * アプリに入っているウィジェットの着せ替えの絵を、ウィジェットから読める場所に置く。もう置いてあれば何もしない。
 * 途中で止まったときに欠けた絵が残らないよう、別の名前で写してから名前を変える。置けなければ null
 */
export async function placeWidgetSkin(name: string, module: number): Promise<string | null> {
  const dir = widgetDir();
  if (!dir) return null;
  const file = new File(dir, name);
  if (file.exists) return file.uri;
  const asset = Asset.fromModule(module);
  await asset.downloadAsync();
  if (!asset.localUri) return null;
  const tmp = new File(dir, `${name}.tmp`);
  if (tmp.exists) tmp.delete();
  await new File(asset.localUri).copy(tmp);
  if (file.exists) tmp.delete();
  else await tmp.move(file);
  return file.uri;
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

async function resizePng(uri: string, width: number): Promise<string> {
  const ref = await ImageManipulator.manipulate(uri).resize({ width }).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.PNG });
  return out.uri;
}

/** 切り抜き（透過PNG）をアプリ用（最大1000px）とウィジェット用（300px）で保存 */
export async function storeCutout(oshiId: string, cutTmpUri: string, width: number) {
  const stamp = Date.now();
  const appTmp = width > 1000 ? await resizePng(cutTmpUri, 1000) : cutTmpUri;
  const appFile = new File(photosDir(), `cut-${oshiId}-${stamp}.png`);
  await new File(appTmp).copy(appFile);
  let widgetCutoutUri: string | undefined;
  const wdir = widgetDir();
  if (wdir) {
    const wTmp = await resizePng(cutTmpUri, Math.min(300, width));
    const wFile = new File(wdir, `cut-${oshiId}-${stamp}.png`);
    await new File(wTmp).copy(wFile);
    widgetCutoutUri = wFile.uri;
  }
  return { cutoutUri: appFile.uri, widgetCutoutUri };
}

/** グッズ写真（切り抜きならPNG、そうでなければJPEG）を保存 */
export async function storeGoodsImage(id: string, uri: string, isPng: boolean, width: number): Promise<string> {
  const tmp = width > 800 ? (isPng ? await resizePng(uri, 800) : await resizeTo(uri, 800, 0.85)) : uri;
  const file = new File(photosDir(), `goods-${id}-${Date.now()}.${isPng ? 'png' : 'jpg'}`);
  await new File(tmp).copy(file);
  return file.uri;
}

/** 写真を何枚か続けて選ぶ（limit 枚まで）。キャンセルなら空 */
export async function pickPhotos(limit: number): Promise<string[]> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: limit > 1, selectionLimit: limit, quality: 0.9 });
  return res.canceled ? [] : (res.assets ?? []).slice(0, limit).map((a) => a.uri);
}

const GOODS_PHOTO_FILE = /^(r-)*gp-/;

/** 推しグッズ用の写真を、大きい物と小さい物の2つの JPEG で保存する。読めない写真は null */
export async function storeGoodsPhoto(pickedUri: string): Promise<GoodsPhoto | null> {
  const made: string[] = [];
  try {
    const uri = await safePickedImage(pickedUri);
    if (!uri) return null;
    const full = await ImageManipulator.manipulate(uri).renderAsync();
    const { width: w, height: h } = full;
    full.release();
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const save = async (px: number, compress: number, tail: string) => {
      const ref = await ImageManipulator.manipulate(uri).resize(fitLong(w, h, px)).renderAsync();
      const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress });
      ref.release();
      const file = new File(photosDir(), `gp-${id}${tail}.jpg`);
      await new File(out.uri).copy(file);
      made.push(file.uri);
      deleteFileQuietly(out.uri);
      return file.uri;
    };
    const photo = { id, uri: await save(GOODS_PHOTO_PX, 0.8, ''), small: await save(GOODS_PHOTO_SMALL, 0.8, '-s'), w, h };
    // 選んだときに端末が作った写しは、続けて取り込むと大きくなるので消す
    [uri, pickedUri].filter((u) => u.includes('/Caches/')).forEach(deleteFileQuietly);
    return photo;
  } catch {
    made.forEach(deleteFileQuietly);
    return null;
  }
}

/** 記録に載っていない推しグッズ用の写真を消す（取り込みの途中でアプリが終わったときや、復元の前の写真の残り） */
export function sweepGoodsPhotos(photos: GoodsPhoto[]) {
  try {
    const keep = new Set(photos.flatMap((p) => [p.uri, p.small]).map((u) => u.split('/').pop()));
    for (const f of photosDir().list()) if (f instanceof File && GOODS_PHOTO_FILE.test(f.name) && !keep.has(f.name)) deleteFileQuietly(f.uri);
  } catch {
    // 片付けられなくても、使うのに支障はない
  }
}

/** 「画像を作る」で作った画像をホームの写真として保存（最大1200px） */
export async function storeHeroImage(oshiId: string, uri: string): Promise<string> {
  const tmp = await resizePng(uri, 1200);
  const file = new File(photosDir(), `hero-${oshiId}-${Date.now()}.png`);
  await new File(tmp).copy(file);
  return file.uri;
}

/**
 * 保存済みの写真 URI を今のアプリのフォルダに合わせ直す。
 * iOS はアップデートや復元でアプリのフォルダ名（UUID）が変わることがあり、
 * 古い絶対パスのままだと読めない。今の Documents・photos・widget フォルダで同じファイルを探す。
 */
export function livePhotoUri(uri: string): string {
  if (!uri.startsWith('file:')) return uri;
  try {
    if (new File(uri).exists) return uri;
    const name = uri.split('/').pop();
    if (!name) return uri;
    // Documents の下のファイル（写真・テーマソングなど）は、同じ場所を今のフォルダで探す
    const rel = uri.split('/Documents/')[1];
    if (rel) {
      const inDocs = new File(Paths.document, ...rel.split('/').map(decodeURIComponent));
      if (inDocs.exists) return inDocs.uri;
      const inPhotos = new File(new Directory(Paths.document, 'photos'), name);
      if (inPhotos.exists) return inPhotos.uri;
      return uri;
    }
    // それ以外はウィジェット用（App Group）。アプリ用の写真と同じ名前なので、photos では探さない
    // （探すとウィジェットから読めない場所を指してしまう）
    const wdir = widgetDir();
    if (wdir) {
      const inWidget = new File(wdir, name);
      if (inWidget.exists) return inWidget.uri;
    }
  } catch {
    // 調べられなければ元のまま
  }
  return uri;
}
