/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「桜のお部屋」（SSR）: 天井の角から枝をのばす満開の桜、つるしたぼんぼり、回りながら舞う花びら。
// どれもその場で作る立体。花は1つの形をくり返し描くので、描く回数は花・枝・花びら・灯りで1回ずつ
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { useFrame } from '../gacha3d/gl';
import { radialTex, useDisposable, useGlQuality } from '../gacha3d/kit';
import { dice, Drift3D } from './drift';

/** 花びら1枚（根もとが原点、+y へのびる）。先に切れ込みがあり、根もとほど色が濃い */
export function petal(cup: number, nu = 5, nv = 4) {
  const g = new THREE.PlaneGeometry(1, 1, nv, nu);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const deep = new THREE.Color('#E8518A');
  const pale = new THREE.Color('#FFE9F0');
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const v = p.getX(i) * 2;
    const u = p.getY(i) + 0.5;
    const x = v * 0.46 * Math.sin(Math.PI * Math.min(1, u * 0.8 + 0.06)) ** 0.8;
    p.setXYZ(i, x, u - 0.16 * Math.exp(-((v / 0.28) ** 2)) * u ** 6, cup * (u * u * 0.55 + x * x * 1.6));
    c.copy(pale).lerp(deep, (1 - u) ** 2);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export function blossom() {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) parts.push(petal(0.42, 3, 4).translate(0, 0.05, 0).rotateZ((i * Math.PI * 2) / 5));
  const gold = new THREE.Color('#FFC94A');
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const s = new THREE.OctahedronGeometry(0.045).toNonIndexed().translate(Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.2);
    const n = s.getAttribute('position').count;
    s.setAttribute('color', new THREE.BufferAttribute(Float32Array.from({ length: n * 3 }, (_, k) => [gold.r, gold.g, gold.b][k % 3]), 3));
    parts.push(s);
  }
  const all = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mergeGeometries(all)!;
  [...parts, ...all].forEach((g) => g.dispose());
  return out;
}

type V = [number, number, number];
/** 枝（通る点・太さ・花の数）。1本目は部屋の角の床から立つ幹。奥の壁（右へ）と左の壁（手前へ）の、額より上・電球の線の手前 */
const BRANCHES: { at: V[]; r: number; n: number; /** 花の付き始め */ from?: number }[] = [
  { at: [[-2.62, 0, -2.6], [-2.74, 0.9, -2.72], [-2.62, 1.9, -2.6], [-2.6, 2.75, -2.52], [-2.2, 3.3, -2.42], [-1.45, 3.45, -2.35], [-0.75, 3.7, -2.3]], r: 0.24, n: 165, from: 0.46 },
  { at: [[-2.63, 2.2, -2.56], [-2.6, 2.95, -2.2], [-2.55, 3.38, -1.6], [-2.5, 3.5, -0.8], [-2.55, 3.72, 0.1], [-2.5, 3.66, 1.0]], r: 0.115, n: 150, from: 0.22 },
  { at: [[-2.61, 2.35, -2.56], [-2.5, 3.0, -2.35], [-2.2, 3.4, -2.05], [-1.8, 3.72, -1.75], [-1.45, 3.86, -1.35]], r: 0.095, n: 95, from: 0.3 },
  { at: [[-2.55, 3.25, -1.8], [-2.2, 3.7, -1.2], [-1.95, 3.88, -0.5]], r: 0.06, n: 60 },
  // 根もとの張り
  { at: [[-2.66, 0.42, -2.64], [-2.45, 0.1, -2.42], [-2.2, -0.02, -2.25]], r: 0.12, n: 0 },
  { at: [[-2.66, 0.42, -2.64], [-2.62, 0.1, -2.32], [-2.55, -0.02, -2.02]], r: 0.11, n: 0 },
];
const PETALS = 46;

