/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「氷の城」: オーロラの夜の雪原。六角の氷の柱が寄りそう舞台の奥に、とがった氷の塔。オーロラがゆれ、雪が降り、氷の中の光がまたたく
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice, Drift3D } from '../../room3d-parts/drift';
import { useFrame } from '../gl';
import { metalMaterial, radialTex, SoftShadow, Sparkles, useDisposable } from '../kit';
import { Glow, Many, merge, mix, Points, Sky, StagePhoto, tint, type StageProps, type V } from './parts';

const { photo, slots } = STAGE_PLANS.ice;

function sky(d: THREE.Vector3, c: THREE.Color) {
  c.set('#1B6472').lerp(TOP, THREE.MathUtils.smoothstep(d.y, -0.05, 0.5));
  // 遠くの雪山
  const m = 0.1 + 0.07 * Math.abs(Math.sin(d.x * 4 + 0.6)) + 0.03 * Math.abs(Math.sin(d.x * 11));
  if (d.y < m) c.copy(SNOW).lerp(SHADE, 0.35 + 0.4 * Math.max(0, Math.sin(d.x * 22 + d.y * 40)));
}
const TOP = new THREE.Color('#04141F');
const SNOW = new THREE.Color('#BFE6EE');
const SHADE = new THREE.Color('#3F7F96');

/** ゆれるオーロラの幕 */
function Aurora({ still, color, z, y, amp, phase }: { still: boolean; color: string; z: number; y: number; amp: number; phase: number }) {
  const nx = 72;
  const ny = 8;
  const geo = useDisposable(useMemo(() => new THREE.PlaneGeometry(15, 3.4, nx, ny), []));
  const paints = useMemo(() => [new THREE.Color('#1FFF9A'), new THREE.Color('#2FB8E8'), mix('#C77BFF', color, 0.45)], [color]);
  const last = useRef(-1);
  useEffect(() => {
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array((nx + 1) * (ny + 1) * 3), 3));
    last.current = -1;
  }, [geo, paints]);
  const c = useMemo(() => new THREE.Color(), []);
  useFrame(({ clock }) => {
    const beat = still ? 0 : Math.floor(clock.elapsedTime * 15);
    const col = geo.getAttribute('color');
    if (beat === last.current || !col) return;
    last.current = beat;
    const t = beat / 15 + phase;
    const p = geo.getAttribute('position');
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const u = i / nx;
        const v = 1 - j / ny;
        const k = j * (nx + 1) + i;
        const w = Math.sin(u * 9 + t * 0.35) + 0.6 * Math.sin(u * 17 - t * 0.5 + 1);
        p.setXYZ(k, (u - 0.5) * 15, (v - 0.5) * 3.4 + 0.45 * Math.sin(u * 6 + t * 0.22) + 0.12 * w, amp * w);
        // 下のふちが明るく、上へ消える。縦のすじ
        const ray = 0.55 + 0.45 * Math.sin(u * 95 + 6 * Math.sin(u * 13 + t * 0.4) + t * 0.6);
        const a = Math.min(1, v * 7) * (1 - v) ** 1.25 * ray * (0.55 + 0.45 * Math.sin(u * 7 + t * 0.3)) * Math.sin(u * Math.PI);
        c.copy(paints[0]).lerp(paints[1], THREE.MathUtils.smoothstep(v, 0.12, 0.5)).lerp(paints[2], THREE.MathUtils.smoothstep(v, 0.38, 0.9)).multiplyScalar(Math.max(0, a) * 0.42);
        col.setXYZ(k, c.r, c.g, c.b);
      }
    p.needsUpdate = true;
    col.needsUpdate = true;
  });
  return (
    <mesh geometry={geo} position={[0, y, z]} renderOrder={-12} frustumCulled={false}>
      <meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}

