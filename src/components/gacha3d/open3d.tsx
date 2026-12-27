/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 3Dの開封演出「推しのライブの開演」。時間割は lib/gacha/open-show.ts、光の描き方は open-shaders.ts。
// カードは終わりに、結果の画面の平面のカードとぴったり同じ場所・大きさで止まり、そのまま入れ替わる。
import { Suspense, useEffect, useMemo, useRef, type RefObject } from 'react';
import { PixelRatio, Platform } from 'react-native';
import * as THREE from 'three';

import { GACHA_RARITIES, type GachaRarity } from '@/lib/gacha/catalog';
import { cuesOf, momentAt, type Cue, type Show } from '@/lib/gacha/open-show';
import { slowWatch } from '@/lib/gl-quality';
import { useVisible } from '@/lib/use-visible';
import { renderScale, type Size } from '@/lib/view-mode';

import { Canvas, GL_PROPS, protectGL, useFrame, useThree } from './gl';
import { FixedGL, FrameLog, GLBoundary, releaseTexture, starShape, useDisposable, useImage, useTex } from './kit';
import { beamsGeo, cardBodyGeo, cardFaceGeo, CARD_H, confettiGeo, dustGeo, FACE_Z, gatherGeo, lightsGeo, shellGeo, tapesGeo, wordGeo } from './open-parts';
import * as S from './open-shaders';

const FOV = 36;
/** 台の上でカードが浮かぶ所 */
const HOME = new THREE.Vector3(0, 2.05, 0);
/** 数。高いレア度ほど多く */
const COUNT = { lights: 1100, gather: 90, dust: 70, tapes: [0, 0, 56, 84], confetti: [70, 150, 260, 420] };

/** 画面に出る色のまま（three の明るさの変換をかけない） */
const raw = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace);
const TIER_HEX = ['', GACHA_RARITIES[1].glow, '#FFC94F', '#F4E9FF'];
const METAL_HEX = ['', '#DCE6F8', '#FFCB57', '#FFFFFF'];

/** 結果の画面のカードの場所（画面の左上から、点の単位） */
export type Rect = { x: number; y: number; w: number; h: number };

// 撮影用（ブラウザ版だけ）: 時刻を外から決めて、1コマずつ撮る。drawn は描いた時刻
const QA: { t?: number; drawn?: number } = Platform.OS === 'web' ? ((globalThis as { __open3d?: { t?: number } }).__open3d ??= {}) : {};

type Uniforms = Record<string, THREE.IUniform>;
type Src = { v: string; f: string };
type Look = { /** screen: 画面のいちばん手前（色は透け具合を掛けて渡す） */ blend?: 'add' | 'over' | 'solid' | 'screen'; both?: boolean; onTop?: boolean; uniforms?: Uniforms };

/** 前の回に遅かった端末は、次から平面の演出にする（アプリを開いている間） */
let tooSlow = false;
export const openTooSlow = () => tooSlow;

export type Open3DProps = {
  size: Size;
  show: Show;
  /** 推し色 */
  color: string;
  /** 写したカードの表の絵。まだなら undefined */
  face?: string;
  rect: RefObject<Rect | null>;
  /** 始めてよい（絵の用意ができた） */
  go: boolean;
  /** 飛ばした */
  skipped: boolean;
  /** 平面のカードが上に重なったので、3Dのカードは隠す */
  covered: boolean;
  onFrame: () => void;
  onCue: (c: Cue) => void;
  /** 表が見え、平面のカードに替えてよい */
  onDone: () => void;
  onFail: (message: string) => void;
};

export default function Open3D(p: Open3DProps) {
  const { size, onFail, onFrame } = p;
  const visible = useVisible();
  const k = Platform.OS === 'web' ? 1 : renderScale(size, PixelRatio.get(), 'high');
  return (
    <GLBoundary onFail={onFail}>
      <FixedGL base={{ w: size.w * k, h: size.h * k }} scale={(gl) => size.w / gl.w}>
        <Canvas
          camera={{ position: [0, 1.25, 12.4], fov: FOV, near: 0.1, far: 60 }}
          gl={GL_PROPS}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.NoToneMapping;
            protectGL(gl, onFail);
          }}>
          <FrameLog label="開封" active={visible} onFrame={onFrame} />
          <Driver visible={visible} />
          <Hall {...p} />
        </Canvas>
      </FixedGL>
    </GLBoundary>
  );
}

