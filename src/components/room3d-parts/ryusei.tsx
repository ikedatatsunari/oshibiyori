/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「蒼夜の部屋」（UR）: 角に育つ氷の結晶、壁と天井をふちどって走る青い光、つるした三日月と星、床の光の輪、昇っていく氷のつぶ
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { useFrame } from '../gacha3d/gl';
import { radialTex, starShape, useDisposable, useGlQuality } from '../gacha3d/kit';
import { dice, Drift3D } from './drift';

type V = [number, number, number];

/** 先のとがった六角の結晶（根もとが原点、+y へのびる） */
function prism(r: number, h: number, tip = 0.28) {
  const b = new THREE.CylinderGeometry(r, r * 0.82, h * (1 - tip), 6, 1, false).translate(0, (h * (1 - tip)) / 2, 0);
  const c = new THREE.ConeGeometry(r, h * tip, 6, 1, true).translate(0, h * (1 - tip / 2), 0);
  const parts = [b.toNonIndexed(), c.toNonIndexed()];
  const g = mergeGeometries(parts)!;
  [b, c, ...parts].forEach((x) => x.dispose());
  g.computeVertexNormals();
  return g;
}

/** 角の結晶の束 [横, 奥, 太さ, 高さ, 傾きx, 傾きz] */
const CLUSTER = [
  [-2.5, -2.45, 0.2, 1.5, 0.06, -0.05], [-2.2, -2.62, 0.13, 0.95, -0.02, -0.28], [-2.68, -2.12, 0.14, 1.08, 0.24, 0.02], [-2.3, -2.2, 0.1, 0.66, 0.3, -0.32],
  [-1.95, -2.66, 0.08, 0.5, 0.02, -0.5], [-2.72, -1.86, 0.08, 0.52, 0.5, 0.04], [-2.76, -2.7, 0.15, 1.22, -0.04, 0.1], [-2.08, -2.36, 0.06, 0.34, 0.4, -0.5],
] as const;

function cluster() {
  const parts = CLUSTER.map(([x, z, r, h, a, b], i) => prism(r, h).rotateY(i * 0.7).rotateX(a).rotateZ(b).translate(x, 0, z));
  const g = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  // 根もとほど濃い青、先は白く
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const lo = new THREE.Color('#1B5BFF');
  const hi = new THREE.Color('#D8F6FF');
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    c.copy(lo).lerp(hi, Math.min(1, Math.max(0, p.getY(i)) / 1.3) ** 0.8);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function moonShape(r: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, 0.72, Math.PI * 2 - 0.72, false);
  const x = Math.cos(0.72) * r;
  const y = Math.sin(0.72) * r;
  const cx = r * 0.56;
  const a = Math.atan2(y, x - cx);
  s.absarc(cx, 0, Math.hypot(x - cx, y), -a, a - Math.PI * 2, true);
  return s;
}

const solid = (s: THREE.Shape, d: number) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: d * 0.35, bevelThickness: d * 0.35, bevelSegments: 2, curveSegments: 20 }).translate(0, 0, -d / 2);

/** 光の線（始まり・向き・長さ） */
const LINES: { at: V; along: 'x' | 'y' | 'z'; len: number }[] = [
  { at: [-2.94, 4.0, -2.94], along: 'x', len: 6 },
  { at: [-2.94, 4.0, -2.94], along: 'z', len: 6 },
  { at: [-2.94, 0.05, -2.94], along: 'x', len: 6 },
  { at: [-2.94, 0.05, -2.94], along: 'z', len: 6 },
  { at: [-2.94, 1.3, -2.94], along: 'y', len: 2.7 },
];

