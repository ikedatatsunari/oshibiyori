/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「桜のお祝い」: 春の野だての席。緋毛氈の段、金屏風、朱の大傘、満開の桜。花びらが舞い、ぼんぼりがゆれる
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice, Drift3D } from '../../room3d-parts/drift';
import { blossom, Lantern, petal } from '../../room3d-parts/sakura';
import { useFrame } from '../gl';
import { metalMaterial, SoftShadow, useDisposable } from '../kit';
import { Glow, Many, merge, mix, Sky, StagePhoto, tint, wave3, type StageProps, type V } from './parts';

const { photo, slots } = STAGE_PLANS.sakura;
/** 段（幅・高さ・手前の z・奥の z） */
const STEPS = [
  { w: 3.5, y: slots[6][1], front: 0.42 },
  { w: 3.05, y: slots[3][1], front: -0.42 },
  { w: 2.62, y: slots[0][1], front: -1.22 },
];
const BACK = -2.1;

/** 春の空と、かすむ山 */
function sky(d: THREE.Vector3, c: THREE.Color) {
  c.set('#FFD9E4').lerp(BLUE, THREE.MathUtils.smoothstep(d.y, 0.02, 0.75));
  const cloud = THREE.MathUtils.smoothstep(wave3(d.x * 3.2, d.y * 9 + 2, d.z * 3), 0.25, 0.9);
  c.lerp(WHITE, cloud * 0.75 * THREE.MathUtils.smoothstep(d.y, 0.05, 0.3));
  const far = 0.1 + 0.05 * Math.sin(d.x * 5 + 1) + 0.025 * Math.sin(d.x * 13);
  const near = 0.02 + 0.04 * Math.sin(d.x * 8 + 3);
  if (d.y < far) c.lerp(HILL, 0.55);
  if (d.y < near) c.copy(FIELD);
}
const BLUE = new THREE.Color('#4FA8EA');
const WHITE = new THREE.Color('#FFFFFF');
const HILL = new THREE.Color('#A9B8E0');
const FIELD = new THREE.Color('#A8CF8C');

/** 金屏風。6枚の板がジグザグに立ち、松と桜の枝が描いてある */
function screenPanels() {
  const parts: THREE.BufferGeometry[] = [];
  const paint: THREE.BufferGeometry[] = [];
  const w = 0.82;
  const d = dice(44);
  for (let i = 0; i < 6; i++) {
    const turn = (i % 2 ? -1 : 1) * 0.34;
    const place = (g: THREE.BufferGeometry) => g.rotateY(turn).translate((i - 2.5) * w * Math.cos(0.34), 1.98, -2.72);
    parts.push(place(tint(new THREE.BoxGeometry(w - 0.05, 3.9, 0.03, 6, 26, 1), (p, c) => c.set('#F6CE62').lerp(new THREE.Color('#D79A2C'), 0.5 + 0.5 * Math.sin(Math.floor((p.x + 9) / 0.26) * 5 + Math.floor((p.y + 9) / 0.3) * 3)))));
    for (const s of [-1, 1]) paint.push(place(tint(new THREE.BoxGeometry(0.035, 3.96, 0.05).translate(s * (w / 2 - 0.02), 0, 0), '#2A0E10')));
    for (const s of [-1, 1]) paint.push(place(tint(new THREE.BoxGeometry(w, 0.05, 0.05).translate(0, s * 1.96, 0), '#2A0E10')));
    // 雲の形の金ぱく
    for (let k = 0; k < 4; k++) paint.push(place(tint(new THREE.CapsuleGeometry(0.07, d(0.15, 0.34), 3, 12).rotateZ(Math.PI / 2).scale(1, 0.8, 0.12).translate(d(-0.12, 0.12), d(-1.5, 1.8), 0.022), '#FFE9A6')));
  }
  return { gold: merge(parts), paint: merge(paint) };
}

