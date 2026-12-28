/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 「ペンライトの客席」: 半円にせり出すライブ会場。大きな画面に推しの写真、鉄骨から動く光の筋、手前と左右でそろってゆれるペンライトの海
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { tone } from '@/components/gacha/items';
import { STAGE_PLANS } from '@/lib/gacha/altar-stage';

import { dice, Drift3D } from '../../room3d-parts/drift';
import { useFrame } from '../gl';
import { radialTex, useDisposable } from '../kit';
import { beamGeometry, Glow, merge, mix, Sky, StagePhoto, tint, type StageProps, type V } from './parts';

const { photo } = STAGE_PLANS.live;

/** 手前が丸くせり出した台の形（上から見た形）。w=幅, back=奥のz, side=左右の前のz, front=まん中の前のz */
function deck(w: number, back: number, side: number, front: number, h: number, bevel = 0.02) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, -back);
  s.lineTo(w / 2, -back);
  s.lineTo(w / 2, -side);
  s.quadraticCurveTo(0, -(2 * front - side), -w / 2, -side);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 40 });
  return g.rotateX(-Math.PI / 2).translate(0, bevel, 0);
}
/** 台の前のふちに沿った点 */
const edge = (w: number, side: number, front: number, k: number): [number, number] => {
  const a = 1 - k;
  return [-w / 2 + w * k, side * a * a + 2 * (2 * front - side) * a * k + side * k * k];
};

const DECKS = [
  { w: 3.7, side: -0.02, front: 0.42, y: 0.36 },
  { w: 3.5, side: -0.76, front: -0.4, y: 1.2 },
  { w: 3.3, side: -1.52, front: -1.2, y: 2.05 },
];

