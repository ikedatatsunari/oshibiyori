/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「海の底のステージ」: さんごの岩場に、貝がらの皿が高さちがいに並ぶ。差しこむ光、砂にゆれる光のあみ、泳ぐ魚の群れ、ふくらむくらげ、昇る泡
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice } from '../../room3d-parts/drift';
import { useFrame } from '../gl';
import { radialTex, useDisposable } from '../kit';
import { Glow, Many, merge, mix, Sky, StagePhoto, Sway, tint, warp, wave3, type StageProps, type V } from './parts';

const { photo, slots } = STAGE_PLANS.aqua;

const DEEP = new THREE.Color('#04285E');
const MID = new THREE.Color('#0F78B8');
const SURF = new THREE.Color('#B8FBF4');
function sky(d: THREE.Vector3, c: THREE.Color) {
  const k = THREE.MathUtils.clamp(d.y * 1.15 + 0.42, 0, 1);
  if (k < 0.55) c.copy(DEEP).lerp(MID, k / 0.55);
  else c.copy(MID).lerp(SURF, ((k - 0.55) / 0.45) ** 1.5);
  // 遠くの岩かげ
  const ridge = -0.12 + 0.1 * Math.sin(d.x * 7) + 0.06 * Math.sin(d.x * 17 + 2);
  if (d.y < ridge) c.lerp(DEEP, 0.5);
}

/** ゆれる光のあみ（つなぎ目のない絵） */
function causticTexture() {
  const n = 128;
  const d = dice(12);
  const pts = Array.from({ length: 15 }, () => [d() * n, d() * n]);
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      let a = 1e9;
      let b = 1e9;
      for (const [px, py] of pts) {
        const dx = Math.min(Math.abs(x - px), n - Math.abs(x - px));
        const dy = Math.min(Math.abs(y - py), n - Math.abs(y - py));
        const q = Math.hypot(dx, dy);
        if (q < a) [a, b] = [q, a];
        else if (q < b) b = q;
      }
      const v = 255 * Math.max(0, 1 - (b - a) / 9) ** 2;
      data.set([v, v, v, 255], (y * n + x) * 4);
    }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.repeat.set(5, 5);
  t.needsUpdate = true;
  return t;
}

