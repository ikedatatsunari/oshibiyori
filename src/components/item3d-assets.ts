import type { Frame3DId, LoopShape, Sprite3DId } from '@/lib/item3d';

/** 止まった絵・動く絵。gl は、3Dの部屋に置くための小さい絵（iPhoneの3Dは WebP を読めないので PNG） */
export type Loop3DAsset = LoopShape & { still: number; loop: number };

export const SPRITES: Record<Sprite3DId, Loop3DAsset> = {
  'st-gem': { still: require('../../assets/item3d/st-gem.webp'), loop: require('../../assets/item3d/st-gem-loop.webp'), frames: 36, cols: 6, secs: 3.6 },
  'prop-crystal': { still: require('../../assets/item3d/prop-crystal.webp'), loop: require('../../assets/item3d/prop-crystal-loop.webp'), frames: 36, cols: 6, secs: 4.2 },
  'room-sakura': { still: require('../../assets/item3d/room-sakura.webp'), loop: require('../../assets/item3d/room-sakura-loop.webp'), frames: 36, cols: 6, secs: 4.8 },
};

/** 3Dの部屋に置くときの、小さい動く絵 */
export const ROOM_SHEETS: Partial<Record<string, LoopShape & { src: number }>> = {
  'st-gem': { src: require('../../assets/item3d/st-gem-room.png'), frames: 36, cols: 6, secs: 3.6 },
  'prop-crystal': { src: require('../../assets/item3d/prop-crystal-room.png'), frames: 36, cols: 6, secs: 4.2 },
};

export const FRAMES: Record<Frame3DId, { round: Loop3DAsset; square: Loop3DAsset }> = {
  'frame-gold': {
    round: { still: require('../../assets/item3d/frame-gold-round.webp'), loop: require('../../assets/item3d/frame-gold-round-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    square: { still: require('../../assets/item3d/frame-gold-square.webp'), loop: require('../../assets/item3d/frame-gold-square-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
  },
};

export const HEART: Loop3DAsset = { still: require('../../assets/item3d/fx-heart.webp'), loop: require('../../assets/item3d/fx-heart-loop.webp'), frames: 24, cols: 6, secs: 3.4 };

export const STARRY = {
  sky: require('../../assets/item3d/bg-starry-sky.webp'),
  far: require('../../assets/item3d/bg-starry-cloud-far.webp'),
  near: require('../../assets/item3d/bg-starry-cloud-near.webp'),
  moon: { still: require('../../assets/item3d/bg-starry-moon.webp'), loop: require('../../assets/item3d/bg-starry-moon-loop.webp'), frames: 24, cols: 6, secs: 6 } satisfies Loop3DAsset,
  star: { still: require('../../assets/item3d/bg-starry-star.webp'), loop: require('../../assets/item3d/bg-starry-star-loop.webp'), frames: 24, cols: 6, secs: 5 } satisfies Loop3DAsset,
} as const;
