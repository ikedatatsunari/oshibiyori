/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「パーティーケーキ」: 3段の丸いケーキに飾る、昼のお祝い会場。たれるクリーム、しぼったホイップ、いちご、マカロンの塔、ゆれる風船と旗、またたくろうそく
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice, Drift3D } from '../../room3d-parts/drift';
import { useFrame } from '../gl';
import { metalMaterial, SoftShadow, useDisposable } from '../kit';
import { Glow, Many, merge, mix, Sky, StagePhoto, Sway, tint, type StageProps, type V } from './parts';

const { photo } = STAGE_PLANS.cake;
/** 段の中心の奥行きと、下から半径・底・上の高さ */
const CZ = -1.6;
const TIERS = [
  { r: 2.02, y0: 0.08, y1: 0.46 },
  { r: 1.52, y0: 0.46, y1: 1.3 },
  { r: 1.03, y0: 1.3, y1: 2.12 },
];

/** 上から垂れるクリーム（ふちの長さが波うつ） */
function icing(r: number, seed: number) {
  const d = dice(seed);
  const n = Math.round(r * 13);
  const len = Array.from({ length: n }, () => d(0.1, 0.34));
  const seg = n * 8;
  const g = new THREE.PlaneGeometry(1, 1, seg, 9);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5;
    const v = Math.round((0.5 - p.getY(i)) * 9);
    const a = u * Math.PI * 2;
    const k = u * n;
    const drop = Math.max(0, Math.cos((k - Math.floor(k) - 0.5) * Math.PI)) ** 0.8;
    const L = 0.07 + len[Math.floor(k) % n] * drop;
    const fat = 0.014 + 0.03 * drop;
    const [rr, y] = ([[0, 0.026], [r - 0.12, 0.026], [r - 0.02, 0.024], [r + fat * 0.7, 0.004], [r + fat, -0.03], [r + fat, -L * 0.55], [r + fat * 1.1, -L * 0.8], [r + fat * 0.95, -L * 0.94], [r + fat * 0.4, -L], [r - 0.01, -L]] as const)[v];
    p.setXYZ(i, Math.sin(a) * rr, y, Math.cos(a) * rr);
  }
  g.computeVertexNormals();
  return g;
}

/** しぼったホイップ */
function whip() {
  const g = new THREE.PlaneGeometry(1, 1, 24, 9);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = (p.getX(i) + 0.5) * Math.PI * 2;
    const t = p.getY(i) + 0.5;
    const r = 0.1 * (1 - t) ** 0.62 * (1 + 0.16 * Math.cos(a * 6 + t * 5)) * (t < 0.12 ? 0.75 + t * 2 : 1);
    p.setXYZ(i, Math.sin(a) * r, t * 0.17, Math.cos(a) * r);
  }
  g.computeVertexNormals();
  return g;
}

function strawberry() {
  const pts = Array.from({ length: 15 }, (_, i) => {
    const t = i / 14;
    return new THREE.Vector2(0.085 * Math.sin(Math.PI * t ** 0.62) ** 0.8 + 0.001, -0.09 + t * 0.19);
  });
  const body = tint(new THREE.LatheGeometry(pts, 22), (p, c) => c.set('#E3122F').lerp(new THREE.Color('#FF6A5B'), THREE.MathUtils.smoothstep(p.y, 0.03, 0.1) * 0.6));
  const seeds = pts.slice(3, 11).flatMap((q, k) => Array.from({ length: 6 }, (_, i) => tint(new THREE.OctahedronGeometry(0.0055).scale(0.8, 1.4, 0.8).translate(0, q.y, q.x).rotateY(((i + (k % 2) / 2) * Math.PI) / 3), '#FFD36B')));
  const leaves = Array.from({ length: 6 }, (_, i) => tint(new THREE.ConeGeometry(0.018, 0.075, 5).rotateX(1.9).translate(0, 0.1, 0.035).rotateY((i * Math.PI) / 3), '#3FA34D'));
  return merge([body, ...seeds, ...leaves].map((g) => (g.index ? g.toNonIndexed() : g)));
}

