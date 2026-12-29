// scripts/item3d/stages.py が書き出した一覧（手で直さない）。box は絵の中の位置 [左, 上, 幅, 高さ]（0〜1）
import type { StageId } from '@/lib/stages';

export type StageLayer = { name: string; img: number; box: readonly [number, number, number, number] };

/** layers は奥から順。front は推しの手前。leaf は舞い落ちる物、thumb は止まった1枚 */
export const STAGE_ART: Record<StageId, { thumb: number; leaf?: number; layers: StageLayer[] }> = {
  'stage-carousel': {
    thumb: require('../../assets/stage/carousel.webp'),
    layers: [
      { name: 'back', img: require('../../assets/stage/carousel-back.webp'), box: [0.0000, 0.0000, 1.0000, 1.0000] },
      { name: 'horse-l2', img: require('../../assets/stage/carousel-horse-l2.webp'), box: [0.1691, 0.3122, 0.2355, 0.3556] },
      { name: 'horse-r2', img: require('../../assets/stage/carousel-horse-r2.webp'), box: [0.5955, 0.3122, 0.2345, 0.3722] },
      { name: 'horse-l', img: require('../../assets/stage/carousel-horse-l.webp'), box: [0.0264, 0.2689, 0.3409, 0.5244] },
      { name: 'horse-r', img: require('../../assets/stage/carousel-horse-r.webp'), box: [0.6327, 0.2689, 0.3409, 0.5533] },
    ],
  },
  'stage-wings': {
    thumb: require('../../assets/stage/wings.webp'),
    leaf: require('../../assets/stage/feather.webp'),
    layers: [
      { name: 'halo', img: require('../../assets/stage/wings-halo.webp'), box: [0.2109, 0.1044, 0.5782, 0.7056] },
      { name: 'wing-l', img: require('../../assets/stage/wings-wing-l.webp'), box: [0.0255, 0.1300, 0.5000, 0.5789] },
      { name: 'wing-r', img: require('../../assets/stage/wings-wing-r.webp'), box: [0.4745, 0.1300, 0.5000, 0.5789] },
      { name: 'back', img: require('../../assets/stage/wings-back.webp'), box: [0.0436, 0.5756, 0.9318, 0.4244] },
      { name: 'front', img: require('../../assets/stage/wings-front.webp'), box: [0.0000, 0.8189, 1.0000, 0.1811] },
    ],
  },
  'stage-musicbox': {
    thumb: require('../../assets/stage/musicbox.webp'),
    layers: [
      { name: 'gear-a', img: require('../../assets/stage/musicbox-gear-a.webp'), box: [0.0991, 0.1467, 0.1700, 0.2067] },
      { name: 'gear-b', img: require('../../assets/stage/musicbox-gear-b.webp'), box: [0.1082, 0.3211, 0.1173, 0.1389] },
      { name: 'gear-c', img: require('../../assets/stage/musicbox-gear-c.webp'), box: [0.7309, 0.1489, 0.1682, 0.2044] },
      { name: 'gear-d', img: require('../../assets/stage/musicbox-gear-d.webp'), box: [0.7745, 0.3211, 0.1173, 0.1389] },
      { name: 'back', img: require('../../assets/stage/musicbox-back.webp'), box: [0.0136, 0.0811, 0.9673, 0.9144] },
    ],
  },
  'stage-clock': {
    thumb: require('../../assets/stage/clock.webp'),
    layers: [
      { name: 'gear-a', img: require('../../assets/stage/clock-gear-a.webp'), box: [0.0855, 0.1422, 0.2527, 0.3056] },
      { name: 'gear-b', img: require('../../assets/stage/clock-gear-b.webp'), box: [0.0791, 0.3911, 0.1536, 0.1844] },
      { name: 'gear-c', img: require('../../assets/stage/clock-gear-c.webp'), box: [0.6964, 0.1344, 0.2236, 0.2722] },
      { name: 'gear-d', img: require('../../assets/stage/clock-gear-d.webp'), box: [0.7464, 0.3733, 0.1818, 0.2200] },
      { name: 'back', img: require('../../assets/stage/clock-back.webp'), box: [0.0318, 0.0133, 0.9364, 0.9867] },
      { name: 'hand-h', img: require('../../assets/stage/clock-hand-h.webp'), box: [0.3927, 0.3667, 0.1345, 0.1156] },
      { name: 'hand-m', img: require('../../assets/stage/clock-hand-m.webp'), box: [0.4645, 0.3044, 0.1718, 0.1922] },
    ],
  },
  'stage-torii': {
    thumb: require('../../assets/stage/torii.webp'),
    leaf: require('../../assets/stage/leaf.webp'),
    layers: [
      { name: 'back', img: require('../../assets/stage/torii-back.webp'), box: [0.0191, 0.0689, 0.9618, 0.9311] },
      { name: 'bough-l', img: require('../../assets/stage/torii-bough-l.webp'), box: [0.0464, 0.0178, 0.3591, 0.4067] },
      { name: 'bough-r', img: require('../../assets/stage/torii-bough-r.webp'), box: [0.6118, 0.0078, 0.3500, 0.4522] },
    ],
  },
  'stage-library': {
    thumb: require('../../assets/stage/library.webp'),
    layers: [
      { name: 'ring', img: require('../../assets/stage/library-ring.webp'), box: [0.2718, 0.1478, 0.4564, 0.5578] },
      { name: 'back', img: require('../../assets/stage/library-back.webp'), box: [0.0109, 0.1556, 0.9791, 0.8444] },
      { name: 'book-a', img: require('../../assets/stage/library-book-a.webp'), box: [0.1427, 0.1378, 0.1627, 0.1122] },
      { name: 'book-b', img: require('../../assets/stage/library-book-b.webp'), box: [0.7309, 0.1722, 0.1455, 0.0967] },
      { name: 'book-c', img: require('../../assets/stage/library-book-c.webp'), box: [0.6327, 0.1089, 0.0791, 0.0633] },
    ],
  },
  'stage-crystal': {
    thumb: require('../../assets/stage/crystal.webp'),
    layers: [
      { name: 'back', img: require('../../assets/stage/crystal-back.webp'), box: [0.0345, 0.1289, 0.9327, 0.8711] },
      { name: 'float-a', img: require('../../assets/stage/crystal-float-a.webp'), box: [0.2345, 0.3056, 0.5618, 0.2411] },
      { name: 'float-b', img: require('../../assets/stage/crystal-float-b.webp'), box: [0.1955, 0.2444, 0.5809, 0.3411] },
    ],
  },
  'stage-neon': {
    thumb: require('../../assets/stage/neon.webp'),
    layers: [
      { name: 'back', img: require('../../assets/stage/neon-back.webp'), box: [0.0000, 0.0778, 1.0000, 0.9222] },
      { name: 'neon-heart', img: require('../../assets/stage/neon-neon-heart.webp'), box: [0.1373, 0.0311, 0.7255, 0.7956] },
      { name: 'neon-a', img: require('../../assets/stage/neon-neon-a.webp'), box: [0.0427, 0.2344, 0.9427, 0.4800] },
      { name: 'neon-b', img: require('../../assets/stage/neon-neon-b.webp'), box: [0.0264, 0.1911, 0.9373, 0.5600] },
    ],
  },
  'stage-crane': {
    thumb: require('../../assets/stage/crane.webp'),
    layers: [
      { name: 'back', img: require('../../assets/stage/crane-back.webp'), box: [0.0255, 0.0511, 0.9491, 0.9489] },
      { name: 'claw', img: require('../../assets/stage/crane-claw.webp'), box: [0.6773, 0.2589, 0.1182, 0.3044] },
    ],
  },
  'stage-balloon': {
    thumb: require('../../assets/stage/balloon.webp'),
    layers: [
      { name: 'back', img: require('../../assets/stage/balloon-back.webp'), box: [0.0900, 0.3011, 0.8136, 0.6811] },
      { name: 'far-a', img: require('../../assets/stage/balloon-far-a.webp'), box: [0.3409, 0.1567, 0.0991, 0.1900] },
      { name: 'far-b', img: require('../../assets/stage/balloon-far-b.webp'), box: [0.5627, 0.1378, 0.1091, 0.2111] },
      { name: 'balloon-l', img: require('../../assets/stage/balloon-balloon-l.webp'), box: [0.0927, 0.1167, 0.2727, 0.4967] },
      { name: 'balloon-r', img: require('../../assets/stage/balloon-balloon-r.webp'), box: [0.6782, 0.1756, 0.2455, 0.4467] },
      { name: 'front', img: require('../../assets/stage/balloon-front.webp'), box: [0.0000, 0.8144, 1.0000, 0.1856] },
    ],
  },
};
