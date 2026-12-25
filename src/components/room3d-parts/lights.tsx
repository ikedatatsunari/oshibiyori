/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 部屋の明かり：電球のガーランド・ハートのネオン・ライト
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { tone } from '../gacha/items';
import { useFrame } from '../gacha3d/gl';
import { heartShape, radialTex, starShape, useDisposable } from '../gacha3d/kit';
import { CORNER } from './geometry';
import type { RoomLook } from './look';

/** 1区間（留め具から留め具）のたるみのある線。t: 0..1 */
const sag = (t: number) => Math.sin(t * Math.PI) * 0.2;
const TOP = 3.72;
const OFF = 0.1;
/** 1面に張る区間の長さと数 */
const REACH = 2.1;
const SWAGS = 3;
const PER = 7;

function garlandPoints() {
  const wall = (u: number, y: number, left: boolean): [number, number, number] => (left ? [CORNER + OFF, y, CORNER + u] : [CORNER + u, y, CORNER + OFF]);
  const wires: THREE.Vector3[][] = [];
  const bulbs: [number, number, number][] = [];
  for (const left of [true, false])
    for (let s = 0; s < SWAGS; s++) {
      const line = Array.from({ length: 13 }, (_, i) => wall(0.1 + (s + i / 12) * REACH, TOP - sag(i / 12), left));
      wires.push(line.map((p) => new THREE.Vector3(...p)));
      for (let i = 0; i < PER; i++) bulbs.push(wall(0.1 + (s + (i + 0.5) / PER) * REACH, TOP - 0.055 - sag((i + 0.5) / PER), left));
    }
  return { wires, bulbs };
}

