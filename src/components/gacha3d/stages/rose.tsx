/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「バラの庭」: 青空の庭。つるバラのアーチから、花をまいたロープで3枚の板がつるされ、段ごとにゆれる。ちょうが飛び、花びらが舞う
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice, Drift3D } from '../../room3d-parts/drift';
import { useWood } from '../../room3d-parts/furniture';
import { boxes, type BoxSpec } from '../../room3d-parts/geometry';
import { useFrame } from '../gl';
import { metalMaterial, SoftShadow, useDisposable } from '../kit';
import { Glow, Many, merge, mix, Moving, Sky, StagePhoto, tint, wave3, type StageProps, type V } from './parts';

const { photo, slots, move } = STAGE_PLANS.rose;

function sky(d: THREE.Vector3, c: THREE.Color) {
  c.set('#BFE6FF').lerp(BLUE, THREE.MathUtils.smoothstep(d.y, 0, 0.8));
  const puff = THREE.MathUtils.smoothstep(wave3(d.x * 4, d.y * 7 + 1, d.z * 4) + 0.4 * wave3(d.x * 10, d.y * 16, d.z * 10), 0.15, 0.8);
  c.lerp(WHITE, puff * 0.9 * THREE.MathUtils.smoothstep(d.y, 0.03, 0.2));
  if (d.y < 0.06 + 0.03 * Math.sin(d.x * 11) + 0.015 * Math.sin(d.x * 27)) c.set('#7FB77A').lerp(WHITE, 0.25);
}
const BLUE = new THREE.Color('#2F8CE4');
const WHITE = new THREE.Color('#FFFFFF');

/** バラの花（正面が +z、直径およそ1）。lite は遠くと足もとに使う、形の粗い花 */
function rose(lite = false) {
  const parts: THREE.BufferGeometry[] = [];
  const deep = new THREE.Color('#6A6A6A');
  // 根もとは軸に寄り、上へ立ち上がってふちが外へ反る花びらを、内から外へ重ねる
  const ring = (n: number, r0: number, r1: number, h: number, curl: number, wide: number, turn: number) => {
    for (let i = 0; i < n; i++) {
      const g = lite ? new THREE.PlaneGeometry(1, 1, 3, 2) : new THREE.PlaneGeometry(1, 1, 4, 3);
      const p = g.getAttribute('position');
      const col = new Float32Array(p.count * 3);
      const c = new THREE.Color();
      for (let k = 0; k < p.count; k++) {
        const u = p.getX(k) * 2;
        const v = p.getY(k) + 0.5;
        const a = (i / n) * Math.PI * 2 + turn + u * wide * (0.55 + 0.45 * Math.sin(Math.min(1, v * 1.1) * Math.PI * 0.6));
        const lip = v ** 3 * curl * (1 - 0.35 * u * u);
        const r = r0 + (r1 - r0) * Math.sin(v * Math.PI * 0.5) + lip + 0.02 * u;
        p.setXYZ(k, Math.cos(a) * r, Math.sin(a) * r, h * Math.sin(v * 1.75) * (1 - 0.18 * u * u));
        // ふちは明るく、重なりの奥は濃く
        c.copy(deep).lerp(WHITE, THREE.MathUtils.clamp(0.1 + v * 1.05, 0, 1));
        col.set([c.r, c.g, c.b], k * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      parts.push(g);
    }
  };
  if (!lite) ring(2, 0.0, 0.07, 0.5, 0.02, 1.7, 0);
  ring(3, 0.03, 0.15, 0.49, 0.04, 1.25, 0.9);
  ring(4, 0.06, 0.24, 0.44, 0.07, 1.0, 0.3);
  if (!lite) ring(5, 0.08, 0.32, 0.36, 0.12, 0.85, 0.8);
  ring(6, 0.08, 0.38, 0.25, 0.16, 0.72, 0.1);
  return merge(parts);
}

function leafGeo(lite = false) {
  const g = lite ? new THREE.PlaneGeometry(0.5, 1, 2, 3) : new THREE.PlaneGeometry(0.5, 1, 4, 6);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i) + 0.5;
    const x = p.getX(i) * Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.04)) * 1.7;
    p.setXYZ(i, x, t, 0.5 * Math.abs(x) - 0.25 * t * t);
  }
  g.computeVertexNormals();
  return tint(g, (v, c) => c.set('#FFFFFF').multiplyScalar(0.72 + 0.28 * Math.min(1, Math.abs(v.x) * 5)));
}

