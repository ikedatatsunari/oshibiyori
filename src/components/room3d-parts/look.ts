// 壁と床の選び方から、部屋全体の色と明かりを決める
import * as THREE from 'three';

import { FLOORS } from '@/lib/room3d';
import { tone } from '@/components/gacha/items';
import type { Room3D } from '@/lib/types';

export type RoomLook = {
  night: boolean;
  wall: string;
  wallLevel: number;
  /** 天井 */
  ceiling: string;
  /** 電飾・ネオンのにじみの強さ（明るい壁では白く飛ぶので弱める） */
  glow: number;
  /** 腰壁・窓枠・幅木の塗り */
  paint: string;
  floor: { color: string; pattern: 'plank' | 'herringbone'; roughness: number; bump: number; opacity: number };
  wood: string;
  /** 棚の背板 */
  back: string;
  fabric: string;
  rug: string;
  bg: string;
  light: { ambient: number; sky: number; key: number; keyColor: string; env: number };
};

/** 暗い壁か（お部屋アイテムの壁の色にも使えるよう、色の明るさで決める） */
function isDark(hex: string) {
  return new THREE.Color(hex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.4;
}

/** 暗い壁か夜の床なら夜の部屋（電飾と間接照明が主役）、それ以外は昼の部屋（窓からの日ざし） */
export function roomLook(room: Pick<Room3D, 'wall' | 'floor'>, accent: string): RoomLook {
  const floor = (FLOORS.find((f) => f.id === room.floor) ?? FLOORS[0]).color;
  const darkWall = isDark(room.wall);
  const night = darkWall || room.floor === 'night';
  const nightFloor = room.floor === 'night';
  return {
    night,
    wall: room.wall,
    ceiling: darkWall ? tone(room.wall, 0.1) : night ? tone(room.wall, -0.45) : '#FFFFFF',
    glow: darkWall ? 1 : night ? 0.5 : 0.36,
    wallLevel: darkWall ? 1.15 : night ? 0.62 : 1.0,
    paint: darkWall ? tone(room.wall, 0.14) : night ? tone(room.wall, 0.35) : '#FFFFFF',
    floor: {
      // ピンクの床は、部屋の明かりで白く飛ばない濃さにする
      color: room.floor === 'pink' ? '#EFA3BF' : floor,
      pattern: room.floor === 'pink' || nightFloor ? 'herringbone' : 'plank',
      roughness: nightFloor ? 0.3 : 0.34,
      bump: nightFloor ? 0.2 : 0.6,
      opacity: nightFloor ? 0.8 : 0.88,
    },
    wood: night ? '#7A5443' : '#DDB282',
    back: night ? tone(accent, -0.5) : tone(accent, 0.72),
    fabric: night ? tone(accent, -0.42) : tone(accent, 0.3),
    rug: night ? tone(accent, -0.32) : tone(accent, 0.18),
    bg: night ? '#080A16' : '#FBEFF4',
    light: night ? { ambient: 0.4, sky: 0.45, key: 1.0, keyColor: '#FFE7CC', env: 0.5 } : { ambient: 0.85, sky: 0.8, key: 1.7, keyColor: '#FFF3E2', env: 0.75 },
  };
}