/** 演出の間は毎コマ描く。画面を離れている間は描かない */
function Driver({ visible }: { visible: boolean }) {
  const get = useThree((st) => st.get);
  useEffect(() => {
    get().setFrameloop(visible ? 'always' : 'never');
  }, [visible, get]);
  return null;
}

function useShared(color: string) {
  return useMemo(() => {
    const oshi = raw(color).lerp(raw('#FFFFFF'), 0.12);
    return {
      uT: { value: 0 }, uSince: { value: -9 }, uCharge: { value: 0 }, uHouse: { value: 0 }, uSpread: { value: 1 }, uRain: { value: 0 }, uTier: { value: 0 },
      uCol: { value: oshi.clone() }, uPrev: { value: oshi.clone() }, uOshi: { value: oshi },
      uHit: { value: HOME.clone() }, uFlash: { value: 0 }, uAspect: { value: 0.5 }, uPower: { value: 1 }, uForm: { value: 0 },
      uPrint: { value: 0 }, uHas: { value: 0 }, uGlare: { value: -2 }, uAlpha: { value: 1 }, uRest: { value: 0 }, uLift: { value: 0 },
    } satisfies Uniforms;
  }, [color]);
}
type Shared = ReturnType<typeof useShared>;

function useLook(shared: Shared, src: Src, { blend = 'add', both = false, onTop = false, uniforms }: Look = {}) {
  return useDisposable(
    useMemo(
      () =>
        new THREE.ShaderMaterial({
          vertexShader: S.COMMON + src.v,
          fragmentShader: S.COMMON + src.f,
          // 値は全部の材質で同じ物を指す（毎コマ1か所を書き替えれば、全部に届く）
          uniforms: { ...shared, ...uniforms },
          transparent: blend !== 'solid',
          depthWrite: blend === 'solid' || blend === 'over',
          depthTest: !onTop,
          premultipliedAlpha: blend === 'screen',
          blending: blend === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
          side: both ? THREE.DoubleSide : THREE.FrontSide,
          toneMapped: false,
        }),
      // eslint-disable-next-line react-hooks/exhaustive-deps -- src・uniforms は部品ごとに決まった値
      [shared],
    ),
  );
}

function Bits({ shared, src, geo, look, order = 0 }: { shared: Shared; src: Src; geo: () => THREE.BufferGeometry; look?: Look; order?: number }) {
  const mat = useLook(shared, src, look);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 形は部品ごとに1回だけ作る
  const g = useDisposable(useMemo(() => geo(), []));
  return <mesh geometry={g} material={mat} frustumCulled={false} renderOrder={order} />;
}

/** 毎コマの計算に使い回す入れ物 */
const tmp = { at: new THREE.Vector3(), end: new THREE.Vector3(), fwd: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), look: new THREE.Vector3() };

