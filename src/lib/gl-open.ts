// 3Dの画面を開く瞬間を知らせる。前の画面が、隠れたあとも少し持っている動く絵を、すぐ手放すため。
// 3Dは開き始めに写真や材質をまとめて読むので、前の画面の絵と重なると、メモリがいちばん多くなる

const drops = new Set<() => void>();
let openedAt = -Infinity;

/** 3Dを作ったときに呼ぶ */
export function glOpened() {
  openedAt = Date.now();
  drops.forEach((f) => f());
}

/**
 * 隠れた画面の絵を、ms のあいだ持つ。3Dが開いたら（隠れる少し前に開いていても）その場で drop を呼ぶ。
 * 時間が来たら drop を呼ぶ。返した関数でやめる
 */
export function holdUntilGl(ms: number, drop: () => void): () => void {
  if (Date.now() - openedAt < 1000) {
    drop();
    return () => {};
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(timer);
    drops.delete(end);
  };
  const end = () => {
    stop();
    drop();
  };
  drops.add(end);
  timer = setTimeout(end, ms);
  return stop;
}