/** 推し色と電球色が交互に並ぶガーランドライト。曲が流れていると明滅する */
export function Garland({ color, playing, still, glow }: { color: string; playing: boolean; still: boolean; /** にじみの強さ 0..1 */ glow: number }) {
  const { wires, bulbs } = useMemo(() => garlandPoints(), []);
  const wire = useDisposable(useMemo(() => {
    const curve = new THREE.CurvePath<THREE.Vector3>();
    wires.slice(0, SWAGS).forEach((w) => curve.add(new THREE.CatmullRomCurve3(w)));
    return new THREE.TubeGeometry(curve, 72, 0.008, 5, false);
  }, [wires]));
  const wire2 = useDisposable(useMemo(() => {
    const curve = new THREE.CurvePath<THREE.Vector3>();
    wires.slice(SWAGS).forEach((w) => curve.add(new THREE.CatmullRomCurve3(w)));
    return new THREE.TubeGeometry(curve, 72, 0.008, 5, false);
  }, [wires]));
  const core = useRef<THREE.InstancedMesh>(null);
  const halo = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3() }), []);
  useEffect(() => {
    const a = new THREE.Color(tone(color, 0.45));
    const b = new THREE.Color('#FFE9B0');
    const ga = new THREE.Color(color);
    const gb = new THREE.Color('#FFC76A');
    bulbs.forEach((p, i) => {
      core.current?.setMatrixAt(i, tmp.m.makeTranslation(...p));
      core.current?.setColorAt(i, i % 2 ? b : a);
      halo.current?.setColorAt(i, i % 2 ? gb : ga);
    });
    for (const mesh of [core.current, halo.current]) {
      if (!mesh) continue;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }, [bulbs, color, tmp]);
  useFrame(({ clock, camera }) => {
    const mesh = halo.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    bulbs.forEach((p, i) => {
      const k = still ? 0.5 : playing ? 0.62 + 0.42 * Math.sin(t * 6 + i * 0.9) : 0.5 + 0.08 * Math.sin(t * 1.6 + i * 1.7);
      tmp.m.compose(tmp.p.set(...p), camera.quaternion, tmp.s.setScalar(Math.max(0.12, k) * (0.55 + 0.5 * glow)));
      mesh.setMatrixAt(i, tmp.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      {[wire, wire2].map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#3A3040" roughness={0.6} />
        </mesh>
      ))}
      <instancedMesh ref={core} args={[undefined, undefined, bulbs.length]} frustumCulled={false}>
        <sphereGeometry args={[0.044, 14, 10]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* 光は壁より手前に広がるので、奥行きを比べると壁で切れる。飾った物より先に描いて、物の前には出さない */}
      <instancedMesh ref={halo} args={[undefined, undefined, bulbs.length]} frustumCulled={false} renderOrder={-5}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={radialTex()} transparent opacity={0.85 * glow} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={false} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

export type NeonShape = 'heart' | 'moon' | 'flower' | 'star';

/** ネオンの線の形（幅およそ w）。閉じた1本の線 */
function neonLine(shape: NeonShape, w: number): THREE.Vector3[] {
  if (shape === 'heart' || shape === 'star') {
    const s = shape === 'heart' ? heartShape(w) : starShape(w * 0.56, 0.52);
    return s.getSpacedPoints(shape === 'heart' ? 72 : 90).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0));
  }
  if (shape === 'flower')
    return Array.from({ length: 100 }, (_, i) => {
      // 桜: 5枚の花びらの先に切れ込みを入れる
      const th = (i / 100) * Math.PI * 2;
      const lobe = Math.abs(Math.cos(th * 2.5));
      const notch = Math.exp(-(((1 - lobe) / 0.012) ** 2)) * 0.13;
      const r = w * 0.53 * (0.42 + 0.58 * lobe ** 0.55 - notch);
      return new THREE.Vector3(Math.sin(th) * r, Math.cos(th) * r, 0);
    });
  // 三日月: 外の弧（左へふくらむ）と、両はしの先を通る内の弧
  const R = w * 0.5;
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = (0.38 + (1.24 * i) / 40) * Math.PI;
    out.push(new THREE.Vector3(Math.cos(a) * R, Math.sin(a) * R, 0));
  }
  const cx = R * 0.72;
  const dx = out[0].x - cx;
  const r2 = Math.hypot(dx, out[0].y);
  const tip = Math.atan2(out[0].y, dx);
  for (let i = 1; i < 28; i++) {
    const a = -tip - ((Math.PI * 2 - 2 * tip) * i) / 28;
    out.push(new THREE.Vector3(cx + Math.cos(a) * r2, Math.sin(a) * r2, 0));
  }
  return out;
}

/** 棚の上のネオン（推し色）。形はお部屋アイテムで替わる */
export function NeonSign({ shape, color, glow }: { shape: NeonShape; color: string; glow: number }) {
  // 暗い壁では白く光る管、明るい壁では推し色のまま見せる
  const dark = glow > 0.9;
  const { tube, thin } = useMemo(() => {
    const line = (w: number, r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(neonLine(shape, w), true), 130, r, 8, true);
    return { tube: line(0.66, 0.02), thin: line(0.42, 0.012) };
  }, [shape]);
  useDisposable(tube);
  useDisposable(thin);
  return (
    <group position={[0, 3.12, CORNER + 0.16]}>
      <mesh position={[0, 0, -0.12]}>
        <planeGeometry args={[2.6, 1.9]} />
        <meshBasicMaterial map={radialTex()} color={color} transparent opacity={dark ? 0.95 : 0.45} blending={dark ? THREE.AdditiveBlending : THREE.NormalBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={tube}>
        <meshBasicMaterial color={tone(color, dark ? 0.72 : 0.35)} toneMapped={false} />
      </mesh>
      <mesh geometry={thin}>
        <meshBasicMaterial color={dark ? '#FFF3D6' : '#FFFFFF'} toneMapped={false} />
      </mesh>
      {[-0.2, 0.2].map((x) => (
        <mesh key={x} position={[x, -0.27, -0.01]}>
          <cylinderGeometry args={[0.008, 0.008, 0.24, 6]} />
          <meshStandardMaterial color="#C9CED6" metalness={0.8} roughness={0.3} />
        </mesh>
      ))}
    </group>
  );
}

export function RoomLights({ look, accent }: { look: RoomLook; accent: string }) {
  const { light, night } = look;
  return (
    <>
      <ambientLight intensity={light.ambient} color={night ? '#DCE2FF' : '#FFFFFF'} />
      <hemisphereLight args={['#FFFFFF', night ? tone(accent, -0.4) : look.floor.color, light.sky]} />
      <directionalLight position={[4, 6, 3]} intensity={light.key} color={light.keyColor} />
      <pointLight position={[-0.4, 3.2, -0.6]} intensity={night ? 0.9 : 0.25} decay={0} distance={7} color={night ? tone(accent, 0.25) : '#FFE9C8'} />
    </>
  );
}