function macaron(shell: string, cream: string) {
  const half = (up: number) => {
    const g = new THREE.LatheGeometry([[0, 0.115], [0.1, 0.108], [0.18, 0.08], [0.222, 0.035], [0.225, 0.012], [0.235, 0.004], [0.226, -0.008], [0.19, -0.01]].map(([x, y]) => new THREE.Vector2(x, y)), 36);
    return tint(up > 0 ? g.translate(0, 0.042, 0) : g.rotateX(Math.PI).translate(0, -0.042, 0), shell);
  };
  return merge([half(1), half(-1), tint(new THREE.CylinderGeometry(0.2, 0.2, 0.075, 32), cream)]);
}

/** うず巻きの棒つきキャンディ */
function lollipop(a: string, b: string) {
  const face = new THREE.RingGeometry(0.001, 0.27, 90, 12);
  const w = new THREE.Color('#FFFFFF');
  const paint = (p: THREE.Vector3, c: THREE.Color) => {
    const k = Math.sin(Math.atan2(p.y, p.x) * 3 + Math.hypot(p.x, p.y) * 26);
    c.set(k > 0 ? a : b).lerp(w, Math.abs(k) < 0.18 ? 0.5 : 0);
  };
  const dome = (s: number) => {
    const g = face.clone();
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, s * 0.055 * Math.sqrt(Math.max(0, 1 - (Math.hypot(p.getX(i), p.getY(i)) / 0.272) ** 2)));
    g.computeVertexNormals();
    return tint(g, paint);
  };
  const front = dome(1);
  const stick = tint(new THREE.CylinderGeometry(0.018, 0.018, 1.0, 10).translate(0, -0.72, 0), '#FFFFFF');
  face.dispose();
  return merge([front, stick]);
}

const GLOSS = { roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.55 } as const;

function Cake({ color }: { color: string }) {
  const sponge = useDisposable(useMemo(() => {
    const paints = ['#FFF0DA', '#FFEBCB', mix('#FFFFFF', color, 0.5)];
    return merge(TIERS.map((t, i) => tint(new THREE.CylinderGeometry(t.r, t.r, t.y1 - t.y0, 96, 1).translate(0, (t.y0 + t.y1) / 2, 0), paints[i] as string)));
  }, [color]));
  const cream = useDisposable(useMemo(() => {
    const paints = ['#FF8FB2', '#5A2A1C', mix('#FFFFFF', color, 0.85)];
    return merge(TIERS.map((t, i) => tint(icing(t.r, 7 + i * 5).translate(0, t.y1, 0), paints[i] as string)));
  }, [color]));
  const white = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: '#FFFDF8', roughness: 0.45, clearcoat: 0.3, envMapIntensity: 0.6 }), []));
  const painted = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, ...GLOSS }), []));
  const matte = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, envMapIntensity: 0.5 }), []));
  const puff = useDisposable(useMemo(() => whip(), []));
  const berry = useDisposable(useMemo(() => strawberry(), []));
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const pearl = useDisposable(useMemo(() => new THREE.SphereGeometry(0.034, 14, 10), []));
  const spots = useMemo(() => {
    const ring = (r: number, y: number, n: number, s: number) => Array.from({ length: n }, (_, i) => ({ at: [Math.sin((i / n) * Math.PI * 2) * r, y, Math.cos((i / n) * Math.PI * 2) * r] as V, s, rot: [0, i, 0] as V }));
    // いちごは、飾る場所のあいだに置く
    const between = [[0, 0.33], [0, -0.33], [1, 0.36], [1, -0.36], [2, 0.52], [2, -0.52]].map(([t, a]) => ({ at: [Math.sin(a) * (TIERS[t].r - 0.13), TIERS[t].y1 + 0.13, Math.cos(a) * (TIERS[t].r - 0.13)] as V, rot: [Math.PI + 0.15, a, 0.1] as V, s: 1.05 }));
    return {
      whips: [...ring(TIERS[0].r + 0.03, 0.05, 66, 1), ...ring(TIERS[1].r + 0.05, TIERS[0].y1 + 0.01, 48, 1), ...ring(TIERS[2].r + 0.05, TIERS[1].y1 + 0.01, 32, 1), ...between.map((b) => ({ at: [b.at[0], b.at[1] - 0.13, b.at[2]] as V, s: 1.15 }))],
      berries: between,
      pearls: TIERS.flatMap((t, i) => (i ? ring(t.r + 0.01, t.y0 + (t.y1 - t.y0) * 0.42, Math.round(t.r * 30), i === 1 ? 1 : 0.85) : [])),
    };
  }, []);
  return (
    <group position={[0, 0, CZ]}>
      {/* 金のふちの皿 */}
      <mesh material={white} position={[0, 0.03, 0]}>
        <cylinderGeometry args={[2.32, 2.2, 0.06, 96]} />
      </mesh>
      <mesh material={gold} position={[0, 0.05, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[2.32, 0.028, 10, 120]} />
      </mesh>
      <mesh geometry={sponge} material={matte} />
      <mesh geometry={cream} material={painted} />
      <Many geometry={puff} material={white} list={spots.whips} />
      <Many geometry={berry} material={painted} list={spots.berries} />
      <Many geometry={pearl} material={gold} list={spots.pearls} />
    </group>
  );
}

