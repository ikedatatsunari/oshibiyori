/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「ステージ」（UR）: 天井の鉄骨と首を振る灯り、光の筋、回るミラーボールと壁を流れる光の粒、音に合わせてゆれる光の柱、角のスピーカー、舞う箔の紙吹雪
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

import { useFrame } from '../gacha3d/gl';
import { radialTex, useDisposable, useGlQuality } from '../gacha3d/kit';
import { dice, Drift3D } from './drift';

type V = [number, number, number];
const PINK = '#FF5CC8';
const BLUE = '#5CC8FF';
const VIOLET = '#B86BFF';
const GOLD = '#FFC95C';

function rod(a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 5, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** 三角の鉄骨2本（奥の壁ぞい・左の壁ぞい） */
function truss() {
  const parts: THREE.BufferGeometry[] = [];
  const beam = (a: V, b: V, side: V) => {
    const p = new THREE.Vector3(...a);
    const q = new THREE.Vector3(...b);
    const s = new THREE.Vector3(...side).multiplyScalar(0.11);
    const up = new THREE.Vector3(0, 0.1, 0);
    const rails = [s.clone().add(up), s.clone().negate().add(up), up.clone().negate()];
    rails.forEach((o) => parts.push(rod(p.clone().add(o), q.clone().add(o), 0.022)));
    const n = 14;
    const at = (i: number, o: THREE.Vector3) => p.clone().lerp(q, i / n).add(o);
    for (let i = 0; i < n; i++) {
      parts.push(rod(at(i, rails[0]), at(i + 0.5, rails[2]), 0.012), rod(at(i + 0.5, rails[2]), at(i + 1, rails[0]), 0.012));
      parts.push(rod(at(i, rails[1]), at(i + 0.5, rails[2]), 0.012), rod(at(i + 0.5, rails[2]), at(i + 1, rails[1]), 0.012), rod(at(i, rails[0]), at(i, rails[1]), 0.012));
    }
  };
  beam([-2.9, 3.5, -2.15], [2.9, 3.5, -2.15], [0, 0, 1]);
  beam([-2.2, 3.5, -2.9], [-2.2, 3.5, 2.6], [1, 0, 0]);
  const g = mergeGeometries(parts)!;
  parts.forEach((x) => x.dispose());
  return g;
}

/** 首を振る灯り。光の筋は、棚に飾った物を白くしないように棚の前をよける */
const LAMPS: { at: V; color: string; aim: [number, number] }[] = [
  { at: [-2.2, 3.36, -0.9], color: PINK, aim: [0.1, 0.1] },
  { at: [-2.2, 3.36, 0.9], color: BLUE, aim: [0.05, 0.16] },
  { at: [-1.75, 3.36, -2.15], color: VIOLET, aim: [-0.16, 0.12] },
  { at: [1.7, 3.36, -2.15], color: PINK, aim: [0.2, 0.16] },
];
const BEAM = 3.5;

/** 下へいくほど消える光の筒（加算で重ねるので、黒＝光なし） */
function cone(r: number) {
  const g = new THREE.ConeGeometry(r, BEAM, 28, 8, true).translate(0, -BEAM / 2, 0);
  const p = g.getAttribute('position');
  const col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) col.fill(Math.max(0, 1 + p.getY(i) / BEAM) ** 1.5, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

function Lamps({ still, low }: { still: boolean; low: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const wide = useDisposable(useMemo(() => cone(0.62), []));
  const slim = useDisposable(useMemo(() => cone(0.3), []));
  const body = useDisposable(
    useMemo(() => {
      const pts = [[0, 0.16], [0.1, 0.16], [0.12, 0.1], [0.13, -0.08], [0.155, -0.12], [0.155, -0.16], [0.13, -0.16]].map(([x, y]) => new THREE.Vector2(x, y));
      return new THREE.LatheGeometry(pts, 20).translate(0, -0.1, 0);
    }, []),
  );
  const metal = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ color: '#3A3550', metalness: 0.85, roughness: 0.3, envMapIntensity: 1.4, side: THREE.DoubleSide }), []));
  useFrame(({ clock }) => {
    if (still) return;
    refs.current.forEach((g, i) => {
      const [x, z] = LAMPS[i].aim;
      g?.rotation.set(z * Math.sin(clock.elapsedTime * 0.6 + i * 1.7) + 0.06, 0, x + 0.2 * Math.sin(clock.elapsedTime * 0.5 + i * 2.1));
    });
  });
  return LAMPS.map((l, i) => (
    <group key={i} position={l.at}>
      <group
        ref={(g) => {
          refs.current[i] = g;
        }}
        rotation={[l.aim[1] * 0.5, 0, l.aim[0]]}>
        <mesh geometry={body} material={metal} />
        <mesh position={[0, -0.255, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.125, 24]} />
          <meshBasicMaterial color="#FFFFFF" toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, -0.27, 0]} rotation={[Math.PI / 2, 0, 0]} renderOrder={1}>
          <planeGeometry args={[0.9, 0.9]} />
          <meshBasicMaterial map={radialTex()} color={l.color} transparent blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
        </mesh>
        {(low ? [slim] : [wide, slim]).map((g, k) => (
          <mesh key={k} geometry={g} position={[0, -0.24, 0]} renderOrder={1}>
            <meshBasicMaterial color={l.color} vertexColors transparent opacity={0.34} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </group>
  ));
}

