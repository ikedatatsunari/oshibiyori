/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 家具：ライトつきの飾り棚・机・じゅうたん。置き場所（lib/room3d.ts の SLOTS）の高さと合わせてある
import { useMemo } from 'react';
import * as THREE from 'three';

import { tone } from '../gacha/items';
import { gradientPlane, radialTex, repeatTex, SoftShadow, useDisposable, useTex } from '../gacha3d/kit';
import { boxes, merge } from './geometry';
import type { RoomLook } from './look';
import { roomGold } from './gold';

/** 棚板の中心の高さ（天板をふくむ） */
const BOARDS = [0.6, 1.3, 2.0, 2.7];
const SHELF_Z = -2.65;
const DESK: [number, number, number] = [2.15, 0, 0.65];

export function useWood(color: string) {
  const grain = useTex(require('../../../assets/room3d/wood.jpg'));
  return useDisposable(
    useMemo(() => {
      const map = repeatTex(grain, 1);
      return new THREE.MeshPhysicalMaterial({ map, color, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25, envMapIntensity: 0.6 });
    }, [grain, color]),
    true,
  );
}

function shelfGeometry() {
  const wood = boxes([
    ...[-1.16, 1.16].map((x) => ({ size: [0.08, 2.7, 0.5] as [number, number, number], at: [x, 1.35, 0] as [number, number, number], grain: 'y' as const, round: 0.015 })),
    ...BOARDS.slice(0, 3).map((y) => ({ size: [2.28, 0.05, 0.5] as [number, number, number], at: [0, y, 0] as [number, number, number], round: 0.012 })),
    // 天板と台輪は少し張り出す
    { size: [2.5, 0.07, 0.58], at: [0, 2.71, 0.02], round: 0.025 },
    { size: [2.46, 0.09, 0.54], at: [0, 0.045, 0.01], round: 0.015 },
    // 下の引き戸2枚
    { size: [1.1, 0.45, 0.04], at: [-0.565, 0.335, 0.235], round: 0.012 },
    { size: [1.1, 0.45, 0.04], at: [0.565, 0.335, 0.235], round: 0.012 },
    ...[-0.565, 0.565].flatMap((x) => [
      { size: [0.9, 0.022, 0.014] as [number, number, number], at: [x, 0.47, 0.258] as [number, number, number] },
      { size: [0.9, 0.022, 0.014] as [number, number, number], at: [x, 0.2, 0.258] as [number, number, number] },
      { size: [0.022, 0.29, 0.014] as [number, number, number], at: [x - 0.44, 0.335, 0.258] as [number, number, number], grain: 'y' as const },
      { size: [0.022, 0.29, 0.014] as [number, number, number], at: [x + 0.44, 0.335, 0.258] as [number, number, number], grain: 'y' as const },
    ]),
  ]);
  const gold = merge([
    boxes([
      ...BOARDS.slice(0, 3).map((y) => ({ size: [2.24, 0.016, 0.012] as [number, number, number], at: [0, y, 0.253] as [number, number, number] })),
      { size: [2.5, 0.016, 0.012], at: [0, 2.69, 0.314] },
    ]),
    ...[-0.08, 0.08].map((x) => new THREE.SphereGeometry(0.026, 14, 10).translate(x, 0.335, 0.285)),
  ]);
  const leds = boxes(BOARDS.slice(1).map((y) => ({ size: [2.2, 0.012, 0.02] as [number, number, number], at: [0, y - 0.034, 0.2] as [number, number, number] })));
  return { wood, gold, leds };
}