/** ろうそく。火はゆらぐ */
function Candles({ still, color }: { still: boolean; color: string }) {
  const at: V[] = [[-1.3, 1.32, -1.75], [-1.14, 1.32, -2.35], [1.14, 1.32, -2.35], [1.3, 1.32, -1.75]];
  const wax = useDisposable(useMemo(() => {
    const c0 = mix('#FFFFFF', color, 0.55);
    return tint(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 20, 90).translate(0, 0.75, 0), (p, c) => c.set('#FFFFFF').lerp(c0, Math.sin(p.y * 34 + Math.atan2(p.x, p.z)) > 0 ? 1 : 0));
  }, [color]));
  const flame = useDisposable(useMemo(() => tint(new THREE.LatheGeometry([[0, 0], [0.03, 0.02], [0.04, 0.05], [0.028, 0.1], [0.01, 0.15], [0, 0.18]].map(([x, y]) => new THREE.Vector2(x, y)), 14), (p, c) => c.set('#FFF7D6').lerp(new THREE.Color('#FF9A2E'), p.y / 0.18)), []));
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    if (still) return;
    refs.current.forEach((g, i) => {
      const t = clock.elapsedTime * 7 + i * 2.3;
      g?.scale.set(1 + 0.08 * Math.sin(t * 1.7), 1 + 0.16 * Math.sin(t) * Math.sin(t * 0.37), 1);
      if (g) g.rotation.z = 0.1 * Math.sin(t * 0.6);
    });
  });
  return at.map((p, i) => (
    <group key={i} position={p}>
      <mesh geometry={wax}>
        <meshStandardMaterial vertexColors roughness={0.5} />
      </mesh>
      <group position={[0, 1.53, 0]} ref={(g) => { refs.current[i] = g; }}>
        <mesh geometry={flame}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
        <Glow at={[0, 0.07, 0]} size={0.8} color="#FFB14A" opacity={0.7} />
      </group>
    </group>
  ));
}

