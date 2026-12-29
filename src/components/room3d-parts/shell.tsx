/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 部屋の入れ物：床・壁紙・腰壁・天井の縁・窓とカーテン・窓からの光
import { useMemo } from 'react';
import * as THREE from 'three';

import { gradientPlane, radialTex, repeatTex, roundedRectShape, useDisposable, useTex } from '../gacha3d/kit';
import { boxes, CEIL, CORNER, DADO, drape, litWall, SPAN, type BoxSpec } from './geometry';
import type { RoomLook } from './look';
import { roomGold } from './gold';

const MID = CORNER + SPAN / 2;
/** 窓の真ん中（奥の壁）と大きさ */
const WIN = { x: 1.78, y: 2.05, w: 1.36, h: 1.5 };

/** 左の壁の向き（奥の壁の板を、角を合わせて手前へ回す） */
const LEFT: [number, number, number] = [0, -Math.PI / 2, 0];

/** 壁2面。明かりは色として焼き込んである。below: 床に映る分（上下を逆にして床の下に置く） */
export function Walls({ look, accent }: { look: RoomLook; accent: string }) {
  const paper = useTex(require('../../../assets/room3d/wallpaper.jpg'));
  const lamp = { glow: accent, glowPower: look.night ? 0.3 * look.glow : 0.05 };
  const { wall, wallLevel, paint, night } = look;
  const upper = useDisposable(useMemo(() => litWall(DADO, CEIL, { color: wall, level: wallLevel, ...lamp }), [wall, wallLevel, accent, night, look.glow])); // eslint-disable-line react-hooks/exhaustive-deps -- lamp は accent と night で決まる
  const lower = useDisposable(useMemo(() => litWall(0, DADO, { color: paint, level: night ? 0.62 : 0.95, glow: accent, glowPower: night ? 0.12 : 0.02 }), [paint, night, accent]));
  const mat = useDisposable(useMemo(() => new THREE.MeshBasicMaterial({ map: repeatTex(paper, 1), vertexColors: true, toneMapped: false, side: THREE.DoubleSide }), [paper]), true);
  const flat = useDisposable(useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide }), []));
  return (
    <group position={[CORNER, 0, CORNER]}>
      <mesh geometry={upper} material={mat} />
      <mesh geometry={lower} material={flat} />
      <group rotation={LEFT}>
        <mesh geometry={upper} material={mat} />
        <mesh geometry={lower} material={flat} />
      </group>
    </group>
  );
}

/** 腰壁の枠・見切り・幅木・天井の縁を、1面分まとめた形（角から横へ伸びる） */
function trimSpecs(): { paint: BoxSpec[]; gold: BoxSpec[] } {
  const paint: BoxSpec[] = [
    { size: [SPAN, 0.15, 0.05], at: [SPAN / 2, 0.075, 0.025] },
    { size: [SPAN, 0.03, 0.075], at: [SPAN / 2, 0.155, 0.03] },
    { size: [SPAN, 0.06, 0.07], at: [SPAN / 2, DADO, 0.035] },
    { size: [SPAN, 0.16, 0.09], at: [SPAN / 2, CEIL - 0.08, 0.045] },
    { size: [SPAN, 0.07, 0.17], at: [SPAN / 2, CEIL - 0.03, 0.085] },
  ];
  // 腰壁の四角い枠
  for (let x = 0.62; x < 9; x += 1.04) {
    for (const y of [0.29, 0.85]) paint.push({ size: [0.84, 0.028, 0.022], at: [x, y, 0.011] });
    for (const s of [-1, 1]) paint.push({ size: [0.028, 0.56, 0.022], at: [x + s * 0.406, 0.57, 0.011] });
  }
  const gold: BoxSpec[] = [
    { size: [SPAN, 0.014, 0.014], at: [SPAN / 2, DADO + 0.036, 0.062] },
    { size: [SPAN, 0.018, 0.014], at: [SPAN / 2, CEIL - 0.175, 0.052] },
  ];
  // 壁に付く裏と、部屋の外になる両はしは描かない
  const seen = (b: BoxSpec): BoxSpec => ({ ...b, hide: b.size[0] === SPAN ? ['-z', '+x', '-x'] : ['-z'] });
  return { paint: paint.map(seen), gold: gold.map(seen) };
}