export function RyuseiRoom({ still }: { still: boolean; night: boolean }) {
  const low = useGlQuality() === 'low';
  const ice = useDisposable(useMemo(() => cluster(), []));
  const bit = useDisposable(useMemo(() => new THREE.OctahedronGeometry(0.5).scale(0.55, 1.25, 0.55), []));
  const iceMat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, metalness: 0.25, roughness: 0.06, envMapIntensity: 2.6, emissive: '#1E6BFF', emissiveIntensity: 0.42, transparent: true, opacity: 0.9 }), []));
  const bitMat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ color: '#BFEFFF', flatShading: true, metalness: 0.2, roughness: 0.05, envMapIntensity: 2.4, emissive: '#3FA8FF', emissiveIntensity: 0.7, transparent: true, opacity: 0.85, depthWrite: false }), []));
  const halo = useRef<THREE.MeshBasicMaterial>(null);
  const ring = useRef<THREE.Group>(null);
  const rock = useRef<THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>(null);
  useFrame(({ clock }) => {
    if (still) return;
    const t = clock.elapsedTime;
    if (rock.current) rock.current.material.emissiveIntensity = 0.42 + 0.2 * Math.sin(t * 1.1);
    if (halo.current) halo.current.opacity = 0.6 + 0.2 * Math.sin(t * 1.1);
    if (ring.current) ring.current.rotation.z = t * 0.25;
  });
  return (
    <group>
      <mesh ref={rock} geometry={ice} material={iceMat} />
      {/* 結晶から床にこぼれる光 */}
      <mesh position={[-2.2, 0.03, -2.15]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
        <planeGeometry args={[3, 3]} />
        <meshBasicMaterial ref={halo} map={radialTex()} color="#2F8BFF" transparent opacity={0.65} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      {LINES.map((l, i) => (
        <LightLine key={i} {...l} still={still} phase={i * 1.3} run={!low} />
      ))}
      {/* 床の光の輪 */}
      <group ref={ring} position={[0.3, 0.035, 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        {([[1.18, 0.018, Math.PI * 2, 0], [1.28, 0.035, 1.2, 0], [1.28, 0.035, 1.2, Math.PI], [1.08, 0.012, 2.2, 1.2], [1.08, 0.012, 2.2, 1.2 + Math.PI]] as const).map(([r, w, len, from], i) => (
          <mesh key={i} renderOrder={1}>
            <ringGeometry args={[r - w, r, 72, 1, from, len]} />
            <meshBasicMaterial color="#5CC8FF" transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        ))}
      </group>
      <Mobile still={still} glow={!low} />
      <Drift3D geometry={bit} material={bitMat} count={low ? 12 : 30} size={[0.05, 0.11]} speed={[-0.2, -0.1]} still={still} seed={41} />
    </group>
  );
}

/** 壁ぎわの光の線と、その上を走る明るい光 */
function LightLine({ at, along, len, still, phase, run }: { at: V; along: 'x' | 'y' | 'z'; len: number; still: boolean; phase: number; run: boolean }) {
  const dot = useRef<THREE.Mesh>(null);
  const k = along === 'x' ? 0 : along === 'y' ? 1 : 2;
  const size = (n: number, w: number): V => [0, 1, 2].map((i) => (i === k ? n : w)) as V;
  const mid = (d: number): V => at.map((v, i) => (i === k ? v + d : v)) as V;
  useFrame(({ clock }) => {
    if (!dot.current || still) return;
    dot.current.position.setComponent(k, at[k] + (((clock.elapsedTime * 0.9 + phase) % (len + 1.6)) - 0.8));
  });
  return (
    <>
      <mesh position={mid(len / 2)}>
        <boxGeometry args={size(len, 0.028)} />
        <meshBasicMaterial color="#35A8FF" toneMapped={false} />
      </mesh>
      {run ? (
        <mesh ref={dot} position={mid(len * 0.4)}>
          <boxGeometry args={size(0.8, 0.036)} />
          <meshBasicMaterial color="#E8FAFF" toneMapped={false} />
        </mesh>
      ) : null}
    </>
  );
}

/** 天井からつるした三日月と星。ゆっくり回る */
function Mobile({ still, glow }: { still: boolean; glow: boolean }) {
  const moon = useDisposable(useMemo(() => solid(moonShape(0.36), 0.07), []));
  const star = useDisposable(useMemo(() => solid(starShape(0.13, 0.5), 0.04), []));
  const silver = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ color: '#DCEBFF', metalness: 1, roughness: 0.16, envMapIntensity: 1.8, emissive: '#3F7BFF', emissiveIntensity: 0.35 }), []));
  const ref = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const stars = useMemo(() => {
    const d = dice(9);
    return Array.from({ length: 5 }, (_, i) => ({ a: (i / 5) * Math.PI * 2, r: d(0.5, 0.68), y: d(-0.55, 0.25), s: d(0.75, 1.25) }));
  }, []);
  useFrame(({ clock, camera }) => {
    if (ref.current && !still) ref.current.rotation.y = 0.75 + 0.55 * Math.sin(clock.elapsedTime * 0.35);
    halo.current?.quaternion.copy(camera.quaternion);
  });
  return (
    <group position={[-1.7, 3.05, -1.55]}>
      {glow ? (
        <mesh ref={halo} renderOrder={1}>
          <planeGeometry args={[2, 2]} />
          <meshBasicMaterial map={radialTex()} color="#3F8BFF" transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ) : null}
      <group ref={ref} rotation={[0, 0.75, 0]}>
        <mesh geometry={moon} material={silver} rotation={[0, 0, 0.45]} />
        <mesh position={[0, 0.72, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.76, 5]} />
          <meshStandardMaterial color="#AFC8FF" />
        </mesh>
        {stars.map((o, i) => (
          <group key={i} position={[Math.cos(o.a) * o.r, o.y, Math.sin(o.a) * o.r]}>
            <mesh geometry={star} material={silver} scale={o.s} rotation={[0, -o.a, 0.2]} />
            <mesh position={[0, (1.1 - o.y) / 2, 0]}>
              <cylinderGeometry args={[0.004, 0.004, 1.1 - o.y, 4]} />
              <meshStandardMaterial color="#AFC8FF" />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}
