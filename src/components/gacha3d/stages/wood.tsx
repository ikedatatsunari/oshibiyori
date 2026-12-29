/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「木の棚」: 夜の書斎。天井までの木の飾り棚に、本と鉢植えと小物が並ぶ。棚のあかり、ゆれるふり子時計、暖炉の火、しっぽをふる猫
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice } from '../../room3d-parts/drift';
import { useWood } from '../../room3d-parts/furniture';
import { boxes, type BoxSpec } from '../../room3d-parts/geometry';
import { useFrame } from '../gl';
import { metalMaterial, radialTex, repeatTex, SoftShadow, Sparkles, useDisposable, useTex } from '../kit';
import { Glow, merge, mix, Sky, StagePhoto, tint, warp, wave3, type StageProps, type V } from './parts';

const { photo, slots } = STAGE_PLANS.wood;
const Z = -0.95;
const BACK = -1.4;
const TOPS = [slots[6][1], slots[3][1], slots[0][1]];
const LID = 3.04;

function cabinet() {
  const b: BoxSpec[] = [
    ...[-1.78, 1.78].map((x): BoxSpec => ({ size: [0.12, LID, 0.86], at: [x, LID / 2, Z], grain: 'y', round: 0.02 })),
    ...TOPS.map((y): BoxSpec => ({ size: [3.5, 0.07, 0.84], at: [0, y - 0.035, Z], round: 0.015 })),
    { size: [3.96, 0.1, 1.0], at: [0, LID, Z + 0.03], round: 0.03 },
    { size: [3.8, 0.07, 0.92], at: [0, LID - 0.08, Z + 0.02], round: 0.02 },
    { size: [3.86, 0.16, 0.96], at: [0, 0.08, Z + 0.02], round: 0.02 },
    // 柱の前の化粧板
    ...[-1.78, 1.78].flatMap((x): BoxSpec[] => [{ size: [0.17, LID - 0.3, 0.05], at: [x, LID / 2, Z + 0.45], grain: 'y', round: 0.02 }, { size: [0.22, 0.14, 0.08], at: [x, LID - 0.18, Z + 0.46], round: 0.02 }, { size: [0.22, 0.14, 0.08], at: [x, 0.24, Z + 0.46], round: 0.02 }]),
  ];
  return boxes(b);
}

/** 棚のすみに並ぶ本 */
function books() {
  const d = dice(14);
  const paints = ['#8C2F39', '#1F4E5F', '#C78B2E', '#3E5C3A', '#5B3A6E', '#D8C3A0', '#22304F', '#A65A2E'];
  const parts: THREE.BufferGeometry[] = [];
  const row = (x0: number, dir: number, y: number, n: number) => {
    let x = x0;
    for (let i = 0; i < n; i++) {
      const w = d(0.05, 0.085);
      const h = d(0.42, 0.62);
      const c = paints[Math.floor(d(0, paints.length - 0.01))];
      const lean = i === n - 1 ? dir * 0.16 : 0;
      const at = (g: THREE.BufferGeometry, paint: string) => tint(g.rotateZ(lean).translate(x + (dir * w) / 2 + lean * 0.3, y + h / 2, Z - 0.22), paint);
      parts.push(at(new THREE.BoxGeometry(w * 0.94, h, 0.34), c));
      for (const k of [0.32, -0.3]) parts.push(at(new THREE.BoxGeometry(w * 0.96, 0.018, 0.342).translate(0, h * k, 0), '#E8C873'));
      x += dir * (w + 0.004);
    }
  };
  row(-1.7, 1, TOPS[0], 4);
  row(1.7, -1, TOPS[1], 5);
  row(-1.7, 1, TOPS[2], 5);
  // 棚の上に横に積んだ本
  [[-1.42, 0.6, '#1F4E5F'], [-1.4, 0.54, '#C78B2E'], [-1.44, 0.48, '#8C2F39']].forEach(([x, w, c], i) => parts.push(tint(new THREE.BoxGeometry(w as number, 0.075, 0.38).rotateY(0.1 * i).translate(x as number, LID + 0.09 + i * 0.077, Z), c as string)));
  return merge(parts);
}