function buildTree() {
  const d = dice(77);
  const wood: THREE.BufferGeometry[] = [];
  const at: { p: THREE.Vector3; q: THREE.Quaternion; s: number }[] = [];
  const z = new THREE.Vector3(0, 0, 1);
  for (const b of BRANCHES) {
    const curve = new THREE.CatmullRomCurve3(b.at.map((v) => new THREE.Vector3(...v)));
    const tube = new THREE.TubeGeometry(curve, 30, 1, 9, false);
    // 先へいくほど細くする
    const p = tube.getAttribute('position');
    const mid = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      const t = Math.floor(i / 10) / 30;
      curve.getPointAt(t, mid);
      // 幹のでこぼこと、根もとの広がり
      const k = b.r * (1 - 0.72 * t ** 0.8) * (1 + 0.09 * Math.sin((i % 10) * 2.8 + t * 9) + (b.r > 0.2 ? 0.45 * Math.exp(-t * 26) : 0));
      p.setXYZ(i, mid.x + (p.getX(i) - mid.x) * k, mid.y + (p.getY(i) - mid.y) * k, mid.z + (p.getZ(i) - mid.z) * k);
    }
    wood.push(tube);
    for (let i = 0; i < b.n; i++) {
      const base = curve.getPointAt(d(b.from ?? 0.2, 1));
      // 部屋の中（手前・右・下）を向く
      const dir = new THREE.Vector3(d(-1, 1) + 0.55, d(-1, 1) - 0.1, d(-1, 1) + 0.6).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(z, dir).multiply(new THREE.Quaternion().setFromAxisAngle(z, d(0, 1.26)));
      at.push({ p: base.addScaledVector(dir, d(0.04, 0.2)), q, s: d(0.11, 0.18) });
    }
  }
  const bark = mergeGeometries(wood)!;
  wood.forEach((g) => g.dispose());
  // 床・棚に散った花びら
  const lying = Array.from({ length: 54 }, () => ({
    p: new THREE.Vector3(d(-2.7, 1.9), 0.022, d(-2.4, 2.4)),
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2 + d(-0.2, 0.2), 0, d(0, 6.28))),
    s: d(0.075, 0.12),
  }));
  return { bark, at, lying };
}

const LANTERNS: { at: V; s: number }[] = [
  { at: [-0.95, 3.62, -2.0], s: 1 },
  { at: [-2.25, 3.6, 0.35], s: 0.86 },
];

export function SakuraRoom({ still, night }: { still: boolean; night: boolean }) {
  const low = useGlQuality() === 'low';
  const tree = useMemo(() => buildTree(), []);
  const bark = useDisposable(tree.bark);
  const flower = useDisposable(useMemo(() => blossom(), []));
  const leaf = useDisposable(useMemo(() => petal(0.55), []));
  // 花びらは光を少し通すので、影の側も暗く沈まないように自分でもうすく光らせる
  const mat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, color: night ? '#FFFFFF' : '#FFC2D4', side: THREE.DoubleSide, roughness: 0.6, emissive: '#FF7FA8', emissiveIntensity: night ? 0.3 : 0.14, envMapIntensity: 0.5 }), [night]));
  // 舞う花びらは、飾った物より先に描く（推しの顔の上に重ねない）
  const airy = useDisposable(useMemo(() => {
    const m = mat.clone();
    m.transparent = true;
    m.depthWrite = false;
    return m;
  }, [mat]));
  const wood = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ color: '#5A3730', roughness: 0.85, flatShading: true }), []));
  const flowers = useRef<THREE.InstancedMesh>(null);
  const floor = useRef<THREE.InstancedMesh>(null);
  const crown = useRef<THREE.Group>(null);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), s: new THREE.Vector3() }), []);
  useEffect(() => {
    for (const [mesh, list] of [[flowers.current, tree.at], [floor.current, tree.lying]] as const) {
      list.forEach((o, i) => mesh?.setMatrixAt(i, tmp.m.compose(o.p, o.q, tmp.s.setScalar(o.s))));
      if (mesh) mesh.instanceMatrix.needsUpdate = true;
    }
  }, [tree, tmp, low]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (!still) crown.current?.rotation.set(0.006 * Math.sin(t * 0.9), 0, 0.005 * (Math.sin(t * 0.33) + Math.sin(t * 0.21 + 1.3)));
  });
  return (
    <group>
      <group ref={crown} position={[-3, 2.4, -3]}>
        <group position={[3, -2.4, 3]}>
          <mesh geometry={bark} material={wood} />
          <instancedMesh ref={flowers} args={[flower, mat, tree.at.length]} frustumCulled={false} />
        </group>
      </group>
      {LANTERNS.map((l, i) => (
        <Lantern key={i} {...l} still={still} phase={i * 2.1} glow={!low} night={night} />
      ))}
      <instancedMesh ref={floor} args={[leaf, mat, tree.lying.length]} frustumCulled={false} />
      <Drift3D geometry={leaf} material={airy} count={low ? 18 : PETALS} size={[0.075, 0.125]} speed={[0.24, 0.4]} still={still} />
    </group>
  );
}

