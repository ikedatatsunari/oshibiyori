import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 3D表示（expo-gl）で落ちる端末を見分ける。
 * 3Dを出す直前に "probing" を書き、数秒動いたら "ok" にする。
 * 次の起動で "probing" のままなら前回3Dで落ちたとみなし、2Dに戻す。
 */
const KEY = 'gl3d-state';
export type GlState = 'ok' | 'broken';

let cached: GlState | null = null;

export async function readGlState(): Promise<GlState> {
  if (cached) return cached;
  const v = await AsyncStorage.getItem(KEY).catch(() => null);
  if (v === 'probing' || v === 'broken') {
    await AsyncStorage.setItem(KEY, 'broken').catch(() => {});
    cached = 'broken';
  } else cached = 'ok';
  return cached;
}

export async function markProbing() {
  await AsyncStorage.setItem(KEY, 'probing').catch(() => {});
}

export async function markOk() {
  cached = 'ok';
  await AsyncStorage.setItem(KEY, 'ok').catch(() => {});
}

export async function markBroken() {
  cached = 'broken';
  await AsyncStorage.setItem(KEY, 'broken').catch(() => {});
}
