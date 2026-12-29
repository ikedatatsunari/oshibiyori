/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「金の舞台」: 宮殿の大階段。大理石の段に赤いじゅうたん、金の飾り柱、大きな窓、ゆれるシャンデリア。飾った物は、大理石の台とクッションに1つずつのる
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice } from '../../room3d-parts/drift';
import { drape } from '../../room3d-parts/geometry';
import { useFrame } from '../gl';
import { metalMaterial, SoftShadow, Sparkles, useDisposable } from '../kit';
import { Glow, Many, merge, mix, Sky, StagePhoto, tint, wave3, type StageProps, type V } from './parts';

const { photo, slots } = STAGE_PLANS.gold;
/** 踊り場の高さと、手前のふちの z */
const LANDINGS = [{ y: 0.04, front: 0.62 }, { y: 0.88, front: -0.46 }, { y: 1.74, front: -1.36 }];

const lathe = (pts: [number, number][], n = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), n);
/** 大理石のもよう */
const marble = (p: THREE.Vector3, c: THREE.Color) => {
  const n = Math.abs(wave3(p.x * 2.4 + 3, p.y * 2.6, p.z * 2.4) + 0.35 * wave3(p.x * 7, p.y * 6, p.z * 7));
  c.set('#D9C8AE').lerp(VEIN, 0.5 * Math.exp(-n * 9));
};
const VEIN = new THREE.Color('#8A6A48');

function stairs() {
  const stone: THREE.BufferGeometry[] = [];
  const carpet: THREE.BufferGeometry[] = [];
  const slab = (w: number, y0: number, y1: number, z0: number, z1: number) => stone.push(tint(new THREE.BoxGeometry(w, y1 - y0, z1 - z0, 30, 3, 6).translate(0, (y0 + y1) / 2, (z0 + z1) / 2), marble));
  LANDINGS.forEach((l, i) => {
    slab(4.3 - i * 0.3, 0, l.y, -3.0, l.front);
    if (!i) return;
    const from = LANDINGS[i - 1].y;
    const n = 4;
    for (let k = 0; k < n; k++) {
      const y = from + ((l.y - from) * (k + 1)) / (n + 1);
      const z = l.front + (n - k) * 0.075;
      slab(4.3 - i * 0.3, from, y, l.front - 0.02, z);
      // じゅうたん（上の面と前の面）
      carpet.push(new THREE.BoxGeometry(1.5, 0.014, 0.08).translate(0, y + 0.006, z - 0.036), new THREE.BoxGeometry(1.5, (l.y - from) / (n + 1), 0.014).translate(0, y - (l.y - from) / (n + 1) / 2, z + 0.006));
    }
    carpet.push(new THREE.BoxGeometry(1.5, (l.y - from) / (n + 1), 0.014).translate(0, l.y - (l.y - from) / (n + 1) / 2, l.front + 0.006));
  });
  LANDINGS.forEach((l, i) => {
    const back = LANDINGS[i + 1] ? LANDINGS[i + 1].front + 0.28 : -2.9;
    carpet.push(new THREE.BoxGeometry(1.5, 0.014, l.front - back).translate(0, l.y + 0.006, (l.front + back) / 2));
  });
  carpet.push(new THREE.BoxGeometry(1.5, 0.014, 5).translate(0, 0.008, 3.0));
  return { stone: merge(stone), carpet: tint(merge(carpet), '#7A0A1C') };
}

/** じゅうたんの金のふち（段にそって折れる線） */
function carpetEdge() {
  const pts: [number, number][] = [[5.4, 0.018]];
  LANDINGS.forEach((l, i) => {
    if (i) {
      const from = LANDINGS[i - 1].y;
      for (let k = 0; k < 4; k++) {
        const y0 = from + ((l.y - from) * k) / 5;
        const y1 = from + ((l.y - from) * (k + 1)) / 5;
        const z = l.front + (4 - k) * 0.075 + 0.016;
        pts.push([z, y0 + 0.018], [z, y1 + 0.018]);
      }
      pts.push([l.front + 0.016, from + ((l.y - from) * 4) / 5 + 0.018], [l.front + 0.016, l.y + 0.018]);
    }
  });
  pts.push([-2.9, LANDINGS[2].y + 0.018]);
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-0.75, 0.75])
    for (let i = 1; i < pts.length; i++) {
      const [z0, y0] = pts[i - 1];
      const [z1, y1] = pts[i];
      parts.push(new THREE.BoxGeometry(0.05, Math.abs(y1 - y0) + 0.012, Math.abs(z1 - z0) + 0.012).translate(x, (y0 + y1) / 2, (z0 + z1) / 2));
    }
  return merge(parts);
}