/** 奥の高い生けがき（まん中が低い） */
function hedgeWall() {
  const g = new THREE.BoxGeometry(14, 3.2, 0.7, 170, 40, 1);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const n = 0.09 * wave3(x * 9, y * 9, z * 3) + 0.05 * wave3(x * 21, y * 21, z * 9);
    const cut = y > 1.5 ? -0.42 * Math.max(0, 1 - Math.abs(x) / 1.6) : 0;
    p.setXYZ(i, x, y + n + cut, z + n * 1.4);
  }
  g.computeVertexNormals();
  return tint(g, (v, c) => c.set('#0F3F1A').lerp(new THREE.Color('#4E9A38'), THREE.MathUtils.clamp(0.3 + v.y * 0.13 + 0.4 * wave3(v.x * 15, v.y * 15, v.z * 6), 0, 1))).translate(0, 1.5, -3.25);
}

const ARCH_X = 1.98;
const ARCH_RISE = 1.45;
const ARCH_Z = [-0.15, -1.95];
/** 奥の大きいアーチ。縦に長い画面で眺めるとき、上の空をうめる（ふだんの画面では外にある） */
const FAR = { x: 2.7, legs: 3.9, rise: 1.75, z: -2.75 };
/** アーチの上の線（t: 0=左の足もと、1=右の足もと） */
function arch(t: number, ax = ARCH_X, legs = 3.1, rise = ARCH_RISE): [number, number] {
  const over = Math.PI * 1.15;
  const total = legs * 2 + over * 1.35;
  const s = t * total;
  if (s < legs) return [-ax, s];
  if (s > total - legs) return [ax, total - s];
  const a = Math.PI * (1 - (s - legs) / (total - legs * 2));
  return [ax * Math.cos(a), legs + rise * Math.sin(a)];
}

type Bloom = { at: V; rot: V; s: number; color: THREE.Color };
/** アーチ・ロープ・足もとの花と葉 */
function plants(color: string, low: boolean) {
  const d = dice(91);
  const tones = [mix('#FF5C86', color, 0.1), new THREE.Color('#FFB3C8'), new THREE.Color('#FFF1F0'), new THREE.Color('#E0244E'), mix(color, '#FFFFFF', 0.25)];
  const roses: Bloom[] = [];
  const leaves: Bloom[] = [];
  const put = (x: number, y: number, z: number, s: number, up = 0) => {
    const look: V = [d(-0.5, 0.5) - up, d(-0.7, 0.7) + Math.atan2(x, 6) * 0.6, d(0, 6.28)];
    to.roses.push({ at: [x, y, z], rot: look, s, color: tones[Math.floor(d(0, 4.99))] });
  };
  const green = (x: number, y: number, z: number, s: number) => to.leaves.push({ at: [x, y, z], rot: [d(-1, 1), d(-1.4, 1.4), d(0, 6.28)], s, color: mix('#17521F', '#6FB843', d()) });
  const many = low ? 0.5 : 1;
  const near = { roses, leaves };
  const lite = { roses: [] as Bloom[], leaves: [] as Bloom[] };
  let to = near;
  for (const z of ARCH_Z) {
    const front = z > -1;
    const n = (front ? 105 : 60) * many;
    for (let i = 0; i < n; i++) {
      const [x, y] = arch(d(0.01, 0.99));
      const r = 0.13;
      const big = y > 3 ? 1.15 : 1;
      put(x + d(-r, r), y + d(-r, r), z + d(0.03, 0.18), d(0.16, 0.29) * big);
    }
    for (let i = 0; i < n * 2.6; i++) {
      const [x, y] = arch(d(0.0, 1));
      green(x + d(-0.22, 0.22), y + d(-0.2, 0.2), z + d(-0.15, 0.12), d(0.15, 0.27));
    }
  }
  // 足もとのしげみ
  for (let i = 0; i < 90 * many; i++) {
    const s = i % 2 ? 1 : -1;
    put(s * d(1.75, 3.3), d(0.1, 0.72), d(-1.2, 0.55), d(0.18, 0.32), 0.5);
  }
  for (let i = 0; i < 320 * many; i++) {
    const s = i % 2 ? 1 : -1;
    green(s * d(1.6, 3.5), d(0, 0.62), d(-1.5, 0.6), d(0.2, 0.34));
  }
  // 奥の大きいアーチ
  to = lite;
  for (let i = 0; i < 60 * many; i++) {
    const [x, y] = arch(d(0.2, 0.8), FAR.x, FAR.legs, FAR.rise);
    put(x + d(-0.2, 0.2), y + d(-0.2, 0.2), FAR.z + d(0.05, 0.25), d(0.26, 0.46));
  }
  for (let i = 0; i < 260 * many; i++) {
    const [x, y] = arch(d(0.1, 0.9), FAR.x, FAR.legs, FAR.rise);
    green(x + d(-0.34, 0.34), y + d(-0.32, 0.32), FAR.z + d(-0.2, 0.15), d(0.26, 0.42));
  }
  // 手前の小道の両わきの花だん
  for (let i = 0; i < 46 * many; i++) {
    const s = i % 2 ? 1 : -1;
    const z = d(1.0, 3.6);
    put(s * d(1.05, 2.1), d(0.12, 0.42), z, d(0.17, 0.3), 0.8);
  }
  for (let i = 0; i < 190 * many; i++) {
    const s = i % 2 ? 1 : -1;
    green(s * d(0.98, 2.3), d(0, 0.32), d(0.9, 3.8), d(0.18, 0.32));
  }
  return { ...near, lite };
}

