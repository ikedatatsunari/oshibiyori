import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * 3D表示（expo-gl）で落ちる端末を見分ける。
 * 3Dを出す直前に "probing" を書き、数秒動いたら "ok" にする。
 * 次の起動で "probing" のままなら前回3Dで落ちたとみなし、2Dに戻す。
 */
// v2: 旧版の「3Dで落ちた」記録（原因は修正済み）を引きずらないよう、キーを新しくした
const KEY = 'gl3d-state-v2';
const ERR_KEY = 'gl3d-last-error';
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

/** 3Dが数秒問題なく描けた。描けなかった（broken）と記録したあとに遅れて届いたときは上書きしない */
export async function markReady() {
  if (cached !== 'broken') await markOk();
}

export async function markBroken() {
  cached = 'broken';
  await AsyncStorage.setItem(KEY, 'broken').catch(() => {});
}

/** 3Dが描けなかったときの理由を残す（画面に出して原因を調べる） */
export async function saveGlError(msg: string) {
  await AsyncStorage.setItem(ERR_KEY, msg.slice(0, 300)).catch(() => {});
}

export async function readGlError(): Promise<string | null> {
  return AsyncStorage.getItem(ERR_KEY).catch(() => null);
}