function Caustics({ still }: { still: boolean }) {
  const maps = useMemo(() => {
    const a = causticTexture();
    const b = a.clone();
    b.repeat.set(3.7, 3.7);
    b.needsUpdate = true;
    return [a, b];
  }, []);
  useEffect(() => () => maps.forEach((t) => t.dispose()), [maps]);
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (still) return;
    const t = clock.elapsedTime;
    ref.current?.children.forEach((m, i) => ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).map?.offset.set(t * 0.018 * (i ? -1 : 1) + 0.02 * Math.sin(t * 0.7), t * 0.013 + 0.02 * Math.cos(t * 0.5 + i)));
  });
  return (
    <group ref={ref}>
      {maps.map((m, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03 + i * 0.004, -1]}>
          <circleGeometry args={[7, 48]} />
          <meshBasicMaterial map={m} color="#9FF5FF" transparent opacity={0.2} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** 岩の柱（上の平らな所が高さ h） */
function rock(at: V, seed: number) {
  const h = at[1] - 0.05;
  const g = new THREE.CylinderGeometry(0.4, 0.66 + h * 0.06, h + 0.3, 34, 16).translate(0, (h - 0.3) / 2, 0);
  warp(g, (p) => {
    const k = Math.min(1, (h - p.y) * 5);
    const n = wave3(p.x * 3.4 + seed, p.y * 2.6 + seed * 2, p.z * 3.4) + 0.6 * wave3(p.x * 9, p.y * 8 + seed, p.z * 9);
    p.x *= 1 + 0.2 * n * k;
    p.z *= 1 + 0.2 * n * k;
  });
  const lo = new THREE.Color('#0C2350');
  const hi = new THREE.Color('#3E62A8');
  const moss = new THREE.Color('#B8478C');
  tint(g, (p, c) => {
    const n = wave3(p.x * 5 + seed, p.y * 5, p.z * 5);
    c.copy(lo).lerp(hi, THREE.MathUtils.clamp(0.25 + (p.y / (h + 0.2)) * 0.6 + n * 0.2, 0, 1)).lerp(moss, THREE.MathUtils.smoothstep(n, 0.35, 0.8) * 0.65);
  });
  return g.translate(at[0], 0, at[2]);
}

/** 貝がら（根もとが原点、+y へ扇に開く。半径1） */
function shell(cup: number, a: string, b: string) {
  const g = new THREE.PlaneGeometry(1, 1, 144, 14);
  const p = g.getAttribute('position');
  const ca = new THREE.Color(a);
  const cb = new THREE.Color(b);
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2;
    const t = p.getY(i) + 0.5;
    const ang = u * 1.32;
    const rib = Math.cos(u * Math.PI * 9);
    const len = t * (1 - 0.24 * Math.abs(u) ** 2.6) * (1 + 0.035 * rib * t);
    p.setXYZ(i, Math.sin(ang) * len, Math.cos(ang) * len, cup * (t * t - 0.55 * t * t * (1 - u * u)) + 0.02 * rib * t);
    c.copy(ca).lerp(cb, THREE.MathUtils.clamp(0.5 + 0.5 * Math.sin(t * 15) * 0.4 + (t - 0.5) * 0.9 - rib * 0.12, 0, 1));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** 枝さんご */
function coral(seed: number, paint: string, tip: string) {
  const d = dice(seed);
  const parts: THREE.BufferGeometry[] = [];
  const grow = (from: THREE.Vector3, dir: THREE.Vector3, len: number, r: number, level: number) => {
    const to = from.clone().addScaledVector(dir, len);
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(d(-0.04, 0.04), 0, d(-0.04, 0.04)));
    parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, mid, to]), 5, r, 7, false), new THREE.SphereGeometry(r * 1.12, 8, 6).translate(to.x, to.y, to.z));
    if (level === 0) return;
    const n = level > 1 ? 3 : 2;
    for (let i = 0; i < n; i++) grow(to, dir.clone().add(new THREE.Vector3(d(-0.85, 0.85), d(0.1, 0.5), d(-0.6, 0.6))).normalize(), len * d(0.62, 0.84), r * 0.78, level - 1);
  };
  for (let i = 0; i < 3; i++) grow(new THREE.Vector3(), new THREE.Vector3(d(-0.6, 0.6), 1, d(-0.4, 0.4)).normalize(), 0.24, 0.045, 3);
  const g = merge(parts);
  g.computeBoundingBox();
  const top = g.boundingBox!.max.y;
  const a = new THREE.Color(paint);
  const b = new THREE.Color(tip);
  return tint(g, (p, c) => c.copy(a).lerp(b, THREE.MathUtils.clamp(p.y / top, 0, 1) ** 1.8));
}

/** 魚（+x が頭） */
function fish(kind: 'tang' | 'clown') {
  const body = warp(new THREE.SphereGeometry(0.1, 22, 14), (p) => {
    const t = p.x / 0.1;
    p.set(p.x * 1.55, p.y * (0.95 - 0.28 * t) * (t < -0.6 ? 0.8 : 1), p.z * 0.42);
  });
  const [main, stripe, fin] = kind === 'tang' ? ['#2C6BFF', '#0B1A5C', '#FFD43B'] : ['#FF7A1F', '#FFFFFF', '#FF9A3D'];
  tint(body, (p, c) => {
    const s = kind === 'tang' ? Math.abs(p.y - 0.02 - p.x * 0.15) < 0.022 && p.x < 0.1 : Math.abs(p.x - 0.07) < 0.018 || Math.abs(p.x + 0.03) < 0.022;
    c.set(s ? stripe : main);
    if (Math.hypot(p.x - 0.115, p.y - 0.016) < 0.014) c.set('#05060F');
  });
  const flat = (pts: [number, number][]) => tint(new THREE.ShapeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))).toNonIndexed(), fin);
  return merge([body, flat([[-0.13, 0], [-0.25, 0.09], [-0.21, 0], [-0.25, -0.09]]), flat([[0.05, 0.08], [-0.04, 0.15], [-0.11, 0.06]]), flat([[0.02, -0.08], [-0.06, -0.13], [-0.09, -0.05]])]);
}