function Decks({ color, still }: StageProps) {
  const body = useDisposable(useMemo(() => merge(DECKS.map((d) => deck(d.w, -2.5, d.side, d.front, d.y))), []));
  // 前の面に並ぶ、縦の光の板
  const bars = useMemo(() => DECKS.flatMap((d, row) => Array.from({ length: 34 }, (_, i) => ({ row, i, at: edge(d.w - 0.16, d.side + 0.028, d.front + 0.028, (i + 0.5) / 34), y: d.y }))), []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), a: mix(color, '#FFFFFF', 0.12), b: mix(color, '#FF4FD8', 0.6), w: new THREE.Color('#FFFFFF'), c: new THREE.Color() }), [color]);
  const last = useRef(-1);
  useEffect(() => {
    last.current = -1;
  }, [tmp]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    const beat = still ? 0 : Math.floor(clock.elapsedTime * 15);
    if (!mesh || beat === last.current) return;
    last.current = beat;
    const t = beat / 15;
    bars.forEach((b, n) => {
      const mid = Math.abs(b.i - 16.5) / 16.5;
      // まん中から外へ流れる光と、音の高さ
      const run = Math.max(0, Math.sin(mid * 5 - t * 3.4 + b.row * 0.9)) ** 3;
      const h = 0.1 + 0.26 * (0.5 + 0.5 * Math.sin(t * 2.4 + b.i * 0.9 + b.row)) * (0.6 + 0.4 * Math.sin(t * 4.3 + b.i * 2.1));
      const slope = Math.atan2(DECKS[b.row].front - DECKS[b.row].side, DECKS[b.row].w / 2) * ((b.i - 16.5) / 16.5) * 2;
      tmp.o.position.set(b.at[0], b.y - 0.1 - h / 2, b.at[1]);
      tmp.o.rotation.set(0, slope, 0);
      tmp.o.scale.set(1, h, 1);
      tmp.o.updateMatrix();
      mesh.setMatrixAt(n, tmp.o.matrix);
      mesh.setColorAt(n, tmp.c.copy(tmp.a).lerp(tmp.b, mid).multiplyScalar(0.55 + 0.45 * run).lerp(tmp.w, run * 0.55));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  const lines = useDisposable(useMemo(() => merge(DECKS.map((d) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => {
    const [x, z] = edge(d.w + 0.03, d.side + 0.03, d.front + 0.03, i / 24);
    return new THREE.Vector3(x, d.y - 0.015, z);
  })), 60, 0.016, 6, false))), []));
  return (
    <group>
      <mesh geometry={body}>
        <meshPhysicalMaterial color="#14121E" roughness={0.22} metalness={0.35} clearcoat={1} clearcoatRoughness={0.12} envMapIntensity={0.7} />
      </mesh>
      <mesh geometry={lines}>
        <meshBasicMaterial color={tone(color, 0.55)} toneMapped={false} />
      </mesh>
      <instancedMesh ref={ref} args={[undefined, undefined, bars.length]} frustumCulled={false}>
        <boxGeometry args={[0.062, 1, 0.012]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* 台の足もとからもれる光 */}
      {DECKS.map((d) => (
        <mesh key={d.y} position={[0, d.y + 0.006, d.side - 0.5]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-3}>
          <planeGeometry args={[4.2, 1.1]} />
          <meshBasicMaterial map={radialTex()} color={color} transparent opacity={0.5} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

const COLS = 13;
const ROWS = 9;
/** 左右の画面に出る、音の高さの光 */
function SideScreens({ color, still }: StageProps) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const last = useRef(-1);
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), lo: mix(color, '#5C7CFF', 0.5), hi: mix(color, '#FF5CC8', 0.55), c: new THREE.Color() }), [color]);
  useEffect(() => {
    last.current = -1;
  }, [tmp]);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    const beat = still ? 0 : Math.floor(clock.elapsedTime * 12);
    if (!mesh || beat === last.current) return;
    last.current = beat;
    const t = beat / 12;
    let n = 0;
    for (const s of [-1, 1])
      for (let x = 0; x < COLS; x++) {
        const h = (0.55 + 0.45 * Math.sin(t * 2.6 + x * 0.8 + s)) * (0.6 + 0.4 * Math.sin(t * 4.1 + x * 1.9)) * ROWS + 1;
        for (let y = 0; y < ROWS; y++) {
          const on = y < h;
          const u = (x - (COLS - 1) / 2) * 0.092;
          tmp.o.position.set(s * 1.62 + u * Math.cos(0.42), 3.22 + y * 0.092, -2.5 + s * u * Math.sin(0.42) + 0.045);
          tmp.o.rotation.set(0, -s * 0.42, 0);
          tmp.o.updateMatrix();
          mesh.setMatrixAt(n, tmp.o.matrix);
          mesh.setColorAt(n++, tmp.c.copy(tmp.lo).lerp(tmp.hi, y / (ROWS - 1)).multiplyScalar(on ? 1.1 : 0.12));
        }
      }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, COLS * ROWS * 2]} frustumCulled={false}>
      <boxGeometry args={[0.074, 0.062, 0.01]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function rod(a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 6, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

/** 四角い鉄骨の門（左右の柱と、上の横木） */
function truss() {
  const parts: THREE.BufferGeometry[] = [];
  const beam = (a: V, b: V, u: V, v: V) => {
    const [p, q, U, W] = [a, b, u, v].map((x) => new THREE.Vector3(...x));
    const rails = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => U.clone().multiplyScalar(i * 0.1).add(W.clone().multiplyScalar(j * 0.1)));
    rails.forEach((o) => parts.push(rod(p.clone().add(o), q.clone().add(o), 0.02)));
    const n = Math.round(p.distanceTo(q) / 0.26);
    for (let i = 0; i < n; i++) for (const k of [0, 1, 3]) parts.push(rod(p.clone().lerp(q, (i + (i % 2)) / n).add(rails[k]), p.clone().lerp(q, (i + 1 - (i % 2)) / n).add(rails[(k + 1) % 4]), 0.009));
  };
  for (const s of [-1, 1]) beam([s * 2.42, 0, -2.2], [s * 2.42, 4.5, -2.2], [1, 0, 0], [0, 0, 1]);
  beam([-2.5, 4.5, -2.2], [2.5, 4.5, -2.2], [0, 1, 0], [0, 0, 1]);
  return merge(parts);
}

const LAMPS = [-2.0, -1.2, -0.4, 0.4, 1.2, 2.0];
function Beams({ color, still, low }: StageProps) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  const wide = useDisposable(useMemo(() => beamGeometry(5.4, 0.05, 0.6), []));
  const slim = useDisposable(useMemo(() => beamGeometry(5.4, 0.03, 0.22), []));
  const can = useDisposable(useMemo(() => new THREE.LatheGeometry([[0, 0.13], [0.09, 0.13], [0.11, 0.06], [0.115, -0.08], [0.13, -0.12], [0.11, -0.12]].map(([x, y]) => new THREE.Vector2(x, y)), 18), []));
  const colors = useMemo(() => [color, '#FF5CC8', '#8FA8FF', '#FFFFFF'], [color]);
  // 光は飾った物の後ろを通るよう、奥へ向ける
  const pose = (i: number, t: number): V => [0.2 + 0.1 * Math.sin(t * 0.7 + i), 0, -LAMPS[i] * 0.2 + 0.42 * Math.sin(t * 0.62 + i * 1.05)];
  useFrame(({ clock }) => {
    if (!still) refs.current.forEach((g, i) => g?.rotation.set(...pose(i, clock.elapsedTime)));
  });
  return LAMPS.map((x, i) => (
    <group key={x} position={[x, 4.3, -2.35]} ref={(g) => { refs.current[i] = g; }} rotation={pose(i, 2)}>
      <mesh geometry={can}>
        <meshStandardMaterial color="#2C2838" metalness={0.8} roughness={0.35} side={THREE.DoubleSide} />
      </mesh>
      <Glow at={[0, -0.14, 0]} size={0.75} color={colors[i % 4]} opacity={0.95} />
      {(low ? [slim] : [wide, slim]).map((g, k) => (
        <mesh key={k} geometry={g} position={[0, -0.12, 0]} renderOrder={-4}>
          <meshBasicMaterial color={colors[i % 4]} vertexColors transparent opacity={k ? 0.5 : 0.3} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
        </mesh>
      ))}
    </group>
  ));
}

