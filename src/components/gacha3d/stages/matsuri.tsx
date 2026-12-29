/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「夏祭りの屋台」: しま屋根の屋台の景品だなに飾る、花火の夜。ちょうちんがゆれ、奥の空に花火が開き、金魚が泳ぐ
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice } from '../../room3d-parts/drift';
import { useWood } from '../../room3d-parts/furniture';
import { boxes, type BoxSpec } from '../../room3d-parts/geometry';
import { useFrame } from '../gl';
import { metalMaterial, radialTex, SoftShadow, useDisposable } from '../kit';
import { Glow, merge, mix, Points, Sky, StagePhoto, Sway, tint, type StageProps, type V } from './parts';

const { photo, slots } = STAGE_PLANS.matsuri;

function sky(d: THREE.Vector3, c: THREE.Color) {
  c.set('#3A2A6E').lerp(NIGHT, THREE.MathUtils.smoothstep(d.y, -0.02, 0.55));
  c.lerp(EMBER, 0.55 * Math.exp(-(((d.y + 0.02) / 0.1) ** 2)));
  // 山と森の影
  if (d.y < 0.08 + 0.035 * Math.sin(d.x * 9) + 0.018 * Math.sin(d.x * 31)) c.set('#0C0A1E');
}
const NIGHT = new THREE.Color('#080B26');
const EMBER = new THREE.Color('#C2583A');

type Burst = { at: V; r: number; hue: [string, string]; delay: number };
const SHOW: Burst[] = [
  { at: [-2.5, 4.35, -7], r: 1.35, hue: ['#FFD36B', '#FF5C5C'], delay: 0 },
  { at: [2.6, 4.5, -7.5], r: 1.5, hue: ['#7FE0FF', '#FF8AE0'], delay: 1.7 },
  { at: [0.4, 5.6, -8], r: 1.7, hue: ['#FFFFFF', '#FFC24A'], delay: 3.2 },
  { at: [-3.4, 7.4, -8.5], r: 1.8, hue: ['#A8FF9A', '#7FB8FF'], delay: 4.4 },
];
const CYCLE = 6;
/** 開いて、しだれて消える花火 */
function Firework({ b, still, low, color }: { b: Burst; still: boolean; low: boolean; color: string }) {
  const n = low ? 90 : 220;
  const trail = 4;
  const seeds = useMemo(() => {
    const d = dice(Math.round(b.delay * 100) + 7);
    return Array.from({ length: n / 2 }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / (n / 2);
      const a = i * 2.39996;
      const r = Math.sqrt(1 - y * y);
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r).multiplyScalar(i % 3 ? d(0.92, 1.02) : d(0.5, 0.58));
    });
  }, [b, n]);
  const geo = useDisposable(useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(seeds.length * trail * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(seeds.length * trail * 3), 3));
    return g;
  }, [seeds]));
  const paint = useMemo(() => [new THREE.Color(b.hue[0]), mix(b.hue[1], color, 0.35)], [b, color]);
  const drawn = useRef(false);
  useEffect(() => {
    drawn.current = false;
  }, [geo, paint]);
  const glow = useRef<THREE.Sprite>(null);
  useFrame(({ clock }) => {
    if (still && drawn.current) return;
    drawn.current = true;
    const t = still ? 0.9 : (clock.elapsedTime + b.delay) % CYCLE;
    const p = geo.getAttribute('position');
    const c = geo.getAttribute('color');
    seeds.forEach((v, i) => {
      for (let k = 0; k < trail; k++) {
        const s = Math.max(0, t - k * 0.07);
        const open = 1 - Math.exp(-s * 2.6);
        const j = i * trail + k;
        p.setXYZ(j, v.x * open * b.r, v.y * open * b.r - 0.13 * s * s, v.z * open * b.r);
        const fade = t > 2.7 ? 0 : Math.max(0, 1 - t / 2.7) ** 0.8 * (1 - k * 0.24) * (t > 1.4 && (i * 7 + Math.floor(t * 9)) % 3 === 0 ? 0.3 : 1);
        const q = paint[i % 3 ? 0 : 1];
        c.setXYZ(j, q.r * fade * 1.5, q.g * fade * 1.5, q.b * fade * 1.5);
      }
    });
    p.needsUpdate = true;
    c.needsUpdate = true;
    if (glow.current) glow.current.material.opacity = 0.7 * Math.max(0, 1 - t / 1.4);
  });
  return (
    <group position={b.at}>
      <points geometry={geo} frustumCulled={false} renderOrder={-9}>
        <pointsMaterial map={radialTex()} size={0.17} vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </points>
      <sprite ref={glow} scale={b.r * 4.4} renderOrder={-11}>
        <spriteMaterial map={radialTex()} color={b.hue[0]} transparent opacity={0} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

/** 屋台の骨組みと景品だな */
const STALL: BoxSpec[] = [
  ...[-1.78, 1.78].flatMap((x): BoxSpec[] => [-0.12, -1.95].map((z) => ({ size: [0.11, 3.05, 0.11], at: [x, 1.52, z], grain: 'y', round: 0.02 }))),
  ...[0, 3, 6].flatMap((k): BoxSpec[] => {
    const [, y, z] = slots[k];
    return [{ size: [3.44, 0.06, 0.5], at: [0, y - 0.03, z], round: 0.012 }];
  }),
  { size: [3.7, 0.09, 0.09], at: [0, 3.0, -0.12] },
  { size: [3.7, 0.09, 0.09], at: [0, 3.1, -1.95] },
];

/** たなの前にたれる紅白の布と、奥の幕 */
function cloths(color: string) {
  const red = new THREE.Color('#D8282F');
  const parts: THREE.BufferGeometry[] = [];
  [0, 3, 6].forEach((k, row) => {
    const [, y, z] = slots[k];
    const low = row === 2 ? 0 : slots[k + 3][1] + 0.0;
    const h = y - 0.05 - low;
    const g = new THREE.PlaneGeometry(3.42, h, 220, 12);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.012 * Math.sin(p.getX(i) * 22));
    g.computeVertexNormals();
    const dye = mix('#0E1C4A', color, 0.22);
    // 青海波のもよう
    parts.push(tint(g, (v, c) => {
      const gx = v.x / 0.2;
      const gy = v.y / 0.1;
      const r = Math.hypot((((gx + (Math.floor(gy) % 2 ? 0.5 : 0)) % 1) + 1) % 1 - 0.5, ((gy % 1) + 1) % 1);
      c.copy(dye).lerp(WHITE, r > 0.38 && r < 0.55 ? 0.35 : 0);
    }).translate(0, low + h / 2, z + 0.235));
  });
  // 奥の紅白の幕
  const n = 12;
  for (let i = 0; i < n; i++) parts.push(tint(new THREE.PlaneGeometry(3.6 / n, 3.0).translate(-1.8 + ((i + 0.5) * 3.6) / n, 1.62, -1.98), i % 2 ? red.clone().multiplyScalar(0.8) : new THREE.Color('#E9DCD2')));
  return merge(parts);
}
const WHITE = new THREE.Color('#FFFFFF');