/** 群れ。だ円の道を、少しずつずれて泳ぐ */
function School({ kind, n, still, path, scale }: { kind: 'tang' | 'clown'; n: number; still: boolean; path: { at: V; rx: number; rz: number; speed: number }; scale: number }) {
  const geo = useDisposable(useMemo(() => fish(kind), [kind]));
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = useMemo(() => {
    const d = dice(kind === 'tang' ? 5 : 19);
    return Array.from({ length: n }, (_, i) => ({ a: (i / n) * 1.5 + d(-0.05, 0.05), y: d(-0.32, 0.32), r: d(0.86, 1.14), s: d(0.8, 1.15), ph: d(0, 6) }));
  }, [n, kind]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = still ? 3 : clock.elapsedTime;
    list.forEach((f, i) => {
      const a = f.a + t * path.speed;
      const dir = Math.sign(path.speed);
      o.position.set(path.at[0] + Math.cos(a) * path.rx * f.r, path.at[1] + f.y + 0.05 * Math.sin(t * 1.3 + f.ph), path.at[2] + Math.sin(a) * path.rz * f.r);
      o.rotation.set(0, Math.atan2(-Math.cos(a) * path.rz * dir, -Math.sin(a) * path.rx * dir) + 0.16 * Math.sin(t * 7 + f.ph), 0);
      o.scale.setScalar(f.s * scale);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh key={n} ref={ref} args={[geo, undefined, n]} frustumCulled={false}>
      <meshStandardMaterial vertexColors roughness={0.4} side={THREE.DoubleSide} envMapIntensity={0.7} emissive="#164A8A" emissiveIntensity={0.25} />
    </instancedMesh>
  );
}

/** くらげ。かさがふくらんで、しぼむ */
function Jelly({ at, s, paint, still, phase }: { at: V; s: number; paint: string; still: boolean; phase: number }) {
  const bell = useDisposable(useMemo(() => {
    const pts = Array.from({ length: 19 }, (_, i) => {
      const t = (i / 18) * 1.75;
      return new THREE.Vector2(0.3 * Math.sin(t) ** 0.85 + 0.0005, 0.27 * Math.cos(t));
    });
    const c0 = new THREE.Color('#FFFFFF');
    const c1 = new THREE.Color(paint);
    return tint(new THREE.LatheGeometry(pts, 36), (p, c) => c.copy(c0).lerp(c1, 0.35 + 0.65 * Math.abs(Math.sin(Math.atan2(p.x, p.z) * 4)) * THREE.MathUtils.clamp(1 - p.y / 0.27, 0, 1)));
  }, [paint]));
  const arms = useDisposable(useMemo(() => {
    const d = dice(3);
    return merge(Array.from({ length: 11 }, (_, i) => {
      const a = (i / 11) * Math.PI * 2;
      const r = i % 2 ? 0.2 : 0.09;
      const L = d(0.5, 0.95);
      return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, k) => new THREE.Vector3(Math.cos(a) * r + 0.035 * Math.sin(k * 1.7 + i), -(k / 5) * L, Math.sin(a) * r + 0.035 * Math.cos(k * 1.9 + i)))), 16, i % 2 ? 0.007 : 0.017, 5);
    }));
  }, []));
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (still || !ref.current) return;
    const t = clock.elapsedTime * 1.7 + phase;
    const k = Math.sin(t);
    ref.current.children[0].scale.set(1 + 0.12 * k, 1 - 0.1 * k, 1 + 0.12 * k);
    ref.current.children[1].scale.set(1 + 0.1 * k, 1 - 0.08 * k, 1 + 0.1 * k);
    ref.current.position.set(at[0] + 0.1 * Math.sin(t * 0.2), at[1] + 0.16 * Math.sin(t * 0.28) - 0.03 * k, at[2]);
    ref.current.rotation.z = 0.12 * Math.sin(t * 0.21 + 1);
  });
  return (
    <group ref={ref} position={at} scale={s}>
      <mesh geometry={bell} renderOrder={-2}>
        <meshPhysicalMaterial vertexColors transparent opacity={0.66} roughness={0.15} clearcoat={1} emissive={paint} emissiveIntensity={0.55} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      <mesh geometry={arms} renderOrder={-3}>
        <meshBasicMaterial color={mix(paint, '#FFFFFF', 0.4)} transparent opacity={0.6} depthWrite={false} toneMapped={false} />
      </mesh>
      <Glow at={[0, 0, 0]} size={1.7} color={paint} opacity={0.55} />
    </group>
  );
}