/** 奥の幕（しまのテント）。ひだごとに色が替わる */
function tent(a: THREE.Color, b: THREE.Color) {
  const n = 26;
  const g = new THREE.PlaneGeometry(1, 1, n * 8, 14).toNonIndexed();
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  // 三角ごとに、まん中の位置で色を決める（しまの境目をくっきりさせる）
  for (let i = 0; i < p.count; i += 3) {
    const mid = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 + 0.5;
    const stripe = Math.floor(mid * n) % 2;
    for (let j = i; j < i + 3; j++) {
      const u = p.getX(j) + 0.5;
      const v = p.getY(j) + 0.5;
      const fold = Math.sin(u * n * Math.PI * 2);
      const ang = (u - 0.5) * 3.3;
      const r = 5.2 + 0.09 * fold;
      c.copy(stripe ? a : b).multiplyScalar(0.86 + 0.14 * fold - 0.1 * (1 - v));
      col.set([c.r, c.g, c.b], j * 3);
      p.setXYZ(j, Math.sin(ang) * r, v * 7.2 - 0.3, -Math.cos(ang) * r);
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** 天井からたれる花かざりと、上のふちのたれ幕 */
function ceiling(colors: THREE.ColorRepresentation[]) {
  const d = dice(61);
  const parts: THREE.BufferGeometry[] = [];
  // 紙の花（ポンポン）
  for (const [x, y, z, r, k] of [[-1.5, 5.5, -2.4, 0.36, 0], [-0.62, 6.05, -2.8, 0.3, 1], [0.4, 5.62, -2.6, 0.34, 3], [1.5, 5.85, -2.4, 0.4, 2], [-2.5, 6.2, -2.8, 0.34, 2], [2.5, 5.3, -2.7, 0.3, 0]]) {
    for (let i = 0; i < 44; i++) {
      const dir = new THREE.Vector3(d(-1, 1), d(-1, 1), d(-1, 1)).normalize();
      const g = new THREE.CircleGeometry(r * 0.42, 6).toNonIndexed().rotateZ(d(0, 3)).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir)).translate(x + dir.x * r * 0.8, y + dir.y * r * 0.8, z + dir.z * r * 0.8);
      parts.push(tint(g, new THREE.Color(colors[k]).multiplyScalar(d(0.8, 1.05))));
    }
    parts.push(tint(new THREE.CylinderGeometry(0.006, 0.006, 4, 4).translate(x, y + r + 2, z).toNonIndexed(), '#FFFFFF'));
  }
  for (let i = 0; i < 15; i++) {
    const a = ((i + 0.5) / 15 - 0.5) * 3.3;
    const s = new THREE.Shape();
    s.moveTo(-0.6, 0);
    s.lineTo(0.6, 0);
    s.absarc(0, 0, 0.6, 0, Math.PI, true);
    parts.push(tint(new THREE.ShapeGeometry(s, 14).toNonIndexed().rotateY(-a).translate(Math.sin(a) * 4.95, 6.95, -Math.cos(a) * 4.95), i % 2 ? '#FFFFFF' : '#FF8FB4'));
  }
  return merge(parts);
}

/** 手前の床: 丸いしきもの、プレゼントの箱、散った紙吹雪 */
function floorParty(color: string) {
  const d = dice(37);
  const parts: THREE.BufferGeometry[] = [];
  const paints = [color, '#FFD36B', '#FF8FB4', '#8FDCB4', '#FFFFFF'];
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    parts.push(tint(new THREE.CylinderGeometry(0.42, 0.42, 0.012, 22).translate(Math.sin(a) * 3.05, 0.008, -1 + Math.cos(a) * 3.05).toNonIndexed(), i % 2 ? '#FFFFFF' : '#FF9EBE'));
  }
  parts.push(tint(new THREE.CylinderGeometry(3.1, 3.1, 0.014, 72).translate(0, 0.01, -1).toNonIndexed(), '#FFF3EC'));
  for (let i = 0; i < 90; i++) parts.push(tint(new THREE.CircleGeometry(d(0.025, 0.055), 7).rotateX(-Math.PI / 2).translate(d(-2.4, 2.4), 0.024, d(0.9, 4)).toNonIndexed(), paints[i % 5]));
  const gift = (x: number, z: number, s: number, turn: number, box: string, bow: string) => {
    const g = [
      tint(new THREE.BoxGeometry(1, 0.8, 1).translate(0, 0.4, 0), box),
      tint(new THREE.BoxGeometry(1.08, 0.18, 1.08).translate(0, 0.86, 0), box),
      tint(new THREE.BoxGeometry(0.2, 0.97, 1.1).translate(0, 0.48, 0), bow),
      tint(new THREE.BoxGeometry(1.1, 0.97, 0.2).translate(0, 0.48, 0), bow),
      ...[-1, 1].map((k) => tint(new THREE.TorusGeometry(0.2, 0.06, 8, 22).scale(1.3, 0.8, 1).rotateZ(k * 0.5).translate(k * 0.24, 1.08, 0), bow)),
    ];
    parts.push(merge(g).scale(s, s, s).rotateY(turn).translate(x, 0.02, z));
  };
  gift(-1.5, 1.55, 0.56, 0.4, '#FFFFFF', '#FF6C9A');
  gift(-0.86, 1.95, 0.38, -0.3, color, '#FFFFFF');
  gift(1.42, 1.62, 0.5, -0.5, '#FFE08A', '#FF6C9A');
  gift(0.84, 2.1, 0.34, 0.25, '#FF9EBE', '#FFFFFF');
  return merge(parts);
}