export function Trims({ look }: { look: RoomLook }) {
  const specs = useMemo(() => trimSpecs(), []);
  const paint = useDisposable(useMemo(() => boxes(specs.paint), [specs]));
  const gold = useDisposable(useMemo(() => boxes(specs.gold), [specs]));
  const paintMat = useDisposable(useMemo(() => new THREE.MeshStandardMaterial({ color: look.paint, roughness: 0.45, envMapIntensity: 0.6 }), [look.paint]));
  const goldMat = useDisposable(useMemo(() => roomGold(), []));
  // 左の壁は、奥の壁の形を角で折り返す
  return (
    <group position={[CORNER, 0, CORNER]}>
      <mesh geometry={paint} material={paintMat} />
      <mesh geometry={gold} material={goldMat} />
      <group rotation={[0, -Math.PI / 2, 0]} scale={[1, 1, -1]}>
        <mesh geometry={paint} material={paintMat} />
        <mesh geometry={gold} material={goldMat} />
      </group>
      <mesh position={[SPAN / 2, CEIL, SPAN / 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[SPAN, SPAN]} />
        <meshBasicMaterial color={look.ceiling} toneMapped={false} />
      </mesh>
    </group>
  );
}

const PATTERN = {
  plank: { src: require('../../../assets/room3d/floor-plank.jpg') as number, tile: 2.6 },
  herringbone: { src: require('../../../assets/room3d/floor-herringbone.jpg') as number, tile: 2.2 },
};

/** つやのある木の床。少し透けていて、下に置いた「逆さの部屋」が映り込みに見える */
export function Floor({ look, reflect }: { look: RoomLook; /** 下に「逆さの部屋」があるとき true */ reflect: boolean }) {
  const { color, pattern, roughness, opacity } = look.floor;
  const { src, tile } = PATTERN[pattern];
  const tex = useTex(src);
  const mat = useDisposable(
    useMemo(() => {
      const map = repeatTex(tex, SPAN / tile);
      return new THREE.MeshStandardMaterial({ map, color: new THREE.Color(color).multiplyScalar(1.12), roughness, metalness: 0, transparent: reflect, opacity: reflect ? opacity : 1, envMapIntensity: 0.7 });
    }, [tex, tile, color, roughness, opacity, reflect]),
    true,
  );
  const edge = useDisposable(useMemo(() => gradientPlane(SPAN, 0.9, '#000000', '#000000', look.night ? 0.5 : 0.26, 0), [look.night]));
  return (
    <group>
      <mesh material={mat} position={[MID, 0, MID]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-10}>
        <planeGeometry args={[SPAN, SPAN]} />
      </mesh>
      {/* 壁ぎわの陰 */}
      <mesh geometry={edge} position={[MID, 0.003, CORNER + 0.45]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-9}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} />
      </mesh>
      <mesh geometry={edge} position={[CORNER + 0.45, 0.004, MID]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} renderOrder={-9}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} />
      </mesh>
    </group>
  );
}

/** 窓（外の景色・枠・ガラスの光）とカーテン */
export function Window({ look, accent }: { look: RoomLook; accent: string }) {
  const view = useTex(look.night ? require('../../../assets/room3d/view-night.jpg') : require('../../../assets/room3d/view-day.jpg'));
  const { w, h } = WIN;
  const frame = useDisposable(
    useMemo(
      () =>
        boxes([
          { size: [w + 0.2, 0.1, 0.1], at: [0, h / 2 + 0.05, 0.03], round: 0.02 },
          { size: [w + 0.34, 0.07, 0.24], at: [0, -h / 2 - 0.035, 0.09], round: 0.025 },
          { size: [0.1, h + 0.1, 0.1], at: [-w / 2 - 0.05, 0, 0.03], round: 0.02 },
          { size: [0.1, h + 0.1, 0.1], at: [w / 2 + 0.05, 0, 0.03], round: 0.02 },
          { size: [0.05, h, 0.05], at: [0, 0, 0.02] },
          { size: [w, 0.04, 0.045], at: [0, h * 0.16, 0.02] },
        ]),
      [w, h],
    ),
  );
  const cloth = useDisposable(useMemo(() => drape(0.62, 2.86, 6), []));
  const clothMat = useDisposable(
    useMemo(
      () => new THREE.MeshPhysicalMaterial({ color: look.fabric, roughness: 0.85, sheen: 0.8, sheenRoughness: 0.4, sheenColor: new THREE.Color(accent).lerp(new THREE.Color('#FFFFFF'), 0.4), side: THREE.DoubleSide, envMapIntensity: 0.3 }),
      [look.fabric, accent],
    ),
  );
  const gold = useDisposable(useMemo(() => roomGold(), []));
  return (
    <group position={[WIN.x, WIN.y, CORNER + 0.02]}>
      <mesh position={[0, 0, 0.004]}>
        <planeGeometry args={[w * 3, h * 2.4]} />
        <meshBasicMaterial map={radialTex()} color={look.night ? '#8FA6FF' : '#FFF6DC'} transparent opacity={look.night ? 0.4 : 0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0, 0.01]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={view} toneMapped={false} />
      </mesh>
      <mesh geometry={frame}>
        <meshStandardMaterial color={look.night ? look.paint : '#FFFFFF'} roughness={0.4} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={cloth} material={clothMat} position={[s * 0.86 + (s < 0 ? 0.1 : 0), -0.42, 0.2]} />
      ))}
      <mesh material={gold} position={[0, 1.03, 0.2]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.022, 0.022, 2.5, 8]} />
      </mesh>
      {[-1.27, 1.27].map((x) => (
        <mesh key={x} material={gold} position={[x, 1.03, 0.2]}>
          <sphereGeometry args={[0.045, 12, 8]} />
        </mesh>
      ))}
    </group>
  );
}

/** 窓から床に落ちる光（昼は日ざし、夜は月明かり） */
export function WindowLight({ night }: { night: boolean }) {
  const panes = useDisposable(
    useMemo(() => {
      const shapes: THREE.Shape[] = [];
      for (const [x, y, w, h] of [
        [-0.35, 0.62, 0.6, 1.1],
        [0.35, 0.62, 0.6, 1.1],
        [-0.35, -0.42, 0.6, 0.84],
        [0.35, -0.42, 0.6, 0.84],
      ]) {
        const s = roundedRectShape(w, h, 0.05);
        // 窓の外の低い日で、部屋の左手前へ斜めにのびる
        const pts = s.getPoints(4).map((p) => new THREE.Vector2(p.x + x + (p.y + y) * 0.55, p.y + y));
        shapes.push(new THREE.Shape(pts));
      }
      return new THREE.ShapeGeometry(shapes);
    }, []),
  );
  return (
    <mesh geometry={panes} position={[0.98, 0.03, -0.75]} rotation={[-Math.PI / 2, 0, 0]}>
      <meshBasicMaterial color={night ? '#7D92FF' : '#FFE9B8'} transparent opacity={night ? 0.07 : 0.2} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
