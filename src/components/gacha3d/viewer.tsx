/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 全画面で眺めるときの3D・指の操作・カメラの動き（祭壇・痛バ・マイホームで共通）。
// ふだんの3Dには手を付けず、眺める画面（app/view.tsx）に専用の3Dを新しく作る。大きさははじめから全画面で、途中で変えない。
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { PixelRatio, Platform, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures, useExclusiveGestures, useTapGesture } from 'react-native-gesture-handler';

import * as THREE from 'three';

import { cameraPos, clampLook, doubleTapLook, follow, renderScale, stopLook, SWAY, tourLook, wideLook, zoomLook, type Look, type Size, type ViewScene } from '@/lib/view-mode';

import { useVisible } from '@/lib/use-visible';

import { Canvas, GL_PROPS, protectGL, useFrame } from './gl';
import { FixedGL, FrameDriver, FrameLog, GLBoundary, QualityWatch, RainbowFlow, useGlQuality } from './kit';

/** 眺める画面（app/view.tsx）から渡すもの */
export type ViewSession = {
  /** 画面の大きさ（途中で変えない） */
  size: Size;
  /** 「視差効果を減らす」のとき true */
  still: boolean;
  /** 最初のコマが描けた */
  onFrame: () => void;
  onFail: (message: string) => void;
  /** 長く触っていないとき true（自動の動きを止める） */
  resting: boolean;
  onTouch: () => void;
  onTap: () => void;
};

/** 触ってから、自動で見せ始めるまでの秒数。自分で寄ったあとは長く待つ */
const WAIT = { open: 0, wide: 6, close: 20 };

type State = { goal: Look; cur: Look | null; fingers: number; since: number; wait: number; tour: number; from: Look; at: { x: number; y: number } };

function useViewer(scene: ViewScene, session: ViewSession, touchAtRef: { current: number }) {
  const { size, still } = session;
  const wide = useMemo(() => wideLook(scene, size), [scene, size]);
  const stops = useMemo(() => scene.stops.map((p) => stopLook(scene, p, size)), [scene, size]);
  const st = useRef<State>({ goal: wide, cur: null, fingers: 0, since: 0, wait: WAIT.open, tour: 0, from: wide, at: { x: 0, y: 0 } });

  const grab = () => {
    const s = st.current;
    // 自動で動いている途中でも、いま見えている所からつかむ
    s.goal = s.cur ?? s.goal;
    s.from = s.goal;
    s.since = 0;
    touchAtRef.current = Date.now();
  };
  const move = (l: Look) => {
    st.current.goal = clampLook(l, scene, wide);
    st.current.since = 0;
    touchAtRef.current = Date.now();
  };
  const release = () => {
    const s = st.current;
    s.since = 0;
    s.tour = 0;
    s.wait = s.goal.r < wide.r * 0.85 ? WAIT.close : WAIT.wide;
    touchAtRef.current = Date.now();
  };

  const turn = (dx: number, dy: number) => {
    const { from } = st.current;
    // 寄っているほど、ゆっくり回す
    const k = 0.4 + 0.6 * Math.min(1, from.r / wide.r);
    return { ...from, yaw: from.yaw - (dx / 240) * k, pitch: from.pitch + (dy / 420) * k };
  };
  const pan = usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    minDistance: 4,
    onActivate: () => {
      session.onTouch();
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
    onActivate: (e) => {
      session.onTouch();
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
    numberOfTaps: 2,
    onActivate: (e) => {
      session.onTouch();
      grab();
      move(doubleTapLook(st.current.goal, { x: e.x, y: e.y }, scene, wide, size));
      release();
    },
  });
  const once = useTapGesture({
    runOnJS: true,
    onActivate: () => {
      session.onTouch();
      session.onTap();
    },
  });
  const taps = useExclusiveGestures(twice, once);
  const gesture = useSimultaneousGestures(pan, pinch, taps);
  return { gesture, stateRef: st, wide, stops };
}

/** 眺めている間のカメラ。still（視差効果を減らす）のときは、指で動かした分だけ動く */
function ViewRig({ stateRef, wide, stops, resting, still }: { stateRef: { current: State }; wide: Look; stops: Look[]; resting: boolean; still: boolean }) {
  const clock = useRef(0);
  // 眺め始めたときと、画面の大きさが変わったときは、全体から見せる
  useEffect(() => {
    const s = stateRef.current;
    Object.assign(s, { goal: wide, cur: null, fingers: 0, since: 0, wait: WAIT.open, tour: 0 });
  }, [stateRef, wide]);
  useFrame(({ camera }, delta) => {
    const s = stateRef.current;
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

/** 眺める画面いっぱいの3D。中身（scene の点に合わせた祭壇・痛バ・部屋）を children で渡す */
export function ViewStage({ session, scene, bg, exposure = 1.05, children }: { session: ViewSession; scene: ViewScene; bg: string; exposure?: number; children: ReactNode }) {
  const { size, still, resting, onFrame, onFail } = session;
  const visible = useVisible();
  const q = useGlQuality();
  // 開いた直後も2秒は毎フレーム描いて、画像の読み込みを待つ
  const touchAt = useRef(0);
  useEffect(() => {
    touchAt.current = Date.now();
  }, []);
  const { gesture, stateRef, wide, stops } = useViewer(scene, session, touchAt);
  // 画面いっぱいの絵の点の数が多くなりすぎないよう、少し小さく描いて引きのばす
  const k = Platform.OS === 'web' ? 1 : renderScale(size, PixelRatio.get(), q);
  return (
    <GLBoundary onFail={onFail}>
      <GestureDetector gesture={gesture}>
        <View style={{ width: size.w, height: size.h, overflow: 'hidden', backgroundColor: bg }}>
          <FixedGL base={{ w: size.w * k, h: size.h * k }} scale={(gl) => size.w / gl.w}>
            <Canvas
              camera={{ position: [0, 2, 6], fov: scene.fov }}
              gl={GL_PROPS}
              onCreated={({ gl }) => {
                gl.toneMapping = THREE.ACESFilmicToneMapping;
                gl.toneMappingExposure = exposure;
                protectGL(gl, onFail);
              }}>
              <color attach="background" args={[bg]} />
              <FrameLog label="眺める" active={visible} onFrame={onFrame} />
              {/* 長く触っていなければコマを減らして、熱と電池を抑える */}
              <FrameDriver active={visible} touchAtRef={touchAt} reduce={still} idleFps={resting ? 12 : q === 'high' ? 30 : 24} />
              <ViewRig stateRef={stateRef} wide={wide} stops={stops} resting={resting} still={still} />
              <QualityWatch touchAtRef={touchAt} />
              <RainbowFlow still={still} />
              {children}
            </Canvas>
          </FixedGL>
        </View>
      </GestureDetector>
    </GLBoundary>
  );
}