/** 葉がこぼれる鉢植え（鉢の底が原点） */
function plant(seed: number, trail: boolean) {
  const d = dice(seed);
  const pot = tint(new THREE.LatheGeometry([[0, 0], [0.1, 0], [0.135, 0.17], [0.15, 0.17], [0.15, 0.21], [0.12, 0.21], [0, 0.19]].map(([x, y]) => new THREE.Vector2(x, y)), 24), (p, c) => c.set(p.y > 0.165 ? '#F1E3CF' : '#D9BFA0'));
  const a = new THREE.Color('#1E5B33');
  const b = new THREE.Color('#8FCB6B');
  const leaves = Array.from({ length: trail ? 46 : 26 }, (_, i) => {
    const t = i / (trail ? 46 : 26);
    const ang = d(0, 6.28);
    const g = new THREE.SphereGeometry(0.075, 8, 6).scale(0.62, 1.15, 0.16);
    const s = d(0.75, 1.25);
    const drop = trail ? Math.max(0, t - 0.35) * 0.95 : 0;
    const r = trail ? 0.1 + 0.09 * Math.min(1, t * 3) : d(0.03, 0.17);
    g.scale(s, s, s).rotateX(trail ? 2.3 : d(0.2, 0.9)).rotateY(ang).translate(Math.sin(ang) * r, (trail ? 0.27 : d(0.24, 0.46)) - drop, Math.abs(Math.cos(ang)) * r + (trail ? 0.05 : 0));
    const k = d();
    return tint(g, a.clone().lerp(b, k));
  });
  return merge([pot, ...leaves]);
}

/** ふり子時計 */
function Clock3D({ still }: { still: boolean }) {
  const wood = useWood('#7A4A2C');
  const gold = useDisposable(useMemo(() => metalMaterial('gold', '#F4C95A'), []));
  const body = useDisposable(useMemo(() => boxes([{ size: [0.56, 0.6, 0.18], at: [0, 0, 0], grain: 'y', round: 0.05 }, { size: [0.4, 0.62, 0.05], at: [0, -0.58, -0.05], grain: 'y', round: 0.02 }, { size: [0.68, 0.08, 0.24], at: [0, 0.33, 0], round: 0.03 }, { size: [0.5, 0.08, 0.2], at: [0, -0.92, 0], round: 0.03 }]), []));
  const marks = useDisposable(useMemo(() => merge(Array.from({ length: 12 }, (_, i) => new THREE.BoxGeometry(i % 3 ? 0.01 : 0.018, i % 3 ? 0.03 : 0.05, 0.006).translate(0, 0.17, 0).rotateZ((i * Math.PI) / 6))), []));
  const swing = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!still && swing.current) swing.current.rotation.z = 0.24 * Math.sin(clock.elapsedTime * 2.6);
  });
  return (
    <group position={[2.32, 2.55, -2.15]}>
      <mesh geometry={body} material={wood} />
      <mesh position={[0, 0.02, 0.095]}>
        <circleGeometry args={[0.215, 40]} />
        <meshStandardMaterial color="#FFF6E2" roughness={0.6} />
      </mesh>
      <mesh material={gold} position={[0, 0.02, 0.1]}>
        <torusGeometry args={[0.22, 0.018, 10, 48]} />
      </mesh>
      <mesh geometry={marks} position={[0, 0.02, 0.1]}>
        <meshBasicMaterial color="#3A2418" />
      </mesh>
      {([[0.1, 0.9], [0.15, -0.7]] as const).map(([l, r]) => (
        <mesh key={l} position={[-Math.sin(r) * (l / 2), 0.02 + Math.cos(r) * (l / 2), 0.106]} rotation={[0, 0, r]}>
          <boxGeometry args={[0.014, l, 0.006]} />
          <meshBasicMaterial color="#2A1810" />
        </mesh>
      ))}
      <group ref={swing} position={[0, -0.28, 0.02]}>
        <mesh material={gold} position={[0, -0.22, 0]}>
          <cylinderGeometry args={[0.008, 0.008, 0.44, 8]} />
        </mesh>
        <mesh material={gold} position={[0, -0.46, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.085, 0.085, 0.025, 28]} />
        </mesh>
      </group>
    </group>
  );
}

