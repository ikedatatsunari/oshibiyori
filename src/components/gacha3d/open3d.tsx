/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 3Dの開封演出「推しのライブの開演」。時間割は lib/gacha/open-show.ts、光の描き方は open-shaders.ts。
// カードは終わりに、結果の画面の平面のカードとぴったり同じ場所・大きさで止まり、そのまま入れ替わる。
import { Suspense, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref, type RefObject } from 'react';
import { PixelRatio, Platform } from 'react-native';
import * as THREE from 'three';

import { GACHA_RARITIES, type GachaRarity } from '@/lib/gacha/catalog';
import type { Song } from '@/components/gacha/sound';
import { openClock } from '@/lib/gacha/open-clock';
import { cuesOf, momentAt, type Moment, type Show } from '@/lib/gacha/open-show';
import { hitsOf, planTen, poseTen, settled, sweepOf, tenCues, type Hit, type TenPlan } from '@/lib/gacha/open-ten';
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

// 撮影用（ブラウザ版だけ）: 時刻を外から決めて、1コマずつ撮る。drawn は描いた時刻、art はカードの絵が貼れたか
const QA: { t?: number; drawn?: number; art?: boolean } = Platform.OS === 'web' ? ((globalThis as { __open3d?: { t?: number } }).__open3d ??= {}) : {};

type Uniforms = Record<string, THREE.IUniform>;
type Src = { v: string; f: string };
/** 描くかどうか。描かない間は、重ね塗りも計算もしない */
type When = (m: Moment) => boolean;
type Look = { /** screen: 画面のいちばん手前（色は透け具合を掛けて渡す） */ blend?: 'add' | 'over' | 'solid' | 'screen'; both?: boolean; onTop?: boolean; uniforms?: Uniforms };

/** 前の回に遅かった端末は、次から平面の演出にする（アプリを開いている間） */
let tooSlow = false;
export const openTooSlow = () => tooSlow;

/** 10回: 時間割は、めくったり「すべてめくる」を押したりすると替わる */
export type Ten = {
  plan: RefObject<TenPlan>;
  /** 並ぶ場所。まだ測れていなければ空 */
  slots: RefObject<Rect[]>;
  /** 3Dの今の時刻を知らせる（毎コマ） */
  onTime: (now: number) => void;
  onSettled: (i: number) => void;
  /** 手前に大きく出ているか */
  onFocus: (on: boolean) => void;
};

export type Open3DProps = {
  size: Size;
  show: Show;
  ten?: Ten;
  /** 上に別の画面が重なっている（描くのを休む） */
  paused?: boolean;
  /** 推し色 */
  color: string;
  /** 写したカードの表の絵（10回は、横3×縦4に並べた1枚）。まだなら undefined */
  face?: string;
  rect: RefObject<Rect | null>;
  /** 始めてよい（絵の用意ができた） */
  go: boolean;
  /** 飛ばした */
  skipped: boolean;
  /** 平面のカードが上に重なったので、3Dのカードは隠す */
  covered: boolean;
  /** 流す曲。絵の時刻は、この曲の聞こえている所に合わせる */
  song: Song;
  onFrame: () => void;
  /** 絵と、いろいろな光の準備が全部できた */
  onLoaded: () => void;
  /** 振動と、めくる音 */
  onHit: (h: Omit<Hit, 'at'>) => void;
  /** 表が見え、平面のカードに替えてよい */
  onDone: () => void;
  onFail: (message: string) => void;
};

export default function Open3D(p: Open3DProps) {
  const { size, onFail, onFrame } = p;
  const visible = useVisible() && !p.paused;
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
          <Driver visible={visible} calm={p.covered} />
          <Hall {...p} />
        </Canvas>
      </FixedGL>
    </GLBoundary>
  );
}

