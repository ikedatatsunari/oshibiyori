/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 痛バ（痛いバッグ）の3D。ふっくらした布のトート、透明窓（PVC）、フェルトの台紙、立体の缶バッジ、
// 持ち手・Dカン・ファスナー・タグ。指で回すと、窓の反射と缶バッジのつやが動く。
import { Suspense, useEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';

import { useReduceMotion } from '@/components/decor-art';
import { tone } from '@/components/gacha/items';
import type { Crop } from '@/lib/goods-photo';
import type { Pt } from '@/lib/itabag';
import type { Itabag } from '@/lib/types';
import type { ViewScene } from '@/lib/view-mode';

import { useFrame } from './gl';
import { Badge3D, TextPlane } from './items3d';
import { BoardColor, Env, holdKey, holdPhotoTextures, metalMaterial, radialTex, repeatTex, retainOshiTextures, roundedRectShape, shapeGeometry, SoftShadow, Sparkles, Stage, useDisposable, useTex, type MetalKind, type StageHandle } from './kit';
import type { Src } from './gl';
import { ViewStage, type ViewSession } from './viewer';

export type Badge3DSpec = { src: Src; rim: MetalKind; /** 自分で選んだ写真のとき、その見せ方 */ crop?: Crop } | null;

const BW = 3.0;
const BH = 2.9;
const DEPTH = 0.46;
const BEV = 0.12;
const ZF = DEPTH / 2 + BEV;
/** 窓の幅（まるは外周が広がるので小さめ） */
const winWidth = (shape: Itabag['shape']) => (shape === 'round' ? 1.95 : 2.25);
const WIN_Y = -0.08;

/**
 * 窓の形。缶バッジを並べる関数（src/lib/itabag.ts の slotPoints）と同じ「内側」の判定から外周をなぞり、
 * 缶バッジの半径ぶん外へ広げる。こうすると端の缶バッジが窓からはみ出さない。
 */
function windowShape(shape: Itabag['shape'], badgeFracR: number) {
  const WW = winWidth(shape);
  if (shape === 'square') return roundedRectShape(WW * 1.03, WW * 1.03, 0.14);
  const inside = (u: number, v: number) => {
    if (shape === 'round') return u * u + v * v <= 0.92;
    const X = u * 1.3;
    const Y = -v * 1.3 + 0.2;
    const a = X * X + Y * Y - 1;
    return a * a * a - X * X * Y * Y * Y <= 0;
  };
  const cv = shape === 'heart' ? 0.05 : 0;
  const margin = badgeFracR * 2 + 0.05;
  const pts: THREE.Vector2[] = [];
  const N = 180;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    const du = Math.sin(th);
    const dv = -Math.cos(th);
    let lo = 0;
    let hi = 1.6;
    for (let k = 0; k < 28; k++) {
      const m = (lo + hi) / 2;
      if (inside(du * m, cv + dv * m)) lo = m;
      else hi = m;
    }
    const r = lo + margin;
    const u = du * r;
    const v = cv + dv * r;
    pts.push(new THREE.Vector2((u * WW) / 2, (-v * WW) / 2));
  }
  // 角をなめらかにする
  const smooth = pts.map((p, i) => {
    const a = pts[(i + N - 1) % N];
    const b = pts[(i + 1) % N];
    return new THREE.Vector2((a.x + p.x * 2 + b.x) / 4, (a.y + p.y * 2 + b.y) / 4);
  });
  return new THREE.Shape(smooth);
}

/** 窓の点（0..1）→ 3D の位置 */
function toWin(p: Pt, WW: number): [number, number] {
  return [(p.x - 0.5) * WW, WIN_Y + (0.5 - p.y) * WW];
}

/** PVC の反射（斜めの光の帯） */
let streakTex: THREE.Texture | null = null;
function pvcStreaks() {
  if (streakTex) return streakTex;
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const t = (x + y) / (2 * n);
      const band = Math.exp(-(((t - 0.22) / 0.035) ** 2)) * 0.9 + Math.exp(-(((t - 0.3) / 0.012) ** 2)) * 0.7 + Math.exp(-(((t - 0.78) / 0.05) ** 2)) * 0.35;
      const edge = Math.max(0, 1 - Math.min(x, y, n - 1 - x, n - 1 - y) / 10) * 0.25;
      const i = (y * n + x) * 4;
      data[i] = 255;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = Math.round(Math.min(1, band + edge) * 255);
    }
  streakTex = new THREE.DataTexture(data, n, n);
  streakTex.needsUpdate = true;
  streakTex.magFilter = THREE.LinearFilter;
  streakTex.minFilter = THREE.LinearFilter;
  return streakTex;
}