/** ミラーボールと、壁を流れる光の粒 */
function MirrorBall({ still, low }: { still: boolean; low: boolean }) {
  const ball = useRef<THREE.Mesh>(null);
  const dots = useRef<THREE.InstancedMesh>(null);
  const geo = useDisposable(useMemo(() => {
    const g = new THREE.SphereGeometry(0.32, 26, 16).toNonIndexed();
    // 鏡の1枚ごとに、少しずつ向きを変える（四角1枚＝三角2つ＝頂点6つ）
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const d = dice(5);
    const c = new THREE.Vector3();
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i += 6) {
      c.set(0, 0, 0);
      for (let j = i; j < Math.min(i + 6, p.count); j++) c.add(v.fromBufferAttribute(p, j));
      c.normalize().add(v.set(d(-0.16, 0.16), d(-0.16, 0.16), d(-0.16, 0.16))).normalize();
      for (let j = i; j < Math.min(i + 6, p.count); j++) n.setXYZ(j, c.x, c.y, c.z);
    }
    return g;
  }, []));
  const spots = useMemo(() => {
    const d = dice(23);
    return Array.from({ length: low ? 16 : 44 }, (_, i) => ({ u: d(0, 11.6), y: d(0.3, 3.9), s: d(0.1, 0.2), c: [PINK, BLUE, VIOLET, '#FFFFFF'][i % 4], v: d(0.75, 1.25) }));
  }, [low]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), s: new THREE.Vector3(), y: new THREE.Vector3(0, 1, 0) }), []);
  useEffect(() => {
    const c = new THREE.Color();
    spots.forEach((o, i) => dots.current?.setColorAt(i, c.set(o.c)));
    if (dots.current?.instanceColor) dots.current.instanceColor.needsUpdate = true;
  }, [spots]);
  const placed = useRef(false);
  useFrame(({ clock }) => {
    const mesh = dots.current;
    if (!mesh || (still && placed.current)) return;
    placed.current = true;
    const t = still ? 0 : clock.elapsedTime;
    if (ball.current) ball.current.rotation.y = t * 0.5;
    spots.forEach((o, i) => {
      // 左の壁を手前から奥へ、角を曲がって奥の壁を右へ
      const u = (o.u + t * 0.42 * o.v) % 11.6;
      const left = u < 5.8;
      const k = Math.min(1, u * 2, (11.6 - u) * 2, Math.abs(u - 5.8) * 5);
      tmp.p.set(left ? -2.955 : -2.95 + (u - 5.8), o.y, left ? 2.85 - u : -2.955);
      tmp.q.setFromAxisAngle(tmp.y, left ? Math.PI / 2 : 0);
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s.set(o.s * 1.5 * k + 0.0001, o.s * k + 0.0001, 1)));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <>
      <group position={[-1.15, 3.0, -0.95]}>
        <mesh ref={ball} geometry={geo}>
          <meshStandardMaterial color="#FFFFFF" metalness={0.92} roughness={0.05} envMapIntensity={3.4} emissive="#5A4A9A" emissiveIntensity={0.35} />
        </mesh>
        <mesh position={[0, 0.74, 0]}>
          <cylinderGeometry args={[0.01, 0.01, 0.84, 6]} />
          <meshStandardMaterial color="#8A84A8" metalness={0.8} roughness={0.3} />
        </mesh>
      </group>
      <instancedMesh key={spots.length} ref={dots} args={[undefined, undefined, spots.length]} frustumCulled={false} renderOrder={1}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={radialTex()} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </>
  );
}

