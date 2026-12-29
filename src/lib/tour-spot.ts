// 案内の機能紹介で、本物のホームのどこを光らせるか。ホームが場所を登録し、案内が場所を測る
import type { ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';

type ViewNode = ComponentRef<typeof View>;
type Scroller = ComponentRef<typeof ScrollView>;

export type Spot = 'hero' | 'card' | 'actions';
export type SpotRect = { x: number; y: number; w: number; h: number };

/** ホームの中身の、上のすき間（時計の下から） */
export const HOME_TOP = 6;

const nodes: Partial<Record<Spot | 'top', ViewNode | null>> = {};
let scroller: Scroller | null = null;

const keep = (k: Spot | 'top') => (v: ViewNode | null) => {
  nodes[k] = v;
};
/** ホームの部品に付ける ref。markTop はスクロールする中身の先頭 */
export const markTop = keep('top');
export const markHero = keep('hero');
export const markCard = keep('card');
export const markActions = keep('actions');
export const markScroll = (v: Scroller | null) => {
  scroller = v;
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 画面の中の場所。測れなければ null */
function measure(k: Spot | 'top'): Promise<SpotRect | null> {
  return new Promise((done) => {
    const node = nodes[k];
    if (!node) return done(null);
    setTimeout(() => done(null), 400);
    node.measureInWindow((x, y, w, h) => done(w > 0 && h > 0 ? { x, y, w, h } : null));
  });
}

/** 場所が画面の高さ at に来るまでホームを動かし、止まってから場所を返す */
export async function bringSpot(k: Spot, at: number, homeTop: number, animated: boolean): Promise<SpotRect | null> {
  const [node, top] = await Promise.all([measure(k), measure('top')]);
  if (!node || !top) return null;
  scroller?.scrollTo({ y: Math.max(0, node.y - top.y + homeTop - at), animated });
  let last = node;
  for (let i = 0; i < 24; i++) {
    await wait(50);
    const now = await measure(k);
    if (!now) return null;
    // 動き出す前を「止まった」と数えないよう、はじめの少しは待つ
    if (i > 3 && Math.abs(now.y - last.y) < 0.5) return now;
    last = now;
  }
  return last;
}

export function homeToTop() {
  scroller?.scrollTo({ y: 0, animated: false });
}
