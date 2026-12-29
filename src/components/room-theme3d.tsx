/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// お部屋アイテム（夜・桜・ステージなど）の、壁の飾りと、降ったり光ったりするもの。壁と床の色は lib/room3d.ts の ROOM_THEMES
import { Suspense, useMemo, useRef, type ComponentType } from 'react';
import * as THREE from 'three';

import { useFrame } from '@/components/gacha3d/gl';
import { radialTex, useTex } from '@/components/gacha3d/kit';
import { RyuseiRoom } from '@/components/room3d-parts/ryusei';
import { SakuraRoom } from '@/components/room3d-parts/sakura';
import { StageRoom3D } from '@/components/room3d-parts/stage';
import type { NeonShape } from '@/components/room3d-parts/lights';
import { ITEM_IMAGES, type ItemImageName } from '@/lib/item-images';

type Side = 'back' | 'left';
/** 壁の飾り。u: 壁に沿った位置（奥の壁は x、左の壁は z）、y: 高さ、s: 大きさ、r: 傾き */
type Deco = { img: ItemImageName; side: Side; u: number; y: number; s: number; r?: number };
type Theme = {
  /** 棚の上のネオンの形 */
  neon: NeonShape;
  wall: Deco[];
  /** 部屋に降る・舞うもの。speed は上向きが正 */
  drift?: { img: ItemImageName; n: number; s: number; speed: number };
  /** SSR・UR: その部屋だけの立体 */
  scene?: ComponentType<{ still: boolean; night: boolean }>;
};

/** 部屋の角のまわりに、大きさを変えて散らす */
const scatter = (imgs: ItemImageName[], spots: [Side, number, number, number, number?][]): Deco[] => spots.map(([side, u, y, s, r], i) => ({ img: imgs[i % imgs.length], side, u, y, s, r }));

// 置ける高さは、額（2.65まで）と電球のガーランド（3.3から）のあいだ。奥の壁は棚の上のネオンと窓を避けて、左奥の角に寄せる
const THEMES: Record<string, Theme> = {
  'room-pink': { neon: 'heart', wall: scatter(['pink_heart'], [['back', -2.55, 2.98, 0.3, 0.2], ['back', -1.75, 3.08, 0.22, -0.2], ['left', -2.4, 3.02, 0.24, -0.1], ['left', -0.35, 2.98, 0.3, 0.2], ['left', 1.45, 3.04, 0.24, -0.2]]) },
  'room-ryusei': { neon: 'moon', wall: [], scene: RyuseiRoom },
  'room-night': {
    neon: 'moon',
    wall: scatter(['glowing_star', 'star'], [['back', -2.55, 3.0, 0.32], ['back', -1.75, 3.1, 0.2], ['left', -2.4, 3.06, 0.22], ['left', -0.35, 2.98, 0.32], ['left', 1.45, 3.05, 0.22]]),
    drift: { img: 'star', n: 6, s: 0.11, speed: 0.08 },
  },
  'room-sakura': { neon: 'flower', wall: [], scene: SakuraRoom },
  'room-stage': { neon: 'star', wall: [], scene: StageRoom3D },
};

/** 棚の上のネオンの形（お部屋アイテムを敷いていなければハート） */
export const neonOf = (id: string | undefined): NeonShape => THEMES[id ?? '']?.neon ?? 'heart';

export function RoomTheme3D({ id, still = false, night = false }: { id: string | undefined; still?: boolean; night?: boolean }) {
  const t = id ? THEMES[id] : undefined;
  if (!t) return null;
  const Scene = t.scene;
  return (
    <Suspense fallback={null}>
      {Scene ? <Scene still={still} night={night} /> : null}
      {t.wall.map((d, i) => (
        <WallDeco key={i} {...d} />
      ))}
      {t.drift ? <Drift {...t.drift} still={still} /> : null}
    </Suspense>
  );
}

function WallDeco({ img, side, u, y, s, r = 0 }: Deco) {
  const tex = useTex(ITEM_IMAGES[img]);
  return (
    <group position={side === 'back' ? [u, y, -2.95] : [-2.95, y, u]} rotation={[0, side === 'back' ? 0 : Math.PI / 2, 0]}>
      {/* 壁に落ちる影をつけて、切り抜きの飾りが浮いて見えるようにする */}
      <mesh position={[0.02, -0.035, -0.035]}>
        <planeGeometry args={[s * 1.5, s * 1.5]} />
        <meshBasicMaterial map={radialTex()} color="#000000" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <mesh rotation={[0, 0, r]}>
        <planeGeometry args={[s, s]} />
        <meshBasicMaterial map={tex} transparent alphaTest={0.05} toneMapped={false} />
      </mesh>
    </group>
  );
}

const TOP = 4.2;

/** ゆっくり降る・昇る小さな絵。いつもカメラの方を向く */
function Drift({ img, n, s, speed, still }: { img: ItemImageName; n: number; s: number; speed: number; still: boolean }) {
  const tex = useTex(ITEM_IMAGES[img]);
  const refs = useRef<(THREE.Sprite | null)[]>([]);
  const seeds = useMemo(() => Array.from({ length: n }, (_, i) => ({ x: -2.6 + ((i * 1.93) % 5), y: ((i * 1.37) % 1) * TOP, z: -2.5 + ((i * 2.71) % 5), p: i * 1.7 })), [n]);
  useFrame(({ clock }) => {
    if (still) return;
    const t = clock.elapsedTime;
    seeds.forEach((d, i) => {
      const m = refs.current[i];
      if (!m) return;
      const y = (((d.y + t * speed) % TOP) + TOP) % TOP;
      m.position.set(d.x + Math.sin(t * 0.7 + d.p) * 0.25, y, d.z);
      // 出るときと消えるときは薄くする
      (m.material as THREE.SpriteMaterial).opacity = Math.min(1, y * 2, (TOP - y) * 2) * 0.9;
    });
  });
  return (
    <>
      {seeds.map((d, i) => (
        <sprite
          key={i}
          renderOrder={2}
          ref={(m) => {
            refs.current[i] = m;
          }}
          position={[d.x, d.y, d.z]}
          scale={[s * (1 + (i % 3) * 0.35), s * (1 + (i % 3) * 0.35), 1]}>
          <spriteMaterial map={tex} transparent opacity={0.9} depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
    </>
  );
}
