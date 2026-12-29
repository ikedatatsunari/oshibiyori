/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 祭壇ステージで共通に使う道具（色の焼き込み・空・推しの写真・光の筋・点で描く星）
import { useMemo, useRef, type ReactNode } from 'react';
import * as THREE from 'three';

import type { StagePlan } from '@/lib/gacha/altar-stage';

import { merge } from '../../room3d-parts/geometry';
import { useFrame } from '../gl';
import { photoSrc3D, type Oshi3D } from '../items3d';
import { aspectOf, circleShape, coverUV, radialTex, roundedRectShape, shapeGeometry, useDisposable, usePicture } from '../kit';

export type V = [number, number, number];
export type StageProps = { color: string; oshi?: Oshi3D; still: boolean; low: boolean };
export { merge };

export const mix = (a: string, b: string, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k);

/** 形に色を焼き込む（1つの材質で、色ちがいの部品をまとめて描くため） */
export function tint(g: THREE.BufferGeometry, paint: THREE.ColorRepresentation | ((p: THREE.Vector3, out: THREE.Color) => void)) {
  const p = g.getAttribute('position');
  const out = new Float32Array(p.count * 3);
  const v = new THREE.Vector3();
  const c = new THREE.Color();
  if (typeof paint !== 'function') c.set(paint);
  for (let i = 0; i < p.count; i++) {
    if (typeof paint === 'function') paint(v.fromBufferAttribute(p, i), c);
    out.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return g;
}

/** 形の点を1つずつ動かす */
export function warp(g: THREE.BufferGeometry, move: (p: THREE.Vector3) => void) {
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    move(v.fromBufferAttribute(p, i));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** なめらかなでこぼこ（-1..1 くらい） */
export const wave3 = (x: number, y: number, z: number) => (Math.sin(x * 1.7 + 1.3 * Math.sin(y * 1.1 + z)) + Math.sin(y * 2.1 + 1.1 * Math.sin(z * 1.4 + x * 0.8) + 2) + Math.sin(z * 1.9 + 1.2 * Math.sin(x * 1.3 + y) + 4)) / 3;

/** まわりを囲む空。どの向きに回しても切れない */
export function Sky({ paint }: { paint: (dir: THREE.Vector3, out: THREE.Color) => void }) {
  const geo = useDisposable(useMemo(() => tint(new THREE.SphereGeometry(1, 72, 48), paint), [paint]));
  return (
    <mesh geometry={geo} position={[0, 1.6, -1]} scale={20} renderOrder={-20} frustumCulled={false}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** 推しの写真。読めないときは推しの色の板（usePicture） */
export function StagePhoto({ oshi, size, round = false }: { oshi?: Oshi3D; size: number; round?: boolean }) {
  const tex = usePicture(photoSrc3D(oshi));
  const geo = useDisposable(useMemo(() => coverUV(shapeGeometry(round ? circleShape(size / 2) : roundedRectShape(size, size, 0.03), 64), aspectOf(tex), 1, 0.55), [tex, size, round]));
  const mat = useDisposable(useMemo(() => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), [tex]));
  return <mesh geometry={geo} material={mat} />;
}

/** にじむ光（いつもカメラを向く） */
export function Glow({ at, size, color, opacity = 0.7 }: { at: V; size: number; color: THREE.ColorRepresentation; opacity?: number }) {
  return (
    <sprite position={at} scale={size} renderOrder={-4}>
      <spriteMaterial map={radialTex()} color={color} transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </sprite>
  );
}

/** 先へいくほど消える光の筒（根もとが原点、下へのびる） */
export function beamGeometry(length: number, r0: number, r1: number) {
  const g = new THREE.CylinderGeometry(r0, r1, length, 24, 10, true).translate(0, -length / 2, 0);
  return tint(g, (p, c) => c.setScalar(Math.max(0, 1 + p.y / length) ** 1.6));
}

/** 小さな星・泡など、点で描く粒。まとめて1回で描く */
export function Points({ list, size, opacity = 1, map = radialTex() }: { list: { at: V; color: THREE.Color }[]; size: number; opacity?: number; map?: THREE.Texture }) {
  const geo = useDisposable(useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((p) => p.at), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap((p) => p.color.toArray()), 3));
    return g;
  }, [list]));
  return (
    <points geometry={geo} renderOrder={-10} frustumCulled={false}>
      <pointsMaterial map={map} size={size} vertexColors transparent opacity={opacity} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </points>
  );
}

/** ゆっくり上下・左右にゆれる入れ物。still のときは動かない */
export function Sway({ at = [0, 0, 0], still, phase = 0, lift = 0, swing = 0, speed = 1, children }: { at?: V; still: boolean; phase?: number; lift?: number; swing?: number; speed?: number; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (still || !ref.current) return;
    const t = clock.elapsedTime * speed + phase;
    ref.current.position.y = at[1] + Math.sin(t) * lift;
    ref.current.rotation.z = Math.sin(t * 0.8 + 1) * swing;
  });
  return (
    <group ref={ref} position={at}>
      {children}
    </group>
  );
}

/** 枠 i の足場と、その上の物を一緒に動かす。横ゆれは段（3つずつ）でそろえる */
export function Moving({ i, move, still, children }: { i: number; move: StagePlan['move']; still: boolean; children: ReactNode }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (still || !move || !ref.current) return;
    const row = Math.floor(i / 3);
    if (move.kind === 'float') ref.current.position.y = Math.sin(clock.elapsedTime * 1.1 + i * 1.7) * move.by;
    else ref.current.position.x = Math.sin(clock.elapsedTime * (0.8 + row * 0.07) + row * 1.4) * move.by * (1 + row * 0.35);
  });
  return <group ref={ref}>{children}</group>;
}

/** 同じ形をたくさん並べる（動かない物）。描くのは1回 */
export function Many({ geometry, material, list }: { geometry: THREE.BufferGeometry; material: THREE.Material; list: { at: V; rot?: V; s?: number | V; color?: THREE.ColorRepresentation }[] }) {
  const set = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return;
    const o = new THREE.Object3D();
    const c = new THREE.Color();
    list.forEach((it, i) => {
      o.position.set(...it.at);
      o.rotation.set(...(it.rot ?? [0, 0, 0]));
      if (Array.isArray(it.s)) o.scale.set(...it.s);
      else o.scale.setScalar(it.s ?? 1);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      if (it.color !== undefined) mesh.setColorAt(i, c.set(it.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };
  return <instancedMesh key={list.length} ref={set} args={[geometry, material, list.length]} frustumCulled={false} />;
}
