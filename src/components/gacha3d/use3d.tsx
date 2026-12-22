// 3D表示を出してよいかの判断（three.js を読み込まない軽いファイル）。
// 3Dマイホームと同じ記録（gl-guard）を使い、前回3Dで落ちた端末では自動で2Dにする。
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Component, useEffect, useState, type ReactNode } from 'react';

import { markBroken, markOk, markProbing, readGlState, saveGlError } from '@/lib/gl-guard';

const PREF = 'gacha3d-pref-v1';

export type View3D = 'checking' | 'on' | 'off' | 'broken';

/**
 * 'on' なら3Dを出す。'off' は利用者が2Dを選んだとき、'broken' は前回3Dで落ちた・描けなかったとき。
 */
export function use3D() {
  const [state, setState] = useState<View3D>('checking');
  useEffect(() => {
    let live = true;
    (async () => {
      const pref = await AsyncStorage.getItem(PREF).catch(() => null);
      if (pref === 'off') {
        if (live) setState('off');
        return;
      }
      const gl = await readGlState();
      if (gl === 'broken') {
        if (live) setState('broken');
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
    on: state === 'on',
    /** 3Dが数秒問題なく描けた */
    ready: () => {
      markOk();
    },
    /** 3Dが描けなかった → 2Dに戻す */
    fail: (msg: string) => {
      markBroken();
      saveGlError(msg);
      setState('broken');
    },
    /** 利用者が切り替える（もう一度試すときも） */
    set: (on: boolean) => {
      AsyncStorage.setItem(PREF, on ? 'on' : 'off').catch(() => {});
      if (on) {
        markOk();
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