function Body({ color }: { color: string }) {
  const fabric = useTex(require('../../../assets/gacha/fabric.png'));
  const geo = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(BW - BEV * 2, BH - BEV * 2, 0.24), { depth: DEPTH, bevelEnabled: true, bevelThickness: BEV, bevelSize: BEV, bevelSegments: 5, curveSegments: 16 }), []));
  const mat = useDisposable(useMemo(() => {
    // 布目は色ではなく凹凸として貼る（白いカバンが灰色にならないように）
    const t = repeatTex(fabric, 2.2);
    const c = new THREE.Color(color);
    const dark = c.getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
    return new THREE.MeshPhysicalMaterial({ color, bumpMap: t, bumpScale: 2.2, roughness: 0.86, sheen: 0.5, sheenRoughness: 0.5, sheenColor: new THREE.Color(dark ? tone(color, 0.4) : '#FFFFFF') });
  }, [fabric, color]), true);
  return <mesh geometry={geo} material={mat} position={[0, 0, -DEPTH / 2]} />;
}

/** 窓のまわり：フェルトの台紙・パイピング・ステッチ・PVC */
function Window({ shape, color, trim, badgeR, children }: { shape: Itabag['shape']; color: string; trim: string; badgeR: number; children: React.ReactNode }) {
  const fabric = useTex(require('../../../assets/gacha/fabric.png'));
  const s = useMemo(() => windowShape(shape, badgeR), [shape, badgeR]);
  const board = useDisposable(useMemo(() => shapeGeometry(s, 64), [s]));
  const outline = useDisposable(useMemo(() => {
    const pts = s.getSpacedPoints(160).map((p) => new THREE.Vector3(p.x, p.y, 0));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 240, 0.045, 10, true);
  }, [s]));
  const stitches = useMemo(() => {
    const pts = s.getSpacedPoints(90);
    const cx = 0;
    const cy = shape === 'heart' ? 0.05 : 0;
    return pts.slice(0, -1).map((p, i) => {
      const q = pts[(i + 1) % (pts.length - 1)];
      const dx = p.x - cx;
      const dy = p.y - cy;
      const k = 1 + 0.11 / Math.max(0.3, Math.hypot(dx, dy));
      return { x: cx + dx * k, y: cy + dy * k, rot: Math.atan2(q.y - p.y, q.x - p.x) };
    });
  }, [s, shape]);
  const felt = useDisposable(useMemo(() => {
    const t = repeatTex(fabric, 4);
    const base = new THREE.Color(color);
    const felt = base.getHSL({ h: 0, s: 0, l: 0 }).l > 0.85 ? new THREE.Color('#FFE3EE') : base.clone().lerp(new THREE.Color('#FFFFFF'), 0.62);
    return new THREE.MeshPhysicalMaterial({ color: felt, bumpMap: t, bumpScale: 3, roughness: 0.96, sheen: 0.5, sheenColor: new THREE.Color('#FFFFFF') });
  }, [fabric, color]), true);
  const pipe = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: trim, roughness: 0.35, clearcoat: 0.8 }), [trim]));
  const pvc = useDisposable(useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: '#FFFFFF',
        map: pvcStreaks(),
        transparent: true,
        opacity: 0.22,
        roughness: 0.04,
        metalness: 0,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
        envMapIntensity: 1.4,
        depthWrite: false,
      }),
    [],
  ));
  const stitchColor = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35 ? '#FFFFFF' : tone(color, -0.45);
  return (
    <group position={[0, WIN_Y, ZF]}>
      <mesh geometry={board} material={felt} position={[0, 0, 0.004]} />
      {/* 台紙のふちの陰 */}
      <mesh geometry={outline} material={pipe} position={[0, 0, 0.055]} />
      {stitches.map((p, i) => (
        <mesh key={i} position={[p.x, p.y, 0.006]} rotation={[0, 0, p.rot]}>
          <boxGeometry args={[0.05, 0.012, 0.006]} />
          <meshStandardMaterial color={stitchColor} roughness={0.9} />
        </mesh>
      ))}
      <group position={[0, -WIN_Y, 0]}>{children}</group>
      <mesh geometry={board} material={pvc} position={[0, 0, 0.1]} renderOrder={10} />
    </group>
  );
}

