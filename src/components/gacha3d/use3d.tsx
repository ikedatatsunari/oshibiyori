// 3D表示を出してよいかの判断（three.js を読み込まない軽いファイル）。
// 前回3Dで落ちた端末では自動で2Dにする。記録は3Dマイホーム（gl-guard）とは別に持つので、
// どちらかで落ちても、もう片方の3Dは止めない。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Component, useEffect, useState, type ReactNode } from 'react';

const PREF = 'gacha3d-pref-v1';
/** 3Dを出す直前に "probing"、数秒動いたら "ok"。次に開いたとき "probing" のままなら前回落ちた */
const STATE = 'gacha3d-state-v1';
const ERR = 'gacha3d-last-error';

let cached: 'ok' | 'broken' | null = null;

async function readState(): Promise<'ok' | 'broken'> {
  if (cached) return cached;
  const v = await AsyncStorage.getItem(STATE).catch(() => null);
  if (v === 'probing' || v === 'broken') {
    await AsyncStorage.setItem(STATE, 'broken').catch(() => {});
    cached = 'broken';
  } else cached = 'ok';
  return cached;
}
const markProbing = () => AsyncStorage.setItem(STATE, 'probing').catch(() => {});
const markOk = () => {
  cached = 'ok';
  return AsyncStorage.setItem(STATE, 'ok').catch(() => {});
};
const markBroken = () => {
  cached = 'broken';
  return AsyncStorage.setItem(STATE, 'broken').catch(() => {});
};
const saveGlError = (msg: string) => AsyncStorage.setItem(ERR, msg.slice(0, 300)).catch(() => {});

export type View3D = 'checking' | 'on' | 'off' | 'broken';

/**
 * 'on' なら3Dを出す。'off' は利用者が2Dを選んだとき、'broken' は前回3Dで落ちた・描けなかったとき。
 */
export function use3D() {
  const [state, setState] = useState<View3D>('checking');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const pref = await AsyncStorage.getItem(PREF).catch(() => null);
      if (pref === 'off') {
        if (live) setState('off');
        return;
      }
      const gl = await readState();
      if (gl === 'broken') {
        const msg = await AsyncStorage.getItem(ERR).catch(() => null);
        if (live) {
          setError(msg);
          setState('broken');
        }
        return;
      }
      await markProbing();
      if (live) setState('on');
    })();
    return () => {
      live = false;
    };
  }, []);
  return {
    state,
    /** 3Dが開けなかった理由（あれば） */
    error,
    on: state === 'on',
    /** 3Dが数秒問題なく描けた */
    ready: () => {
      // 描けなかった（broken）と記録したあとに、遅れて届いた「描けた」で上書きしない
      if (cached !== 'broken') markOk();
    },
    /** 3Dが描けなかった → 2Dに戻す */
    fail: (msg: string) => {
      markBroken();
      saveGlError(msg);
      setError(msg);
      setState('broken');
    },
    /** 利用者が切り替える（もう一度試すときも） */
    set: (on: boolean) => {
      AsyncStorage.setItem(PREF, on ? 'on' : 'off').catch(() => {});
      if (on) {
        markOk();
        setError(null);
        setState('on');
      } else setState('off');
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