/** 飾り台（上が原点） */
function plinth(h: number) {
  const base = tint(lathe([[0, 0], [0.4, 0], [0.4, 0.05], [0.33, 0.08], [0.3, 0.12], [0.3, h - 0.12], [0.34, h - 0.08], [0.39, h - 0.06], [0.39, h - 0.045], [0, h - 0.045]], 40), marble);
  return base.translate(0, -h, 0);
}

/** 溝のある柱（底が原点、高さ5.4） */
function pillar() {
  const g = new THREE.CylinderGeometry(0.21, 0.25, 4.6, 72, 12, true).translate(0, 2.7, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getX(i), p.getZ(i));
    const k = 1 - 0.07 * Math.max(0, Math.cos(a * 18));
    p.setX(i, p.getX(i) * k);
    p.setZ(i, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return tint(g, marble);
}
const capital = () => merge([
  lathe([[0.2, 5.0], [0.24, 5.03], [0.24, 5.07], [0.22, 5.1], [0.3, 5.32], [0.36, 5.36], [0.36, 5.42], [0, 5.42]], 32),
  ...Array.from({ length: 10 }, (_, i) => new THREE.SphereGeometry(0.075, 10, 8).scale(0.7, 1.7, 0.45).rotateX(0.35).translate(0, 5.19, 0.26).rotateY((i / 10) * Math.PI * 2)),
  lathe([[0.25, 0.4], [0.31, 0.38], [0.31, 0.32], [0.27, 0.29], [0.33, 0.22], [0.36, 0.14], [0.36, 0], [0, 0]], 32),
]);

/** 階段のわきの手すり（金の小柱） */
function rails() {
  const post = lathe([[0.02, 0], [0.05, 0.02], [0.022, 0.09], [0.055, 0.2], [0.028, 0.32], [0.05, 0.36], [0, 0.37]], 14);
  const parts: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1])
    LANDINGS.forEach((l, i) => {
      const back = LANDINGS[i + 1] ? LANDINGS[i + 1].front + 0.3 : -2.7;
      const x = s * (2.05 - i * 0.15);
      const n = Math.max(2, Math.round((l.front - back) / 0.19));
      for (let k = 0; k <= n; k++) parts.push(post.clone().translate(x, l.y, l.front - 0.07 - ((l.front - back - 0.1) * k) / n));
      parts.push(new THREE.BoxGeometry(0.1, 0.045, l.front - back).translate(x, l.y + 0.39, (l.front + back) / 2));
      parts.push(new THREE.SphereGeometry(0.085, 18, 14).translate(x, l.y + 0.49, l.front - 0.07));
    });
  post.dispose();
  return merge(parts);
}

