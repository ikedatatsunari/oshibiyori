import { File, Paths } from 'expo-file-system';

// 動作の記録を端末に置く場所。落ちる直前の行まで残るよう、待たずにその場で書き終える
const file = () => new File(Paths.document, 'trail.txt');

export function readTrail(): string | null {
  try {
    const f = file();
    return f.exists ? f.textSync() : null;
  } catch {
    return null;
  }
}

export function writeTrail(text: string) {
  try {
    file().writeSync(text);
  } catch {
    // 記録できなくても、アプリの動きは止めない
  }
}