/** 丸くなって座る猫。しっぽだけゆっくりふる */
function Cat({ still }: { still: boolean }) {
  const body = useDisposable(useMemo(() => {
    const fur = (g: THREE.BufferGeometry) => tint(g, (p, c) => c.set('#E9A15B').lerp(new THREE.Color(p.y < 0.12 ? '#FFF3E2' : '#C2752F'), p.y < 0.12 ? 0.8 : 0.6 * Math.max(0, Math.sin(p.y * 34 + p.x * 6)) ** 2));
    const white = (g: THREE.BufferGeometry) => tint(g, '#FFF6EA');
    const dark = (g: THREE.BufferGeometry) => tint(g, '#3A2018');
    const parts = [
      fur(new THREE.SphereGeometry(0.2, 26, 18).scale(1, 1.2, 1.05).translate(0, 0.22, -0.04)),
      fur(new THREE.SphereGeometry(0.155, 26, 18).scale(1.1, 0.95, 0.95).translate(0, 0.52, 0.05)),
      white(new THREE.SphereGeometry(0.11, 18, 12).scale(0.95, 1.1, 0.6).translate(0, 0.24, 0.13)),
      white(new THREE.SphereGeometry(0.055, 14, 10).scale(1.35, 0.8, 0.8).translate(0, 0.475, 0.175)),
      dark(new THREE.SphereGeometry(0.014, 8, 6).translate(0, 0.505, 0.222)),
    ];
    for (const s of [-1, 1]) {
      parts.push(fur(new THREE.ConeGeometry(0.06, 0.12, 4).rotateZ(-s * 0.25).translate(s * 0.095, 0.675, 0.04)), white(new THREE.SphereGeometry(0.055, 12, 8).scale(0.9, 0.7, 1.3).translate(s * 0.075, 0.045, 0.13)));
      // 閉じた目
      parts.push(dark(new THREE.TorusGeometry(0.028, 0.006, 6, 14, Math.PI).rotateZ(Math.PI).translate(s * 0.068, 0.545, 0.19)));
    }
    return merge(parts);
  }, []));
  const tail = useDisposable(useMemo(() => tint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0, 0, 0], [0.14, 0.02, 0.04], [0.27, 0.08, 0.07], [0.33, 0.21, 0.07]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), 20, 0.036, 10), (p, c) => c.set(Math.sin(p.x * 40) > 0.3 ? '#C2752F' : '#E9A15B')), []));
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!still) ref.current?.rotation.set(0, 0.35 * Math.sin(clock.elapsedTime * 1.1), 0.12 * Math.sin(clock.elapsedTime * 1.1 + 1));
  });
  return (
    <group position={[1.5, 0.02, 0.52]} rotation={[0, -0.4, 0]} scale={0.95}>
      <mesh geometry={body}>
        <meshStandardMaterial vertexColors roughness={0.85} />
      </mesh>
      <group ref={ref} position={[0.12, 0.05, -0.12]}>
        <mesh geometry={tail}>
          <meshStandardMaterial vertexColors roughness={0.85} />
        </mesh>
      </group>
      <SoftShadow w={1} d={0.9} pos={[0, 0, 0]} opacity={0.55} />
    </group>
  );
}