/** 昇る泡 */
function Bubbles({ still, low }: { still: boolean; low: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = useMemo(() => {
    const d = dice(88);
    const vents: V[] = [[-1.95, 0, -0.6], [1.95, 0, -0.9], [-0.55, 0, -2.3], [0.62, 0, -2.4]];
    return Array.from({ length: low ? 24 : 64 }, (_, i) => ({ at: vents[i % 4], x: d(-0.22, 0.22), z: d(-0.2, 0.2), y: d(0, 4.8), v: d(0.35, 0.7), s: d(0.018, 0.06), ph: d(0, 6) }));
  }, [low]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = still ? 0 : clock.elapsedTime;
    list.forEach((b, i) => {
      const y = (b.y + t * b.v) % 4.8;
      o.position.set(b.at[0] + b.x * (0.4 + y * 0.35) + 0.05 * Math.sin(t * 2 + b.ph), y, b.at[2] + b.z);
      o.scale.setScalar(b.s * (0.6 + y * 0.16) * Math.min(1, y * 5, (4.8 - y) * 4) + 0.0001);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh key={list.length} ref={ref} args={[undefined, undefined, list.length]} frustumCulled={false}>
      <sphereGeometry args={[1, 16, 12]} />
      <meshPhysicalMaterial color="#E8FFFF" transparent opacity={0.42} roughness={0.02} metalness={0.1} clearcoat={1} envMapIntensity={2} emissive="#8FE8FF" emissiveIntensity={0.35} depthWrite={false} />
    </instancedMesh>
  );
}

/** 水面から差しこむ光 */
function Shafts({ still }: { still: boolean }) {
  const geo = useDisposable(useMemo(() => {
    const g = new THREE.PlaneGeometry(1, 6.6, 8, 12).translate(0, -3.3, 0);
    const p = g.getAttribute('position');
    const col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const t = -p.getY(i) / 6.6;
      col.fill(Math.max(0, 1 - t) ** 1.4 * Math.cos(p.getX(i) * Math.PI) ** 2, i * 3, i * 3 + 3);
      p.setX(i, p.getX(i) * (0.5 + t * 1.3));
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g;
  }, []));
  const ref = useRef<THREE.Group>(null);
  const list = [[-2.2, 0.9, 0.16], [-1.0, 0.6, 0.08], [0.15, 1.1, -0.02], [1.35, 0.7, -0.1], [2.4, 0.9, -0.18]];
  useFrame(({ clock }) => {
    if (still) return;
    ref.current?.children.forEach((m, i) => {
      ((m as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.34 + 0.16 * Math.sin(clock.elapsedTime * 0.7 + i * 1.9);
      m.rotation.z = list[i][2] + 0.03 * Math.sin(clock.elapsedTime * 0.3 + i);
    });
  });
  return (
    <group ref={ref}>
      {list.map(([x, w, r], i) => (
        <mesh key={i} geometry={geo} position={[x, 5.7, -3.4 + (i % 2) * 0.5]} rotation={[0, 0, r]} scale={[w, 1, 1]} renderOrder={-8}>
          <meshBasicMaterial color="#A8FFF4" vertexColors transparent opacity={0.4} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

/** ゆれる海草 */
function Weeds({ still }: { still: boolean }) {
  const geo = useDisposable(useMemo(() => {
    const blade = (h: number, x: number, z: number, lean: number) => {
      const g = new THREE.PlaneGeometry(0.11, h, 2, 14).translate(0, h / 2, 0);
      return warp(g, (p) => {
        const t = p.y / h;
        p.x = p.x * (1 - t ** 3) * (1 + 0.2 * Math.sin(t * 20)) + 0.09 * Math.sin(t * 7 + x * 9) + lean * t * t + x;
        p.z += z + 0.06 * Math.cos(t * 6 + x * 5);
      });
    };
    const a = new THREE.Color('#0E6B5E');
    const b = new THREE.Color('#9BF08A');
    return tint(merge([blade(1.5, 0, 0, 0.14), blade(1.15, -0.13, 0.06, -0.2), blade(1.3, 0.14, 0.04, 0.26), blade(0.85, 0.02, 0.12, -0.06)]), (p, c) => c.copy(a).lerp(b, THREE.MathUtils.clamp(p.y / 1.4, 0, 1)));
  }, []));
  const at: [V, number][] = [[[-2.15, 0, -0.35], 1], [[-1.8, 0, -1.9], 1.35], [[2.2, 0, -0.3], 0.95], [[1.85, 0, -2.0], 1.4], [[-2.6, 0, -1.3], 1.5], [[2.7, 0, -1.2], 1.45]];
  return at.map(([p, s], i) => (
    <Sway key={i} at={p} still={still} phase={i * 1.1} swing={0.09} speed={1.1}>
      <mesh geometry={geo} scale={s} rotation={[0, i, 0]}>
        <meshStandardMaterial vertexColors roughness={0.6} side={THREE.DoubleSide} emissive="#0A5A4A" emissiveIntensity={0.4} />
      </mesh>
    </Sway>
  ));
}

export function AquaStage({ color, oshi, still, low }: StageProps) {
  const solid = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide, envMapIntensity: 0.6 }), []));
  const reef = useDisposable(useMemo(() => merge([...slots.map((p, i) => rock(p, i * 1.7 + 1)), rock([-2.5, 0.9, -2.2], 21), rock([2.55, 1.2, -2.3], 25), rock([-0.6, 0.9, -2.5], 31), rock([0.6, 1.2, -2.6], 35)]), []));
  const sand = useDisposable(useMemo(() => {
    const g = new THREE.CircleGeometry(8, 64).rotateX(-Math.PI / 2);
    const far = new THREE.Color('#0F5F98');
    const near = new THREE.Color('#C9B48A');
    return tint(g, (p, c) => c.copy(near).lerp(far, THREE.MathUtils.smoothstep(Math.hypot(p.x, p.z), 1, 7)));
  }, []));
  const nacre = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.12, iridescence: 0.8, iridescenceIOR: 1.5, envMapIntensity: 0.8 }), []));
  const plates = useDisposable(useMemo(() => {
    const kinds: [string, string][] = [['#FFFFFF', '#FF9EC4'], ['#FFF6E0', '#FFB27A'], ['#FFFFFF', '#A9A4FF']];
    // 皿は根もとを奥にして、手前へ扇を開く
    return merge(slots.map((p, i) => shell(0.1, ...kinds[(i * 2 + Math.floor(i / 3)) % 3]).scale(0.88, 0.88, 0.88).translate(0, -0.42, 0).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(p[0], p[1] - 0.05, p[2])));
  }, []));
  const big = useDisposable(useMemo(() => shell(0.26, '#FFFFFF', '#FF9CC6').scale(1.36, 1.3, 1.3).translate(0, -0.72, 0), []));
  const pearl = useDisposable(useMemo(() => new THREE.SphereGeometry(0.05, 18, 14), []));
  const pearlMat = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#FFF8F2', roughness: 0.12, clearcoat: 1, iridescence: 1, envMapIntensity: 1.1, emissive: '#6A6A90', emissiveIntensity: 0.25 }), []));
  const pearls = useMemo(() => [
    ...Array.from({ length: 32 }, (_, i) => ({ at: [Math.cos((i / 32) * Math.PI * 2) * (photo.size / 2 + 0.045), Math.sin((i / 32) * Math.PI * 2) * (photo.size / 2 + 0.045), 0.06] as V, s: i % 4 ? 0.85 : 1.25 })),
  ], []);
  const corals = useDisposable(useMemo(() => {
    const put = (seed: number, a: string, b: string, at: V, s: number) => coral(seed, a, b).scale(s, s, s).translate(...at);
    return merge([
      put(11, '#E0326E', '#FFB3C9', [-1.9, 0.02, 0.0], 0.9),
      put(23, '#F0742A', '#FFE0A0', [1.88, 0.02, 0.02], 0.95),
      put(37, '#8A3FE0', '#F0C2FF', [-1.92, 0.75, -1.9], 1.15),
      put(41, '#E0326E', '#FFC2D4', [2.0, 1.0, -2.1], 1.2),
      put(53, '#F0742A', '#FFD98A', [-0.62, 0.86, -2.35], 1.25),
      put(61, '#18A89A', '#C2FFE8', [0.62, 1.1, -2.45], 1.15),
      put(71, '#8A3FE0', '#FFC2F4', [0.58, 0, 0.3], 0.5),
      put(83, '#18A89A', '#D0FFE8', [-0.56, 0, 0.34], 0.46),
    ]);
  }, []));
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.3} color="#BFE8FF" />
      <hemisphereLight args={['#D6FFFA', '#1C5C9C', 0.55]} />
      <directionalLight position={[1.4, 6, 3]} intensity={1.05} color="#EFFFF6" />
      <pointLight position={[-1.8, 1.6, 1]} intensity={0.4} decay={0} distance={5} color={color} />

      <Shafts still={still} />
      <mesh geometry={sand} material={solid} position={[0, 0, -1]} />
      <Caustics still={still} />
      <mesh geometry={reef} material={solid} />
      <mesh geometry={corals} material={solid} />
      <mesh geometry={plates} material={nacre} />
      <Weeds still={still} />

      {/* 大きな貝がらに抱かれた推しの写真 */}
      <group position={photo.at}>
        <Glow at={[0, 0.1, -0.5]} size={4.6} color="#D8FFFA" opacity={0.55} />
        <mesh geometry={big} material={nacre} position={[0, 0, -0.16]} />
        <mesh position={[0, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[photo.size / 2 + 0.05, photo.size / 2 + 0.05, 0.12, 64]} />
          <meshStandardMaterial color="#FFE9F2" roughness={0.3} />
        </mesh>
        <group position={[0, 0, 0.066]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} round />
          </Suspense>
        </group>
        <Many geometry={pearl} material={pearlMat} list={pearls} />
      </group>

      <School kind="tang" n={low ? 9 : 18} still={still} path={{ at: [0, 2.75, -3.6], rx: 2.7, rz: 0.75, speed: 0.22 }} scale={1.05} />
      <School kind="clown" n={low ? 4 : 7} still={still} path={{ at: [0, 1.5, -2.2], rx: 2.35, rz: 0.75, speed: -0.17 }} scale={1.1} />
      <Jelly at={[-1.72, 3.55, -2.1]} s={0.95} paint="#FF9AE0" still={still} phase={0} />
      <Jelly at={[1.82, 3.3, -2.3]} s={0.8} paint={color} still={still} phase={2} />
      <Jelly at={[-2.4, 2.6, -3.3]} s={0.6} paint="#B9A2FF" still={still} phase={4} />
      <Bubbles still={still} low={low} />
      {/* 皿の下のうすい影 */}
      {slots.map((p, i) => (
        <mesh key={i} position={[p[0], p[1] - 0.012, p[2]]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-1}>
          <planeGeometry args={[0.9, 0.8]} />
          <meshBasicMaterial map={radialTex()} color="#0A2A5A" transparent opacity={0.28} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}