function Handles({ trim }: { trim: string }) {
  const top = BH / 2;
  const tube = useDisposable(useMemo(() => {
    const pts = [
      [-0.78, top - 0.05],
      [-0.82, top + 0.55],
      [-0.55, top + 1.12],
      [0, top + 1.32],
      [0.55, top + 1.12],
      [0.82, top + 0.55],
      [0.78, top - 0.05],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.07, 14, false);
  }, [top]));
  const strap = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: trim, roughness: 0.55, sheen: 0.5, sheenColor: new THREE.Color('#FFFFFF') }), [trim]));
  const metal = useDisposable(useMemo(() => metalMaterial('silver', '#FFFFFF'), []));
  return (
    <group>
      {[0.16, -0.16].map((z) => (
        <group key={z} position={[0, 0, z]} rotation={[z > 0 ? 0.08 : -0.08, 0, 0]}>
          <mesh geometry={tube} material={strap} />
        </group>
      ))}
      {/* Dカンとタブ */}
      {[-0.78, 0.78].map((x) =>
        [0.16, -0.16].map((z) => (
          <group key={`${x}${z}`} position={[x, top - 0.02, z]}>
            <mesh material={metal} rotation={[0, Math.PI / 2, 0]}>
              <torusGeometry args={[0.09, 0.016, 8, 24]} />
            </mesh>
            <mesh position={[0, -0.16, 0]}>
              <boxGeometry args={[0.16, 0.2, 0.05]} />
              <meshPhysicalMaterial color={trim} roughness={0.5} />
            </mesh>
          </group>
        )),
      )}
      <Zipper trim={trim} metal={metal} />
    </group>
  );
}

/** カバンの口：上の面を左の角から右の角までなぞる線（z は前後の真ん中）と、その場所の向き */
function mouthPath(n: number) {
  const hw = BW / 2 - BEV;
  const hh = BH / 2 - BEV;
  const r = 0.24;
  const corner = (side: 1 | -1, t: number) => {
    // 本体の角（2次のベジェ曲線）を、ふくらみ（BEV）の分だけ外へ広げた線
    const a = new THREE.Vector2(side * hw, hh - r);
    const b = new THREE.Vector2(side * hw, hh);
    const c = new THREE.Vector2(side * (hw - r), hh);
    const p = a.clone().multiplyScalar((1 - t) ** 2).addScaledVector(b, 2 * t * (1 - t)).addScaledVector(c, t * t);
    const d = b.clone().sub(a).multiplyScalar(2 * (1 - t)).addScaledVector(c.clone().sub(b), 2 * t);
    const out = new THREE.Vector2(d.y, -d.x).normalize().multiplyScalar(side);
    return p.addScaledVector(out, BEV);
  };
  const line: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) line.push(corner(-1, 0.25 + (0.75 * i) / 8));
  for (let i = 8; i >= 0; i--) line.push(corner(1, 0.25 + (0.75 * i) / 8));
  const curve = new THREE.CurvePath<THREE.Vector2>();
  for (let i = 1; i < line.length; i++) curve.add(new THREE.LineCurve(line[i - 1], line[i]));
  return Array.from({ length: n }, (_, i) => {
    const p = curve.getPointAt(i / (n - 1));
    const t = curve.getTangentAt(Math.min(0.999, Math.max(0.001, i / (n - 1))));
    return { x: p.x, y: p.y, angle: Math.atan2(t.y, t.x) };
  });
}