/** れんがの暖炉。火がゆらぐ */
function Hearth({ still }: { still: boolean }) {
  const brick = useDisposable(useMemo(() => {
    const d = dice(8);
    const parts: THREE.BufferGeometry[] = [];
    for (let y = 0; y < 13; y++)
      for (let x = 0; x < 6; x++) {
        const px = -0.62 + x * 0.25 + (y % 2) * 0.12;
        if (Math.abs(px) < 0.4 && y < 8) continue;
        parts.push(tint(new THREE.BoxGeometry(0.235, 0.1, 0.36).translate(px, 0.06 + y * 0.11, 0), mix('#8E4B36', '#B8705A', d()).multiplyScalar(d(0.75, 1.05))));
      }
    parts.push(tint(new THREE.BoxGeometry(1.75, 0.1, 0.52).translate(0, 1.5, 0.04), '#5A3522'), tint(new THREE.BoxGeometry(1.0, 0.95, 0.04).translate(0, 0.47, -0.17), '#170C08'));
    for (const [x, r] of [[-0.14, 0.25], [0.12, -0.3], [0, 1.4]]) parts.push(tint(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 9).rotateZ(Math.PI / 2).rotateY(r).translate(x, 0.08 + (r > 1 ? 0.08 : 0), 0), '#4A2A18'));
    return merge(parts);
  }, []));
  const flame = useDisposable(useMemo(() => tint(new THREE.LatheGeometry([[0, 0], [0.09, 0.05], [0.12, 0.14], [0.08, 0.3], [0.03, 0.44], [0, 0.52]].map(([x, y]) => new THREE.Vector2(x, y)), 14), (p, c) => c.set('#FFF0B0').lerp(new THREE.Color('#FF6A1A'), Math.min(1, p.y / 0.4))), []));
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    if (still) return;
    refs.current.forEach((m, i) => {
      const t = clock.elapsedTime * 6 + i * 2;
      m?.scale.set(1 + 0.12 * Math.sin(t * 1.3), (i === 1 ? 1 : 0.68) * (1 + 0.2 * Math.sin(t) * Math.cos(t * 0.43)), 1);
    });
  });
  return (
    <group position={[-2.5, 0, -1.55]} rotation={[0, 0.42, 0]}>
      <mesh geometry={brick}>
        <meshStandardMaterial vertexColors roughness={0.9} />
      </mesh>
      {[-0.15, 0, 0.16].map((x, i) => (
        <mesh key={x} geometry={flame} position={[x, 0.13, 0.03]} ref={(m) => { refs.current[i] = m; }} scale={[1, i === 1 ? 1 : 0.68, 1]}>
          <meshBasicMaterial vertexColors toneMapped={false} />
        </mesh>
      ))}
      <Glow at={[0, 0.4, 0.25]} size={2.6} color="#FF8A3A" opacity={0.7} />
    </group>
  );
}

function Room({ still, color }: { still: boolean; color: string }) {
  const weave = useTex(require('../../../../assets/room3d/rug.jpg'));
  const oak = useWood('#8A4F2C');
  const dark = useWood('#4A2816');
  const paper = useTex(require('../../../../assets/room3d/wallpaper.jpg'));
  const plank = useTex(require('../../../../assets/room3d/floor-herringbone.jpg'));
  const wall = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ map: repeatTex(paper, 6), color: '#2F5A45', roughness: 0.95, envMapIntensity: 0.2 }), [paper]), true);
  const floor = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ map: repeatTex(plank, 6), color: '#8A5A38', roughness: 0.4, envMapIntensity: 0.4 }), [plank]), true);
  const shelf = useDisposable(useMemo(() => cabinet(), []));
  const panel = useDisposable(useMemo(() => boxes([
    { size: [3.5, LID, 0.04], at: [0, LID / 2, BACK], grain: 'y' },
    ...Array.from({ length: 15 }, (_, i): BoxSpec => ({ size: [1.0, 0.86, 0.05], at: [-7.7 + i * 1.1, 0.56, -2.36], grain: 'y', round: 0.02 })),
    { size: [16, 0.1, 0.12], at: [0, 1.1, -2.34] },
    { size: [16, 0.16, 0.1], at: [0, 0.08, -2.34] },
  ]), []));
  return (
    <group>
      <mesh position={[0, 5, -2.45]} material={wall}>
        <planeGeometry args={[18, 14]} />
      </mesh>
      <mesh position={[0, 0, 1]} rotation={[-Math.PI / 2, 0, 0]} material={floor}>
        <planeGeometry args={[18, 14]} />
      </mesh>
      <mesh geometry={shelf} material={oak} />
      <mesh geometry={panel} material={dark} />
      <mesh position={[0, 0.012, 0.85]} rotation={[-Math.PI / 2, 0, 0]} scale={[2.3, 1.3, 1]}>
        <circleGeometry args={[1, 72]} />
        <meshStandardMaterial map={weave} color={mix('#A8434A', color, 0.3)} roughness={0.95} envMapIntensity={0.25} />
      </mesh>
      <Clock3D still={still} />
    </group>
  );
}

