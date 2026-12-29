/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「星空ステージ」: 天の川の前に浮かぶ、星の結晶の足場。大きな三日月が推しの写真を抱き、足もとは雲の海。足場は1つずつゆっくり浮き沈みする
import { Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';

import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice } from '../../room3d-parts/drift';
import { useFrame } from '../gl';
import { metalMaterial, radialTex, sparkleTex, starShape, useDisposable } from '../kit';
import { Glow, merge, mix, Moving, Points, Sky, StagePhoto, Sway, tint, wave3, type StageProps, type V } from './parts';

const { photo, slots, move } = STAGE_PLANS.night;

/** 天の川の帯（空の向きから、帯のまん中への近さ） */
const milky = (d: THREE.Vector3) => Math.exp(-(((d.y - 0.1 - d.x * 0.75 + 0.1 * wave3(d.x * 3, d.y * 3, d.z * 3)) / 0.26) ** 2));

function sky(d: THREE.Vector3, c: THREE.Color) {
  const k = THREE.MathUtils.clamp(d.y * 0.9 + 0.42, 0, 1);
  c.set('#3B2C9C').lerp(TOP, k ** 0.6);
  const n = 0.5 + 0.5 * wave3(d.x * 5 + 3, d.y * 5, d.z * 5);
  const m = milky(d);
  c.lerp(HAZE, m * (0.06 + 0.26 * n)).lerp(ROSE, m * m * 0.4 * (0.5 + 0.5 * wave3(d.x * 4, d.y * 6 + 5, d.z * 4)));
}
const TOP = new THREE.Color('#070B34');
const HAZE = new THREE.Color('#6F7BFF');
const ROSE = new THREE.Color('#F08AE0');

/** 星の結晶の足場1つ（上が原点。すりガラスの丸い板と金のふち、下へのびる結晶） */
function islet() {
  const d = dice(17);
  const parts: THREE.BufferGeometry[] = [];
  const add = (g: THREE.BufferGeometry, facets = false) => {
    const flat = g.index ? g.toNonIndexed() : g;
    flat.computeVertexNormals();
    // 結晶の面ごとに明るさを変えて、切り子に見せる
    const c = flat.getAttribute('color');
    if (facets) for (let i = 0; i < c.count; i += 3) {
      const k = d(0.45, 1.5);
      for (let j = i; j < i + 3; j++) c.setXYZ(j, c.getX(j) * k, c.getY(j) * k, c.getZ(j) * k);
    }
    parts.push(flat);
  };
  // 下の結晶。まん中が長く、まわりに小さく
  const gem = (x: number, z: number, r: number, h: number, lean: number) => {
    const g = merge([new THREE.CylinderGeometry(r, r * 0.86, h * 0.35, 6, 1, true).translate(0, -h * 0.175, 0), new THREE.CylinderGeometry(r * 0.86, 0, h * 0.65, 6, 1, true).translate(0, -h * 0.675, 0)]);
    const deep = new THREE.Color('#1C1A86');
    const tip = new THREE.Color('#7FC4FF');
    tint(g, (p, c) => c.copy(tip).lerp(deep, THREE.MathUtils.clamp(1 + p.y / h, 0, 1)));
    add(g.rotateZ(lean).translate(x, -0.05, z), true);
  };
  gem(0, 0, 0.21, 0.82, 0);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + d(-0.2, 0.2);
    gem(Math.cos(a) * 0.25, Math.sin(a) * 0.25, d(0.1, 0.14), d(0.28, 0.5), Math.cos(a) * 0.28);
  }
  add(tint(new THREE.CylinderGeometry(0.45, 0.36, 0.09, 48).translate(0, -0.05, 0), (p, c) => c.set(p.y > -0.01 ? '#4A5CE0' : '#23268C')));
  return merge(parts);
}

function crescent(r: number) {
  const s = new THREE.Shape();
  s.absarc(0, 0, r, Math.PI * 0.32, Math.PI * 1.98, false);
  // 内側の丸は右上へずらす
  const [cx, cy, q] = [r * 0.2, r * 0.17, r * 0.83];
  const a0 = Math.atan2(r * Math.sin(Math.PI * 1.98) - cy, r * Math.cos(Math.PI * 1.98) - cx);
  const a1 = Math.atan2(r * Math.sin(Math.PI * 0.32) - cy, r * Math.cos(Math.PI * 0.32) - cx);
  s.absarc(cx, cy, q, a0, a1, true);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 5, curveSegments: 72 });
  const lo = new THREE.Color('#FFB84A');
  const hi = new THREE.Color('#FFF6CF');
  return tint(g, (p, c) => c.copy(lo).lerp(hi, THREE.MathUtils.clamp(0.5 + (p.y + p.x) / (2.4 * r) + 0.16 * wave3(p.x * 6, p.y * 6, 1), 0, 1)));
}