/** 口の線に沿った帯（前後の幅 z0..z1、面からの高さ lift） */
function mouthRibbon(z0: number, z1: number, lift: number) {
  const path = mouthPath(72);
  const pos: number[] = [];
  const idx: number[] = [];
  path.forEach((p, i) => {
    const nx = -Math.sin(p.angle) * lift;
    const ny = Math.cos(p.angle) * lift;
    pos.push(p.x + nx, p.y + ny, z0, p.x + nx, p.y + ny, z1);
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const TEETH = 92;

/** ファスナー。カバンの口の面にぴったり沿わせ、角のところで左右のわきへ回り込む */
function Zipper({ trim, metal }: { trim: string; metal: THREE.Material }) {
  const tape = useDisposable(useMemo(() => mouthRibbon(-0.075, 0.075, 0.003), []));
  const slot = useDisposable(useMemo(() => mouthRibbon(-0.03, 0.03, 0.005), []));
  const lips = useDisposable(useMemo(() => {
    const line = mouthPath(72).map((p) => new THREE.Vector3(p.x, p.y, 0));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 90, 0.014, 8, false);
  }, []));
  const teeth = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const mesh = teeth.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 0, 1);
    const one = new THREE.Vector3(1, 1, 1);
    mouthPath(TEETH).forEach((p, i) => {
      q.setFromAxisAngle(up, p.angle);
      // 歯は左右から交互にかみ合う
      m.compose(new THREE.Vector3(p.x - Math.sin(p.angle) * 0.008, p.y + Math.cos(p.angle) * 0.008, i % 2 ? 0.008 : -0.008), q, one);
      mesh.setMatrixAt(i, m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, []);
  const top = BH / 2;
  return (
    <group>
      <mesh geometry={tape}>
        <meshStandardMaterial color={tone(trim, -0.45)} roughness={0.85} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={slot}>
        <meshStandardMaterial color="#1B1B22" roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {[-0.08, 0.08].map((z) => (
        <mesh key={z} geometry={lips} position={[0, 0, z]}>
          <meshPhysicalMaterial color={trim} roughness={0.5} clearcoat={0.4} />
        </mesh>
      ))}
      <instancedMesh ref={teeth} args={[undefined, undefined, TEETH]} material={metal} frustumCulled={false}>
        <boxGeometry args={[0.018, 0.012, 0.045]} />
      </instancedMesh>
      {/* スライダーと引き手（引き手は前へ倒れて、口のふちに乗る） */}
      <group position={[0.42, top, 0]}>
        <mesh material={metal} position={[0, 0.02, 0]}>
          <boxGeometry args={[0.11, 0.026, 0.085]} />
        </mesh>
        <mesh material={metal} position={[0, 0.036, 0]}>
          <boxGeometry args={[0.03, 0.014, 0.06]} />
        </mesh>
        <mesh material={metal} position={[0, 0.03, 0.075]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.03, 0.008, 8, 20]} />
        </mesh>
        <mesh material={metal} position={[0, 0.022, 0.18]}>
          <boxGeometry args={[0.05, 0.014, 0.16]} />
        </mesh>
      </group>
    </group>
  );
}

/** ブランドのタグ。side: 窓が角まである形（四角）では、わきの縫い目からひもで下げる */
function Tag({ color, side }: { color: string; side: boolean }) {
  const geo = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(0.52, side ? 0.27 : 0.2, 0.05), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }), [side]));
  const cord = useDisposable(useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.33, 0.5, 0], [-0.2, 0.47, 0.02], [-0.05, 0.3, 0.03], [0, 0.09, 0.034]].map((p) => new THREE.Vector3(...p))), 24, 0.011, 6, false), []));
  const dark = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35;
  const face = dark ? '#F4EEE6' : '#6B4A3A';
  const ink = dark ? '#6B4A3A' : '#F7E9D7';
  return (
    <group position={side ? [BW / 2 + 0.32, -0.55, 0] : [BW / 2 - 0.5, -BH / 2 + 0.24, ZF - 0.01]}>
      <mesh geometry={geo}>
        <meshPhysicalMaterial color={face} roughness={0.5} clearcoat={0.4} />
      </mesh>
      {side ? (
        <>
          <mesh geometry={cord}>
            <meshStandardMaterial color="#E9C46A" roughness={0.45} metalness={0.4} />
          </mesh>
          <mesh position={[0, 0.09, 0.031]}>
            <torusGeometry args={[0.024, 0.008, 6, 20]} />
            <meshStandardMaterial color="#E9C46A" roughness={0.3} metalness={0.7} />
          </mesh>
        </>
      ) : null}
      <TextPlane k="brand" h={0.11} color={ink} y={side ? -0.035 : 0} z={0.032} />
    </group>
  );
}