/** 赤い毛氈の段と、黒ぬりの台 */
function steps() {
  const parts: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  STEPS.forEach((s) => {
    const depth = s.front - BACK;
    const g = new THREE.BoxGeometry(s.w, s.y, depth, 60, 8, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      // 前にたれた布の、やわらかいひだ
      if (p.getZ(i) > depth / 2 - 0.01 && p.getY(i) < s.y / 2 - 0.01) p.setZ(i, p.getZ(i) + 0.014 * (1 + Math.sin(p.getX(i) * 17)) * (0.5 - p.getY(i) / s.y));
    }
    g.computeVertexNormals();
    parts.push(tint(g.translate(0, s.y / 2, BACK + depth / 2), (v, c) => c.set('#B00C20').lerp(new THREE.Color('#5E0614'), THREE.MathUtils.clamp((s.y - v.y) * 0.9, 0, 0.6))));
    // 白い筋と金の留め具
    trim.push(tint(new THREE.BoxGeometry(s.w + 0.012, 0.022, 0.012).translate(0, s.y - 0.085, s.front + 0.012), '#FFF3E0'));
    trim.push(tint(new THREE.BoxGeometry(s.w + 0.012, 0.01, 0.012).translate(0, s.y - 0.12, s.front + 0.014), '#FFF3E0'));
    for (const x of [-1, 1]) trim.push(tint(new THREE.BoxGeometry(0.13, 0.09, 0.03).translate(x * (s.w / 2 - 0.055), s.y - 0.045, s.front + 0.006), '#F2C65A'));
  });
  return { felt: merge(parts), trim: merge(trim) };
}

/** 朱の大きな傘（骨の先が下、てっぺんが上） */
function parasol() {
  const n = 28;
  const top = new THREE.ConeGeometry(1.32, 0.5, n * 2, 6, true).toNonIndexed();
  const p = top.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getZ(i));
    p.setY(i, p.getY(i) + 0.12 * Math.sin((r / 1.32) * Math.PI));
  }
  top.computeVertexNormals();
  tint(top, (v, c) => {
    const r = Math.hypot(v.x, v.z) / 1.32;
    c.set(r > 0.62 && r < 0.78 ? '#FFF6EA' : '#C81E1E');
    if (r > 0.95) c.set('#B31D28');
  });
  const ribs = Array.from({ length: n }, (_, i) => tint(new THREE.CylinderGeometry(0.008, 0.008, 1.36, 4).rotateZ(Math.PI / 2 - 0.36).translate(0.65, -0.01, 0).rotateY((i / n) * Math.PI * 2), '#7A4A2A'));
  return merge([top, ...ribs, tint(new THREE.CylinderGeometry(0.03, 0.03, 4.4, 12).translate(0, -1.9, 0), '#3A1A14'), tint(new THREE.SphereGeometry(0.07, 14, 10).translate(0, 0.34, 0), '#F2C65A')]);
}

/** 枝（通る点・太さ・花の数） */
const BRANCHES: { at: V[]; r: number; n: number; from: number }[] = [
  { at: [[-3.1, 0, -2.9], [-2.95, 1.2, -2.8], [-3.05, 2.4, -2.75], [-2.6, 3.4, -2.6], [-1.9, 4.05, -2.3], [-1.0, 4.35, -2.0], [-0.1, 4.62, -1.9]], r: 0.24, n: 210, from: 0.55 },
  { at: [[-3.0, 2.2, -2.75], [-2.55, 2.95, -2.1], [-2.25, 3.55, -1.4], [-1.95, 3.85, -0.8]], r: 0.11, n: 130, from: 0.35 },
  { at: [[-3.0, 2.6, -2.75], [-3.3, 3.6, -2.5], [-3.2, 4.6, -2.3], [-2.4, 5.2, -2.2]], r: 0.12, n: 130, from: 0.25 },
  { at: [[-2.6, 3.4, -2.6], [-2.0, 4.6, -2.5], [-1.0, 5.3, -2.5], [0.3, 5.6, -2.5]], r: 0.09, n: 130, from: 0.25 },
  { at: [[3.6, 5.6, -2.7], [2.9, 5.0, -2.5], [2.3, 4.5, -2.4], [1.55, 4.3, -2.3]], r: 0.1, n: 130, from: 0.1 },
];
function tree(low: boolean) {
  const d = dice(77);
  const z = new THREE.Vector3(0, 0, 1);
  const wood: THREE.BufferGeometry[] = [];
  const list: { at: V; rot: V; s: number }[] = [];
  const e = new THREE.Euler();
  for (const b of BRANCHES) {
    const curve = new THREE.CatmullRomCurve3(b.at.map((v) => new THREE.Vector3(...v)));
    const tube = new THREE.TubeGeometry(curve, 28, 1, 9, false);
    const p = tube.getAttribute('position');
    const mid = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / 10) / 28;
      curve.getPointAt(t, mid);
      const k = b.r * (1 - 0.72 * t ** 0.8) * (1 + 0.1 * Math.sin((i % 10) * 2.8 + t * 9));
      p.setXYZ(i, mid.x + (p.getX(i) - mid.x) * k, mid.y + (p.getY(i) - mid.y) * k, mid.z + (p.getZ(i) - mid.z) * k);
    }
    tube.computeVertexNormals();
    wood.push(tube);
    for (let i = 0; i < b.n * (low ? 0.5 : 1); i++) {
      const at = curve.getPointAt(d(b.from, 1));
      const dir = new THREE.Vector3(d(-1, 1), d(-1, 1) - 0.1, d(-0.6, 1) + 0.4).normalize();
      e.setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(z, dir).multiply(new THREE.Quaternion().setFromAxisAngle(z, d(0, 1.26))));
      at.addScaledVector(dir, d(0.06, 0.32));
      list.push({ at: [at.x, at.y, at.z], rot: [e.x, e.y, e.z], s: d(0.15, 0.24) * (low ? 1.25 : 1) });
    }
  }
  return { bark: merge(wood), list };
}