/** ゆれるシャンデリア */
function Chandelier({ still, x, y, z, s }: { still: boolean; x: number; y: number; z: number; s: number }) {
  const gold = useDisposable(useMemo(() => metalMaterial('gold', '#F4C95A'), []));
  const arms = useDisposable(useMemo(() => merge([
    lathe([[0, -0.3], [0.05, -0.26], [0.02, -0.18], [0.09, -0.05], [0.04, 0.08], [0.07, 0.16], [0.02, 0.3], [0, 0.32]], 20),
    new THREE.CylinderGeometry(0.01, 0.01, 3, 6).translate(0, 1.8, 0),
    ...Array.from({ length: 8 }, (_, i) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.05, -0.05], [0.2, -0.2], [0.4, -0.14], [0.45, 0.02]].map(([r, h]) => new THREE.Vector3(r, h, 0))), 18, 0.014, 7).rotateY((i / 8) * Math.PI * 2)),
    ...Array.from({ length: 8 }, (_, i) => new THREE.CylinderGeometry(0.05, 0.025, 0.03, 12).translate(0.45, 0.03, 0).rotateY((i / 8) * Math.PI * 2)),
  ]), []));
  const wax = useDisposable(useMemo(() => merge(Array.from({ length: 8 }, (_, i) => new THREE.CylinderGeometry(0.018, 0.018, 0.12, 10).translate(0.45, 0.1, 0).rotateY((i / 8) * Math.PI * 2))), []));
  const flame = useDisposable(useMemo(() => merge(Array.from({ length: 8 }, (_, i) => new THREE.SphereGeometry(0.024, 10, 8).scale(1, 1.9, 1).translate(0.45, 0.205, 0).rotateY((i / 8) * Math.PI * 2))), []));
  const drops = useDisposable(useMemo(() => {
    const one = new THREE.OctahedronGeometry(0.028).scale(0.7, 1.5, 0.7);
    const g: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 8; i++) for (let k = 0; k < 7; k++) {
      const t = k / 6;
      const a = ((i + t) / 8) * Math.PI * 2;
      g.push(one.clone().rotateY(a).translate(Math.cos(a) * 0.43, -0.06 - 0.17 * Math.sin(t * Math.PI), Math.sin(a) * 0.43));
    }
    for (let i = 0; i < 12; i++) g.push(one.clone().scale(1.2, 1.4, 1.2).translate(Math.cos(i / 1.91) * 0.13, -0.36 - 0.05 * (i % 2), Math.sin(i / 1.91) * 0.13));
    one.dispose();
    return merge(g);
  }, []));
  const ref = useRef<THREE.Group>(null);
  const shine = useRef<THREE.MeshPhysicalMaterial>(null);
  useFrame(({ clock }) => {
    if (still) return;
    const t = clock.elapsedTime;
    ref.current?.rotation.set(0.02 * Math.sin(t * 0.8), 0.12 * Math.sin(t * 0.3), 0.025 * Math.sin(t * 0.66 + x));
    if (shine.current) shine.current.emissiveIntensity = 0.55 + 0.3 * Math.sin(t * 2.1 + x);
  });
  return (
    <group position={[x, y + 1.4, z]} ref={ref}>
      <group position={[0, -1.4, 0]} scale={s}>
        <mesh geometry={arms} material={gold} />
        <mesh geometry={wax}>
          <meshStandardMaterial color="#FFF8EA" roughness={0.5} />
        </mesh>
        <mesh geometry={flame}>
          <meshBasicMaterial color="#FFF1C2" toneMapped={false} />
        </mesh>
        <mesh geometry={drops}>
          <meshPhysicalMaterial ref={shine} color="#FFFFFF" roughness={0.03} metalness={0.1} clearcoat={1} envMapIntensity={2.4} emissive="#FFE0A8" emissiveIntensity={0.6} flatShading />
        </mesh>
        <Glow at={[0, 0.16, 0]} size={2.1} color="#FFD58A" opacity={0.75} />
      </group>
    </group>
  );
}

/** 上が丸い大きな窓 */
function windows() {
  const frame: THREE.BufferGeometry[] = [];
  const pane: THREE.BufferGeometry[] = [];
  const w = 0.92;
  const h = 2.5;
  for (const x of [-1.62, 1.62, -4.4, 4.4]) {
    const s = new THREE.Shape();
    s.moveTo(-w / 2, 0);
    s.lineTo(w / 2, 0);
    s.lineTo(w / 2, h);
    s.absarc(0, h, w / 2, 0, Math.PI, false);
    s.lineTo(-w / 2, 0);
    const o = new THREE.Shape();
    const e = 0.09;
    o.moveTo(-w / 2 - e, -e);
    o.lineTo(w / 2 + e, -e);
    o.lineTo(w / 2 + e, h);
    o.absarc(0, h, w / 2 + e, 0, Math.PI, false);
    o.lineTo(-w / 2 - e, -e);
    o.holes.push(new THREE.Path(s.getPoints(24)));
    frame.push(new THREE.ExtrudeGeometry(o, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 24 }).translate(x, 2.15, -3.52));
    for (const y of [0.65, 1.3, 1.95, 2.55]) frame.push(new THREE.BoxGeometry(w, 0.03, 0.04).toNonIndexed().translate(x, 2.15 + y, -3.48));
    frame.push(new THREE.BoxGeometry(0.03, h + w / 2, 0.04).toNonIndexed().translate(x, 2.15 + (h + w / 2) / 2, -3.48));
    pane.push(tint(new THREE.ShapeGeometry(s, 24).translate(x, 2.15, -3.5), (p, c) => c.set('#FFE9B0').lerp(new THREE.Color('#FF9E4A'), THREE.MathUtils.clamp((p.y - 2.1) / 3.2, 0, 1))));
  }
  return { frame: merge(frame), pane: merge(pane) };
}