/** 客席。みんなで同じ向きにペンライトを振る */
function Crowd({ color, still, low }: StageProps) {
  const seats = useMemo(() => {
    const d = dice(31);
    const front = Array.from({ length: low ? 40 : 84 }, () => ({ at: [d(-2.3, 2.3), d(-0.14, 0.02), d(0.95, 2.1)] as V, k: d(0.85, 1.15), ph: d(-0.35, 0.35) }));
    const side = Array.from({ length: low ? 40 : 110 }, (_, i) => {
      const z = d(-2.2, 1);
      const up = d();
      return { at: [(i % 2 ? 1 : -1) * (2.2 + up * 2.2), -0.1 + up * 1.35, z] as V, k: d(0.8, 1.1), ph: d(-0.35, 0.35) };
    });
    // 奥から描いて、光がきれいに重なるようにする
    return [...side, ...front].sort((a, b) => a.at[2] - b.at[2]);
  }, [low]);
  const stick = useDisposable(useMemo(() => {
    const tube = new THREE.CapsuleGeometry(0.02, 0.24, 4, 10).translate(0, 0.27, 0);
    const grip = new THREE.CylinderGeometry(0.017, 0.015, 0.13, 8).translate(0, 0.075, 0);
    return merge([tint(tube, '#FFFFFF'), tint(grip, '#07060A')]);
  }, []));
  const head = useDisposable(useMemo(() => merge([new THREE.SphereGeometry(0.085, 14, 10), new THREE.SphereGeometry(0.16, 14, 8).scale(1, 0.75, 0.7).translate(0, -0.19, 0)]), []));
  const refs = { stick: useRef<THREE.InstancedMesh>(null), glow: useRef<THREE.InstancedMesh>(null), head: useRef<THREE.InstancedMesh>(null) };
  const { stick: rs, glow: rg, head: rh } = refs;
  const tmp = useMemo(() => ({ o: new THREE.Object3D(), tip: new THREE.Vector3() }), []);
  useEffect(() => {
    const paint = [mix(color, '#FFFFFF', 0.25), mix(color, '#FFFFFF', 0.5), mix(color, '#FF7AD0', 0.45)];
    const glow = [mix(color, '#FFFFFF', 0.05), mix(color, '#FFFFFF', 0.12), mix(color, '#FF5CC8', 0.45)];
    seats.forEach((p, i) => {
      rs.current?.setColorAt(i, paint[i % 5 === 0 ? 2 : i % 2]);
      rg.current?.setColorAt(i, glow[i % 5 === 0 ? 2 : i % 2]);
      tmp.o.rotation.set(0, 0, 0);
      tmp.o.scale.setScalar(p.k);
      tmp.o.position.set(p.at[0] - 0.1, p.at[1] + 0.02, p.at[2]);
      tmp.o.updateMatrix();
      rh.current?.setMatrixAt(i, tmp.o.matrix);
    });
    for (const m of [rs.current, rg.current]) if (m?.instanceColor) m.instanceColor.needsUpdate = true;
    if (rh.current) rh.current.instanceMatrix.needsUpdate = true;
  }, [seats, color, tmp, rs, rg, rh]);
  useFrame(({ clock, camera }) => {
    const t = still ? 0.4 : clock.elapsedTime;
    seats.forEach((p, i) => {
      const a = 0.42 * Math.sin(t * 2.3 + p.ph);
      const hop = Math.abs(Math.sin(t * 2.3 + p.ph)) * 0.035;
      tmp.o.position.set(p.at[0], p.at[1] + hop + 0.08, p.at[2]);
      tmp.o.rotation.set(-0.15, 0, a);
      tmp.o.scale.setScalar(p.k);
      tmp.o.updateMatrix();
      rs.current?.setMatrixAt(i, tmp.o.matrix);
      tmp.tip.set(0, 0.28, 0).applyMatrix4(tmp.o.matrix);
      tmp.o.position.copy(tmp.tip);
      // 光は棒に沿って縦に長く
      tmp.o.quaternion.copy(camera.quaternion);
      tmp.o.rotateZ(a);
      tmp.o.scale.set(0.26 * p.k, 0.62 * p.k, 1);
      tmp.o.updateMatrix();
      rg.current?.setMatrixAt(i, tmp.o.matrix);
    });
    for (const m of [rs.current, rg.current]) if (m) m.instanceMatrix.needsUpdate = true;
  });
  return (
    <group key={seats.length}>
      <instancedMesh ref={rh} args={[head, undefined, seats.length]} frustumCulled={false}>
        <meshStandardMaterial color="#0B0912" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={rs} args={[stick, undefined, seats.length]} frustumCulled={false}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </instancedMesh>
      <instancedMesh ref={rg} args={[undefined, undefined, seats.length]} frustumCulled={false} renderOrder={2}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={radialTex()} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

export function LiveStage(props: StageProps) {
  const { color, oshi, still, low } = props;
  const frame = useDisposable(useMemo(() => truss(), []));
  const sky = useMemo(() => {
    const top = new THREE.Color('#06040E');
    const mid = mix('#1C1040', color, 0.28).multiplyScalar(0.55);
    return (d: THREE.Vector3, c: THREE.Color) => void c.copy(top).lerp(mid, Math.exp(-(((d.y - 0.05) / 0.32) ** 2)) * (0.6 + 0.4 * Math.max(0, -d.z)));
  }, [color]);
  const tape = useDisposable(useMemo(() => {
    const g = new THREE.PlaneGeometry(0.5, 2.4, 1, 14);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.3 * Math.sin(p.getY(i) * 3.6));
    g.computeVertexNormals();
    return g;
  }, []));
  const foil = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.2, envMapIntensity: 2.4, emissive: '#4A4668', emissiveIntensity: 0.6, side: THREE.DoubleSide, transparent: true, depthWrite: false }), []));
  return (
    <group>
      <Sky paint={sky} />
      <ambientLight intensity={0.3} />
      <spotLight position={[0, 5.4, 4]} angle={0.6} penumbra={0.8} intensity={1.8} decay={0} color="#FFF3E4" />
      <pointLight position={[-2.4, 3, -0.6]} intensity={1.3} decay={0} distance={5} color={color} />
      <pointLight position={[2.4, 3, -0.6]} intensity={1.3} decay={0} distance={5} color="#FF5CC8" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.24, 0]}>
        <planeGeometry args={[16, 14]} />
        <meshStandardMaterial color="#08060E" roughness={0.5} />
      </mesh>
      <mesh geometry={frame}>
        <meshStandardMaterial color="#D4D0E8" metalness={0.95} roughness={0.25} envMapIntensity={1.4} />
      </mesh>
      {/* 推しを映す大きな画面と、左右の画面 */}
      <group position={photo.at}>
        <Glow at={[0, 0, -0.3]} size={5} color={color} opacity={0.75} />
        <mesh position={[0, 0, -0.06]}>
          <boxGeometry args={[photo.size + 0.14, photo.size + 0.14, 0.1]} />
          <meshStandardMaterial color="#1B1828" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, -0.03]}>
          <boxGeometry args={[photo.size + 0.07, photo.size + 0.07, 0.07]} />
          <meshBasicMaterial color={tone(color, 0.5)} toneMapped={false} />
        </mesh>
        <group position={[0, 0, 0.012]}>
          <Suspense fallback={null}>
            <StagePhoto oshi={oshi} size={photo.size} />
          </Suspense>
        </group>
      </group>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 1.62, 3.59, -2.5]} rotation={[0, -s * 0.42, 0]}>
          <boxGeometry args={[1.3, 0.96, 0.06]} />
          <meshStandardMaterial color="#0D0B16" metalness={0.4} roughness={0.5} />
        </mesh>
      ))}
      <SideScreens {...props} />
      <Beams {...props} />
      <Decks {...props} />
      <Crowd {...props} />
      <group position={[0, 0, -1.3]}>
        <Drift3D geometry={tape} material={foil} count={low ? 12 : 34} size={[0.05, 0.09]} speed={[0.28, 0.46]} still={still} colors={['#E9EDFF', tone(color, 0.35), '#FFD9F2']} seed={41} />
      </group>
    </group>
  );
}