/** つるした板1枚（ロープと小さな花つき） */
function Plank({ row, still, gold }: { row: number; still: boolean; gold: THREE.Material }) {
  const wood = useWood('#9A6638');
  const [, y, z] = slots[row * 3];
  const x = 1.52 + row * 0.07;
  const board = useDisposable(useMemo(() => boxes([{ size: [x * 2 + 0.22, 0.07, 0.62], at: [0, y - 0.035, z], round: 0.025 }]), [x, y, z]));
  const ropes = useDisposable(useMemo(() => {
    const top = 3.1 + ARCH_RISE * Math.sqrt(1 - (x / ARCH_X) ** 2);
    const parts: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) for (const dz of [-0.24, 0.24]) {
      const a = new THREE.Vector3(s * x, y - 0.06, z + dz);
      const b = new THREE.Vector3(s * x, top, z + dz * 0.4);
      const g = new THREE.TubeGeometry(new THREE.LineCurve3(a, b), 60, 0.024, 7);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + 0.004 * Math.sin(p.getY(i) * 90 + i));
      parts.push(g);
    }
    return merge(parts);
  }, [x, y, z]));
  const rings = useDisposable(useMemo(() => merge([-1, 1].flatMap((s) => [-0.24, 0.24].map((dz) => new THREE.SphereGeometry(0.035, 12, 8).translate(s * x, y - 0.085, z + dz)))), [x, y, z]));
  return (
    <Moving i={row * 3} move={move} still={still}>
      <mesh geometry={board} material={wood} />
      <mesh geometry={ropes}>
        <meshStandardMaterial color="#C9AE78" roughness={0.9} />
      </mesh>
      <mesh geometry={rings} material={gold} />
    </Moving>
  );
}

/** 羽ばたくちょう */
function Butterfly({ still, phase, path, paint }: { still: boolean; phase: number; path: { at: V; r: V }; paint: string }) {
  const wing = useDisposable(useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(0, 0.02);
    s.bezierCurveTo(0.05, 0.16, 0.2, 0.2, 0.19, 0.08);
    s.bezierCurveTo(0.18, 0.02, 0.1, 0.0, 0.08, 0);
    s.bezierCurveTo(0.17, -0.02, 0.16, -0.14, 0.08, -0.13);
    s.bezierCurveTo(0.03, -0.12, 0.01, -0.05, 0, 0.02);
    const c0 = new THREE.Color(paint);
    return tint(new THREE.ShapeGeometry(s, 10), (p, c) => c.copy(WHITE).lerp(c0, Math.min(1, Math.hypot(p.x, p.y) * 5.2)));
  }, [paint]));
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const t = (still ? 1 : clock.elapsedTime) * 0.55 + phase;
    g.position.set(path.at[0] + path.r[0] * Math.sin(t), path.at[1] + path.r[1] * Math.sin(t * 1.7 + 1), path.at[2] + path.r[2] * Math.cos(t * 0.8));
    g.rotation.set(-0.5, 0.6 * Math.cos(t), 0.5 * Math.cos(t));
    const f = still ? 0.5 : 0.2 + 0.95 * Math.abs(Math.sin(clock.elapsedTime * 9 + phase));
    g.children[0].rotation.y = -f;
    g.children[1].rotation.y = f;
  });
  return (
    <group ref={ref} scale={0.95}>
      <group>
        <mesh geometry={wing}>
          <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
      <group>
        <mesh geometry={wing} scale={[-1, 1, 1]}>
          <meshBasicMaterial vertexColors side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
      <mesh>
        <capsuleGeometry args={[0.009, 0.11, 3, 6]} />
        <meshBasicMaterial color="#3A2A30" />
      </mesh>
    </group>
  );
}

