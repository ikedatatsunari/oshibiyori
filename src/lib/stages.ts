// ホームの推しの後ろの「ステージ」（SSR・UR のアイテム）。絵は components/stage-art.ts、動きは components/home-stage.tsx
export const STAGE_IDS = [
  'stage-carousel', 'stage-wings', 'stage-musicbox', 'stage-clock',
  'stage-torii', 'stage-library', 'stage-crystal', 'stage-neon', 'stage-crane', 'stage-balloon',
] as const;
export type StageId = (typeof STAGE_IDS)[number];
const ids: ReadonlySet<string> = new Set(STAGE_IDS);
export const isStage = (id: string | undefined): id is StageId => !!id && ids.has(id);
