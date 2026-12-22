/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 痛バ（痛いバッグ）の3D。ふっくらした布のトート、透明窓（PVC）、フェルトの台紙、立体の缶バッジ、
// 持ち手・Dカン・ファスナー・タグ。指で回すと、窓の反射と缶バッジのつやが動く。
import { Suspense, useEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';

import { useReduceMotion } from '@/components/decor-art';
import { tone } from '@/components/gacha/items';
import type { Pt } from '@/lib/itabag';
import type { Itabag } from '@/lib/types';

import { useFrame } from './gl';
import { Badge3D, TextPlane } from './items3d';
import { Env, metalMaterial, radialTex, repeatTex, retainOshiTextures, roundedRectShape, shapeGeometry, SoftShadow, Sparkles, Stage, useDisposable, useTex, type MetalKind, type StageHandle } from './kit';
import type { Src } from './gl';

export type Badge3DSpec = { src: Src; rim: MetalKind } | null;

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
      {/* ファスナー */}
      <mesh position={[0, top + BEV * 0.55, 0]}>
        <boxGeometry args={[BW - 0.9, 0.02, 0.12]} />
        <meshStandardMaterial color="#26262C" roughness={0.6} />
      </mesh>
      {Array.from({ length: 40 }, (_, i) => (
        <mesh key={i} position={[-(BW - 1.0) / 2 + (i * (BW - 1.0)) / 39, top + BEV * 0.55 + 0.012, 0]}>
          <boxGeometry args={[0.025, 0.01, 0.05]} />
          <meshStandardMaterial color="#B9BEC6" metalness={0.9} roughness={0.3} />
        </mesh>
      ))}
      <group position={[0.82, top + BEV * 0.55 + 0.02, 0.05]} rotation={[0.3, 0, 0]}>
        <mesh material={metal}>
          <boxGeometry args={[0.07, 0.03, 0.14]} />
        </mesh>
        <mesh material={metal} position={[0, -0.02, 0.15]} rotation={[0, 0, 0]}>
          <torusGeometry args={[0.04, 0.012, 8, 20]} />
        </mesh>
      </group>
    </group>
  );
}

function Tag({ color }: { color: string }) {
  const geo = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(0.52, 0.2, 0.05), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }), []));
  const dark = new THREE.Color(color).getHSL({ h: 0, s: 0, l: 0 }).l < 0.35;
  return (
    <group position={[BW / 2 - 0.5, -BH / 2 + 0.24, ZF - 0.01]}>
      <mesh geometry={geo}>
        <meshPhysicalMaterial color={dark ? '#F4EEE6' : '#6B4A3A'} roughness={0.5} clearcoat={0.4} />
      </mesh>
      <TextPlane k="brand" h={0.11} color={dark ? '#6B4A3A' : '#F7E9D7'} z={0.032} />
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
}) {
  const WW = winWidth(shape);
  const d = badgeD * WW;
  const badgeSrcKey = [...new Set(badges.map((b) => (b && typeof b.src === 'string' ? b.src : '')).filter(Boolean))].join('\n');
  useEffect(() => {
    if (oshiKey) retainOshiTextures(oshiKey, badgeSrcKey ? badgeSrcKey.split('\n') : []);
  }, [oshiKey, badgeSrcKey]);
  return (
    <>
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
                        <Badge3D src={b.src} rim={b.rim} d={d * 0.97} color={glow} />
                      </Suspense>
                    </group>
                  ) : (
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
          <Tag color={color} />
        </Suspense>
      </group>
      {dark ? <Sparkles still={still} count={30} area={[5, 4, 1.5]} center={[0, 0.6, -0.8]} color={tone(glow, 0.6)} size={0.1} /> : null}
    </>
  );
}

export function Bag3DView({
  height,
  bg,
  onFail,
  onReady,
  handle,
  ...scene
}: Parameters<typeof BagScene>[0] & {
  height: number;
  bg: string;
  onFail?: (message: string) => void;
  onReady?: () => void;
  handle?: Ref<StageHandle | null>;
}) {
  const still = useReduceMotion();
  return (
    <Stage
      height={height}
      bg={bg}
      start={{ yaw: 0, pitch: 0.06, r: 7.6 }}
      limits={{ yaw: [-0.95, 0.95], pitch: [-0.2, 0.5], r: [4.2, 9.6] }}
      target={[0, 0.62, 0]}
      fov={38}
      onFail={onFail}
      onReady={onReady}
      handle={handle}>
      <BagScene {...scene} still={still} />
    </Stage>
  );
}

export default Bag3DView;