/** 選んでいる位置の光の輪 */
function PickRing({ x, y, r }: { x: number; y: number; r: number }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) {
      ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 5) * 0.05);
    }
  });
  return (
    <mesh ref={ref} position={[x, y, 0.07]}>
      <torusGeometry args={[r * 1.08, 0.02, 8, 48]} />
      <meshBasicMaterial color="#FF5C9A" toneMapped={false} />
    </mesh>
  );
}

export function BagScene({
  shape,
  color,
  trim,
  points,
  badges,
  badgeD,
  selected,
  glow,
  dark,
  still = false,
  oshiKey,
  viewing = false,
}: {
  shape: Itabag['shape'];
  color: string;
  trim: string;
  points: Pt[];
  badges: Badge3DSpec[];
  /** 缶バッジの直径（窓の幅に対する割合） */
  badgeD: number;
  selected?: number | null;
  /** 推し色の光（後ろのにじみ・きらめき） */
  glow: string;
  dark: boolean;
  /** 「視差効果を減らす」のとき true */
  still?: boolean;
  /** ガチャの痛バ: 缶バッジの推し（その推しの写真を「最近使った」にする）。グッズの痛バでは渡さない */
  oshiKey?: string;
  /** 眺めている間は、空いた場所の輪を出さない */
  viewing?: boolean;
}) {
  const WW = winWidth(shape);
  const d = badgeD * WW;
  const badgeSrcKey = [...new Set(badges.map((b) => (b && !b.crop && typeof b.src === 'string' ? b.src : '')).filter(Boolean))].join('\n');
  useEffect(() => {
    if (oshiKey) retainOshiTextures(oshiKey, badgeSrcKey ? badgeSrcKey.split('\n') : []);
  }, [oshiKey, badgeSrcKey]);
  const own = holdKey(badges.map((b) => (b?.crop && typeof b.src === 'string' ? b.src : undefined)));
  useEffect(() => holdPhotoTextures(own ? own.split('\n') : []), [own]);
  return (
    <BoardColor value={glow}>
      <Env intensity={dark ? 0.9 : 0.7} />
      <ambientLight intensity={dark ? 0.4 : 0.35} />
      <hemisphereLight args={['#FFFFFF', dark ? '#1B2A4A' : '#F3DCE6', dark ? 0.5 : 0.45]} />
      <directionalLight position={[2.5, 4, 5]} intensity={dark ? 1.5 : 1.5} color="#FFF6EC" />
      <directionalLight position={[-4, 2, 3]} intensity={0.5} color={dark ? tone(glow, 0.3) : '#E8F0FF'} />
      <pointLight position={[0, 1, 3]} intensity={0.4} decay={0} distance={6} />

      <mesh position={[0, 0.6, -2.2]}>
        <planeGeometry args={[9, 9]} />
        <meshBasicMaterial map={radialTex()} color={glow} transparent opacity={dark ? 0.55 : 0.35} blending={dark ? THREE.AdditiveBlending : THREE.NormalBlending} depthWrite={false} />
      </mesh>
      <SoftShadow w={4.2} d={1.6} pos={[0, -BH / 2 - BEV - 0.01, 0.05]} opacity={dark ? 0.7 : 0.35} />

      <group>
        <Suspense fallback={null}>
          <Body color={color} />
        </Suspense>
        <Handles trim={trim} />
        <Suspense fallback={null}>
          <Window shape={shape} color={color} trim={trim} badgeR={badgeD / 2}>
            {points.map((p, i) => {
              const [x, y] = toWin(p, WW);
              const b = badges[i];
              return (
                <group key={i}>
                  {b ? (
                    <group position={[x, y, 0.012 + 0.065 * d]}>
                      <Suspense fallback={null}>
                        <Badge3D src={b.src} crop={b.crop} rim={b.rim} d={d * 0.97} color={glow} />
                      </Suspense>
                    </group>
                  ) : viewing ? null : (
                    <mesh position={[x, y, 0.008]}>
                      <ringGeometry args={[d * 0.42, d * 0.47, 40]} />
                      <meshBasicMaterial color={dark ? '#FFFFFF' : '#000000'} transparent opacity={dark ? 0.35 : 0.18} />
                    </mesh>
                  )}
                  {selected === i ? <PickRing x={x} y={y} r={d / 2} /> : null}
                </group>
              );
            })}
          </Window>
          <Tag color={color} side={shape === 'square'} />
        </Suspense>
      </group>
      {dark ? <Sparkles still={still} count={30} area={[5, 4, 1.5]} center={[0, 0.6, -0.8]} color={tone(glow, 0.6)} size={0.1} /> : null}
    </BoardColor>
  );
}