/** 紅白のしま屋根と、波形のたれ */
function awning() {
  const n = 14;
  const w = 4.3;
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const c = i % 2 ? '#EFE3D4' : '#C4141C';
    const x = -w / 2 + ((i + 0.5) * w) / n;
    const top = new THREE.PlaneGeometry(w / n, 2.1, 1, 6);
    const p = top.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      const v = p.getY(k) / 2.1 + 0.5;
      p.setXYZ(k, p.getX(k) + x, 3.02 + 0.2 * v + 0.05 * Math.sin(v * Math.PI), 0.12 - 2.05 * v);
    }
    top.computeVertexNormals();
    parts.push(tint(top.toNonIndexed(), c));
    const s = new THREE.Shape();
    const h = w / n / 2;
    s.moveTo(-h, 0.02);
    s.lineTo(h, 0.02);
    s.lineTo(h, -0.13);
    s.absarc(0, -0.13, h, 0, Math.PI, true);
    s.lineTo(-h, 0.02);
    parts.push(tint(new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 10 }).translate(x, 3.02, 0.12), c));
  }
  return merge(parts);
}

/** 祭りのちょうちん（紙のひだ。上が原点） */
function paperLamp(a: string, b: string) {
  const pts = Array.from({ length: 45 }, (_, i) => {
    const t = 0.16 + (i / 44) * (Math.PI - 0.32);
    return new THREE.Vector2(0.15 * Math.sin(t) ** 0.6 * (1 + 0.035 * Math.cos(t * 26)), -0.2 * Math.cos(t) - 0.24);
  });
  const paper = tint(new THREE.LatheGeometry(pts, 26), (p, c) => c.set(Math.abs(p.y + 0.24) < 0.062 ? b : a).multiplyScalar(1.05 - 0.5 * Math.abs((p.y + 0.24) / 0.2) ** 2));
  const cap = (y: number) => tint(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 18).translate(0, y, 0), '#15101A');
  return merge([paper, cap(-0.045), cap(-0.435), tint(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 4), '#15101A')]);
}