const COLS = 22;
const ROWS = 8;
/** 左の壁の腰板に並ぶ、音の高さの光 */
function Equalizer({ still }: { still: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => new THREE.Matrix4(), []);
  useEffect(() => {
    const c = new THREE.Color();
    for (let i = 0; i < COLS * ROWS; i++) ref.current?.setColorAt(i, c.set([BLUE, BLUE, BLUE, VIOLET, VIOLET, PINK, PINK, GOLD][i % ROWS]));
    if (ref.current?.instanceColor) ref.current.instanceColor.needsUpdate = true;
  }, []);
  const last = useRef(-1);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    // 1秒に12回だけ変える
    const beat = still ? 0 : Math.floor(clock.elapsedTime * 12);
    if (!mesh || beat === last.current) return;
    last.current = beat;
    const t = beat / 12;
    for (let x = 0; x < COLS; x++) {
      const h = (0.55 + 0.45 * Math.sin(t * 2.6 + x * 0.7)) * (0.55 + 0.45 * Math.sin(t * 4.1 + x * 1.9 + 1)) * ROWS + 1;
      for (let y = 0; y < ROWS; y++) {
        const on = y < h ? 1 : 0.16;
        mesh.setMatrixAt(x * ROWS + y, tmp.makeScale(1, on, on).setPosition(-2.9, 0.2 + y * 0.092, -1.7 + x * 0.18));
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, COLS * ROWS]} frustumCulled={false}>
      <boxGeometry args={[0.03, 0.062, 0.13]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

/** 角に積んだスピーカー */
function Speakers() {
  const black = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ color: '#16131F', roughness: 0.35, metalness: 0.3 }), []));
  const chrome = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ color: '#D9D4F0', roughness: 0.15, metalness: 1, envMapIntensity: 1.6 }), []));
  return (
    <group position={[-2.42, 0, -2.38]} rotation={[0, Math.PI / 4, 0]}>
      {[0.38, 1.12].map((y, k) => (
        <group key={y} position={[0, y, 0]} scale={k ? 0.92 : 1}>
          <mesh material={black}>
            <boxGeometry args={[0.72, 0.74, 0.5]} />
          </mesh>
          {([[-0.12, 0.23], [0.22, 0.1]] as const).map(([dy, r]) => (
            <group key={dy} position={[0, dy, 0.252]}>
              <mesh material={chrome}>
                <torusGeometry args={[r, 0.018, 8, 36]} />
              </mesh>
              <mesh material={black} position={[0, 0, -0.02]} rotation={[-Math.PI / 2, 0, 0]}>
                <coneGeometry args={[r, r * 0.5, 28, 1, true]} />
              </mesh>
              <mesh material={chrome} scale={[1, 1, 0.5]}>
                <sphereGeometry args={[r * 0.34, 18, 12]} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
    </group>
  );
}

export function StageRoom3D({ still }: { still: boolean; night: boolean }) {
  const low = useGlQuality() === 'low';
  const frame = useDisposable(useMemo(() => truss(), []));
  const foil = useDisposable(useMemo(() => {
    const g = new THREE.PlaneGeometry(1.4, 0.9, 4, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.18 * Math.sin(p.getX(i) * 2.2 + 0.5));
    g.computeVertexNormals();
    return g;
  }, []));
  const foilMat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.25, envMapIntensity: 2.6, emissive: '#5A3A6A', emissiveIntensity: 0.5, side: THREE.DoubleSide, transparent: true, depthWrite: false }), []));
  return (
    <group>
      <mesh geometry={frame}>
        <meshStandardMaterial color="#CFCBE6" metalness={0.95} roughness={0.25} envMapIntensity={1.5} />
      </mesh>
      <Lamps still={still} low={low} />
      <MirrorBall still={still} low={low} />
      <Equalizer still={still} />
      <Speakers />
      <Drift3D geometry={foil} material={foilMat} count={low ? 14 : 40} size={[0.05, 0.085]} speed={[0.3, 0.5]} still={still} colors={[GOLD, '#FF7AC8', '#7FC8FF', '#D8B0FF']} seed={63} />
    </group>
  );
}