function Hall({ show, color, face, rect, go, skipped, covered, size, onCue, onDone }: Open3DProps) {
  const shared = useShared(color);
  const r = show.rarity;
  const t = useRef(0);
  const last = useRef({ tier: 0, done: false, cue: 0, idle: 0 });
  const cues = useMemo(() => cuesOf(show), [show]);
  const card = useRef<THREE.Group>(null);
  const aura = useRef<THREE.Group>(null);
  const word = useRef<THREE.Group>(null);
  const shell = useRef<THREE.Group>(null);
  const watch = useRef(slowWatch());
  const cols = useMemo(() => [shared.uOshi.value, ...TIER_HEX.slice(1).map(raw)], [shared]);
  // 毎コマ書き替える値は、描画の外から触る
  const live = useRef(shared);

  useFrame(({ camera }, delta) => {
    const u = live.current;
    const dt = Math.min(delta, 0.1);
    const st = last.current;
    if (skipped && t.current < show.done) t.current = show.done;
    else if (go) t.current += dt;
    const now = QA.t ?? t.current;
    const m = momentAt(show, now);
    QA.drawn = now;

    if (go && !skipped) {
      while (st.cue < cues.length && cues[st.cue].at <= now) onCue(cues[st.cue++]);
      if (Platform.OS !== 'web' && now > 0.4 && now < show.done && watch.current(delta * 1000)) tooSlow = true;
    }
    if (now >= show.done && !st.done) {
      st.done = true;
      onDone();
    }

    // 光の色が替わったら、前の色から新しい色へ波を流す
    if (m.tier !== st.tier) {
      u.uPrev.value.copy(cols[m.tier ? Math.max(0, m.tier - 1) : 0]);
      u.uCol.value.copy(cols[m.tier]);
      st.tier = m.tier;
    }
    u.uT.value = now;
    u.uSince.value = m.since;
    u.uCharge.value = m.charge;
    u.uHouse.value = m.house;
    u.uSpread.value = m.spread;
    u.uRain.value = m.tier === 3 ? 1 : 0;
    u.uTier.value = m.tier;
    u.uFlash.value = m.flash;
    u.uAspect.value = size.w / size.h;
    u.uPrint.value = m.print;
    // 表が見えたら、つやが1回だけ走る
    u.uGlare.value = -1.2 + Math.max(0, now - show.face + 0.25) * 2.6;
    u.uRest.value = Math.max(0, Math.min(1, (now - show.done) / 0.5));
    u.uPower.value = [0.35, 0.6, 0.9, 1.1][r];
    u.uForm.value = show.hush === null ? 0 : Math.max(0, Math.min(1, (now - show.hush - 0.05) / 0.5));

    // カメラ
    const sh = m.cam.shake * 0.07;
    camera.position.set(Math.sin(now * 31) * sh, m.cam.y + Math.sin(now * 37 + 1) * sh, m.cam.z);
    camera.lookAt(tmp.look.set(0, 2.05, 0));
    camera.rotateZ(m.cam.roll);
    camera.updateMatrixWorld();
    tmp.right.setFromMatrixColumn(camera.matrixWorld, 0);
    tmp.up.setFromMatrixColumn(camera.matrixWorld, 1);
    tmp.fwd.setFromMatrixColumn(camera.matrixWorld, 2).negate();

    // カードの行き先: 結果の画面のカードと、画面の上で同じ場所・同じ大きさになる所
    const box = rect.current ?? { x: size.w * 0.14, y: size.h * 0.2, w: size.w * 0.72, h: size.w * 0.72 * CARD_H };
    const tan = Math.tan((FOV * Math.PI) / 360);
    const perPt = 1 / box.w;
    const dist = (size.h * perPt) / 2 / tan;
    tmp.end
      .copy(camera.position)
      .addScaledVector(tmp.fwd, dist + FACE_Z)
      .addScaledVector(tmp.right, (box.x + box.w / 2 - size.w / 2) * perPt)
      .addScaledVector(tmp.up, (size.h / 2 - box.y - box.h / 2) * perPt);
    const float = Math.sin(now * 1.9) * 0.04 * (1 - m.card.near);
    tmp.at.copy(HOME).lerp(tmp.end, m.card.near);
    tmp.at.y += float;
    const shake = m.card.shake * 0.02;
    if (card.current) {
      card.current.position.copy(tmp.at);
      card.current.position.x += Math.sin(now * 61) * shake;
      card.current.position.y += Math.sin(now * 53 + 2) * shake;
      tmp.q.setFromEuler(tmp.e.set(m.card.tilt, m.card.spin, Math.sin(now * 47) * shake * 0.8));
      // 台の上では世界の向き、目の前ではカメラの向きに合わせる
      card.current.quaternion.identity().slerp(camera.quaternion, m.card.near).multiply(tmp.q);
      card.current.scale.setScalar(m.card.scale);
      card.current.visible = !covered;
    }
    u.uHit.value.copy(HOME);
    if (aura.current) {
      aura.current.position.copy(tmp.at).addScaledVector(tmp.fwd, 0.9);
      aura.current.quaternion.copy(camera.quaternion);
    }
    if (shell.current) {
      shell.current.position.copy(HOME);
      shell.current.rotation.set(0, now * 0.5, 0);
      shell.current.visible = u.uForm.value > 0 && m.since < 2.4;
    }
    if (word.current) {
      const inn = Math.min(1, m.title);
      const out = Math.max(0, m.title - 1.12);
      word.current.visible = m.title > 0.01 && m.title < 1.98 && !skipped;
      const d = 5.2 - out * 4.4;
      const s = ((size.w / size.h) * tan * 2 * 5.2 * [0, 0.62, 0.78, 0.7][r]) / (0.88 * GACHA_RARITIES[r].label.length);
      word.current.position.copy(camera.position).addScaledVector(tmp.fwd, d).addScaledVector(tmp.up, -0.62);
      word.current.quaternion.copy(camera.quaternion);
      word.current.rotateY((1 - inn) * -1.3 + Math.sin(m.since * 1.4) * 0.12);
      word.current.rotateX(-0.12);
      word.current.scale.setScalar(s * Math.max(0.01, m.title > 1 ? 1 : 0.4 + 0.6 * inn));
      u.uAlpha.value = 1 - Math.min(1, out * 1.5);
    }
  });

  return (
    <Suspense fallback={null}>
      <Bits shared={shared} src={S.DOME} geo={() => new THREE.SphereGeometry(40, 32, 24)} look={{ blend: 'solid', both: true }} order={-20} />
      <Bits shared={shared} src={S.BEAMS} geo={beamsGeo} look={{ both: true }} order={-10} />
      <Bits shared={shared} src={S.LIGHTS} geo={() => lightsGeo(COUNT.lights)} order={-8} />
      <Stage3 shared={shared} />
      <Bits shared={shared} src={S.DUST} geo={() => dustGeo(COUNT.dust)} order={3} />
      <Bits shared={shared} src={S.GATHER} geo={() => gatherGeo(COUNT.gather)} order={4} />
      <group ref={aura}>
        <Sheet shared={shared} src={S.HALO} s={9} />
        <Sheet shared={shared} src={S.SHOCK} s={9} z={0.3} />
      </group>
      <group ref={card}>
        <CardBody shared={shared} rarity={r} face={face} />
      </group>
      {r === 3 ? (
        <group ref={shell}>
          <Bits shared={shared} src={S.SHELL} geo={shellGeo} look={{ both: true }} order={6} />
        </group>
      ) : null}
      {COUNT.tapes[r] ? <Bits shared={shared} src={S.TAPES} geo={() => tapesGeo(COUNT.tapes[r])} look={{ blend: 'over', both: true }} order={5} /> : null}
      <Bits shared={shared} src={S.CONFETTI} geo={() => confettiGeo(COUNT.confetti[r])} look={{ blend: 'over', both: true }} order={5} />
      {r >= 1 ? (
        <group ref={word} visible={false}>
          <Word shared={shared} rarity={r} />
        </group>
      ) : null}
      <Veil shared={shared} />
    </Suspense>
  );
}

