/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// マイ祭壇の3D。背景（ステージ）ごとの舞台は stages/ にあり、ここでは飾った物・枠の印・カメラを受け持つ。
// 集めたアイテムを立体で飾り、指で回して角度を変えて眺められる。
import { Suspense, useEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';

import { useReduceMotion } from '@/components/decor-art';
import { stageOf, STAGE_PLANS, type StagePlan } from '@/lib/gacha/altar-stage';
import { gachaItemById } from '@/lib/gacha/catalog';
import type { ViewScene } from '@/lib/view-mode';

import { useFrame } from './gl';
import { cutoutSrc3D, Item3D, oshiColor3D, photoSrc3D, type Oshi3D } from './items3d';
import { BoardColor, Env, holdKey, holdPhotoTextures, radialTex, releaseTexture, retainOshiTextures, Stage, useGlQuality, type StageHandle } from './kit';
import { STAGES } from './stages';
import { Moving } from './stages/parts';
import { ViewStage, type ViewSession } from './viewer';

/** 空いている枠の目印（ゆっくり脈打つ輪） */
function EmptyMark({ pos, active, still }: { pos: [number, number, number]; active: boolean; still: boolean }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current && !still) ref.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 3) * 0.06);
  });
  return (
    <mesh ref={ref} position={[pos[0], pos[1] + 0.006, pos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.2, 0.235, 48]} />
      <meshBasicMaterial color={active ? '#FF5C9A' : '#FFFFFF'} transparent opacity={active ? 0.95 : 0.4} toneMapped={false} />
    </mesh>
  );
}

/** 選んでいる枠の光の輪 */
function PickRing({ pos }: { pos: [number, number, number] }) {
  const ref = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (ref.current) (ref.current.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * Math.sin(clock.elapsedTime * 5);
  });
  return (
    <mesh ref={ref} position={[pos[0], pos[1] + 0.008, pos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
      <ringGeometry args={[0.36, 0.42, 48]} />
      <meshBasicMaterial color="#FF5C9A" transparent toneMapped={false} />
    </mesh>
  );
}

function Slot({ plan, id, i, oshi, selected, still, face, onFaceGone, viewing }: { plan: StagePlan; onFaceGone?: (src: string) => void; id: string | null; i: number; oshi?: Oshi3D; selected: boolean; still: boolean; face?: string; viewing: boolean }) {
  const pos = plan.slots[i];
  const it = gachaItemById(id ?? undefined);
  return (
    <Moving i={i} move={plan.move} still={still}>
      {/* スポットの光だまり */}
      <mesh position={[pos[0], pos[1] + 0.003, pos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.0, 0.7]} />
        <meshBasicMaterial map={radialTex()} color="#FFE6B8" transparent opacity={(it ? 0.55 : 0.25) * plan.pool} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {selected ? <PickRing pos={pos} /> : null}
      {it ? (
        <group position={pos}>
          {/* 透明アクリルの台 */}
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.3, 0.32, 0.03, 40]} />
            <meshPhysicalMaterial color="#FFFFFF" transparent opacity={0.32} roughness={0.04} clearcoat={1} />
          </mesh>
          <group position={[0, 0.03, 0]} rotation={[-0.09, 0, 0]} scale={plan.scale ?? 0.64}>
            <Suspense fallback={null}>
              <Item3D item={it} oshi={oshi} face={face} onFaceGone={onFaceGone} />
            </Suspense>
          </group>
        </group>
      ) : viewing ? null : (
        <EmptyMark pos={pos} active={selected} still={still} />
      )}
    </Moving>
  );
}

export function AltarScene({ ids, oshi, selected, still = false, bg, faces, onFaceGone, viewing = false }: { onFaceGone?: (src: string) => void; /** 眺めている間は、空いた枠の輪を出さない */ viewing?: boolean; ids: (string | null)[]; oshi?: Oshi3D; selected?: number | null; still?: boolean; bg?: string; faces?: Record<string, string> }) {
  const c = oshiColor3D(oshi);
  const stage = stageOf(bg);
  const Made = STAGES[stage];
  // この推しの写真・切り抜きを「最近使った」にする（前の推しの分はここで片付く）
  const oshiKey = oshi?.id ?? 'ryusei';
  const photo = photoSrc3D(oshi);
  const cut = cutoutSrc3D(oshi);
  const sticker = cutoutSrc3D(oshi, true);
  useEffect(() => {
    retainOshiTextures(oshiKey, [photo, cut, sticker]);
  }, [oshiKey, photo, cut, sticker]);
  // 写した絵を貼るカードの写真も入れる（写した絵を読む間だけ、写真のカードを見せるため）
  const own = holdKey(ids.map((id) => (id ? oshi?.goods?.[id]?.photo.small : undefined)));
  useEffect(() => holdPhotoTextures(own ? own.split('\n') : []), [own]);
  const low = useGlQuality() === 'low';
  return (
    <BoardColor value={c}>
      <Env intensity={0.6} />
      <Made color={c} oshi={oshi} still={still} low={low} />
      {ids.slice(0, 9).map((id, i) => (
        <Slot key={i} plan={STAGE_PLANS[stage]} id={id} i={i} oshi={oshi} selected={selected === i} still={still} face={id ? faces?.[id] : undefined} onFaceGone={onFaceGone} viewing={viewing} />
      ))}
    </BoardColor>
  );
}