/** ぼんぼり。中の灯りで紙が光り、まわりにやわらかくにじむ */
export function Lantern({ at, s, still, phase, glow, night }: { at: V; s: number; still: boolean; phase: number; glow: boolean; night: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const halo = useRef<THREE.Mesh>(null);
  const paper = useDisposable(
    useMemo(() => {
      // ひだのある丸い紙。まん中ほど明るく
      const pts = Array.from({ length: 41 }, (_, i) => {
        const t = 0.12 + (i / 40) * (Math.PI - 0.24);
        return new THREE.Vector2(0.2 * Math.sin(t) ** 0.55 * (1 + 0.03 * Math.cos(t * 22)), -0.23 * Math.cos(t));
      });
      const g = new THREE.LatheGeometry(pts, 28);
      const p = g.getAttribute('position');
      const c = new Float32Array(p.count * 3);
      const hot = new THREE.Color('#FFF1C9');
      const rim = new THREE.Color('#FF9A5A');
      const k = new THREE.Color();
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / 0.23;
        k.copy(hot).lerp(rim, Math.min(1, y * y * 0.95 + (i % 41) % 4 === 0 ? 0.12 : 0));
        c.set([k.r, k.g, k.b], i * 3);
      }
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
      return g;
    }, []),
  );
  useFrame(({ clock, camera }) => {
    if (ref.current && !still) ref.current.rotation.set(Math.sin(clock.elapsedTime * 0.8 + phase) * 0.04, 0, Math.sin(clock.elapsedTime * 0.62 + phase) * 0.07);
    halo.current?.quaternion.copy(camera.quaternion);
  });
  return (
    <group ref={ref} position={at} scale={s}>
      <group position={[0, -0.62, 0]}>
        <mesh geometry={paper}>
          <meshBasicMaterial vertexColors toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        {[0.235, -0.235].map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <cylinderGeometry args={[0.095, 0.095, 0.045, 20]} />
            <meshStandardMaterial color="#8A3B32" roughness={0.35} />
          </mesh>
        ))}
        <mesh position={[0, 0.44, 0]}>
          <cylinderGeometry args={[0.006, 0.006, 0.4, 5]} />
          <meshStandardMaterial color="#8A3B32" />
        </mesh>
        <mesh position={[0, -0.36, 0]}>
          <coneGeometry args={[0.032, 0.2, 10]} />
          <meshStandardMaterial color="#E8447E" roughness={0.6} />
        </mesh>
        {glow ? (
          <mesh ref={halo} renderOrder={2}>
            <planeGeometry args={[1.5, 1.5]} />
            <meshBasicMaterial map={radialTex()} color="#FFB46A" transparent opacity={night ? 0.8 : 0.7} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        ) : null}
      </group>
    </group>
  );
}
