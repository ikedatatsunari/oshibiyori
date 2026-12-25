/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// お部屋アイテム（夜・桜・ステージなど）の、壁の飾りと、降ったり光ったりするもの。壁と床の色は lib/room3d.ts の ROOM_THEMES
import { Suspense, use, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { loadTexture, useFrame } from '@/components/gacha3d/gl';
import { ITEM_IMAGES, type ItemImageName } from '@/lib/item-images';

type Side = 'back' | 'left';
/** 壁の飾り。u: 壁に沿った位置（奥の壁は x、左の壁は z）、y: 高さ、s: 大きさ、r: 傾き */
type Deco = { img: ItemImageName; side: Side; u: number; y: number; s: number; r?: number };
type Theme = {
  wall: Deco[];
  /** 部屋に降る・舞うもの。speed は上向きが正 */
  drift?: { img: ItemImageName; n: number; s: number; speed: number };
  /** 天井からの光の筋 */
  beams?: string[];
};

/** 部屋の角のまわりに、大きさを変えて散らす */
const scatter = (imgs: ItemImageName[], spots: [Side, number, number, number, number?][]): Deco[] => spots.map(([side, u, y, s, r], i) => ({ img: imgs[i % imgs.length], side, u, y, s, r }));

const THEMES: Record<string, Theme> = {
  'room-pink': { wall: scatter(['pink_heart'], [['back', -2.2, 3.7, 0.4, 0.2], ['back', -0.6, 3.9, 0.28, -0.2], ['back', 1.2, 3.65, 0.36, 0.1], ['left', -1.6, 3.8, 0.3, -0.1], ['left', 0.4, 3.65, 0.4, 0.2], ['left', 2, 3.9, 0.3, -0.2]]) },
  'room-ryusei': {
    wall: [{ img: 'crescent_moon', side: 'back', u: -1.7, y: 3.85, s: 0.75, r: 0.2 }, ...scatter(['sparkles'], [['back', 0.1, 3.9, 0.34], ['back', 1.6, 3.6, 0.42], ['left', -1.2, 3.75, 0.36], ['left', 0.7, 3.95, 0.44], ['left', 2.2, 3.6, 0.3]])],
    drift: { img: 'sparkles', n: 7, s: 0.16, speed: 0.12 },
  },
  'room-night': {
    wall: [{ img: 'crescent_moon', side: 'back', u: 0.7, y: 3.9, s: 0.85, r: -0.2 }, ...scatter(['star', 'glowing_star'], [['back', -2.2, 3.85, 0.26], ['back', -1.1, 3.65, 0.34], ['back', 2.3, 3.7, 0.28], ['left', -1.7, 3.7, 0.36], ['left', -0.3, 3.95, 0.24], ['left', 1, 3.65, 0.32], ['left', 2.3, 3.9, 0.26]])],
    drift: { img: 'star', n: 6, s: 0.12, speed: 0.08 },
  },
  'room-sakura': {
    wall: scatter(['cherry_blossom'], [['back', -2.6, 3.95, 0.7, 0.3], ['back', -2, 3.7, 0.5, -0.3], ['back', -1.5, 4, 0.42, 0.6], ['back', 0.4, 3.75, 0.36, 0.2], ['back', 2.4, 3.8, 0.5, -0.4], ['left', -2.3, 3.8, 0.6, 0.1], ['left', -1.6, 4, 0.44, 0.5], ['left', 0.6, 3.75, 0.4, -0.2], ['left', 2, 3.95, 0.54, 0.3]]),
    drift: { img: 'cherry_blossom', n: 14, s: 0.16, speed: -0.28 },
  },
  'room-stage': {
    wall: [{ img: 'microphone', side: 'back', u: -1.8, y: 3.8, s: 0.62, r: -0.3 }, ...scatter(['musical_notes', 'sparkles'], [['back', -0.4, 3.75, 0.4, 0.2], ['back', 1, 3.95, 0.34], ['back', 2.3, 3.65, 0.44, -0.2], ['left', -1.4, 3.75, 0.4], ['left', 0.2, 3.95, 0.36, 0.2], ['left', 1.8, 3.7, 0.42]])],
    drift: { img: 'sparkles', n: 10, s: 0.16, speed: 0.22 },
    beams: ['#FF5CC8', '#5CC8FF', '#B86BFF'],
  },
};

const cache = new Map<ItemImageName, Promise<THREE.Texture>>();
function useItemTex(name: ItemImageName): THREE.Texture {
  let p = cache.get(name);
  if (!p) {
    p = loadTexture(ITEM_IMAGES[name]);
    cache.set(name, p);
  }
  return use(p);
}

export function RoomTheme3D({ id, still = false }: { id: string | undefined; still?: boolean }) {
  const t = id ? THEMES[id] : undefined;
  if (!t) return null;
  return (
    <Suspense fallback={null}>
      {t.wall.map((d, i) => (
        <WallDeco key={i} {...d} />
      ))}
      {t.beams ? <Beams colors={t.beams} still={still} /> : null}
      {t.drift ? <Drift {...t.drift} still={still} /> : null}
    </Suspense>
  );
}

function WallDeco({ img, side, u, y, s, r = 0 }: Deco) {
  const tex = useItemTex(img);
  return (
    <group position={side === 'back' ? [u, y, -2.95] : [-2.95, y, u]} rotation={[0, side === 'back' ? 0 : Math.PI / 2, 0]}>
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
  const tex = useItemTex(img);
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

/** ステージの光の筋。太さのちがう筒を2つ重ねる */
function Beams({ colors, still }: { colors: string[]; still: boolean }) {
  const refs = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    if (still) return;
    refs.current.forEach((g, i) => {
      if (g) g.rotation.z = Math.sin(clock.elapsedTime * 0.5 + i * 2) * 0.14 + (i - 1) * 0.12;
    });
  });
  return (
    <>
      {colors.map((c, i) => (
        <group
          key={c}
          ref={(g) => {
            refs.current[i] = g;
          }}
          position={[-1.6 + i * 1.6, 4.4, -1.7]}
          rotation={[0, 0, (i - 1) * 0.12]}>
          {[0.55, 0.3].map((r) => (
            <mesh key={r} position={[0, -2.1, 0]} renderOrder={4}>
              <coneGeometry args={[r, 4.2, 24, 1, true]} />
              <meshBasicMaterial color={c} transparent opacity={0.13} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}