export function WoodStage({ color, oshi, still, low }: StageProps) {
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const goods = useDisposable(useMemo(() => merge([books(), plant(3, true).translate(1.5, LID + 0.05, Z + 0.22), plant(9, false).translate(1.53, TOPS[2], Z - 0.12), plant(21, false).translate(-1.53, TOPS[1], Z - 0.12), plant(33, false).translate(1.53, TOPS[0], Z - 0.12)]), []));
  const frame = useDisposable(useMemo(() => new THREE.TorusGeometry((photo.size / 2) * 1.5, 0.062, 4, 4).rotateZ(Math.PI / 4), []));
  const sky = useMemo(() => (d: THREE.Vector3, c: THREE.Color) => void c.set('#2C1B12').lerp(new THREE.Color('#0E0806'), Math.abs(d.y)), []);
  const lamp = useDisposable(useMemo(() => warp(new THREE.ConeGeometry(0.2, 0.24, 28, 3, true), (p) => p.multiplyScalar(1 + 0.02 * wave3(p.x * 9, p.y * 9, p.z * 9))), []));
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.12} color="#FFE2C0" />
      <spotLight position={[0.6, 5.2, 4.4]} angle={0.62} penumbra={0.9} intensity={0.85} decay={0} color="#FFDDB0" />
      <pointLight position={[-2.1, 0.7, -0.6]} intensity={0.9} decay={0} distance={4.5} color="#FF8A3A" />
      <pointLight position={[0, 3.6, -0.2]} intensity={0.55} decay={0} distance={4} color="#FFC98A" />

      <Suspense fallback={null}>
        <Room still={still} color={color} />
      </Suspense>
      <SoftShadow w={5} d={2.4} pos={[0, 0.008, -0.6]} opacity={0.6} />
      <mesh geometry={goods}>
        <meshStandardMaterial vertexColors roughness={0.7} side={THREE.DoubleSide} />
      </mesh>
      {/* 棚の中のあかり */}
      {TOPS.map((y, i) => (
        <group key={y}>
          <mesh position={[0, (TOPS[i + 1] ?? LID - 0.02) - 0.1, BACK + 0.12]}>
            <boxGeometry args={[3.36, 0.018, 0.03]} />
            <meshBasicMaterial color="#FFE9BE" toneMapped={false} />
          </mesh>
          <mesh position={[0, y + 0.46, BACK + 0.03]} renderOrder={-3}>
            <planeGeometry args={[3.9, 1.2]} />
            <meshBasicMaterial map={radialTex()} color="#FFB562" transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
          <mesh position={[0, y + 0.004, Z + 0.1]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-3}>
            <planeGeometry args={[3.6, 1]} />
            <meshBasicMaterial map={radialTex()} color="#FFC67A" transparent opacity={0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      ))}

      {/* 棚の上の、推しの写真の額 */}
      <group position={photo.at} rotation={[-0.05, 0, 0]}>
        <Glow at={[0, 0, -0.3]} size={2.8} color="#FFC27A" opacity={0.6} />
        <mesh geometry={frame} material={gold} position={[0, 0, 0.0]} />
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[photo.size + 0.1, photo.size + 0.1, 0.06]} />
          <meshStandardMaterial color="#4A2A1A" roughness={0.5} />
        </mesh>
        <group position={[0, 0, 0.012]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} />
          </Suspense>
        </group>
      </group>
      {/* 棚の上のランプ */}
      <group position={[-0.86, LID + 0.05, Z]}>
        <mesh material={gold} position={[0, 0.14, 0]}>
          <cylinderGeometry args={[0.018, 0.075, 0.28, 16]} />
        </mesh>
        <mesh geometry={lamp} position={[0, 0.38, 0]}>
          <meshStandardMaterial color="#FFE6B8" emissive="#FFB84A" emissiveIntensity={0.9} side={THREE.DoubleSide} roughness={0.8} />
        </mesh>
        <Glow at={[0, 0.36, 0.1]} size={1.5} color="#FFB85A" opacity={0.75} />
      </group>
      <Suspense fallback={null}>
        <Hearth still={still} />
        <Cat still={still} />
      </Suspense>
      <Sparkles still={still} count={low ? 14 : 34} area={DUST} center={MID} color="#FFD9A0" size={0.05} />
    </group>
  );
}
const DUST: V = [4.4, 3.8, 1.6];
const MID: V = [0, 2, 0.1];
