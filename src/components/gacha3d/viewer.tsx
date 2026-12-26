// 全画面で眺めるときの、指の操作とカメラの動き（祭壇・痛バ・マイホームで共通）。
// 3Dの画面は作り直さず、いま映っている画面をそのまま広げて、カメラだけをこちらに替える。
import { useEffect, useMemo, useRef } from 'react';
import { usePanGesture, usePinchGesture, useSimultaneousGestures, useExclusiveGestures, useTapGesture } from 'react-native-gesture-handler';

import { cameraPos, clampLook, doubleTapLook, follow, stopLook, SWAY, tourLook, wideLook, zoomLook, type Look, type Size, type ViewScene } from '@/lib/view-mode';

import { useFrame } from './gl';

/** 眺めている間に画面側から渡すもの（components/view-mode.tsx の useViewMode が作る） */
export type ViewSession = {
  /** 画面の大きさ */
  size: Size;
  /** 長く触っていないとき true（自動の動きを止める） */
  resting: boolean;
  onTouch: () => void;
  onTap: () => void;
};

/** 触ってから、自動で見せ始めるまでの秒数。自分で寄ったあとは長く待つ */
const WAIT = { open: 0, wide: 6, close: 20 };

type State = { goal: Look; cur: Look | null; fingers: number; since: number; wait: number; tour: number; from: Look; at: { x: number; y: number } };

export function useViewer(scene: ViewScene, session: ViewSession | null | undefined, touchAt: { current: number }, still: boolean) {
  const w = session?.size.w ?? 1;
  const h = session?.size.h ?? 1;
  const size = useMemo(() => ({ w, h }), [w, h]);
  const wide = useMemo(() => wideLook(scene, size), [scene, size]);
  const stops = useMemo(() => scene.stops.map((p) => stopLook(scene, p, size)), [scene, size]);
  const st = useRef<State>({ goal: wide, cur: null, fingers: 0, since: 0, wait: WAIT.open, tour: 0, from: wide, at: { x: 0, y: 0 } });
  const on = !!session;

  const grab = () => {
    const s = st.current;
    // 自動で動いている途中でも、いま見えている所からつかむ
    s.goal = s.cur ?? s.goal;
    s.from = s.goal;
    s.since = 0;
    touchAt.current = Date.now();
  };
  const move = (l: Look) => {
    st.current.goal = clampLook(l, scene, wide);
    st.current.since = 0;
    touchAt.current = Date.now();
  };
  const release = () => {
    const s = st.current;
    s.since = 0;
    s.tour = 0;
    s.wait = s.goal.r < wide.r * 0.85 ? WAIT.close : WAIT.wide;
    touchAt.current = Date.now();
  };

  const turn = (dx: number, dy: number) => {
    const { from } = st.current;
    // 寄っているほど、ゆっくり回す
    const k = 0.4 + 0.6 * Math.min(1, from.r / wide.r);
    return { ...from, yaw: from.yaw - (dx / 240) * k, pitch: from.pitch + (dy / 420) * k };
  };
  const pan = usePanGesture({
    runOnJS: true,
    enabled: on,
    maxPointers: 1,
    minDistance: 4,
    onActivate: () => {
      session?.onTouch();
      st.current.fingers = 1;
      grab();
    },
    onUpdate: (e) => {
      if (st.current.fingers === 1) move(turn(e.translationX, e.translationY));
    },
    onDeactivate: (e) => {
      if (st.current.fingers !== 1) return;
      st.current.fingers = 0;
      // 離したときの勢いの分だけ、すべらせて止める
      const slide = still ? 0 : 0.16;
      move(turn(e.translationX + e.velocityX * slide, e.translationY + e.velocityY * slide * 0.7));
      release();
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    enabled: on,
    onActivate: (e) => {
      session?.onTouch();
      st.current.fingers = 2;
      grab();
      st.current.at = { x: e.focalX, y: e.focalY };
    },
    onUpdate: (e) => {
      const s = st.current;
      if (s.fingers !== 2) return;
      // 指の間の物が、指についてくる（2本指でずらすと、見る場所が動く）
      const r = Math.min(wide.r * 1.06, Math.max(scene.limits.near, s.from.r / Math.max(0.05, e.scale)));
      move(zoomLook(s.from, r, s.at, { x: e.focalX, y: e.focalY }, scene.fov, size));
    },
    onDeactivate: () => {
      st.current.fingers = 0;
      release();
    },
  });
  const twice = useTapGesture({
    runOnJS: true,
    enabled: on,
    numberOfTaps: 2,
    onActivate: (e) => {
      session?.onTouch();
      grab();
      move(doubleTapLook(st.current.goal, { x: e.x, y: e.y }, scene, wide, size));
      release();
    },
  });
  const once = useTapGesture({
    runOnJS: true,
    enabled: on,
    onActivate: () => {
      session?.onTouch();
      session?.onTap();
    },
  });
  const taps = useExclusiveGestures(twice, once);
  const gesture = useSimultaneousGestures(pan, pinch, taps);
  return { gesture, state: st, wide, stops };
}

/** 眺めている間のカメラ。still（視差効果を減らす）のときは、指で動かした分だけ動く */
export function ViewRig({ viewer, resting, still }: { viewer: Pick<ReturnType<typeof useViewer>, 'state' | 'wide' | 'stops'>; resting: boolean; still: boolean }) {
  const { state, wide, stops } = viewer;
  const clock = useRef(0);
  // 眺め始めたときと、画面の大きさが変わったときは、全体から見せる
  useEffect(() => {
    const s = state.current;
    Object.assign(s, { goal: wide, cur: null, fingers: 0, since: 0, wait: WAIT.open, tour: 0 });
  }, [state, wide]);
  useFrame(({ camera }, delta) => {
    const s = state.current;
    // 画面を離れていた間の時間は進めない
    const dt = Math.min(delta, 0.1);
    if (!s.cur) {
      s.cur = still ? wide : { ...wide, r: wide.r * 1.16 };
    }
    clock.current += dt;
    if (!s.fingers) s.since += dt;
    let goal = s.goal;
    let speed = s.fingers ? 22 : 7;
    if (!still && !s.fingers) {
      const idle = s.since - s.wait;
      if (resting) {
        goal = wide;
        speed = 1.2;
      } else if (idle > 0) {
        s.tour += dt;
        goal = tourLook(wide, stops, s.tour);
        speed = Math.min(4, 0.8 + idle * 0.5);
      } else speed = s.wait === WAIT.open ? 1.6 : 7;
      // 止まって見えないように、いつも小さくゆれる
      const k = resting ? 0 : Math.min(1, Math.max(0, (s.since - 1.5) / 3));
      goal = { ...goal, yaw: goal.yaw + Math.sin(clock.current * 0.32) * SWAY.yaw * k, pitch: goal.pitch + Math.sin(clock.current * 0.23) * SWAY.pitch * k };
    }
    s.cur = still && !s.fingers ? goal : follow(s.cur, goal, speed, dt);
    camera.position.set(...cameraPos(s.cur));
    camera.lookAt(...s.cur.at);
  });
  return null;
}