export function GoldStage({ color, oshi, still, low }: StageProps) {
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const made = useMemo(() => ({ ...stairs(), edge: carpetEdge(), rail: rails(), ...windows(), post: pillar(), cap: capital() }), []);
  const stone = useDisposable(made.stone);
  const carpet = useDisposable(made.carpet);
  const edge = useDisposable(made.edge);
  const rail = useDisposable(made.rail);
  const frame = useDisposable(made.frame);
  const pane = useDisposable(made.pane);
  const post = useDisposable(made.post);
  const cap = useDisposable(made.cap);
  const polish = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 0.6 }), []));
  const stands = useDisposable(useMemo(() => merge(slots.map((p, i) => plinth(p[1] - LANDINGS[2 - Math.floor(i / 3)].y - 0.055).translate(p[0], p[1] - 0.055, p[2]))), []));
  const rings = useDisposable(useMemo(() => merge(slots.flatMap((p, i) => {
    const y = p[1] - 0.115;
    return [new THREE.TorusGeometry(0.385, 0.018, 8, 48).rotateX(Math.PI / 2).translate(p[0], y, p[2]), new THREE.TorusGeometry(0.33, 0.02, 8, 48).rotateX(Math.PI / 2).translate(p[0], LANDINGS[2 - Math.floor(i / 3)].y + 0.085, p[2]), ...[0, 1, 2, 3].map((k) => new THREE.SphereGeometry(0.028, 10, 8).translate(p[0] + 0.33 * Math.cos((k + 0.5) * (Math.PI / 2)), p[1] - 0.05, p[2] + 0.33 * Math.sin((k + 0.5) * (Math.PI / 2))))];
  })), []));
  // 角の丸いクッション（推し色）
  const pads = useDisposable(useMemo(() => merge(slots.map((p) => {
    const g = new THREE.SphereGeometry(1, 36, 14);
    const a = g.getAttribute('position');
    for (let i = 0; i < a.count; i++) {
      const [x, y, z] = [a.getX(i), a.getY(i), a.getZ(i)];
      const q = (Math.abs(x) ** 5 + Math.abs(z) ** 5) ** (1 / 5) || 1;
      const r = Math.hypot(x, z) / q;
      a.setXYZ(i, x * r * 0.3, y * 0.055, z * r * 0.3);
    }
    g.computeVertexNormals();
    return g.translate(p[0], p[1] - 0.052, p[2]);
  })), []));
  const curtain = useDisposable(useMemo(() => merge([-1, 1].flatMap((s) => [drape(0.95, 6.2, 7, 0.08).translate(s * 2.72, 3.1, -3.0), drape(1.4, 1.2, 9, 0.07).translate(s * 2.5, 5.7, -2.9), drape(2.2, 0.9, 12, 0.06).translate(s * 0.9, 5.95, -2.95)])), []));
  const crown = useDisposable(useMemo(() => {
    const parts: THREE.BufferGeometry[] = [new THREE.TorusGeometry(0.2, 0.028, 8, 40).rotateX(Math.PI / 2).scale(1, 1, 0.5)];
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.08 + (0.84 * i) / 6);
      const h = i % 2 ? 0.17 : 0.24;
      parts.push(new THREE.ConeGeometry(0.07, h, 4).translate(Math.cos(a) * 0.17, h / 2, Math.sin(a) * 0.1), new THREE.SphereGeometry(0.026, 10, 8).translate(Math.cos(a) * 0.17, h + 0.01, Math.sin(a) * 0.1));
    }
    return merge(parts);
  }, []));
  const scroll = useDisposable(useMemo(() => {
    // 額のまわりの、うず巻きの飾り
    const parts: THREE.BufferGeometry[] = [];
    const h = photo.size / 2 + 0.1;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const flip of [0, 1]) {
      const pts = Array.from({ length: 22 }, (_, i) => {
        const t = i / 21;
        const r = 0.14 * (1 - t * 0.8);
        const a = t * 7;
        const u = 0.2 + r * Math.cos(a) - 0.14;
        const v = 0.05 + r * Math.sin(a);
        return new THREE.Vector3(sx * (h - (flip ? -v : u) + 0.02), sy * (h - (flip ? u : -v) + 0.02), 0.02 + 0.02 * t);
      });
      parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.022, 7));
    }
    return merge(parts);
  }, []));
  const sky = useMemo(() => (d: THREE.Vector3, c: THREE.Color) => void c.set('#6B3E22').lerp(new THREE.Color('#2A140C'), Math.abs(d.y - 0.1) * 1.2), []);
  const bead = useDisposable(useMemo(() => new THREE.PlaneGeometry(0.9, 0.9), []));
  const beadMat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ color: '#E3B552', metalness: 0.9, roughness: 0.3, side: THREE.DoubleSide }), []));
  const leafs = useMemo(() => {
    const d = dice(4);
    return Array.from({ length: low ? 24 : 60 }, () => ({ at: [d(-3, 3), 0.02, d(0.8, 3.6)] as V, rot: [-Math.PI / 2, 0, d(0, 6)] as V, s: d(0.03, 0.07) }));
  }, [low]);
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.1} color="#FFE6C4" />
      <hemisphereLight args={['#FFF3DC', '#8A4A2A', 0.2]} />
      <directionalLight position={[-2.4, 5.6, 3.6]} intensity={0.8} color="#FFE0B0" />
      <pointLight position={[0, 4.4, -1.6]} intensity={0.5} decay={0} distance={6} color="#FFC56A" />

      {/* 奥の壁と床 */}
      <mesh position={[0, 5, -3.6]}>
        <planeGeometry args={[18, 14]} />
        <meshStandardMaterial color="#54201C" roughness={0.8} envMapIntensity={0.3} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1]}>
        <planeGeometry args={[18, 14]} />
        <meshStandardMaterial color="#9A7448" roughness={0.18} metalness={0.05} envMapIntensity={0.7} />
      </mesh>
      <mesh geometry={pane}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <mesh geometry={frame} material={gold} />
      {[-1.62, 1.62].map((x) => (
        <Glow key={x} at={[x, 3.7, -3.3]} size={3.2} color="#FFC878" opacity={0.45} />
      ))}
      <mesh geometry={curtain}>
        <meshPhysicalMaterial color="#6E0A1C" roughness={0.8} sheen={0.9} sheenRoughness={0.35} sheenColor="#FF7A82" side={THREE.DoubleSide} envMapIntensity={0.25} />
      </mesh>
      {([[-2.3, -2.6], [2.3, -2.6], [-2.75, -0.7], [2.75, -0.7]] as const).map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, 0, z]}>
          <mesh geometry={post} material={polish} />
          <mesh geometry={cap} material={gold} />
        </group>
      ))}

      <SoftShadow w={6.4} d={5.4} pos={[0, 0.006, -1]} opacity={0.4} />
      <mesh geometry={stone} material={polish} />
      <mesh geometry={carpet}>
        <meshPhysicalMaterial vertexColors roughness={0.9} sheen={0.25} sheenRoughness={0.4} sheenColor="#FF5A62" envMapIntensity={0.2} />
      </mesh>
      <mesh geometry={edge} material={gold} />
      <mesh geometry={rail} material={gold} />
      <mesh geometry={stands} material={polish} />
      <mesh geometry={rings} material={gold} />
      <mesh geometry={pads}>
        <meshPhysicalMaterial color={mix('#5A1230', color, 0.8)} roughness={0.75} sheen={1} sheenRoughness={0.3} sheenColor={mix('#FFFFFF', color, 0.4)} envMapIntensity={0.3} />
      </mesh>
      <Many geometry={bead} material={beadMat} list={leafs} />

      {/* 冠をのせた、金の額 */}
      <group position={photo.at}>
        <Glow at={[0, 0, -0.3]} size={3.6} color="#FFD88A" opacity={0.65} />
        <mesh material={gold} rotation={[0, 0, Math.PI / 4]} position={[0, 0, 0.01]}>
          <torusGeometry args={[(photo.size / 2 + 0.05) * Math.SQRT2, 0.08, 6, 4]} />
        </mesh>
        <mesh geometry={scroll} material={gold} />
        <mesh position={[0, 0, -0.02]}>
          <boxGeometry args={[photo.size + 0.08, photo.size + 0.08, 0.05]} />
          <meshStandardMaterial color="#5A1230" roughness={0.6} />
        </mesh>
        <group position={[0, 0, 0.02]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} />
          </Suspense>
        </group>
        <mesh geometry={crown} material={gold} position={[0, photo.size / 2 + 0.16, 0.06]} scale={1.25} />
      </group>
      <Chandelier still={still} x={-1.52} y={4.02} z={-1.5} s={0.82} />
      <Chandelier still={still} x={1.52} y={4.02} z={-1.5} s={0.82} />
      <Sparkles still={still} count={low ? 20 : 54} area={AREA} center={MID} color="#FFE3A0" size={0.1} />
    </group>
  );
}
const AREA: V = [5, 4.4, 3];
const MID: V = [0, 2.3, -0.6];