/** 横に張った線に並ぶちょうちん */
function LampRow({ from, to, sag, n, still, color, scale = 1 }: { from: V; to: V; sag: number; n: number; still: boolean; color: string; scale?: number }) {
  const red = useDisposable(useMemo(() => paperLamp('#FF5A3A', '#FFE9C0'), []));
  const own = useDisposable(useMemo(() => paperLamp('#FFE6B0', color), [color]));
  const at = useMemo(() => Array.from({ length: n }, (_, i) => {
    const t = (i + 0.5) / n;
    return [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t - sag * Math.sin(t * Math.PI), from[2] + (to[2] - from[2]) * t] as V;
  }), [from, to, sag, n]);
  const wire = useDisposable(useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(...from), ...at.map((p) => new THREE.Vector3(...p)), new THREE.Vector3(...to)]), 40, 0.008, 5), [from, to, at]));
  return (
    <group>
      <mesh geometry={wire}>
        <meshBasicMaterial color="#1A1420" />
      </mesh>
      {at.map((p, i) => (
        <Sway key={i} at={p} still={still} phase={i * 0.8} swing={0.09} speed={1.5}>
          <group scale={scale}>
            <mesh geometry={i % 2 ? own : red}>
              <meshBasicMaterial vertexColors toneMapped={false} />
            </mesh>
            <Glow at={[0, -0.24, 0]} size={0.95} color={i % 2 ? '#FFCB7A' : '#FF7A45'} opacity={0.6} />
          </group>
        </Sway>
      ))}
    </group>
  );
}