/** 演出の間は毎コマ描く。結果を見ている間は1秒30コマに落として、熱と電池を抑える。画面を離れている間は描かない */
function Driver({ visible, calm }: { visible: boolean; calm: boolean }) {
  const get = useThree((st) => st.get);
  const [rest, setRest] = useState(false);
  useEffect(() => {
    if (!calm) return;
    const t = setTimeout(() => setRest(true), 2500);
    return () => clearTimeout(t);
  }, [calm]);
  useEffect(() => {
    get().setFrameloop(!visible ? 'never' : rest ? 'demand' : 'always');
    if (!visible || !rest) return;
    // 画面の書き換えにそろえて間引く（時間で区切ると、間隔が長短まちまちになってかくついて見える）
    let last = 0;
    let id = requestAnimationFrame(function step(now) {
      if (now - last > 27) {
        last = now;
        get().invalidate();
      }
      id = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(id);
  }, [visible, rest, get]);
  return null;
}

function useShared(color: string) {
  return useMemo(() => {
    const oshi = raw(color).lerp(raw('#FFFFFF'), 0.12);
    return {
      uT: { value: 0 }, uFlow: { value: 0 }, uSince: { value: -9 }, uCharge: { value: 0 }, uHouse: { value: 0 }, uSpread: { value: 1 }, uRain: { value: 0 }, uTier: { value: 0 },
      uCol: { value: oshi.clone() }, uPrev: { value: oshi.clone() }, uOshi: { value: oshi },
      uHit: { value: HOME.clone() }, uFlash: { value: 0 }, uAspect: { value: 0.5 }, uPower: { value: 1 }, uForm: { value: 0 },
      uPrint: { value: 0 }, uHas: { value: 0 }, uCell: { value: new THREE.Vector4(0, 0, 1, 1) }, uGlare: { value: -2 }, uAlpha: { value: 1 }, uRest: { value: 0 }, uLift: { value: 0 },
      uMap: { value: null as THREE.Texture | null }, uFoil: { value: null as THREE.Texture | null }, uBump: { value: null as THREE.Texture | null },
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

function Bits({ shared, src, geo, look, order = 0, when }: { shared: Shared; src: Src; geo: () => THREE.BufferGeometry; look?: Look; order?: number; when?: When }) {
  const mat = useLook(shared, src, look);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- 形は部品ごとに1回だけ作る
  const g = useDisposable(useMemo(() => geo(), []));
  return <mesh geometry={g} material={mat} frustumCulled={false} renderOrder={order} userData={{ when }} />;
}

/** 毎コマの計算に使い回す入れ物 */
const tmp = { at: new THREE.Vector3(), end: new THREE.Vector3(), fwd: new THREE.Vector3(), up: new THREE.Vector3(), right: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), look: new THREE.Vector3() };

function Hall({ show, ten, color, face, rect, go, skipped, covered, size, song, onLoaded, onHit, onDone }: Open3DProps) {
  const shared = useShared(color);
  const r = show.rarity;
  const t = useRef(0);
  const last = useRef({ tier: 0, burst: false, done: false, cue: 0, n: 0 });
  // 始まるまで: 絵が届いたか、届いてから描いたコマ数、曲が鳴り出すのを待った秒数
  const start = useRef({ back: false, art: false, frames: 0, warm: true, played: false, rolling: false, waited: 0 });
  const [clock] = useState(openClock);
  const gates = useRef<THREE.Object3D[]>([]);
  const [cues] = useState(() => (ten ? tenCues(planTen(ten.plan.current.rarities)) : cuesOf(show)).filter((c) => c.touch));
  const deck = useRef<DeckHandle>(null);
  // 飛ばしたときに進む時刻
  const end = ten ? ten.plan.current.dealt : show.done;
  const card = useRef<THREE.Group>(null);
  const aura = useRef<THREE.Group>(null);
  const word = useRef<THREE.Group>(null);
  const shell = useRef<THREE.Group>(null);
  const watch = useRef(slowWatch());
  const cols = useMemo(() => [shared.uOshi.value, ...TIER_HEX.slice(1).map(raw)], [shared]);
  // 毎コマ書き替える値は、描画の外から触る
  const live = useRef(shared);

  const put = useCallback((what: 'back' | 'art', maps: Partial<Record<'uMap' | 'uFoil' | 'uBump', THREE.Texture | null>>) => {
    for (const [k, v] of Object.entries(maps)) live.current[k as keyof typeof maps].value = v;
    start.current[what] = true;
  }, []);

  useFrame(({ camera, gl, scene }, delta) => {
    const u = live.current;
    const st = last.current;
    const s0 = start.current;
    // 絵が届いてから何コマか描けば、絵もシェーダーも渡し終わっている。渡し終わりを待ってから幕を上げる
    if (s0.warm && s0.back && s0.art && ++s0.frames === 3) {
      gl.getContext().getError();
      onLoaded();
    }
    if (go && s0.warm) {
      s0.warm = false;
      scene.traverse((o) => o.userData.when && gates.current.push(o));
    }
    if (skipped && t.current < end) {
      clock.jump(end);
      t.current = end;
      s0.rolling = true;
    } else if (go) {
      if (!s0.played) {
        s0.played = true;
        song.start();
      }
      // 音の位置を聞くのは、始まりのほかは何コマかに1回でよい
      const heard = !s0.rolling || st.n++ % 6 === 0 ? song.heard() : null;
      if (s0.rolling) t.current = clock.tick(delta, heard);
      else {
        // 音が出始めるのを待って、いっしょに動き出す。鳴らないときは音なしで始める
        s0.waited += delta;
        if (heard !== null || s0.waited > 0.35) {
          s0.rolling = true;
          clock.jump(heard ?? 0);
        }
      }
    }
    const now = QA.t ?? t.current;
    const m = momentAt(show, now);
    QA.drawn = now;

    if (go && !skipped) {
      // 番号を進めるのと読むのを1つの式に書くと、React Compiler が順番を入れ替えてしまう
      while (s0.rolling && st.cue < cues.length && cues[st.cue].at <= now) {
        const cue = cues[st.cue];
        st.cue += 1;
        onHit({ touch: cue.touch });
      }
      if (Platform.OS !== 'web' && now > 0.4 && now < end && watch.current(delta * 1000)) tooSlow = true;
    }
    if (now >= end && !st.done) {
      st.done = true;
      onDone();
    }

    // 光の色が替わったら、いまの色から新しい色へ波を流す。はじけた時も、前の色へは戻さない
    if (m.tier !== st.tier || m.since >= 0 !== st.burst) {
      u.uPrev.value.copy(u.uCol.value);
      st.tier = m.tier;
      st.burst = m.since >= 0;
    }
    // 一瞬で塗り替えず、短い間に移る
    u.uCol.value.copy(u.uPrev.value).lerp(cols[m.tier], Math.min(1, m.spread * 2.6));
    // 絵が間に合わずに始まったときは、届いてからすっと出す
    if (s0.art && u.uMap.value) u.uHas.value = s0.rolling && u.uHas.value < 1 ? Math.min(1, u.uHas.value + delta * 4) : 1;
    // 始まる前の何コマかは、あとで出る物も全部描いておく（初めて描く時の準備を、演出の途中でさせない）
    for (const o of gates.current) o.visible = (o.userData.when as When)(m);
    u.uT.value = now;
    u.uFlow.value = m.flow;
    u.uSince.value = m.since;
    u.uCharge.value = m.charge;
    u.uHouse.value = m.house;
    u.uSpread.value = m.spread;
    u.uRain.value = m.tier === 3 ? 1 : 0;
    u.uTier.value = m.tier;
    u.uFlash.value = m.flash;
    u.uAspect.value = size.w / size.h;
    u.uPrint.value = m.print;
    // 表が見えたら、つやが1回だけ走る（平面のカードに替わる前に走り終える）
    u.uGlare.value = -1.2 + Math.max(0, now - show.face + 0.3) * 3;
    u.uRest.value = ten ? 0 : Math.max(0, Math.min(1, (now - show.done) / 0.5));
    u.uPower.value = [0.35, 0.6, 0.9, 1.1][r];
    u.uForm.value = show.hush === null ? 0 : Math.max(0, Math.min(1, (now - show.hush - 0.05) / 0.75));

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
    if (ten) {
      ten.onTime(now);
      deck.current?.pose(camera, now, m, s0.warm);
    }
    if (aura.current) {
      aura.current.position.copy(tmp.at).addScaledVector(tmp.fwd, 0.9);
      aura.current.quaternion.copy(camera.quaternion);
    }
    if (shell.current) {
      shell.current.position.copy(HOME);
      shell.current.rotation.set(0, now * 0.5, 0);
      shell.current.visible = s0.warm || (u.uForm.value > 0 && m.since < 2.4);
    }
    if (word.current) {
      const inn = Math.min(1, m.title);
      const out = Math.max(0, m.title - 1.12);
      word.current.visible = s0.warm || (m.title > 0.01 && m.title < 1.98 && !skipped);
      const d = 5.2 - out * 4.4;
      const s = ((size.w / size.h) * tan * 2 * 5.2 * [0, 0.62, 0.78, 0.7][r]) / (0.88 * GACHA_RARITIES[r].label.length);
      word.current.position.copy(camera.position).addScaledVector(tmp.fwd, d).addScaledVector(tmp.up, -0.62);
      word.current.quaternion.copy(camera.quaternion);
      word.current.rotateY((1 - inn) * -1.3 + Math.sin(m.since * 1.4) * 0.12);
      word.current.rotateX(-0.12);
      word.current.scale.setScalar(s0.warm ? 0.001 : s * (m.title > 1 ? 1 : 0.4 + 0.6 * inn));
      u.uAlpha.value = 1 - Math.min(1, out * 1.5);
    }
  });

  return (
    <>
      <Suspense fallback={null}>
        <BackMaps onMaps={put} />
      </Suspense>
      {face ? (
        <Suspense fallback={null}>
          <ArtMap src={face} onMaps={put} />
        </Suspense>
      ) : null}
      <Bits shared={shared} src={S.DOME} geo={() => new THREE.SphereGeometry(40, 32, 24)} look={{ blend: 'solid', both: true }} order={-20} />
      <Bits shared={shared} src={S.BEAMS} geo={beamsGeo} look={{ both: true }} order={-10} />
      <Bits shared={shared} src={S.LIGHTS} geo={() => lightsGeo(COUNT.lights)} order={-8} />
      <Stage3 shared={shared} />
      <Bits shared={shared} src={S.DUST} geo={() => dustGeo(COUNT.dust)} order={3} />
      <Bits shared={shared} src={S.GATHER} geo={() => gatherGeo(COUNT.gather)} order={4} when={(m) => m.since < 0} />
      <group ref={aura}>
        <Sheet shared={shared} src={S.HALO} s={9} when={(m) => m.since > 0} />
        <Sheet shared={shared} src={S.SHOCK} s={9} z={0.3} when={(m) => m.since > 0 && m.since < 1.9} />
      </group>
      {ten ? (
        <Deck ref={deck} shared={shared} ten={ten} size={size} covered={covered} onHit={onHit} />
      ) : (
        <group ref={card}>
          <CardBody shared={shared} rarity={r} />
        </group>
      )}
      {r === 3 ? (
        <group ref={shell}>
          <Bits shared={shared} src={S.SHELL} geo={shellGeo} look={{ both: true }} order={6} />
        </group>
      ) : null}
      {COUNT.tapes[r] ? <Bits shared={shared} src={S.TAPES} geo={() => tapesGeo(COUNT.tapes[r])} look={{ blend: 'over', both: true }} order={5} when={(m) => m.since > 0} /> : null}
      <Bits shared={shared} src={S.CONFETTI} geo={() => confettiGeo(COUNT.confetti[r])} look={{ blend: 'over', both: true }} order={5} when={(m) => m.since > 0} />
      {r >= 1 ? (
        <group ref={word} visible={false}>
          <Word shared={shared} rarity={r} />
        </group>
      ) : null}
      <Veil shared={shared} />
    </>
  );
}

function Sheet({ shared, src, s, z = 0, h = s, when }: { shared: Shared; src: Src; s: number; z?: number; h?: number; when?: When }) {
  const mat = useLook(shared, src);
  return (
    <mesh material={mat} position={[0, 0, z]} renderOrder={-2} userData={{ when }}>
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

function CardBody({ shared, rarity }: { shared: Shared; rarity: GachaRarity }) {
  const body = useDisposable(useMemo(() => cardBodyGeo(), []));
  const plane = useDisposable(useMemo(() => cardFaceGeo(), []));
  const rim = useLook(shared, S.METAL, { blend: 'solid', uniforms: { uMetal: { value: rarity ? raw(METAL_HEX[rarity]) : shared.uOshi.value }, uIris: { value: rarity === 3 ? 1 : 0 }, uAlpha: { value: 1 }, uGlare: { value: -9 } } });
  return (
    <>
      <mesh geometry={body} material={rim} />
      <group rotation={[0, Math.PI, 0]}>
        <Face shared={shared} src={S.BACK} geo={plane} />
      </group>
      <Face shared={shared} src={S.FACE} geo={plane} />
    </>
  );
}

type Maps = (what: 'back' | 'art', maps: Partial<Record<'uMap' | 'uFoil' | 'uBump', THREE.Texture | null>>) => void;

/** カードの裏の絵。届いたら、全部のカードが指している値を書き替える（部品や材質は作り直さない） */
function BackMaps({ onMaps }: { onMaps: Maps }) {
  const foil = useTex(require('../../../assets/gacha3d/open-back.png'));
  const bump = useTex(require('../../../assets/gacha3d/open-back-bump.png'));
  useEffect(() => onMaps('back', { uFoil: foil, uBump: bump }), [foil, bump, onMaps]);
  return null;
}

/** 写したカードの表の絵。読めないときは、光の板のまま（平面のカードが上に出てくる） */
function ArtMap({ src, onMaps }: { src: string; onMaps: Maps }) {
  const tex = useImage(src);
  useEffect(() => {
    onMaps('art', { uMap: tex });
    if (tex) QA.art = true;
  }, [tex, onMaps]);
  useEffect(() => () => releaseTexture(src), [src]);
  return null;
}

/** カードの面（表か裏） */
function Face({ shared, src, geo, uniforms, over }: { shared: Shared; src: Src; geo: THREE.BufferGeometry; uniforms?: Uniforms; /** 重なりの順を決めて描く（10回） */ over?: boolean }) {
  const mat = useLook(shared, src, { blend: over ? 'over' : 'solid', uniforms });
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

/* ───────── 10回 ───────── */

type DeckHandle = { pose: (camera: THREE.Camera, now: number, m: Moment, warm: boolean) => void };
/** 鳴らしてから聞こえるまでの、おおよその遅れ（秒）。めくる音はこのぶん早く鳴らす */
const SOUND_LAG = 0.03;
/** 並んだカードまでの距離と、手前に出たカードまでの距離 */
const GRID_D = 4.6;
const BIG_D = 3.4;
const TAN = Math.tan((FOV * Math.PI) / 360);
export const ATLAS = { cols: 3, rows: 4 };
/** 重なりの順: 幕 → 並んだカード → 手前の幕 → 手前に出たカード */
const ORDER = { dim: 8, card: 10, focus: 40, big: 42, veil: 90 };

function Deck({ ref, shared, ten, size, covered, onHit }: { ref: Ref<DeckHandle>; shared: Shared; ten: Ten; size: Size; covered: boolean; onHit: Open3DProps['onHit'] }) {
  const cards = useRef<(CardHandle | null)[]>([]);
  const settledAt = useRef<boolean[]>([]);
  // いまの時間割の音と振動。時間割が替わったら作り直す
  const hits = useRef<{ plan: TenPlan | null; cards: Hit[][]; rung: number[]; sweep: Hit | null }>({ plan: null, cards: [], rung: [], sweep: null });
  const near = useRef(false);
  const dark = useMemo(() => ({ back: { value: 0 }, focus: { value: 0 } }), []);
  const darkRef = useRef(dark);
  const [when] = useState(() => ({ back: ((m) => m.since > 0) satisfies When, focus: () => dark.focus.value > 0.004 }));
  const body = useDisposable(useMemo(() => cardBodyGeo(), []));
  const plane = useDisposable(useMemo(() => cardFaceGeo(), []));
  const [rarities] = useState(() => ten.plan.current.rarities);

  useImperativeHandle(ref, () => ({
    pose(camera, now, m, warm) {
      const plan = ten.plan.current;
      const h = hits.current;
      if (h.plan !== plan) {
        const sweep = sweepOf(plan);
        // もう流し始めた音は、あとから1枚めくっても鳴らし直さない
        if (!h.plan?.swept.some(Boolean)) h.sweep = sweep;
        h.cards = rarities.map((_, i) => hitsOf(plan, i));
        h.plan = plan;
      }
      if (h.sweep && now + SOUND_LAG >= h.sweep.at) {
        onHit(h.sweep);
        h.sweep = null;
      }
      const slots = ten.slots.current;
      const { right, up, fwd } = tmp;
      let focus = 0;
      const place = (out: THREE.Vector3, cx: number, cy: number, d: number) => {
        const per = (2 * d * TAN) / size.h;
        return out.copy(camera.position).addScaledVector(fwd, d).addScaledVector(right, (cx - size.w / 2) * per).addScaledVector(up, (size.h / 2 - cy) * per);
      };
      rarities.forEach((r, i) => {
        const c = cards.current[i];
        if (!c) return;
        const p = poseTen(plan, i, now);
        for (let k = h.rung[i] ?? 0; k < h.cards[i].length && now + SOUND_LAG >= h.cards[i][k].at; k++) {
          h.rung[i] = k + 1;
          onHit(h.cards[i][k]);
        }
        if (!settledAt.current[i] && settled(plan, i, now)) {
          settledAt.current[i] = true;
          ten.onSettled(i);
        }
        const n = rarities.length;
        const slot = slots[i] ?? { x: size.w * (0.06 + 0.18 * (i % 5)), y: size.h * (0.38 + 0.14 * Math.floor(i / 5)), w: size.w * 0.16, h: size.w * 0.16 * CARD_H };
        const cx = slot.x + slot.w / 2;
        const cy = slot.y + slot.h / 2;
        // 台の上では、扇の形に重なって浮かぶ。はじけるとふわりと開く
        const fan = i - (n - 1) / 2;
        const open = 0.35 + 0.65 * m.charge + Math.max(0, Math.min(1, m.since * 3)) * 0.8;
        tmp.at.set(HOME.x + fan * 0.05 * open, HOME.y + Math.sin(now * 1.9 + i * 0.25) * 0.03 - Math.abs(fan) * 0.012 * open, HOME.z - i * 0.03);
        // 弧を描いて、自分の場所へ
        place(tmp.end, cx, cy, GRID_D);
        const arc = Math.sin(p.deal * Math.PI);
        tmp.at.lerp(tmp.end, p.deal).addScaledVector(right, arc * fan * 0.07).addScaledVector(up, arc * (0.9 - Math.abs(fan) * 0.05));
        const lift = p.lift;
        if (lift > 0) tmp.at.lerp(plan.big[i] ? place(tmp.end, size.w / 2, size.h * 0.46, BIG_D) : place(tmp.end, cx, cy, BIG_D), lift);
        const grid = (slot.w * 2 * GRID_D * TAN) / size.h;
        const bigS = (size.w * 0.6 * 2 * BIG_D * TAN) / size.h;
        const s = ((0.92 * m.card.scale + (grid - 0.92 * m.card.scale) * p.deal) * (1 - lift) + (plan.big[i] ? bigS : grid) * lift) * (1 + 0.04 * p.beat);
        // 溜めている間は、満ちるほど細かくふるえる。息をのむ間はぴたりと止まる
        const shiver = (p.strain + (1 - p.deal) * m.card.shake) * 0.012;
        if (shiver > 0) tmp.at.addScaledVector(right, Math.sin(now * 53 + i) * shiver).addScaledVector(up, Math.sin(now * 47 + 2 + i) * shiver);
        c.group.position.copy(tmp.at);
        tmp.q.setFromEuler(tmp.e.set(Math.sin(p.flip * Math.PI) * 0.12 + arc * 0.5, Math.PI + p.flip * Math.PI + arc * fan * 0.07, (1 - p.deal) * -fan * 0.045 * open - arc * fan * 0.09));
        c.group.quaternion.identity().slerp(camera.quaternion, p.deal).multiply(tmp.q);
        c.group.scale.setScalar(s);
        c.light.position.copy(tmp.at).addScaledVector(fwd, 0.05);
        c.light.quaternion.copy(camera.quaternion);
        // カードが横を向いている間は、後ろの光も細くする
        c.light.scale.set(s * Math.max(0.12, Math.abs(Math.cos(p.flip * Math.PI))), s, s);
        const up2 = plan.big[i] && lift > 0.02;
        if (up2) focus = Math.max(focus, lift);
        c.order(up2 ? ORDER.big : ORDER.card);
        c.group.visible = !covered;
        // こちらを向いていない面と、まだ光っていない後ろの光は描かない
        c.front.visible = warm || p.flip > 0.3;
        c.back.visible = warm || p.flip < 0.7;
        c.light.visible = warm || p.deal > 0;
        const u = c.uniforms;
        u.uPrint.value = p.print;
        u.uGlare.value = -1.2 + Math.max(0, p.since - 0.3) * 2.8;
        u.uFlip.value = p.since;
        // 平面のカードに替わったあとも、後ろの光は残す
        u.uGlowOn.value = p.deal * (r >= 2 ? 0.6 + 0.55 * p.strain + 0.25 * p.beat : p.flip * [0.12, 0.3][r]);
        // URも、めくる前は金のまま。溜めの最後に虹へ変わる
        if (r === 3) {
          u.uRain.value = p.rain;
          u.uIris.value = p.rain;
        }
      });
      if (focus > 0.05 !== near.current) {
        near.current = focus > 0.05;
        ten.onFocus(near.current);
      }
      const d = darkRef.current;
      d.back.value = 0.62 * Math.max(0, Math.min(1, (now - plan.leave[0]) / 0.6));
      d.focus.value = 0.6 * focus;
    },
  }));

  return (
    <>
      <Curtain shared={shared} dark={dark.back} order={ORDER.dim} when={when.back} />
      <Curtain shared={shared} dark={dark.focus} order={ORDER.focus} when={when.focus} />
      {rarities.map((r, i) => (
        <TenCard
          key={i}
          ref={(h) => {
            cards.current[i] = h;
          }}
          shared={shared}
          index={i}
          rarity={r}
          body={body}
          plane={plane}
        />
      ))}
    </>
  );
}

function Curtain({ shared, dark, order, when }: { shared: Shared; dark: THREE.IUniform; order: number; when: When }) {
  const mat = useLook(shared, S.DIM, { blend: 'over', onTop: true, uniforms: { uDark: dark } });
  // 先に描いた銀テープより、後から描くカードを必ず手前に出す
  return (
    <mesh material={mat} renderOrder={order} frustumCulled={false} userData={{ when }} onAfterRender={(gl) => gl.clearDepth()}>
      <planeGeometry args={[1, 1]} />
    </mesh>
  );
}

type CardHandle = { group: THREE.Group; light: THREE.Mesh; front: THREE.Object3D; back: THREE.Object3D; order: (n: number) => void; uniforms: Uniforms };

function TenCard({ ref, shared, index, rarity, body, plane }: { ref: Ref<CardHandle>; shared: Shared; index: number; rarity: GachaRarity; body: THREE.BufferGeometry; plane: THREE.BufferGeometry }) {
  const group = useRef<THREE.Group>(null);
  const light = useRef<THREE.Mesh>(null);
  const front = useRef<THREE.Group>(null);
  const back = useRef<THREE.Group>(null);
  const order = useRef(0);
  // 1枚ごとの値（光の色・めくれ具合・絵の中の場所）。会場と同じ名前の値を、自分の物に差し替える
  const [own] = useState(() => ({
    // URの色は uRain で虹にする。それまではSSRと同じ金
    uCol: { value: rarity ? raw(TIER_HEX[Math.min(rarity, 2)]) : shared.uOshi.value.clone() },
    uRain: { value: 0 },
    uIris: { value: 0 },
    uPrint: { value: 0 },
    uGlare: { value: -2 },
    uFlip: { value: -1 },
    uGlowOn: { value: 0 },
    uRank: { value: [0.35, 0.6, 1, 1.25][rarity] },
    uCell: { value: new THREE.Vector4((index % ATLAS.cols) / ATLAS.cols, 1 - (Math.floor(index / ATLAS.cols) + 1) / ATLAS.rows, 1 / ATLAS.cols, 1 / ATLAS.rows) },
  }));
  const live = useRef(own);
  useImperativeHandle(ref, () => ({
    group: group.current!,
    light: light.current!,
    front: front.current!,
    back: back.current!,
    uniforms: live.current,
    order(n) {
      if (order.current === n) return;
      order.current = n;
      if (light.current) light.current.renderOrder = n;
      group.current?.traverse((o) => (o.renderOrder = n + 1));
    },
  }));
  const rim = useLook(shared, S.METAL, { blend: 'over', uniforms: { uMetal: { value: rarity ? raw(METAL_HEX[Math.min(rarity, 2)]) : shared.uOshi.value }, uIris: own.uIris, uAlpha: { value: 1 }, uGlare: { value: -9 } } });
  const glow = useLook(shared, S.CARD_LIGHT, { onTop: true, uniforms: own });
  // SSR以上は、めくる前から裏の箔が金に光る（今までの10回と同じ予告）。SSRかURかは、めくるまで分からない。RとSRは同じ裏
  const hint = rarity >= 2 ? own : { uCol: { value: raw('#CFE0FF') }, uRain: { value: 0 } };
  return (
    <>
      <mesh ref={light} material={glow}>
        <planeGeometry args={[2.6, 3.64]} />
      </mesh>
      <group ref={group}>
        <mesh geometry={body} material={rim} />
        <group ref={back} rotation={[0, Math.PI, 0]}>
          <Face shared={shared} src={S.BACK} geo={plane} uniforms={{ uCol: hint.uCol, uRain: hint.uRain }} over />
        </group>
        <group ref={front}>
          <Face shared={shared} src={S.FACE} geo={plane} uniforms={own} over />
        </group>
      </group>
    </>
  );
}

/** 画面全体の光と四すみ、はじけた瞬間の横長の光 */
function Veil({ shared }: { shared: Shared }) {
  const veil = useLook(shared, S.VEIL, { blend: 'screen', onTop: true });
  const flare = useLook(shared, S.FLARE, { onTop: true });
  return (
    <>
      <mesh material={flare} position={[HOME.x, HOME.y, 0.8]} renderOrder={7} frustumCulled={false} userData={{ when: ((m) => (m.since < 0 ? m.charge > 0.8 : m.since < 2.2)) satisfies When }}>
        <planeGeometry args={[9, 9]} />
      </mesh>
      <mesh material={veil} renderOrder={ORDER.veil} frustumCulled={false}>
        <planeGeometry args={[1, 1]} />
      </mesh>
    </>
  );
}

