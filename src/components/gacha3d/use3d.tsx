// 3D表示を出してよいかの判断（three.js を読み込まない軽いファイル）。
// いつも3Dから始める。続けて落ちた端末だけ、しばらく平面から始める（lib/gl-guard）。
import { Component, useState, type ReactNode } from 'react';

import { createGlGuard, useGlStart } from '@/lib/gl-guard';
import { trail } from '@/lib/trail';

// 記録は場所ごとに別に持つ（マイホームも別）。どこかで落ちても、ほかの場所の3Dは止めない。
// ガチャの痛バは、写した絵を貼るのは祭壇と同じ、カバンの形はグッズの痛バと同じで、どちらとも違う理由で落ちうるので分ける
const guards = { altar: createGlGuard('altar'), 'gacha-bag': createGlGuard('gacha-bag'), itabag: createGlGuard('itabag') };
/** 平面を選んだ。アプリを閉じるまで覚え、次に開いたときはまた3Dから始める */
let flat = false;

export type View3D = 'checking' | 'on' | 'off' | 'broken';

/**
 * 'on' なら3Dを出す。'off' は利用者が平面を選んだとき、'broken' は続けて落ちた・描けなかったとき。
 */
export function use3D(place: keyof typeof guards) {
  const [off, setOff] = useState(flat);
  const { state, error, ready, fail, retry } = useGlStart(guards[place], !off);
  const view: View3D = off ? 'off' : state;
  return {
    state: view,
    /** 3Dが開けなかった理由（あれば） */
    error,
    on: view === 'on',
    /** 最初のコマを描けた */
    ready,
    /** 3Dが描けなかった → 平面に戻す */
    fail,
    /** 利用者が切り替える（もう一度試すときも） */
    set: (on: boolean) => {
      trail(on ? '3Dに切り替えた' : '平面に切り替えた');
      flat = !on;
      setOff(!on);
      if (on) retry();
    },
  };
}

/** 3Dの部品の読み込みに失敗したときに2Dへ戻す囲い */
export class Load3DBoundary extends Component<{ onFail: (message: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onFail(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}