/** 金魚すくいの桶 */
function Goldfish({ still, low }: { still: boolean; low: boolean }) {
  const tub = useDisposable(useMemo(() => merge([
    tint(new THREE.CylinderGeometry(0.52, 0.47, 0.24, 48, 1, true).translate(0, 0.12, 0), '#2F6FD0'),
    tint(new THREE.TorusGeometry(0.52, 0.03, 10, 56).rotateX(Math.PI / 2).translate(0, 0.24, 0), '#8FC2FF'),
    tint(new THREE.CircleGeometry(0.48, 40).rotateX(-Math.PI / 2).translate(0, 0.05, 0), '#DFF4FF'),
  ]), []));
  const fish = useDisposable(useMemo(() => {
    const body = tint(new THREE.SphereGeometry(0.05, 14, 10).scale(1.5, 0.8, 0.8), (p, c) => c.set('#FF4A24').lerp(WHITE, p.x < -0.02 ? 0.55 : 0));
    const fin = new THREE.Shape([[0, 0], [-0.1, 0.055], [-0.07, 0], [-0.1, -0.055]].map(([x, y]) => new THREE.Vector2(x, y)));
    return merge([body, tint(new THREE.ShapeGeometry(fin).rotateX(-Math.PI / 2).translate(-0.06, 0, 0).toNonIndexed(), '#FFB09A')]);
  }, []));
  const ref = useRef<THREE.InstancedMesh>(null);
  const o = useMemo(() => new THREE.Object3D(), []);
  const n = low ? 5 : 9;
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = still ? 2 : clock.elapsedTime;
    for (let i = 0; i < n; i++) {
      const dir = i % 2 ? 1 : -1;
      const a = i * 0.9 + t * (0.5 + 0.07 * i) * dir;
      const r = 0.16 + 0.24 * ((i * 0.37) % 1) + 0.03 * Math.sin(t + i);
      o.position.set(Math.cos(a) * r, 0.17, Math.sin(a) * r);
      o.rotation.set(0, -a - (dir * Math.PI) / 2 + 0.25 * Math.sin(t * 6 + i), 0);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <group position={[-1.5, 0.0, 0.62]}>
      <mesh geometry={tub}>
        <meshStandardMaterial vertexColors roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <instancedMesh key={n} ref={ref} args={[fish, undefined, n]} frustumCulled={false}>
        <meshStandardMaterial vertexColors roughness={0.4} side={THREE.DoubleSide} emissive="#A02A10" emissiveIntensity={0.35} />
      </instancedMesh>
      <mesh position={[0, 0.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.5, 40]} />
        <meshPhysicalMaterial color="#6FC4FF" transparent opacity={0.34} roughness={0.03} clearcoat={1} envMapIntensity={1.4} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** 小物: きつねのお面、わたあめ、水風船、風車、的の箱 */
function smallThings(color: string) {
  const parts: THREE.BufferGeometry[] = [];
  const mask = (x: number, y: number, z: number, turn: number, c: string) => {
    const g: THREE.BufferGeometry[] = [
      tint(new THREE.SphereGeometry(0.16, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2).scale(1, 1.12, 0.55), '#FFFBF4'),
      tint(new THREE.ConeGeometry(0.055, 0.14, 16).rotateX(Math.PI / 2).translate(0, -0.05, 0.12), '#FFFBF4'),
      tint(new THREE.SphereGeometry(0.017, 10, 8).translate(0, -0.05, 0.195), '#201018'),
    ];
    for (const s of [-1, 1]) {
      g.push(tint(new THREE.ConeGeometry(0.055, 0.16, 4).rotateZ(-s * 0.22).translate(s * 0.095, 0.2, 0.02), '#FFFBF4'), tint(new THREE.ConeGeometry(0.03, 0.1, 4).rotateZ(-s * 0.22).translate(s * 0.095, 0.19, 0.05), c));
      g.push(tint(new THREE.SphereGeometry(0.035, 12, 8).scale(1.25, 0.42, 0.3).rotateZ(s * 0.4).translate(s * 0.066, 0.035, 0.088), '#201018'), tint(new THREE.SphereGeometry(0.03, 10, 8).scale(1.1, 0.3, 0.3).rotateZ(s * 0.5).translate(s * 0.075, 0.075, 0.083), c), tint(new THREE.SphereGeometry(0.03, 10, 8).scale(1, 0.7, 0.3).translate(s * 0.1, -0.05, 0.075), c));
    }
    parts.push(merge(g).rotateY(turn).translate(x, y, z));
  };
  mask(-1.79, 2.4, -0.02, 0.1, '#C4141C');
  mask(1.79, 2.4, -0.02, -0.1, color);
  mask(-1.79, 1.86, -0.02, 0.1, '#E8A42A');
  mask(1.79, 1.86, -0.02, -0.1, '#C4141C');
  // わたあめの袋
  for (const [x, z, c] of [[1.52, 0.42, '#FFB7DA'], [1.95, 0.3, '#B7E3FF']] as const) {
    const puff = new THREE.SphereGeometry(0.24, 22, 16);
    const p = puff.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.09 * Math.sin(p.getX(i) * 26) * Math.sin(p.getY(i) * 24 + 1) * Math.sin(p.getZ(i) * 25 + 2);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 1.12, p.getZ(i) * k);
    }
    puff.computeVertexNormals();
    parts.push(tint(puff.translate(x, 0.72, z), (v, q) => q.set(c).lerp(WHITE, THREE.MathUtils.clamp((v.y - 0.5) * 1.3, 0, 0.7))), tint(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 8).translate(x, 0.28, z), '#FFF3DC'));
  }
  // 風車
  for (const [x, y, z, c] of [[-1.98, 1.1, 0.02, '#FF7AA8'], [2.0, 1.32, -0.2, '#FFD36B']] as const) {
    for (let i = 0; i < 8; i++) parts.push(tint(new THREE.ConeGeometry(0.075, 0.2, 3).scale(1, 1, 0.25).translate(0.035, 0.12, 0).rotateZ((i * Math.PI) / 4).translate(x, y, z), i % 2 ? '#FFFFFF' : c));
    parts.push(tint(new THREE.SphereGeometry(0.026, 10, 8).translate(x, y, z + 0.03), '#FFE28A'), tint(new THREE.CylinderGeometry(0.01, 0.01, y, 6).translate(x, y / 2, z - 0.02), '#E8D2A8'));
  }
  return merge(parts);
}