const FOV = 40;
const BG = '#07040C';
/** どのステージも同じ所から見る（背景を替えても、カメラは動かさない） */
const LOOK_AT: [number, number, number] = [0, 1.65, -0.8];
/** 眺めるときの見せ方：全体から、推しの写真、飾った物を1つずつ（上の段から左右に折り返す） */
export function altarViewScene(ids: (string | null)[], bg?: string): ViewScene {
  const plan: StagePlan = STAGE_PLANS[stageOf(bg)];
  const order = [0, 1, 2, 5, 4, 3, 6, 7, 8].filter((i) => gachaItemById(ids[i] ?? undefined));
  return {
    fov: FOV,
    at: [0, 1.7, -0.7],
    yaw: 0,
    pitch: 0.2,
    tallPitch: plan.tallPitch ?? 0.26,
    must: plan.must,
    limits: { yaw: [-0.62, 0.62], pitch: [0.02, 0.62], near: 2 },
    box: [[-1.6, 0.4, -2.6], [1.6, 3.7, 0.2]],
    stops: [
      { at: plan.photo.at, yaw: 0.12, pitch: 0.12, w: 1.9, h: 1.9 },
      ...order.map((i) => {
        const [x, y, z] = plan.slots[i];
        return { at: [x, y + 0.42, z] as [number, number, number], yaw: x ? -Math.sign(x) * 0.22 : 0.18, pitch: 0.16, w: 1.2, h: 1.3 };
      }),
    ],
  };
}

export type AltarViewProps = { ids: (string | null)[]; oshi?: Oshi3D; bg?: string; faces?: Record<string, string> };

/** 全画面で眺める祭壇（ふだんの祭壇とは別に、新しく開く3D） */
export function AltarFull({ ids, session, ...rest }: AltarViewProps & { session: ViewSession }) {
  const scene = useMemo(() => altarViewScene(ids, rest.bg), [ids, rest.bg]);
  return (
    <ViewStage session={session} scene={scene} bg={BG}>
      <AltarScene ids={ids} {...rest} still={session.still} viewing />
    </ViewStage>
  );
}

export function Altar3DView({
  ids,
  oshi,
  bg,
  faces,
  onFaceGone,
  width,
  fullHeight,
  height,
  selected,
  onFail,
  onReady,
  handle,
}: {
  ids: (string | null)[];
  oshi?: Oshi3D;
  /** 祭壇の背景の id（なければ推し色） */
  bg?: string;
  /** 誕生日カードなど、2Dの絵を写した画像（アイテムの id → 画像） */
  faces?: Record<string, string>;
  /** 写した画像が読めなかった（写し直す） */
  onFaceGone?: (src: string) => void;
  width: number;
  /** 3Dの高さ（途中で変えない） */
  fullHeight: number;
  /** 見せる高さ */
  height: number;
  selected?: number | null;
  onFail?: (message: string) => void;
  onReady?: () => void;
  handle?: Ref<StageHandle | null>;
}) {
  const still = useReduceMotion();
  // 誕生日カードの画像が替わったら、前の画像のテクスチャを片付ける。3Dを閉じるときは全部片付ける
  const shown = useRef<{ uris: string[] }>({ uris: [] });
  useEffect(() => {
    const now = Object.values(faces ?? {});
    shown.current.uris.filter((u) => !now.includes(u)).forEach(releaseTexture);
    shown.current.uris = now;
  }, [faces]);
  useEffect(() => {
    const box = shown.current;
    return () => {
      box.uris.forEach(releaseTexture);
      box.uris = [];
    };
  }, []);
  return (
    <Stage
      label="祭壇"
      width={width}
      fullHeight={fullHeight}
      height={height}
      bg={BG}
      start={{ yaw: 0, pitch: 0.24, r: 7 }}
      limits={{ yaw: [-0.7, 0.7], pitch: [0.0, 0.6], r: [3.8, 8.6] }}
      target={LOOK_AT}
      fov={FOV}
      onFail={onFail}
      onReady={onReady}
      handle={handle}>
      <AltarScene ids={ids} oshi={oshi} selected={selected} still={still} bg={bg} faces={faces} onFaceGone={onFaceGone} />
    </Stage>
  );
}

export default Altar3DView;
