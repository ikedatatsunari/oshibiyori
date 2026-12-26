/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// お部屋アイテム（夜・桜・ステージなど）の、壁の飾りと、降ったり光ったりするもの。壁と床の色は lib/room3d.ts の ROOM_THEMES
import { Suspense, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { useFrame } from '@/components/gacha3d/gl';
import { radialTex, useDisposable, useTex } from '@/components/gacha3d/kit';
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
  /** 天井からの光の筋 */
  beams?: string[];
};

/** 部屋の角のまわりに、大きさを変えて散らす */
const scatter = (imgs: ItemImageName[], spots: [Side, number, number, number, number?][]): Deco[] => spots.map(([side, u, y, s, r], i) => ({ img: imgs[i % imgs.length], side, u, y, s, r }));

// 置ける高さは、額（2.65まで）と電球のガーランド（3.3から）のあいだ。奥の壁は棚の上のネオンと窓を避けて、左奥の角に寄せる
const THEMES: Record<string, Theme> = {
  'room-pink': { neon: 'heart', wall: scatter(['pink_heart'], [['back', -2.55, 2.98, 0.3, 0.2], ['back', -1.75, 3.08, 0.22, -0.2], ['left', -2.4, 3.02, 0.24, -0.1], ['left', -0.35, 2.98, 0.3, 0.2], ['left', 1.45, 3.04, 0.24, -0.2]]) },
  'room-ryusei': {
    neon: 'moon',
    wall: scatter(['sparkles'], [['back', -2.5, 3.0, 0.32], ['back', -1.7, 3.1, 0.22], ['left', -2.35, 3.05, 0.24], ['left', -0.4, 2.98, 0.32], ['left', 1.5, 3.05, 0.26]]),
    drift: { img: 'sparkles', n: 7, s: 0.14, speed: 0.12 },
  },
  'room-night': {
    neon: 'moon',
    wall: scatter(['glowing_star', 'star'], [['back', -2.55, 3.0, 0.32], ['back', -1.75, 3.1, 0.2], ['left', -2.4, 3.06, 0.22], ['left', -0.35, 2.98, 0.32], ['left', 1.45, 3.05, 0.22]]),
    drift: { img: 'star', n: 6, s: 0.11, speed: 0.08 },
  },
  'room-sakura': {
    neon: 'flower',
    wall: scatter(['cherry_blossom'], [['back', -2.72, 3.12, 0.42, 0.3], ['back', -2.4, 2.92, 0.28, -0.3], ['back', -1.75, 3.1, 0.22, 0.6], ['left', -2.7, 3.02, 0.36, 0.1], ['left', -2.35, 3.16, 0.24, 0.5], ['left', -0.35, 3.0, 0.3, -0.2], ['left', 1.45, 3.05, 0.26, 0.3]]),
    drift: { img: 'cherry_blossom', n: 14, s: 0.14, speed: -0.28 },
  },
  'room-stage': {
    neon: 'star',
    wall: scatter(['musical_notes', 'sparkles'], [['back', -2.5, 3.0, 0.34, 0.2], ['back', -1.7, 3.1, 0.22], ['left', -2.35, 3.05, 0.26], ['left', -0.4, 2.98, 0.34, 0.2], ['left', 1.5, 3.05, 0.24]]),
    drift: { img: 'sparkles', n: 10, s: 0.14, speed: 0.22 },
    beams: ['#FF5CC8', '#5CC8FF', '#B86BFF'],
  },
};

/** 棚の上のネオンの形（お部屋アイテムを敷いていなければハート） */
export const neonOf = (id: string | undefined): NeonShape => THEMES[id ?? '']?.neon ?? 'heart';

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

/** 光の筋の付け根。棚に飾った物を白くしないよう、棚の前は避ける */
const BEAM_AT: [number, number, number][] = [
  [-2.25, 4.2, -0.3],
  [-1.95, 4.2, -2.1],
  [2.5, 4.2, -2.0],
];

/** 下へいくほど消える筒（加算で重ねるので、黒＝光なし） */
function beamCone(r: number) {
  const g = new THREE.ConeGeometry(r, 4.2, 28, 8, true);
  const p = g.getAttribute('position');
  const cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) cols.fill(Math.max(0, p.getY(i) / 4.2 + 0.5) ** 1.5, i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/** ステージの光の筋。太さのちがう筒を2つ重ねる */
function Beams({ colors, still }: { colors: string[]; still: boolean }) {
  const wide = useDisposable(useMemo(() => beamCone(0.55), []));
  const slim = useDisposable(useMemo(() => beamCone(0.3), []));
  const cones = [wide, slim];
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
          position={BEAM_AT[i % BEAM_AT.length]}
          rotation={[0, 0, (i - 1) * 0.12]}>
          {cones.map((g, k) => (
            <mesh key={k} geometry={g} position={[0, -2.1, 0]} renderOrder={1}>
              <meshBasicMaterial color={c} vertexColors transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}