/** ライトつきの飾り棚。背板は推し色の布、棚板の下の明かりが飾った物を照らす */
export function Shelf({ look, accent, mirrored = false }: { look: RoomLook; accent: string; mirrored?: boolean }) {
  const geo = useMemo(() => shelfGeometry(), []);
  useDisposable(geo.wood);
  useDisposable(geo.gold);
  useDisposable(geo.leds);
  const wood = useWood(look.wood);
  const gold = useDisposable(useMemo(() => roomGold(), []));
  // 棚の1段の背板：上（明かりのそば）が明るく、下へ暗くなる
  const back = useDisposable(useMemo(() => gradientPlane(2.24, 0.66, tone(look.back, look.night ? 0.42 : 0.3), tone(look.back, look.night ? -0.35 : -0.08)), [look.back, look.night]));
  const warm = look.night ? '#FFE0A8' : '#FFF4DA';
  return (
    <group position={[0, 0, SHELF_Z]}>
      <mesh geometry={geo.wood} material={wood} />
      <mesh geometry={geo.gold} material={gold} />
      <mesh geometry={geo.leds}>
        <meshBasicMaterial color="#FFF3D6" toneMapped={false} />
      </mesh>
      {BOARDS.slice(0, 3).map((y) => (
        <group key={y} position={[0, y + 0.35, 0]}>
          <mesh geometry={back} position={[0, 0, -0.235]}>
            <meshBasicMaterial vertexColors toneMapped={false} />
          </mesh>
          {mirrored ? null : (
            <>
              {/* 背板と棚板に広がる明かり */}
              <mesh position={[0, 0.16, -0.225]}>
                <planeGeometry args={[2.6, 0.62]} />
                <meshBasicMaterial map={radialTex()} color={warm} transparent opacity={look.night ? 0.5 : 0.35} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
              <mesh position={[0, -0.322, 0.02]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[2.4, 0.5]} />
                <meshBasicMaterial map={radialTex()} color={warm} transparent opacity={look.night ? 0.42 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </>
          )}
        </group>
      ))}
      {mirrored ? null : <SoftShadow w={3.3} d={1.5} pos={[0.05, 0.005, 0.28]} opacity={look.night ? 0.75 : 0.4} />}
    </group>
  );
}

function deskGeometry() {
  const leg = (x: number, z: number) => {
    const g = new THREE.CylinderGeometry(0.036, 0.02, 0.7, 16);
    g.rotateZ(x > 0 ? 0.07 : -0.07);
    g.rotateX(z > 0 ? -0.07 : 0.07);
    return g.translate(x * 1.05, 0.37, z * 1.02);
  };
  const corners = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => [sx * 0.31, sz * 0.7] as const));
  const wood = merge([
    boxes([
      { size: [0.86, 0.055, 1.76], at: [0, 0.777, 0], grain: 'z', round: 0.026 },
      { size: [0.7, 0.12, 1.5], at: [0, 0.695, 0], grain: 'z', round: 0.012 },
    ]),
    ...corners.map(([x, z]) => leg(x, z)),
  ]);
  const gold = merge([
    ...corners.map(([x, z]) => new THREE.CylinderGeometry(0.026, 0.02, 0.09, 16).translate(x * 1.05 + Math.sign(x) * 0.022, 0.05, z * 1.02 + Math.sign(z) * 0.022)),
    // 引き出しのつまみ（手前と右）
    ...[-0.38, 0.38].map((z) => new THREE.SphereGeometry(0.022, 14, 10).translate(0.372, 0.695, z)),
    boxes([
      { size: [0.012, 0.012, 1.44], at: [0.352, 0.642, 0] },
      { size: [0.012, 0.09, 0.012], at: [0.352, 0.695, 0] },
    ]),
  ]);
  return { wood, gold };
}

/** 丸い角の机。推し色のランナーを敷く */
export function Desk({ look, accent, mirrored = false }: { look: RoomLook; accent: string; mirrored?: boolean }) {
  const geo = useMemo(() => deskGeometry(), []);
  useDisposable(geo.wood);
  useDisposable(geo.gold);
  const wood = useWood(look.wood);
  const gold = useDisposable(useMemo(() => roomGold(), []));
  return (
    <group position={DESK}>
      <mesh geometry={geo.wood} material={wood} />
      <mesh geometry={geo.gold} material={gold} />
      {mirrored ? null : (
        <>
          <mesh position={[0, 0.8065, 0]}>
            <boxGeometry args={[0.5, 0.005, 1.5]} />
            <meshPhysicalMaterial color={look.fabric} roughness={0.8} sheen={0.7} sheenColor={tone(accent, 0.4)} envMapIntensity={0.3} />
          </mesh>
          {[-0.235, 0.235].map((x) => (
            <mesh key={x} material={gold} position={[x, 0.8095, 0]}>
              <boxGeometry args={[0.012, 0.002, 1.5]} />
            </mesh>
          ))}
          <SoftShadow w={1.9} d={2.7} pos={[0, 0.026, 0]} opacity={look.night ? 0.7 : 0.38} />
        </>
      )}
    </group>
  );
}

/** 毛足のある丸いじゅうたん（真ん中は床・まん中の置き場所） */
export function Rug({ look }: { look: RoomLook }) {
  const tex = useTex(require('../../../assets/room3d/rug.jpg'));
  const mat = useDisposable(
    useMemo(
      () => new THREE.MeshPhysicalMaterial({ map: tex, bumpMap: tex, bumpScale: 1.6, color: new THREE.Color(look.rug).multiplyScalar(1.35), roughness: 1, sheen: 0.6, sheenRoughness: 0.6, sheenColor: new THREE.Color(tone(look.rug, 0.5)), envMapIntensity: 0.25 }),
      [tex, look.rug],
    ),
  );
  return (
    <group position={[0.2, 0, 0.6]}>
      <SoftShadow w={3.7} d={3.7} pos={[0, 0.005, 0]} opacity={look.night ? 0.8 : 0.45} />
      <mesh material={mat} position={[0, 0.0195, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.45, 72]} />
      </mesh>
      <mesh position={[0, 0.01, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 1, 0.7]}>
        <torusGeometry args={[1.45, 0.014, 6, 72]} />
        <meshStandardMaterial color={tone(look.rug, 0.45)} roughness={1} />
      </mesh>
    </group>
  );
}