const FOV = 38;
/** 眺めるときの見せ方：全体から、窓、缶バッジを数か所（多いときは散らばった5か所） */
export function bagViewScene(shape: Itabag['shape'], points: Pt[], badgeD: number, filled: number[]): ViewScene {
  const WW = winWidth(shape);
  const w = Math.max(0.95, badgeD * WW * 1.9);
  const n = Math.min(5, filled.length);
  const picks = Array.from({ length: n }, (_, k) => filled[Math.floor(((k + 0.5) * filled.length) / n)]);
  // 四角は、わきに下げたタグまで入れる
  const side = shape === 'square' ? 2.12 : BW / 2 + 0.05;
  return {
    fov: FOV,
    at: [0, 0.68, 0],
    yaw: 0,
    pitch: 0.07,
    tallPitch: 0.1,
    must: [[-BW / 2 - 0.05, -BH / 2 - 0.1, ZF], [BW / 2 + 0.05, -BH / 2 - 0.1, ZF], [side, -0.6, 0], [-side, -0.6, 0], [-0.9, BH / 2 + 1.42, 0.3], [0.9, BH / 2 + 1.42, 0.3]],
    limits: { yaw: [-0.95, 0.95], pitch: [-0.2, 0.55], near: 1.7 },
    box: [[-1.4, -1.3, 0], [1.4, 2.4, ZF]],
    stops: filled.length
      ? [
          { at: [0, WIN_Y, ZF], yaw: -0.3, pitch: 0.1, w: WW * 1.02, h: WW * 1.1 },
          ...picks.map((i) => {
            const [x, y] = toWin(points[i], WW);
            return { at: [x, y, ZF] as [number, number, number], yaw: x > 0.1 ? 0.34 : -0.34, pitch: 0.12, w, h: w };
          }),
        ]
      : [],
  };
}

export type BagViewProps = Omit<Parameters<typeof BagScene>[0], 'selected' | 'still' | 'viewing'> & { bg: string };

/** 全画面で眺める痛バ（ふだんの痛バとは別に、新しく開く3D） */
export function BagFull({ bg, session, ...bag }: BagViewProps & { session: ViewSession }) {
  const { shape, points, badges, badgeD } = bag;
  const scene = useMemo(() => bagViewScene(shape, points, badgeD, points.flatMap((_, i) => (badges[i] ? [i] : []))), [shape, points, badges, badgeD]);
  return (
    <ViewStage session={session} scene={scene} bg={bg}>
      <BagScene {...bag} still={session.still} viewing />
    </ViewStage>
  );
}

export function Bag3DView({
  width,
  height,
  bg,
  onFail,
  onReady,
  handle,
  ...scene
}: Parameters<typeof BagScene>[0] & {
  width: number;
  height: number;
  bg: string;
  onFail?: (message: string) => void;
  onReady?: () => void;
  handle?: Ref<StageHandle | null>;
}) {
  const still = useReduceMotion();
  return (
    <Stage
      label="痛バ"
      width={width}
      fullHeight={height}
      height={height}
      bg={bg}
      start={{ yaw: 0, pitch: 0.06, r: 7.6 }}
      limits={{ yaw: [-0.95, 0.95], pitch: [-0.2, 0.5], r: [4.2, 9.6] }}
      target={[0, 0.62, 0]}
      fov={FOV}
      onFail={onFail}
      onReady={onReady}
      handle={handle}>
      <BagScene {...scene} still={still} />
    </Stage>
  );
}

export default Bag3DView;