/** 水風船（ゆれる） */
function Yoyo({ x, y, c, still, phase }: { x: number; y: number; c: string; still: boolean; phase: number }) {
  const geo = useDisposable(useMemo(() => merge([
    tint(new THREE.SphereGeometry(0.095, 22, 16).translate(0, -0.42, 0), (p, q) => q.set(Math.abs(Math.sin(p.y * 46 + p.x * 14)) > 0.93 ? '#FFFFFF' : c)),
    tint(new THREE.CylinderGeometry(0.004, 0.004, 0.33, 4).translate(0, -0.165, 0), '#FFFFFF'),
  ]), [c]));
  return (
    <Sway at={[x, y, 0.06]} still={still} phase={phase} swing={0.16} speed={2}>
      <mesh geometry={geo}>
        <meshPhysicalMaterial vertexColors roughness={0.12} clearcoat={1} envMapIntensity={0.9} emissive={c} emissiveIntensity={0.25} />
      </mesh>
    </Sway>
  );
}

function Stall({ color }: { color: string }) {
  const wood = useWood('#8A5530');
  const geo = useDisposable(useMemo(() => boxes(STALL), []));
  const print = useDisposable(useMemo(() => cloths(color), [color]));
  const roof = useDisposable(useMemo(() => awning(), []));
  return (
    <group>
      <mesh geometry={geo} material={wood} />
      <mesh geometry={print}>
        <meshStandardMaterial vertexColors roughness={0.9} side={THREE.DoubleSide} />
      </mesh>
      <mesh geometry={roof}>
        <meshStandardMaterial vertexColors roughness={0.75} side={THREE.DoubleSide} emissive="#5A1A10" emissiveIntensity={0.25} />
      </mesh>
    </group>
  );
}

const ROWS: { from: V; to: V; sag: number; n: number; scale?: number }[] = [
  { from: [-4.4, 4.75, -2.6], to: [4.4, 4.75, -2.6], sag: 0.35, n: 10, scale: 1 },
  { from: [-5.2, 3.9, -4.6], to: [5.2, 3.9, -4.6], sag: 0.3, n: 12, scale: 1 },
];