/** 足もとの雲の海。ゆっくり流れる */
function Clouds({ still, low }: { still: boolean; low: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = useMemo(() => {
    const d = dice(9);
    return Array.from({ length: low ? 34 : 70 }, (_, i) => ({ x: d(-5, 5), z: -4.6 + (i / 60) * 5.6, y: d(-0.75, -0.2), s: d(1.3, 2.6), v: d(0.02, 0.05), c: d() }));
  }, [low]);
  const o = useMemo(() => new THREE.Object3D(), []);
  useEffect(() => {
    list.forEach((p, i) => ref.current?.setColorAt(i, mix('#4A3CC0', p.c > 0.6 ? '#D79AE8' : '#8FA0F0', p.c)));
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, [list]);
  useFrame(({ clock, camera }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = still ? 0 : clock.elapsedTime;
    list.forEach((p, i) => {
      o.position.set(((p.x + 5 + t * p.v) % 10) - 5, p.y + 0.04 * Math.sin(t * 0.5 + i), p.z);
      o.quaternion.copy(camera.quaternion);
      o.scale.set(p.s * 1.5, p.s * 0.72, 1);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh key={list.length} ref={ref} args={[undefined, undefined, list.length]} frustumCulled={false} renderOrder={-6}>
      <planeGeometry args={[1, 1]} />
      <meshBasicMaterial map={radialTex()} transparent opacity={0.62} depthWrite={false} toneMapped={false} />
    </instancedMesh>
  );
}

const SHOT = 5.5;
/** ときどき流れる星 */
function ShootingStar({ still, phase, from }: { still: boolean; phase: number; from: V }) {
  const ref = useRef<THREE.Mesh>(null);
  const geo = useDisposable(useMemo(() => tint(new THREE.PlaneGeometry(1.7, 0.035, 12, 1).translate(0.85, 0, 0), (p, c) => c.setScalar(Math.max(0, 1 - p.x / 1.7) ** 2)), []));
  useFrame(({ clock }) => {
    const m = ref.current;
    if (!m) return;
    const k = ((clock.elapsedTime + phase) % SHOT) / 1.1;
    m.visible = !still && k < 1;
    m.position.set(from[0] - k * 3.4, from[1] - k * 1.5, from[2]);
    m.scale.set(Math.sin(Math.min(1, k) * Math.PI) + 0.01, 1, 1);
  });
  return (
    <mesh ref={ref} geometry={geo} rotation={[0, 0, 0.415]} visible={false} renderOrder={-9}>
      <meshBasicMaterial vertexColors transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** 糸でつるした金の星 */
function HangingStars({ still, color }: { still: boolean; color: string }) {
  const star = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(starShape(0.13, 0.5), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2 }).center(), []));
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const at: [V, number, number][] = [[[-1.86, 3.5, -1.5], 1.15, 0], [[-1.5, 2.95, -2.1], 0.8, 1], [[1.86, 3.62, -1.5], 1.0, 2], [[1.58, 3.1, -2.1], 0.75, 3], [[-1.06, 3.95, -2.3], 0.7, 4], [[1.12, 4.02, -2.3], 0.8, 5]];
  return at.map(([p, s, i]) => (
    <Sway key={i} at={[p[0], 6, p[2]]} still={still} phase={i * 1.3} swing={0.02} speed={0.9}>
      <mesh position={[0, (p[1] - 6) / 2, 0]}>
        <cylinderGeometry args={[0.004, 0.004, 6 - p[1], 4]} />
        <meshBasicMaterial color="#C9B88A" toneMapped={false} />
      </mesh>
      <mesh geometry={star} material={gold} position={[0, p[1] - 6, 0]} rotation={[0, 0.3 * Math.sin(i * 2), 0]} scale={s} />
      <Glow at={[0, p[1] - 6, 0.02]} size={0.75 * s} color="#FFD98A" opacity={0.6} />
    </Sway>
  ));
}

export function NightStage({ color, oshi, still, low }: StageProps) {
  const base = useDisposable(useMemo(() => islet(), []));
  const moon = useDisposable(useMemo(() => crescent(photo.size * 0.78), []));
  const rim = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  const crystal = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ vertexColors: true, flatShading: true, roughness: 0.12, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.05, emissive: '#3A3CC8', emissiveIntensity: 0.28, envMapIntensity: 0.8 }), []));
  const stars = useMemo(() => {
    const d = dice(51);
    const all = Array.from({ length: low ? 260 : 620 }, (_, i) => {
      const v = new THREE.Vector3(d(-1, 1), d(-0.25, 1), d(-1, 0.35)).normalize();
      // 半分は天の川に集める
      if (i % 2) v.y = v.y * 0.35 + 0.1 + v.x * 0.75 + d(-0.1, 0.1);
      v.normalize().multiplyScalar(12);
      return { at: [v.x, v.y + 1.6, v.z - 1] as V, color: mix('#FFFFFF', ['#BFD0FF', '#FFD9F4', '#FFF0C2'][i % 3], d()).multiplyScalar(d(0.5, 1.3)) };
    });
    const big = Array.from({ length: 26 }, () => ({ at: [d(-6, 6), d(0.6, 7), d(-8, -5)] as V, color: new THREE.Color('#FFFFFF').multiplyScalar(d(0.5, 1)) }));
    return { all, big: [big.filter((_, i) => i % 2), big.filter((_, i) => !(i % 2))] };
  }, [low]);
  const planet = useDisposable(useMemo(() => tint(new THREE.SphereGeometry(0.62, 40, 28), (p, c) => c.set('#FF9EC9').lerp(new THREE.Color('#7A5CFF'), 0.5 + 0.5 * Math.sin(p.y * 17 + 0.6 * Math.sin(p.x * 4)))), []));
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.25} color="#C9D0FF" />
      <directionalLight position={[1.5, 5, 3]} intensity={0.8} color="#FFF1CF" />
      <pointLight position={[0, 3.4, -1.6]} intensity={0.7} decay={0} distance={5} color="#FFDFA0" />
      <pointLight position={[0, -0.6, 0.8]} intensity={0.9} decay={0} distance={4} color="#B47CFF" />

      <Points list={stars.all} size={0.17} />
      {stars.big.map((l, i) => (
        <Twinkle key={i} still={still} phase={i * 2.4}>
          <Points list={l} size={0.85} map={sparkleTex()} />
        </Twinkle>
      ))}
      <ShootingStar still={still} phase={3.6} from={[3.2, 5.2, -5]} />
      <ShootingStar still={still} phase={0.9} from={[0.4, 5.6, -6]} />

      {/* 輪のある星 */}
      <Sway at={[-2.9, 3.0, -5]} still={still} lift={0.05} speed={0.4}>
        <group rotation={[0.35, 0, 0.42]}>
          <mesh geometry={planet}>
            <meshStandardMaterial vertexColors roughness={0.7} emissive="#5A2A7A" emissiveIntensity={0.5} />
          </mesh>
          <mesh rotation={[-Math.PI / 2 + 0.2, 0, 0]}>
            <ringGeometry args={[0.82, 1.22, 72]} />
            <meshBasicMaterial color="#FFD9A8" transparent opacity={0.7} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        </group>
      </Sway>

      {/* 三日月と推しの写真 */}
      <group position={photo.at}>
        <Glow at={[0, 0, -0.5]} size={5.2} color="#FFCF8A" opacity={0.6} />
        <mesh geometry={moon} position={[0, 0, -0.1]}>
          <meshStandardMaterial vertexColors roughness={0.55} emissive="#FFB13D" emissiveIntensity={0.42} />
        </mesh>
        <mesh material={rim} position={[0, 0, 0.03]}>
          <torusGeometry args={[photo.size / 2 + 0.02, 0.032, 14, 80]} />
        </mesh>
        <group position={[0, 0, 0.05]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} round />
          </Suspense>
        </group>
      </group>
      <HangingStars still={still} color={color} />

      {slots.map((p, i) => (
        <Moving key={i} i={i} move={move} still={still}>
          <group position={p}>
            <mesh geometry={base} material={crystal} rotation={[0, i * 0.9, 0]} />
            <mesh material={rim} position={[0, -0.012, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.452, 0.02, 10, 56]} />
            </mesh>
            <Glow at={[0, -0.25, -0.1]} size={1.7} color={i % 3 === 1 ? color : '#8C7CFF'} opacity={0.6} />
          </group>
        </Moving>
      ))}
      <Clouds still={still} low={low} />
    </group>
  );
}

function Twinkle({ still, phase, children }: { still: boolean; phase: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const m = ref.current?.children[0] as THREE.Points | undefined;
    if (m && !still) (m.material as THREE.PointsMaterial).opacity = 0.55 + 0.45 * Math.sin(clock.elapsedTime * 1.4 + phase);
  });
  return <group ref={ref}>{children}</group>;
}