export function RoseStage({ color, oshi, still, low }: StageProps) {
  const flower = useDisposable(useMemo(() => rose(), []));
  const leaf = useDisposable(useMemo(() => leafGeo(), []));
  const flowerLite = useDisposable(useMemo(() => rose(true), []));
  const leafLite = useDisposable(useMemo(() => leafGeo(true), []));
  const garden = useMemo(() => plants(color, low), [color, low]);
  const petalMat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.4 }), []));
  const leafMat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: THREE.DoubleSide, envMapIntensity: 0.45 }), []));
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const white = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#FFFDF8', roughness: 0.45, clearcoat: 0.4, envMapIntensity: 0.6 }), []));
  const frame = useDisposable(useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    for (const z of ARCH_Z) for (const k of [0, 0.16]) parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 61 }, (_, i) => {
      const [x, y] = arch(i / 60);
      const f = 1 - k / 2;
      return new THREE.Vector3(x * f, y > 3.1 ? 3.1 + (y - 3.1) * f : y, z);
    })), 120, 0.03, 8));
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 41 }, (_, i) => new THREE.Vector3(...arch(i / 40, FAR.x, FAR.legs, FAR.rise), FAR.z))), 80, 0.045, 8));
    // 前と後ろをつなぐ横木
    for (let i = 0; i <= 26; i++) {
      const [x, y] = arch(i / 26);
      parts.push(new THREE.CylinderGeometry(0.016, 0.016, ARCH_Z[0] - ARCH_Z[1], 6).rotateX(Math.PI / 2).translate(x, y, (ARCH_Z[0] + ARCH_Z[1]) / 2));
    }
    return merge(parts);
  }, []));
  // 奥の白いフェンス
  const back = useDisposable(useMemo(() => {
    const spec: BoxSpec[] = [];
    for (let i = 0; i < 34; i++) spec.push({ size: [0.11, 0.8, 0.04], at: [-6.2 + i * 0.375, 0.42, -2.6], grain: 'y', round: 0.02 });
    spec.push({ size: [12.8, 0.07, 0.04], at: [0, 0.26, -2.64] }, { size: [12.8, 0.07, 0.04], at: [0, 0.6, -2.64] });
    const fence = boxes(spec);
    return fence;
  }, []));
  const hedge = useDisposable(useMemo(() => {
    const ball = (x: number, y: number, z: number, r: number) => {
      const g = new THREE.IcosahedronGeometry(r, 5);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const k = 1 + 0.05 * wave3(p.getX(i) * 14, p.getY(i) * 14, p.getZ(i) * 14);
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
      }
      g.computeVertexNormals();
      return tint(g, (v, c) => c.set('#1C5A28').lerp(new THREE.Color('#5FA83E'), THREE.MathUtils.clamp(0.4 + v.y / r / 2 + 0.25 * wave3(v.x * 20, v.y * 20, v.z * 20), 0, 1))).translate(x, y, z);
    };
    return merge([ball(-3.0, 0.7, -2.4, 0.7), ball(3.0, 0.7, -2.4, 0.7), ball(-3.0, 1.65, -2.4, 0.44), ball(3.0, 1.65, -2.4, 0.44), hedgeWall()]);
  }, []));
  const lawn = useDisposable(useMemo(() => tint(new THREE.CircleGeometry(1, 80).rotateX(-Math.PI / 2), '#5C9E42'), []));
  const paving = useDisposable(useMemo(() => {
    const d = dice(17);
    return merge(Array.from({ length: 40 }, (_, i) => tint(new THREE.CylinderGeometry(d(0.2, 0.33), d(0.22, 0.35), 0.03, 7).scale(1.2, 1, 0.9).rotateY(d(0, 6)).translate(((i % 5) - 2) * 0.62 + d(-0.1, 0.1), 0.012, -0.6 + Math.floor(i / 5) * 0.62 + d(-0.08, 0.08)), mix('#C9B498', '#9C876C', d()))));
  }, []));
  const ribbon = useMemo(() => {
    // 写真を囲む花輪
    const d = dice(27);
    const list: Bloom[] = Array.from({ length: 20 }, (_, i) => {
      const a = (i / 20) * Math.PI * 2;
      return { at: [Math.cos(a) * (photo.size / 2 + 0.09), Math.sin(a) * (photo.size / 2 + 0.09), 0.05] as V, rot: [d(-0.3, 0.3), d(-0.3, 0.3), d(0, 6)] as V, s: d(0.2, 0.27), color: [new THREE.Color('#FF6C92'), new THREE.Color('#FFF4F2'), mix(color, '#FFFFFF', 0.2), new THREE.Color('#FFB3C8')][i % 4] };
    });
    const green: Bloom[] = Array.from({ length: 46 }, (_, i) => {
      const a = (i / 46) * Math.PI * 2;
      return { at: [Math.cos(a) * (photo.size / 2 + 0.1), Math.sin(a) * (photo.size / 2 + 0.1), 0.0] as V, rot: [0.3, 0, a - Math.PI / 2 + d(-0.7, 0.7)] as V, s: d(0.17, 0.27), color: mix('#17521F', '#6FB843', d()) };
    });
    return { list, green };
  }, [color]);
  const petals = useDisposable(useMemo(() => new THREE.SphereGeometry(0.8, 7, 5, 0, Math.PI, 0, Math.PI / 2).scale(1, 0.35, 1), []));
  const airy = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide, transparent: true, depthWrite: false, emissive: '#802038', emissiveIntensity: 0.2 }), []));
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.16} color="#F4FBFF" />
      <hemisphereLight args={['#FFFFFF', '#9BCB7A', 0.28]} />
      <directionalLight position={[2.8, 5.6, 4]} intensity={1.15} color="#FFF3D0" />

      <mesh geometry={lawn} scale={14}>
        <meshStandardMaterial vertexColors roughness={0.95} envMapIntensity={0.3} />
      </mesh>
      <mesh geometry={paving}>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      <SoftShadow w={4.6} d={3} pos={[0, 0.03, -0.8]} opacity={0.4} />
      <mesh geometry={back} material={white} />
      <mesh geometry={hedge}>
        <meshStandardMaterial vertexColors roughness={0.9} flatShading />
      </mesh>

      <mesh geometry={frame} material={white} />
      <Many geometry={leaf} material={leafMat} list={garden.leaves} />
      <Many geometry={flower} material={petalMat} list={garden.roses} />
      <Many geometry={leafLite} material={leafMat} list={garden.lite.leaves} />
      <Many geometry={flowerLite} material={petalMat} list={garden.lite.roses} />
      <Suspense fallback={null}>
        {[0, 1, 2].map((r) => (
          <Plank key={r} row={r} still={still} gold={gold} />
        ))}
      </Suspense>

      <group position={photo.at}>
        <Glow at={[0, 0, -0.3]} size={3} color="#FFF6D0" opacity={0.6} />
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.03]}>
          <cylinderGeometry args={[photo.size / 2 + 0.04, photo.size / 2 + 0.04, 0.06, 56]} />
          <meshStandardMaterial color="#FFFDF8" roughness={0.5} />
        </mesh>
        <group position={[0, 0, 0.012]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} round />
          </Suspense>
        </group>
        <Many geometry={leaf} material={leafMat} list={ribbon.green} />
        <Many geometry={flower} material={petalMat} list={ribbon.list} />
      </group>

      <Butterfly still={still} phase={0} path={{ at: [-1.5, 2.9, 0.15], r: [0.45, 0.35, 0.3] }} paint={color} />
      <Butterfly still={still} phase={2.4} path={{ at: [1.6, 2.2, 0.35], r: [0.35, 0.5, 0.3] }} paint="#FFB02E" />
      {low ? null : <Butterfly still={still} phase={4.1} path={{ at: [2.1, 3.7, -1], r: [0.6, 0.3, 0.4] }} paint="#FF6FA8" />}
      <group position={[0.2, 0.5, -0.5]} scale={[1.2, 1.1, 1]}>
        <Drift3D geometry={petals} material={airy} count={low ? 12 : 32} size={[0.045, 0.075]} speed={[0.2, 0.34]} still={still} colors={['#FF7A9E', '#FFC2D2', '#FFF3F2']} seed={53} />
      </group>
    </group>
  );
}
