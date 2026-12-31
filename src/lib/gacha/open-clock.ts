// 開封演出の時計。音の「いま鳴っている所」に、絵の時刻をなめらかに合わせる（計算だけ。node --test で確認）。
// コマが遅れても絵は止まらず飛ばず、少し速く進んで音に追いつく
export type OpenClock = {
  /** 1コマ進める。dt: 前のコマからの秒数、heard: いま聞こえている音の時刻（分からなければ null） */
  tick: (dt: number, heard: number | null) => number;
  /** 飛ばした先の時刻に合わせる */
  jump: (to: number) => void;
};

/** 1コマで進めて見せる長さの上限（これより長く止まったあとは、何コマかに分けて追いつく） */
const MAX_STEP = 0.034;
/** 追いつくとき・待つときの、ふだんの速さに足し引きする割合 */
const FASTER = 0.9;
const SLOWER = 0.35;
/** 音とこれより離れていたら、その音の時刻は信じない（鳴らし直し・裏に回ったあと） */
const LOST = 0.8;
/** 画面を離れていたときの長い空きは、進めない */
const AWAY = 1;

export function openClock(): OpenClock {
  let now = 0;
  /** 本当はここまで進んでいるはずの時刻 */
  let goal = 0;
  // コマの間隔の細かなばらつきを、そのまま動きのばらつきにしない
  let pace = 1 / 60;
  return {
    tick(dt, heard) {
      if (dt > AWAY) return now;
      goal += dt;
      if (heard !== null && Math.abs(heard - goal) < LOST) goal += (heard - goal) * 0.25;
      pace += (Math.min(dt, MAX_STEP) - pace) * 0.2;
      const behind = goal - (now + pace);
      now += pace + Math.max(-SLOWER * pace, Math.min(FASTER * pace, behind * 0.2));
      return now;
    },
    jump(to) {
      now = goal = to;
    },
  };
}
