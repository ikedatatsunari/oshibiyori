import type { Back3DId, Frame3DId, LoopShape, Sprite3DId } from '@/lib/item3d';

/** 止まった絵・動く絵 */
export type Loop3DAsset = LoopShape & { still: number; loop: number; /** 光だけの、もともと透けている絵 */ glow?: boolean };

export const SPRITES: Record<Sprite3DId, Loop3DAsset> = {
  'st-gem': { still: require('../../assets/item3d/st-gem.webp'), loop: require('../../assets/item3d/st-gem-loop.webp'), frames: 36, cols: 6, secs: 3.6 },
  'st-ryusei': { still: require('../../assets/item3d/st-ryusei.webp'), loop: require('../../assets/item3d/st-ryusei-loop.webp'), frames: 36, cols: 6, secs: 5 },
  'st-unicorn': { still: require('../../assets/item3d/st-unicorn.webp'), loop: require('../../assets/item3d/st-unicorn-loop.webp'), frames: 36, cols: 6, secs: 4.8 },
  'st-trophy': { still: require('../../assets/item3d/st-trophy.webp'), loop: require('../../assets/item3d/st-trophy-loop.webp'), frames: 30, cols: 6, secs: 4.2 },
  'st-planet': { still: require('../../assets/item3d/st-planet.webp'), loop: require('../../assets/item3d/st-planet-loop.webp'), frames: 36, cols: 6, secs: 5 },
  'st-rocket': { still: require('../../assets/item3d/st-rocket.webp'), loop: require('../../assets/item3d/st-rocket-loop.webp'), frames: 36, cols: 6, secs: 3.6 },
  'st-medal': { still: require('../../assets/item3d/st-medal.webp'), loop: require('../../assets/item3d/st-medal-loop.webp'), frames: 30, cols: 6, secs: 4.2 },
  'prop-crystal': { still: require('../../assets/item3d/prop-crystal.webp'), loop: require('../../assets/item3d/prop-crystal-loop.webp'), frames: 36, cols: 6, secs: 4.2 },
  'prop-guitar': { still: require('../../assets/item3d/prop-guitar.webp'), loop: require('../../assets/item3d/prop-guitar-loop.webp'), frames: 36, cols: 6, secs: 5 },
  'prop-flowers': { still: require('../../assets/item3d/prop-flowers.webp'), loop: require('../../assets/item3d/prop-flowers-loop.webp'), frames: 36, cols: 6, secs: 5 },
  'room-sakura': { still: require('../../assets/item3d/room-sakura.webp'), loop: require('../../assets/item3d/room-sakura-loop.webp'), frames: 36, cols: 6, secs: 4.8 },
  'room-ryusei': { still: require('../../assets/item3d/room-ryusei.webp'), loop: require('../../assets/item3d/room-ryusei-loop.webp'), frames: 36, cols: 6, secs: 5 },
  'room-stage': { still: require('../../assets/item3d/room-stage.webp'), loop: require('../../assets/item3d/room-stage-loop.webp'), frames: 36, cols: 6, secs: 4.8 },
};

/** 3Dの部屋に置くときの、小さい動く絵（iPhoneの3Dは WebP を読めないので PNG） */
export const ROOM_SHEETS: Partial<Record<string, LoopShape & { src: number }>> = {
  'st-gem': { src: require('../../assets/item3d/st-gem-room.png'), frames: 36, cols: 6, secs: 3.6 },
  'st-ryusei': { src: require('../../assets/item3d/st-ryusei-room.png'), frames: 36, cols: 6, secs: 5 },
  'st-unicorn': { src: require('../../assets/item3d/st-unicorn-room.png'), frames: 36, cols: 6, secs: 4.8 },
  'st-trophy': { src: require('../../assets/item3d/st-trophy-room.png'), frames: 30, cols: 6, secs: 4.2 },
  'st-planet': { src: require('../../assets/item3d/st-planet-room.png'), frames: 36, cols: 6, secs: 5 },
  'st-rocket': { src: require('../../assets/item3d/st-rocket-room.png'), frames: 36, cols: 6, secs: 3.6 },
  'st-medal': { src: require('../../assets/item3d/st-medal-room.png'), frames: 30, cols: 6, secs: 4.2 },
  'prop-crystal': { src: require('../../assets/item3d/prop-crystal-room.png'), frames: 36, cols: 6, secs: 4.2 },
  'prop-guitar': { src: require('../../assets/item3d/prop-guitar-room.png'), frames: 36, cols: 6, secs: 5 },
  'prop-flowers': { src: require('../../assets/item3d/prop-flowers-room.png'), frames: 36, cols: 6, secs: 5 },
};