/** 旗のガーランド */
function flags(colors: THREE.ColorRepresentation[]) {
  const parts: THREE.BufferGeometry[] = [];
  for (const [y, z, n, w, sag] of [[4.42, -2.7, 11, 4.6, 0.42], [4.72, -3.4, 13, 6.2, 0.62]]) {
    const at = (k: number) => new THREE.Vector3((k - 0.5) * w, y - sag * Math.sin(k * Math.PI), z);
    parts.push(tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 13 }, (_, i) => at(i / 12))), 40, 0.012, 5).toNonIndexed(), '#FFFFFF'));
    for (let i = 0; i < n; i++) {
      const p = at((i + 0.5) / n);
      const s = new THREE.Shape([new THREE.Vector2(-0.15, 0), new THREE.Vector2(0.15, 0), new THREE.Vector2(0, -0.34)]);
      parts.push(tint(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false }).rotateX(0.08).translate(p.x, p.y, p.z), colors[i % colors.length]));
    }
  }
  return merge(parts);
}

const BALLOONS: { at: V; s: number; k: number }[] = [
  { at: [-1.98, 3.42, -2.3], s: 1, k: 0 },
  { at: [-1.6, 3.02, -2.7], s: 0.82, k: 1 },
  { at: [-2.35, 2.82, -2.6], s: 0.86, k: 2 },
  { at: [1.98, 3.5, -2.3], s: 1, k: 2 },
  { at: [1.62, 3.06, -2.7], s: 0.8, k: 0 },
  { at: [2.38, 2.92, -2.6], s: 0.88, k: 3 },
];

function Balloons({ still, color }: { still: boolean; color: string }) {
  const geo = useDisposable(useMemo(() => {
    const pts = Array.from({ length: 29 }, (_, i) => {
      const t = (i / 28) * Math.PI;
      return new THREE.Vector2(0.3 * Math.sin(t) * (1 - 0.16 * Math.cos(t)) + 0.0005, -0.36 * Math.cos(t));
    });
    return merge([new THREE.LatheGeometry(pts, 32), new THREE.ConeGeometry(0.035, 0.05, 10).translate(0, -0.375, 0)]);
  }, []));
  const paints = [color, '#FFFFFF', '#FF8FB4', '#FFD98A'];
  return BALLOONS.map((b, i) => (
    <Sway key={i} at={b.at} still={still} phase={i * 1.4} lift={0.07} swing={0.05} speed={0.8}>
      <group scale={b.s}>
        <mesh geometry={geo}>
          <meshPhysicalMaterial color={paints[b.k]} roughness={0.16} clearcoat={1} clearcoatRoughness={0.05} envMapIntensity={0.9} emissive={paints[b.k]} emissiveIntensity={0.14} />
        </mesh>
        <mesh position={[0, -1.35, 0]}>
          <cylinderGeometry args={[0.005, 0.005, 1.95, 4]} />
          <meshBasicMaterial color="#FFFFFF" transparent opacity={0.7} />
        </mesh>
      </group>
    </Sway>
  ));
}

