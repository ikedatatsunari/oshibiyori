// 案内の機能紹介で、本物のホームのどこを光らせるか。ホームが場所を登録し、案内が場所を測る
import type { ComponentRef } from 'react';
import type { ScrollView, View } from 'react-native';

type ViewNode = ComponentRef<typeof View>;
type Scroller = ComponentRef<typeof ScrollView>;

export type Spot = 'hero' | 'song' | 'card' | 'actions';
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
export const markSong = keep('song');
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

/**
 * 場所が画面の高さ place(場所の高さ) に来るまでホームを動かし、止まってから場所を返す。
 * 動かし始めるときに、着くはずの場所を onPlan で知らせる（窓を、ホームと同時に動かせるように）
 */
export async function bringSpot(k: Spot, place: (h: number) => number, homeTop: number, animated: boolean, onPlan: (r: SpotRect) => void): Promise<SpotRect | null> {
  const [node, top] = await Promise.all([measure(k), measure('top')]);
  if (!node || !top) return null;
  const at = place(node.h);
  const to = Math.max(0, node.y - top.y + homeTop - at);
  onPlan({ ...node, y: node.y - (to - (homeTop - top.y)) });
  scroller?.scrollTo({ y: to, animated });
  // 目当ての高さに着くか、動いたあとに止まるまで待つ（中身が短いと、目当ての高さまで上がらない）
  const still = Math.abs(to - (homeTop - top.y)) < 1.5;
  let last = node;
  let rest = 0;
  for (let i = 0; i < 40; i++) {
    await wait(50);
    const now = await measure(k);
    if (!now) return null;
    rest = Math.abs(now.y - last.y) < 0.5 ? rest + 1 : 0;
    last = now;
    const moved = Math.abs(now.y - node.y) > 1;
    if (Math.abs(now.y - at) < 1.5 || rest > (moved ? 3 : still ? 1 : 8)) break;
  }
  // 端末が忙しくて動き出しが遅れることがある。しばらく見て、あとから動いたら窓もついて行かせる
  if (!still && Math.abs(last.y - at) > 1.5) void follow(k, last, onPlan);
  return last;
}

async function follow(k: Spot, from: SpotRect, onMove: (r: SpotRect) => void) {
  let last = from;
  for (let i = 0; i < 25; i++) {
    await wait(100);
    const now = await measure(k);
    if (!now) return;
    if (Math.abs(now.y - last.y) < 0.5 && Math.abs(now.y - from.y) > 1) return onMove(now);
    last = now;
  }
}

export function homeToTop(animated = false) {
  scroller?.scrollTo({ y: 0, animated });
}