function Sheet({ shared, src, s, z = 0, h = s }: { shared: Shared; src: Src; s: number; z?: number; h?: number }) {
  const mat = useLook(shared, src);
  return (
    <mesh material={mat} position={[0, 0, z]} renderOrder={-2}>
      <planeGeometry args={[s, h]} />
    </mesh>
  );
}

const RING_R = 1.62;
/** 台と、カードの後ろの大きな輪 */
function Stage3({ shared }: { shared: Shared }) {
  const floor = useLook(shared, S.FLOOR, { blend: 'solid' });
  const edge = useLook(shared, S.LED, { blend: 'solid', uniforms: { uGauge: { value: 0 } } });
  const gauge = useLook(shared, S.LED, { blend: 'solid', uniforms: { uGauge: { value: 1 } } });
  const glow = useLook(shared, S.RING_GLOW, { uniforms: { uR: { value: RING_R } } });
  const steel = useLook(shared, S.METAL, { blend: 'solid', uniforms: { uMetal: { value: raw('#4A5272') }, uIris: { value: 0 }, uAlpha: { value: 1 }, uGlare: { value: -9 } } });
  return (
    <group>
      <mesh material={floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.14, 0]}>
        <circleGeometry args={[2.05, 72]} />
      </mesh>
      <mesh material={edge} position={[0, 0.07, 0]}>
        <cylinderGeometry args={[2.07, 2.16, 0.07, 72, 1, true]} />
      </mesh>
      <mesh material={steel} position={[0, -0.12, 0]}>
        <cylinderGeometry args={[2.17, 2.02, 0.3, 72, 1, true]} />
      </mesh>
      <group position={[0, HOME.y, -1.1]}>
        <mesh material={steel}>
          <torusGeometry args={[RING_R, 0.05, 12, 120]} />
        </mesh>
        <mesh material={gauge} position={[0, 0, 0.045]}>
          <torusGeometry args={[RING_R, 0.018, 8, 120]} />
        </mesh>
        <mesh material={glow} position={[0, 0, -0.05]} renderOrder={-3}>
          <planeGeometry args={[RING_R * 4, RING_R * 4]} />
        </mesh>
      </group>
    </group>
  );
}