export function MatsuriStage({ color, oshi, still, low }: StageProps) {
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const things = useDisposable(useMemo(() => smallThings(color), [color]));
  const stars = useMemo(() => {
    const d = dice(3);
    return Array.from({ length: low ? 60 : 140 }, () => ({ at: [d(-10, 10), d(3, 13), -12] as V, color: new THREE.Color('#FFFFFF').multiplyScalar(d(0.2, 0.8)) }));
  }, [low]);
  // 石だたみ
  const path = useDisposable(useMemo(() => {
    const d = dice(15);
    const parts: THREE.BufferGeometry[] = [];
    for (let z = 0; z < 15; z++) for (let x = 0; x < 7; x++) parts.push(tint(new THREE.BoxGeometry(0.98, 0.04, 0.62).translate(-3.1 + x * 1.03 + (z % 2) * 0.5, 0, -1.4 + z * 0.66), mix('#4A4560', '#6E6580', d())));
    return merge(parts);
  }, []));
  // 奥の鳥居と、並ぶ屋台の影
  const far = useDisposable(useMemo(() => {
    const red = '#B8262A';
    const parts = [
      ...[-1, 1].map((s) => tint(new THREE.CylinderGeometry(0.13, 0.16, 3.9, 16).rotateZ(s * 0.04).translate(s * 1.55, 1.95, -6), red)),
      tint(new THREE.BoxGeometry(4.6, 0.26, 0.34).translate(0, 3.9, -6), red),
      tint(new THREE.BoxGeometry(4.9, 0.12, 0.42).translate(0, 4.09, -6), '#1C1424'),
      tint(new THREE.BoxGeometry(3.6, 0.2, 0.24).translate(0, 3.3, -6), red),
    ];
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = s * (3.4 + i * 0.5);
      const z = -2.6 - i * 1.7;
      parts.push(tint(new THREE.BoxGeometry(1.4, 1.5, 0.8).translate(x, 0.75, z), '#3A2438'), tint(new THREE.CylinderGeometry(0.02, 1.15, 0.6, 4).rotateY(Math.PI / 4).translate(x, 2.2, z), ['#2F6FD0', '#E0A02A', '#3E9A5A'][i]), tint(new THREE.BoxGeometry(1.2, 0.45, 0.02).translate(x, 1.68, z + 0.42), '#FFD79A'));
    }
    return merge(parts);
  }, []));
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.12} color="#C9C4FF" />
      <spotLight position={[0, 4.6, 4.6]} angle={0.6} penumbra={0.9} intensity={0.6} decay={0} color="#FFE0B8" />
      <pointLight position={[0, 2.9, 0.1]} intensity={0.75} decay={0} distance={4.4} color="#FFB86A" />
      <pointLight position={[-2.4, 2.4, 0.8]} intensity={0.5} decay={0} distance={4} color="#FF7A45" />

      <Points list={stars} size={0.12} />
      {(low ? SHOW.slice(0, 2) : SHOW).map((b, i) => (
        <Firework key={i} b={b} still={still} low={low} color={color} />
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <planeGeometry args={[22, 22]} />
        <meshStandardMaterial color="#241E34" roughness={0.9} envMapIntensity={0.2} />
      </mesh>
      <mesh geometry={path}>
        <meshStandardMaterial vertexColors roughness={0.7} envMapIntensity={0.3} />
      </mesh>
      <mesh geometry={far}>
        <meshStandardMaterial vertexColors roughness={0.8} emissive="#4A2018" emissiveIntensity={0.4} />
      </mesh>
      {[-3.4, 3.4].map((x) => (
        <Glow key={x} at={[x, 1.5, -2]} size={2.6} color="#FFB25A" opacity={0.5} />
      ))}
      <SoftShadow w={5} d={3.4} pos={[0, 0.026, -0.8]} opacity={0.5} />

      <Suspense fallback={null}>
        <Stall color={color} />
      </Suspense>
      {/* 屋根の裏からの明かり */}
      {[0, 3, 6].map((k) => (
        <mesh key={k} position={[0, slots[k][1] + 0.5, slots[k][2] - 0.24]} renderOrder={-3}>
          <planeGeometry args={[4, 1.3]} />
          <meshBasicMaterial map={radialTex()} color="#FFA85A" transparent opacity={0.42} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
      {ROWS.map((r, i) => (
        <LampRow key={i} {...r} still={still} color={color} />
      ))}
      <mesh geometry={things}>
        <meshStandardMaterial vertexColors roughness={0.55} side={THREE.DoubleSide} />
      </mesh>
      {([[-1.45, '#FF5C8A'], [-1.2, '#5CB8FF'], [1.2, '#FFD24A'], [1.45, '#8A6BFF']] as const).map(([x, c], i) => (
        <Yoyo key={x} x={x} y={2.9} c={c} still={still} phase={i} />
      ))}
      <Goldfish still={still} low={low} />

      {/* 屋根の上の、丸い看板にした推しの写真 */}
      <group position={photo.at}>
        <Glow at={[0, 0, -0.3]} size={2.9} color="#FFC46A" opacity={0.65} />
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.03]}>
          <cylinderGeometry args={[photo.size / 2 + 0.11, photo.size / 2 + 0.11, 0.09, 56]} />
          <meshStandardMaterial color="#D8282F" roughness={0.5} />
        </mesh>
        <mesh material={gold} position={[0, 0, 0.02]}>
          <torusGeometry args={[photo.size / 2 + 0.02, 0.026, 10, 64]} />
        </mesh>
        <SignBulbs still={still} />
        <group position={[0, 0, 0.024]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} round />
          </Suspense>
        </group>
      </group>
    </group>
  );
}

/** 看板のふちを走る電球 */
function SignBulbs({ still }: { still: boolean }) {
  const n = 22;
  const ref = useRef<THREE.InstancedMesh>(null);
  const last = useRef(-1);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), c: new THREE.Color() }), []);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    const beat = still ? 0 : Math.floor(clock.elapsedTime * 5);
    if (!mesh || beat === last.current) return;
    last.current = beat;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      mesh.setMatrixAt(i, tmp.m.makeTranslation(Math.cos(a) * (photo.size / 2 + 0.073), Math.sin(a) * (photo.size / 2 + 0.073), 0.03));
      mesh.setColorAt(i, tmp.c.set((i + beat) % 3 ? '#FFC96A' : '#FFFFFF').multiplyScalar((i + beat) % 3 ? 0.75 : 1.2));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, n]} frustumCulled={false}>
      <sphereGeometry args={[0.028, 12, 8]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}