/** 額の絵と、写真のすき間からのぞく地の色 */
export const FRAMES: Record<Frame3DId, { round: Loop3DAsset; square: Loop3DAsset; back: string }> = {
  'frame-gold': {
    round: { still: require('../../assets/item3d/frame-gold-round.webp'), loop: require('../../assets/item3d/frame-gold-round-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    square: { still: require('../../assets/item3d/frame-gold-square.webp'), loop: require('../../assets/item3d/frame-gold-square-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    back: '#8A6420',
  },
  'frame-ryusei': {
    round: { still: require('../../assets/item3d/frame-ryusei-round.webp'), loop: require('../../assets/item3d/frame-ryusei-round-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    square: { still: require('../../assets/item3d/frame-ryusei-square.webp'), loop: require('../../assets/item3d/frame-ryusei-square-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    back: '#0A1A52',
  },
  'frame-flower': {
    round: { still: require('../../assets/item3d/frame-flower-round.webp'), loop: require('../../assets/item3d/frame-flower-round-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    square: { still: require('../../assets/item3d/frame-flower-square.webp'), loop: require('../../assets/item3d/frame-flower-square-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    back: '#E8A9BE',
  },
  'frame-rainbow': {
    round: { still: require('../../assets/item3d/frame-rainbow-round.webp'), loop: require('../../assets/item3d/frame-rainbow-round-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    square: { still: require('../../assets/item3d/frame-rainbow-square.webp'), loop: require('../../assets/item3d/frame-rainbow-square-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    back: '#D9A6C8',
  },
  'frame-crystal': {
    round: { still: require('../../assets/item3d/frame-crystal-round.webp'), loop: require('../../assets/item3d/frame-crystal-round-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    square: { still: require('../../assets/item3d/frame-crystal-square.webp'), loop: require('../../assets/item3d/frame-crystal-square-loop.webp'), frames: 30, cols: 5, secs: 3.6 },
    back: '#C6C4EC',
  },
};

/** 光の流れる背景。tint は推し色に重ねる半透明の絵、wide は横長で見せる高さ */
export const BACKS: Record<Exclude<Back3DId, 'bg-starry'>, { images: readonly number[]; secs: number; tint?: true; wide?: `${number}%` }> = {
  'bg-gold': { images: [require('../../assets/item3d/bg-gold-0.webp'), require('../../assets/item3d/bg-gold-1.webp'), require('../../assets/item3d/bg-gold-2.webp')], secs: 12, wide: '34%' },
  'bg-satin': { images: [require('../../assets/item3d/bg-satin-0.webp'), require('../../assets/item3d/bg-satin-1.webp'), require('../../assets/item3d/bg-satin-2.webp')], secs: 14, tint: true },
  'bg-glitter': { images: [require('../../assets/item3d/bg-glitter-0.webp'), require('../../assets/item3d/bg-glitter-1.webp'), require('../../assets/item3d/bg-glitter-2.webp')], secs: 5, tint: true, wide: '70%' },
  'bg-aurora': { images: [require('../../assets/item3d/bg-aurora-0.webp'), require('../../assets/item3d/bg-aurora-1.webp'), require('../../assets/item3d/bg-aurora-2.webp')], secs: 16, wide: '52%' },
  'bg-stained': { images: [require('../../assets/item3d/bg-stained-0.webp'), require('../../assets/item3d/bg-stained-1.webp'), require('../../assets/item3d/bg-stained-2.webp')], secs: 13, wide: '28%' },
};

export const HEART: Loop3DAsset = { still: require('../../assets/item3d/fx-heart.webp'), loop: require('../../assets/item3d/fx-heart-loop.webp'), frames: 24, cols: 6, secs: 3.4 };
export const BUTTERFLY: Loop3DAsset = { still: require('../../assets/item3d/fx-butterfly.webp'), loop: require('../../assets/item3d/fx-butterfly-loop.webp'), frames: 24, cols: 6, secs: 1.5 };
export const STARDUST: Loop3DAsset = { still: require('../../assets/item3d/fx-stardust.webp'), loop: require('../../assets/item3d/fx-stardust-loop.webp'), frames: 24, cols: 6, secs: 3 };
export const LEAK_ORB: Loop3DAsset = { still: require('../../assets/item3d/fx-leak-orb.webp'), loop: require('../../assets/item3d/fx-leak-orb-loop.webp'), frames: 24, cols: 6, secs: 6, glow: true };
export const SNOW: readonly Loop3DAsset[] = [
  { still: require('../../assets/item3d/fx-snow-0.webp'), loop: require('../../assets/item3d/fx-snow-0-loop.webp'), frames: 24, cols: 6, secs: 5 },
  { still: require('../../assets/item3d/fx-snow-1.webp'), loop: require('../../assets/item3d/fx-snow-1-loop.webp'), frames: 24, cols: 6, secs: 5 },
];
export const FIREWORKS: readonly Loop3DAsset[] = [
  { still: require('../../assets/item3d/fx-firework-0.webp'), loop: require('../../assets/item3d/fx-firework-0-loop.webp'), frames: 30, cols: 6, secs: 3, glow: true },
  { still: require('../../assets/item3d/fx-firework-1.webp'), loop: require('../../assets/item3d/fx-firework-1-loop.webp'), frames: 30, cols: 6, secs: 2.6, glow: true },
  { still: require('../../assets/item3d/fx-firework-2.webp'), loop: require('../../assets/item3d/fx-firework-2-loop.webp'), frames: 30, cols: 6, secs: 2.8, glow: true },
];
export const CONFETTI3D: readonly Loop3DAsset[] = [
  { still: require('../../assets/item3d/fx-confetti-gold-sheet.webp'), loop: require('../../assets/item3d/fx-confetti-gold-sheet-loop.webp'), frames: 24, cols: 6, secs: 2.2 },
  { still: require('../../assets/item3d/fx-confetti-pink-sheet.webp'), loop: require('../../assets/item3d/fx-confetti-pink-sheet-loop.webp'), frames: 24, cols: 6, secs: 2.6 },
  { still: require('../../assets/item3d/fx-confetti-gold-strip.webp'), loop: require('../../assets/item3d/fx-confetti-gold-strip-loop.webp'), frames: 24, cols: 6, secs: 3 },
  { still: require('../../assets/item3d/fx-confetti-blue-sheet.webp'), loop: require('../../assets/item3d/fx-confetti-blue-sheet-loop.webp'), frames: 24, cols: 6, secs: 2.4 },
  { still: require('../../assets/item3d/fx-confetti-mint-star.webp'), loop: require('../../assets/item3d/fx-confetti-mint-star-loop.webp'), frames: 24, cols: 6, secs: 2.8 },
  { still: require('../../assets/item3d/fx-confetti-pink-strip.webp'), loop: require('../../assets/item3d/fx-confetti-pink-strip-loop.webp'), frames: 24, cols: 6, secs: 3.2 },
];
export const LEAK = [require('../../assets/item3d/fx-leak-0.webp'), require('../../assets/item3d/fx-leak-1.webp'), require('../../assets/item3d/fx-leak-2.webp')] as const;
export const SWIRL = {
  back: [require('../../assets/item3d/fx-swirl-back-0.webp'), require('../../assets/item3d/fx-swirl-back-1.webp')],
  front: [require('../../assets/item3d/fx-swirl-front-0.webp'), require('../../assets/item3d/fx-swirl-front-1.webp')],
} as const;
export const LIVE = {
  beam: require('../../assets/item3d/fx-live-beam.webp'),
  light: { still: require('../../assets/item3d/fx-live-light.webp'), loop: require('../../assets/item3d/fx-live-light-loop.webp'), frames: 24, cols: 6, secs: 8 } satisfies Loop3DAsset,
  crowd: [
    { body: require('../../assets/item3d/fx-live-body-0.webp'), glow: require('../../assets/item3d/fx-live-glow-0.webp'), core: require('../../assets/item3d/fx-live-core-0.webp') },
    { body: require('../../assets/item3d/fx-live-body-1.webp'), glow: require('../../assets/item3d/fx-live-glow-1.webp'), core: require('../../assets/item3d/fx-live-core-1.webp') },
  ],
} as const;

export const STARRY = {
  sky: require('../../assets/item3d/bg-starry-sky.webp'),
  far: require('../../assets/item3d/bg-starry-cloud-far.webp'),
  near: require('../../assets/item3d/bg-starry-cloud-near.webp'),
  moon: { still: require('../../assets/item3d/bg-starry-moon.webp'), loop: require('../../assets/item3d/bg-starry-moon-loop.webp'), frames: 24, cols: 6, secs: 6 } satisfies Loop3DAsset,
  star: { still: require('../../assets/item3d/bg-starry-star.webp'), loop: require('../../assets/item3d/bg-starry-star-loop.webp'), frames: 24, cols: 6, secs: 5 } satisfies Loop3DAsset,
} as const;