function CardBody({ shared, rarity, face }: { shared: Shared; rarity: GachaRarity; face?: string }) {
  const body = useDisposable(useMemo(() => cardBodyGeo(), []));
  const plane = useDisposable(useMemo(() => cardFaceGeo(), []));
  const rim = useLook(shared, S.METAL, { blend: 'solid', uniforms: { uMetal: { value: rarity ? raw(METAL_HEX[rarity]) : shared.uOshi.value }, uIris: { value: rarity === 3 ? 1 : 0 }, uAlpha: { value: 1 }, uGlare: { value: -9 } } });
  return (
    <>
      <mesh geometry={body} material={rim} />
      <group rotation={[0, Math.PI, 0]}>
        <Suspense fallback={null}>
          <Back shared={shared} geo={plane} />
        </Suspense>
      </group>
      <Suspense fallback={<Front shared={shared} geo={plane} />}>
        <Printed shared={shared} geo={plane} src={face} />
      </Suspense>
    </>
  );
}

function Back({ shared, geo }: { shared: Shared; geo: THREE.BufferGeometry }) {
  const foil = useTex(require('../../../assets/gacha3d/open-back.png'));
  const bump = useTex(require('../../../assets/gacha3d/open-back-bump.png'));
  const mat = useLook(shared, S.BACK, { blend: 'solid', uniforms: { uFoil: { value: foil }, uBump: { value: bump } } });
  return <mesh geometry={geo} material={mat} position={[0, 0, FACE_Z]} />;
}

function Printed({ shared, geo, src }: { shared: Shared; geo: THREE.BufferGeometry; src?: string }) {
  const tex = useImage(src);
  useEffect(
    () => () => {
      if (src) releaseTexture(src);
    },
    [src],
  );
  return <Front key={tex ? 'art' : 'light'} shared={shared} geo={geo} tex={tex} />;
}

/** 表。絵がまだ・読めないときは、光の板のまま（平面のカードが上に出てくる） */
function Front({ shared, geo, tex }: { shared: Shared; geo: THREE.BufferGeometry; tex?: THREE.Texture | null }) {
  const mat = useLook(shared, S.FACE, { blend: 'solid', uniforms: { uMap: { value: tex ?? null }, uHas: { value: tex ? 1 : 0 } } });
  return <mesh geometry={geo} material={mat} position={[0, 0, FACE_Z]} />;
}

function Word({ shared, rarity }: { shared: Shared; rarity: GachaRarity }) {
  const parts = useMemo(() => wordGeo(GACHA_RARITIES[rarity].label), [rarity]);
  const star = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(starShape(0.13), { depth: 0.04, bevelEnabled: true, bevelThickness: 0.035, bevelSize: 0.02, bevelSegments: 2 }), []));
  useEffect(() => () => parts.forEach((g) => g.dispose()), [parts]);
  const mat = useLook(shared, S.METAL, { blend: 'over', uniforms: { uMetal: { value: raw(METAL_HEX[rarity]) }, uIris: { value: rarity === 3 ? 1 : 0 }, uLift: { value: 1 } } });
  const n = rarity + 1;
  return (
    <>
      {parts.map((g, i) => (
        <mesh key={i} geometry={g} material={mat} renderOrder={20} />
      ))}
      {Array.from({ length: n }, (_, i) => (
        <mesh key={`s${i}`} geometry={star} material={mat} position={[(i - (n - 1) / 2) * 0.36 - 0.1, -0.8, 0]} renderOrder={20} />
      ))}
    </>
  );
}

/** 画面全体の光と四すみ、はじけた瞬間の横長の光 */
function Veil({ shared }: { shared: Shared }) {
  const veil = useLook(shared, S.VEIL, { blend: 'screen', onTop: true });
  const flare = useLook(shared, S.FLARE, { onTop: true });
  return (
    <>
      <mesh material={flare} position={[HOME.x, HOME.y, 0.8]} renderOrder={30} frustumCulled={false}>
        <planeGeometry args={[9, 9]} />
      </mesh>
      <mesh material={veil} renderOrder={40} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  );
}

