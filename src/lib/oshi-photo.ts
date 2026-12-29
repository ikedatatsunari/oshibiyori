type O = { id: string; colors: string[]; photoUri?: string };

/** 写真のない推しの写真の代わり（3D）。推しの色の板にする印。龍青（'ryusei'、同梱の写真がある）と写真のある推しは undefined */
export const NO_PHOTO_PREFIX = 'oshi-color:';
export function noPhotoSrc(o?: O): string | undefined {
  if (!o || o.photoUri || o.id === 'ryusei') return undefined;
  return `${NO_PHOTO_PREFIX}${o.colors[0] ?? '#1E9BFF'}`;
}

/** 名前の頭文字（絵文字や結合文字も1文字として数える）。名前が空なら ♡ */
export function nameInitial(name: string): string {
  return Array.from(name.trim())[0] ?? '♡';
}