export function CakeStage({ color, oshi, still, low }: StageProps) {
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const painted = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, ...GLOSS }), []));
  const cloth = useDisposable(useMemo(() => tent(mix('#FFFFFF', '#FF86AE', 0.85), new THREE.Color('#FFF6EE')), []));
  const above = useDisposable(useMemo(() => ceiling([color, '#FFD98A', '#FFFFFF', '#FF8FB4']), [color]));
  const party = useDisposable(useMemo(() => floorParty(color), [color]));
  const bunting = useDisposable(useMemo(() => flags([color, '#FFD98A', '#FFFFFF', '#FF8FB4', '#A8E6CF']), [color]));
  const sweets = useDisposable(useMemo(() => {
    const kinds: [string, string][] = [['#FF9DBA', '#FFF3E2'], ['#BDE8C8', '#FFFFFF'], ['#FFE08A', '#FF9DBA'], ['#C9B4F5', '#FFF3E2']];
    const tower = (x: number, z: number, n: number, k: number) => Array.from({ length: n }, (_, i) => macaron(...kinds[(i + k) % 4]).rotateZ(0.05 * Math.sin(i * 3 + k)).translate(x + 0.03 * Math.sin(i * 2.3 + k), 0.16 + i * 0.235, z));
    return merge([...tower(-2.12, 0.18, 4, 0), ...tower(2.14, 0.16, 3, 2), lollipop(color, '#FFFFFF').scale(1.15, 1.15, 1.15).rotateZ(0.16).translate(-2.36, 1.42, -0.5), lollipop('#FF8FB4', '#FFFFFF').rotateZ(-0.12).translate(2.34, 1.32, -0.4), lollipop('#FFD36B', '#FF9DBA').scale(0.85, 0.85, 0.85).rotateZ(-0.24).translate(2.6, 0.95, 0.02)]);
  }, [color]));
  const sky = useMemo(() => {
    const top = mix('#FFE3EC', color, 0.12);
    const low2 = new THREE.Color('#FFF4E6');
    return (d: THREE.Vector3, c: THREE.Color) => void c.copy(low2).lerp(top, THREE.MathUtils.clamp(d.y + 0.4, 0, 1));
  }, [color]);
  const chip = useDisposable(useMemo(() => new THREE.CapsuleGeometry(0.16, 0.7, 3, 7), []));
  const chipMat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.4, transparent: true, depthWrite: false }), []));
  const plaque = useDisposable(useMemo(() => {
    // 花の形に波うつ、クッキーの額
    const s = new THREE.Shape();
    for (let i = 0; i <= 160; i++) {
      const a = (i / 160) * Math.PI * 2;
      const r = photo.size * (0.6 + 0.035 * Math.abs(Math.sin(a * 8)));
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.moveTo(r, 0);
    }
    return new THREE.ExtrudeGeometry(s, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4 });
  }, []));
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.32} color="#FFF3EC" />
      <hemisphereLight args={['#FFFFFF', '#FFC9D8', 0.35]} />
      <directionalLight position={[-2.6, 5, 4]} intensity={1.05} color="#FFF4E0" />
      <pointLight position={[0, 3.4, -1.4]} intensity={0.4} decay={0} distance={4} color="#FFC27A" />

      <mesh geometry={cloth}>
        <meshStandardMaterial vertexColors roughness={0.95} side={THREE.DoubleSide} envMapIntensity={0.3} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[14, 64]} />
        <meshStandardMaterial color="#F7B9CC" roughness={0.5} envMapIntensity={0.3} />
      </mesh>
      <SoftShadow w={6.4} d={6} pos={[0, 0.004, -1.4]} opacity={0.32} />
      <mesh geometry={bunting}>
        <meshStandardMaterial vertexColors roughness={0.8} side={THREE.DoubleSide} />
      </mesh>
      {[above, party].map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial vertexColors roughness={0.75} side={THREE.DoubleSide} envMapIntensity={0.5} />
        </mesh>
      ))}
      <Balloons still={still} color={color} />
      <mesh geometry={sweets} material={painted} />
      <Cake color={color} />
      <Candles still={still} color={color} />

      {/* ケーキの上の、推しの写真の飾り */}
      <group position={photo.at}>
        <mesh geometry={plaque} position={[0, 0, -0.1]}>
          <meshPhysicalMaterial color={mix('#FFFFFF', color, 0.35)} {...GLOSS} />
        </mesh>
        <mesh material={gold} position={[0, 0, 0.02]}>
          <torusGeometry args={[photo.size / 2 + 0.015, 0.026, 12, 80]} />
        </mesh>
        <group position={[0, 0, 0.035]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} round />
          </Suspense>
        </group>
        {[-0.22, 0.22].map((x) => (
          <mesh key={x} material={gold} position={[x, -0.95, -0.08]}>
            <cylinderGeometry args={[0.022, 0.022, 0.9, 10]} />
          </mesh>
        ))}
      </group>
      <group position={[0.1, 0.4, -1.5]}>
        <Drift3D geometry={chip} material={chipMat} count={low ? 14 : 38} size={[0.05, 0.08]} speed={[0.18, 0.32]} still={still} colors={[color, '#FFD36B', '#FF8FB4', '#8FDCB4', '#FFFFFF']} seed={29} />
      </group>
    </group>
  );
}