/** 六角の氷の柱（上の面が高さ h） */
function prism(x: number, z: number, h: number, r: number, turn: number, d: (lo?: number, hi?: number) => number) {
  const side = new THREE.CylinderGeometry(r, r * 1.03, h, 6, 5, true).translate(0, h / 2, 0).toNonIndexed();
  const lid = new THREE.CylinderGeometry(r * 0.9, r, 0.05, 6, 1, false).translate(0, h, 0).toNonIndexed();
  const g = merge([side, lid]);
  g.computeVertexNormals();
  const deep = new THREE.Color('#062F4A');
  const pale = new THREE.Color('#8FDCEB');
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const face = d(0.72, 1.15);
    for (let j = i; j < i + 3; j++) {
      const t = THREE.MathUtils.clamp(p.getY(j) / Math.max(h, 0.6), 0, 1);
      c.copy(deep).lerp(pale, t ** 1.7).multiplyScalar(p.getY(j) > h - 0.001 ? 1.05 : face);
      col.set([c.r, c.g, c.b], j * 3);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g.rotateY(turn).translate(x, 0, z);
}

const R = 0.5;
function cluster() {
  const d = dice(12);
  const parts = slots.map((p) => prism(p[0], p[2], p[1] - 0.025, R, 0, d));
  const edges: THREE.BufferGeometry[] = slots.map((p) => new THREE.TorusGeometry(R * 0.93, 0.014, 5, 6).rotateX(Math.PI / 2).rotateY(0).translate(p[0], p[1] - 0.004, p[2]));
  // すき間をうめる低い柱（飾る場所より必ず低くする）
  for (let row = -1; row < 7; row++)
    for (let col = -4; col <= 4; col++) {
      const x = col * 0.56 + (row % 2 ? 0.28 : 0);
      const z = 0.42 - row * 0.44;
      if (Math.abs(x) > 2.3 - Math.max(0, z) * 0.7) continue;
      const near = slots.reduce((m, p) => Math.min(m, Math.hypot(p[0] - x, p[2] - z)), 9);
      if (near < 0.42) continue;
      const base = 0.1 + Math.max(0, 0.3 - z) * 0.72;
      const front = slots.filter((p) => p[2] < z + 0.1 && Math.abs(p[0] - x) < 0.75).reduce((m, p) => Math.min(m, p[1]), 9);
      parts.push(prism(x, z, Math.max(0.05, Math.min(base * d(0.55, 1.0), front - 0.22)), 0.3, d(0, 0.2), d));
    }
  // 左右と奥の、とがった結晶
  const spike = (x: number, z: number, h: number, r: number, lean: number) => {
    const g = merge([new THREE.CylinderGeometry(r, r * 0.8, h * 0.72, 6, 1, true).translate(0, h * 0.36, 0).toNonIndexed(), new THREE.ConeGeometry(r, h * 0.28, 6, 1, true).translate(0, h * 0.86, 0).toNonIndexed()]);
    g.computeVertexNormals();
    const deep = new THREE.Color('#0A4A66');
    const pale = new THREE.Color('#A8ECF6');
    const p = g.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      const face = d(0.6, 1.2);
      for (let j = i; j < i + 3; j++) {
        c.copy(deep).lerp(pale, THREE.MathUtils.clamp(p.getY(j) / h, 0, 1) ** 1.2).multiplyScalar(face);
        col.set([c.r, c.g, c.b], j * 3);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    parts.push(g.rotateZ(lean).translate(x, -0.05, z));
  };
  for (const s of [-1, 1]) {
    spike(s * 2.15, -0.5, 1.7, 0.2, -s * 0.2);
    spike(s * 2.4, -0.25, 1.05, 0.16, -s * 0.42);
    spike(s * 1.98, -0.15, 0.8, 0.13, -s * 0.1);
    spike(s * 2.25, -1.4, 2.6, 0.24, -s * 0.14);
    spike(s * 2.6, -1.1, 1.5, 0.18, -s * 0.38);
  }
  return { ice: merge(parts), edges: merge(edges) };
}

/** 奥の氷の城（とんがり屋根の塔） */
function castle() {
  const parts: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  const wall = new THREE.Color('#1D5F80');
  const tip = new THREE.Color('#8CCFE2');
  const tower = (x: number, z: number, r: number, h: number) => {
    parts.push(
      tint(new THREE.CylinderGeometry(r * 0.92, r, h, 10, 5).translate(x, h / 2, z), (p, c) => c.copy(wall).multiplyScalar(0.5).lerp(wall, p.y / h)),
      tint(new THREE.CylinderGeometry(r * 1.18, r * 0.95, 0.16, 10).translate(x, h + 0.05, z), tip),
      tint(new THREE.ConeGeometry(r * 1.12, r * 3.6, 10, 4).translate(x, h + 0.12 + r * 1.8, z), (p, c) => c.copy(wall).lerp(tip, THREE.MathUtils.clamp((p.y - h) / (r * 3), 0.25, 1))),
    );
    for (const y of [0.45, 0.72, 0.9]) if (h * y > 1) for (const a of [-0.35, 0.35]) lights.push(new THREE.PlaneGeometry(r * 0.26, r * 0.62).rotateY(a).translate(x + Math.sin(a) * r * 1.0, h * y, z + Math.cos(a) * r * 1.0));
  };
  tower(0, -5.4, 0.58, 3.0);
  tower(-1.35, -5.1, 0.4, 2.5);
  tower(1.35, -5.1, 0.4, 2.5);
  tower(-2.5, -4.9, 0.42, 1.9);
  tower(2.5, -4.9, 0.42, 1.9);
  tower(-3.6, -5.2, 0.34, 1.5);
  tower(3.6, -5.2, 0.34, 1.5);
  parts.push(tint(new THREE.BoxGeometry(7.4, 1.3, 0.5).translate(0, 0.65, -5.2), '#174E6A'));
  for (let i = 0; i < 20; i++) parts.push(tint(new THREE.BoxGeometry(0.2, 0.18, 0.52).translate(-3.6 + i * 0.38, 1.38, -5.2), tip));
  return { wall: merge(parts), lights: merge(lights) };
}

/** 雪の結晶の額 */
function snowflake(r: number) {
  const parts: THREE.BufferGeometry[] = [];
  const bar = (len: number, w: number) => new THREE.BoxGeometry(w, len, 0.04);
  for (let i = 0; i < 12; i++) {
    const long = i % 2 === 0;
    const L = long ? 0.36 : 0.16;
    const arm: THREE.BufferGeometry[] = [bar(L, 0.05).translate(0, r + L / 2, 0), new THREE.OctahedronGeometry(long ? 0.055 : 0.04).scale(1, 1.4, 0.7).translate(0, r + L + 0.03, 0)];
    if (long) for (const [y, l] of [[0.13, 0.16], [0.24, 0.11]]) for (const s of [-1, 1]) arm.push(bar(l, 0.034).translate(0, l / 2, 0).rotateZ(-s * 0.95).translate(0, r + y, 0));
    parts.push(merge(arm.map((g) => (g.index ? g.toNonIndexed() : g))).rotateZ((i * Math.PI) / 6));
  }
  return merge(parts);
}

/** マフラーの雪だるま */
function snowman(color: string) {
  const parts = [
    tint(new THREE.SphereGeometry(0.26, 26, 18).scale(1, 0.92, 1).translate(0, 0.22, 0), '#FFFFFF'),
    tint(new THREE.SphereGeometry(0.185, 24, 16).translate(0, 0.56, 0), '#FFFFFF'),
    tint(new THREE.TorusGeometry(0.15, 0.045, 10, 28).rotateX(Math.PI / 2).translate(0, 0.43, 0), color),
    tint(new THREE.BoxGeometry(0.085, 0.2, 0.035).rotateZ(0.12).translate(0.09, 0.33, 0.21), color),
    tint(new THREE.ConeGeometry(0.03, 0.14, 12).rotateX(Math.PI / 2).translate(0, 0.565, 0.23), '#FF9A3D'),
    tint(new THREE.CylinderGeometry(0.12, 0.13, 0.13, 20).rotateZ(-0.12).translate(0.02, 0.78, 0), '#23395A'),
    tint(new THREE.CylinderGeometry(0.19, 0.19, 0.022, 24).rotateZ(-0.12).translate(0.012, 0.715, 0), '#23395A'),
  ];
  for (const s of [-1, 1]) parts.push(tint(new THREE.SphereGeometry(0.021, 10, 8).translate(s * 0.065, 0.61, 0.168), '#1A1A26'), tint(new THREE.CylinderGeometry(0.012, 0.009, 0.3, 6).rotateZ(-s * 1.05).translate(s * 0.33, 0.37, 0), '#6A4630'));
  for (const y of [0.16, 0.28]) parts.push(tint(new THREE.SphereGeometry(0.021, 10, 8).translate(0, y, 0.255), '#23395A'));
  return merge(parts);
}

export function IceStage({ color, oshi, still, low }: StageProps) {
  const made = useMemo(() => ({ ...cluster(), ...castle() }), []);
  const ice = useDisposable(made.ice);
  const edges = useDisposable(made.edges);
  const wall = useDisposable(made.wall);
  const lights = useDisposable(made.lights);
  const silver = useDisposable(useMemo(() => metalMaterial('silver', color), [color]));
  const flake = useDisposable(useMemo(() => snowflake(photo.size / 2 + 0.03), []));
  const man = useDisposable(useMemo(() => snowman(color), [color]));
  const snow = useDisposable(useMemo(() => {
    const g = new THREE.CircleGeometry(12, 80).rotateX(-Math.PI / 2);
    return tint(g, (p, c) => c.set('#9CC6DA').lerp(new THREE.Color('#2F6A86'), THREE.MathUtils.smoothstep(Math.hypot(p.x, p.z), 2, 11)));
  }, []));
  const drift = useDisposable(useMemo(() => {
    const d = dice(8);
    return merge(Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * Math.PI * 2;
      return new THREE.SphereGeometry(1, 20, 10).scale(d(0.5, 0.95), d(0.12, 0.26), d(0.35, 0.6)).translate(Math.sin(a) * d(2.2, 2.9), -0.03, -0.9 + Math.cos(a) * d(1.7, 2.2));
    }));
  }, []));
  const stars = useMemo(() => {
    const d = dice(33);
    return Array.from({ length: low ? 120 : 300 }, () => ({ at: [d(-12, 12), d(2, 15), d(-14, -11)] as V, color: new THREE.Color('#E6FFFF').multiplyScalar(d(0.25, 1)) }));
  }, [low]);
  const inner = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (still) return;
    inner.current?.children.forEach((m, i) => {
      (m as THREE.Sprite).material.opacity = 0.32 + 0.22 * Math.sin(clock.elapsedTime * 1.1 + i * 1.3);
    });
  });
  const crystal = useDisposable(useMemo(() => new THREE.OctahedronGeometry(1), []));
  const snowMat = useDisposable(useMemo(() => new THREE.MeshBasicMaterial({ color: '#FFFFFF', transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }), []));
  const frost = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, flatShading: true, roughness: 0.14, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08, emissive: '#1C7F98', emissiveIntensity: 0.2, envMapIntensity: 0.5 }), []));
  const gems = useMemo(() => {
    const d = dice(71);
    return Array.from({ length: 26 }, (_, i) => ({ at: [(i % 2 ? 1 : -1) * d(1.75, 3.2), d(0.02, 0.1), d(0.1, 2.2)] as V, rot: [d(-0.5, 0.5), d(0, 3), d(-0.5, 0.5)] as V, s: [d(0.04, 0.08), d(0.09, 0.2), d(0.04, 0.08)] as V }));
  }, []);
  const gemMat = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#BDF6FF', flatShading: true, roughness: 0.08, clearcoat: 1, emissive: '#3AC0E0', emissiveIntensity: 0.35, envMapIntensity: 1.3 }), []));
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.1} color="#CFF6FF" />
      <hemisphereLight args={['#BFFFE8', '#5FA8C0', 0.2]} />
      <directionalLight position={[-2.2, 5.4, 3.8]} intensity={0.75} color="#F2FBFF" />
      <pointLight position={[0, 4.2, -2]} intensity={0.8} decay={0} distance={6} color="#5CFFC0" />
      <pointLight position={[2, 1, 1.6]} intensity={0.35} decay={0} distance={5} color={color} />

      <Points list={stars} size={0.13} />
      <Aurora still={still} color={color} z={-9.5} y={5.6} amp={0.5} phase={0} />
      {low ? null : <Aurora still={still} color={color} z={-8.6} y={4.5} amp={0.4} phase={9} />}
      <group position={[0, 0, -1.6]}>
      <mesh geometry={wall}>
        <meshStandardMaterial vertexColors roughness={0.35} metalness={0.05} envMapIntensity={0.25} flatShading emissive="#0E4A5E" emissiveIntensity={0.5} />
      </mesh>
      <mesh geometry={lights}>
        <meshBasicMaterial color="#FFE9A8" toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
      </group>
      <mesh geometry={snow} position={[0, 0, -1]}>
        <meshStandardMaterial vertexColors roughness={0.85} envMapIntensity={0.4} />
      </mesh>
      <SoftShadow w={6.2} d={4.6} pos={[0, 0.01, -0.9]} opacity={0.35} />
      <mesh geometry={drift}>
        <meshStandardMaterial color="#A9CFE0" roughness={0.9} envMapIntensity={0.3} />
      </mesh>
      <Many geometry={crystal} material={gemMat} list={gems} />

      <mesh geometry={ice} material={frost} />
      <mesh geometry={edges}>
        <meshBasicMaterial color="#F4FFFF" toneMapped={false} />
      </mesh>
      {/* 柱の中でまたたく光 */}
      <group ref={inner}>
        {slots.map((p, i) => (
          <sprite key={i} position={[p[0], Math.max(0.1, p[1] - 0.45), p[2] + 0.46]} scale={[1.1, 1.0, 1]} renderOrder={-2}>
            <spriteMaterial map={radialTex()} color={i % 3 === 1 ? mix('#9CF6FF', color, 0.6) : '#7CF4FF'} transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </sprite>
        ))}
      </group>
      <group position={[-1.5, 0.06, 0.8]} rotation={[0, 0.35, 0]} scale={0.85}>
        <mesh geometry={man}>
          <meshStandardMaterial vertexColors roughness={0.8} />
        </mesh>
      </group>

      {/* 雪の結晶に囲まれた推しの写真 */}
      <group position={photo.at}>
        <Glow at={[0, 0, -0.3]} size={3.6} color="#9CFFF0" opacity={0.6} />
        <mesh geometry={flake}>
          <meshPhysicalMaterial color="#EAFFFF" roughness={0.1} clearcoat={1} metalness={0.15} envMapIntensity={1.4} emissive="#58C8E0" emissiveIntensity={0.45} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.02]}>
          <cylinderGeometry args={[photo.size / 2 + 0.05, photo.size / 2 + 0.05, 0.07, 56]} />
          <meshStandardMaterial color="#DDF8FF" roughness={0.4} />
        </mesh>
        <mesh material={silver} position={[0, 0, 0.02]}>
          <torusGeometry args={[photo.size / 2 + 0.018, 0.028, 12, 72]} />
        </mesh>
        <group position={[0, 0, 0.03]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} round />
          </Suspense>
        </group>
      </group>
      <group position={[0.2, 0.7, -0.7]} scale={[1.3, 1.15, 1.2]}>
        <Drift3D geometry={crystal} material={snowMat} count={low ? 34 : 110} size={[0.011, 0.026]} speed={[0.22, 0.42]} still={still} seed={19} />
      </group>
      <Sparkles still={still} count={low ? 12 : 34} area={AREA} center={MID} color="#C9FFFF" size={0.12} />
    </group>
  );
}
const AREA: V = [4.6, 3.4, 2.6];
const MID: V = [0, 1.8, -0.6];