const LAMPS: { at: V; s: number }[] = [{ at: [-2.02, 3.62, -0.75], s: 1.15 }, { at: [2.06, 3.98, -1.55], s: 1.05 }];

export function SakuraStage({ color, oshi, still, low }: StageProps) {
  const t = useMemo(() => tree(low), [low]);
  const bark = useDisposable(t.bark);
  const flower = useDisposable(useMemo(() => blossom(), []));
  const leaf = useDisposable(useMemo(() => petal(0.55), []));
  const pink = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, color: '#FFBFD2', side: THREE.DoubleSide, roughness: 0.6, emissive: '#FF86AE', emissiveIntensity: 0.16, envMapIntensity: 0.4 }), []));
  const airy = useDisposable(useMemo(() => {
    const m = pink.clone();
    m.transparent = true;
    m.depthWrite = false;
    return m;
  }, [pink]));
  const made = useMemo(() => ({ ...screenPanels(), ...steps(), shade: parasol() }), []);
  const foil = useDisposable(made.gold);
  const paint = useDisposable(made.paint);
  const felt = useDisposable(made.felt);
  const trim = useDisposable(made.trim);
  const shade = useDisposable(made.shade);
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const crown = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const k = clock.elapsedTime;
    if (!still) crown.current?.rotation.set(0.006 * Math.sin(k * 0.9), 0, 0.006 * (Math.sin(k * 0.33) + Math.sin(k * 0.21 + 1.3)));
  });
  const ground = useDisposable(useMemo(() => {
    // しばふと、段の前の飛び石、小さな花
    const d = dice(23);
    const parts = [tint(new THREE.CircleGeometry(12, 72).rotateX(-Math.PI / 2).toNonIndexed(), '#6FA552')];
    for (let i = 0; i < 9; i++) parts.push(tint(new THREE.CylinderGeometry(d(0.3, 0.42), d(0.34, 0.46), 0.05, 9).scale(1.25, 1, 0.8).rotateY(d(0, 6)).translate((i % 2 ? 0.42 : -0.38) + d(-0.08, 0.08), 0.015, 2.05 + i * 0.42).toNonIndexed(), mix('#B8B2AA', '#8E8A88', d())));
    for (let i = 0; i < 120; i++) {
      const [x, z] = [d(-3.4, 3.4), d(1.4, 5)];
      if (Math.abs(x) < 0.95) continue;
      parts.push(tint(new THREE.SphereGeometry(d(0.03, 0.05), 7, 5).scale(1, 0.6, 1).translate(x, 0.05, z).toNonIndexed(), ['#FFFFFF', '#FFE27A', '#FFB3CC'][i % 3]));
      for (let k = 0; k < 3; k++) parts.push(tint(new THREE.ConeGeometry(0.014, d(0.08, 0.16), 3).translate(x + d(-0.09, 0.09), 0.05, z + d(-0.09, 0.09)).toNonIndexed(), '#4E8A3C'));
    }
    return merge(parts);
  }, []));
  const fallen = useMemo(() => {
    const d = dice(6);
    return Array.from({ length: low ? 60 : 170 }, () => ({ at: [d(-3.6, 3.6), 0.018, d(-1.4, 3.4)] as V, rot: [-Math.PI / 2 + d(-0.2, 0.2), 0, d(0, 6.28)] as V, s: d(0.07, 0.13) }));
  }, [low]);
  // 掛け軸のきれ地（推し色）
  const cloth = mix('#5A2140', color, 0.55);
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.2} color="#FFF4F0" />
      <hemisphereLight args={['#FFFFFF', '#F6B9C8', 0.25]} />
      <directionalLight position={[2.6, 5.4, 4]} intensity={1.1} color="#FFF3DC" />
      <mesh geometry={ground} position={[0, 0, -1]}>
        <meshStandardMaterial vertexColors roughness={0.95} />
      </mesh>
      <SoftShadow w={5.4} d={4.6} pos={[0, 0.008, -0.8]} opacity={0.4} />
      <Many geometry={leaf} material={pink} list={fallen} />

      <mesh geometry={foil}>
        <meshStandardMaterial vertexColors metalness={0.55} roughness={0.36} envMapIntensity={0.95} emissive="#7A4A08" emissiveIntensity={0.3} />
      </mesh>
      <mesh geometry={paint}>
        <meshStandardMaterial vertexColors roughness={0.4} />
      </mesh>
      <mesh geometry={felt}>
        <meshPhysicalMaterial vertexColors roughness={0.95} sheen={0.3} sheenRoughness={0.5} sheenColor="#FF5A60" envMapIntensity={0.2} />
      </mesh>
      <mesh geometry={trim}>
        <meshStandardMaterial vertexColors roughness={0.45} metalness={0.2} />
      </mesh>
      <mesh geometry={shade} position={[2.12, 3.62, -1.9]} rotation={[0.1, 0.2, -0.2]}>
        <meshStandardMaterial vertexColors roughness={0.7} side={THREE.DoubleSide} emissive="#7A1010" emissiveIntensity={0.18} />
      </mesh>

      <group ref={crown}>
        <mesh geometry={bark}>
          <meshStandardMaterial color="#5A3A34" roughness={0.9} />
        </mesh>
        <Many geometry={flower} material={pink} list={t.list} />
      </group>
      {LAMPS.map((l, i) => (
        <Lantern key={i} {...l} still={still} phase={i * 2.1} glow={!low} night={false} />
      ))}

      {/* 掛け軸にした推しの写真 */}
      <group position={photo.at}>
        <Glow at={[0, 0, -0.15]} size={2.7} color="#FFF0B8" opacity={0.5} />
        <mesh position={[0, -0.02, -0.02]}>
          <boxGeometry args={[photo.size + 0.26, photo.size + 0.5, 0.02]} />
          <meshStandardMaterial color={cloth} roughness={0.8} />
        </mesh>
        <mesh position={[0, 0, -0.006]}>
          <boxGeometry args={[photo.size + 0.06, photo.size + 0.06, 0.02]} />
          <meshStandardMaterial color="#F6E3B0" roughness={0.5} metalness={0.3} />
        </mesh>
        {[1, -1].map((s) => (
          <mesh key={s} material={gold} position={[0, s * (photo.size / 2 + 0.24) - 0.02, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.035, 0.035, photo.size + 0.42, 14]} />
          </mesh>
        ))}
        <group position={[0, 0, 0.012]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} />
          </Suspense>
        </group>
      </group>
      <group position={[0.2, 0.7, -0.6]} scale={[1.2, 1.1, 1]}>
        <Drift3D geometry={leaf} material={airy} count={low ? 18 : 54} size={[0.07, 0.12]} speed={[0.24, 0.4]} still={still} />
      </group>
    </group>
  );
}
