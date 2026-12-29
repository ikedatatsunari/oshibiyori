/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// マイ祭壇の3D。3段のひな壇にベルベットの布、金のふち、LED、推しの写真の額、カーテン、ペンライト。
// 集めたアイテムを立体で飾り、指で回して角度を変えて眺められる。
import { Suspense, useEffect, useMemo, useRef, type Ref } from 'react';
import * as THREE from 'three';

import { useReduceMotion } from '@/components/decor-art';
import { tone } from '@/components/gacha/items';
import { isStage, STAGE_PLANS, type StagePlan } from '@/lib/gacha/altar-stage';
import { gachaItemById } from '@/lib/gacha/catalog';
import type { ViewScene } from '@/lib/view-mode';

import { useFrame } from './gl';
import { cutoutSrc3D, Item3D, oshiColor3D, photoSrc3D, type Oshi3D } from './items3d';
import { BoardColor, Bulbs, Env, metalMaterial, radialTex, roundedRectShape, SoftShadow, Sparkles, Stage, coverUV, aspectOf, releaseTexture, repeatTex, retainOshiTextures, useDisposable, useGlQuality, usePicture, useTex, type StageHandle } from './kit';
import { STAGES } from './stages';
import { Bob } from './stages/parts';
import { ViewStage, type ViewSession } from './viewer';

const W = 3.3;
const D = 0.72;
const STEP = 0.6;
/** 段 i（0=手前・低い）の天板の高さと奥行きの中心 */
const tierTop = (i: number) => STEP * (i + 1);
const tierZ = (i: number) => -D * i;
const ITEM_SCALE = 0.64;

/** 枠 0..8（2Dと同じく 0〜2 が一番上の段） → 3Dの置き場所 */
export function altarSlotPos(i: number, bg?: string): [number, number, number] {
  if (isStage(bg)) return STAGE_PLANS[bg].slots[i];
  const row = Math.floor(i / 3);
  const col = i % 3;
  const tier = 2 - row;
  return [(col - 1) * 1.02, tierTop(tier), tierZ(tier) + 0.06];
}

function Velvet({ color, cloth, sheen }: { color: string; cloth: string; sheen: string }) {
  const fabric = useTex(require('../../../assets/gacha/fabric.png'));
  const mat = useDisposable(useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        bumpMap: repeatTex(fabric, 6),
        bumpScale: 1.5,
        color: cloth,
        roughness: 0.9,
        sheen: 0.7,
        sheenRoughness: 0.35,
        sheenColor: new THREE.Color(sheen),
        envMapIntensity: 0.25,
      }),
    [cloth, sheen, fabric],
  ), true);
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  return (
    <group>
      {[0, 1, 2].map((i) => (
        <group key={i}>
          <mesh material={mat} position={[0, tierTop(i) / 2, tierZ(i)]}>
            <boxGeometry args={[W, tierTop(i), D]} />
          </mesh>
          {/* 金のふち */}
          <mesh material={gold} position={[0, tierTop(i) + 0.004, tierZ(i) + D / 2]}>
            <boxGeometry args={[W + 0.02, 0.028, 0.03]} />
          </mesh>
          <mesh material={gold} position={[0, 0.02, tierZ(i) + D / 2]}>
            <boxGeometry args={[W + 0.02, 0.04, 0.03]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** 段の前のLED。推し色と電球色が交互にゆっくりまたたく */
function Leds({ color, still }: { color: string; still: boolean }) {
  const points = useMemo(() => [0, 1, 2].flatMap((i) => Array.from({ length: 17 }, (_, k) => [-W / 2 + 0.1 + (k * (W - 0.2)) / 16, tierTop(i) - 0.07, tierZ(i) + D / 2 + 0.022] as [number, number, number])), []);
  const lamp = tone(color, 0.35);
  return <Bulbs points={points} colors={{ core: [lamp, '#FFE9B0'], halo: [lamp, '#FFE9B0'] }} radius={0.022} halo={0.2} opacity={0.9} pulse={still ? undefined : (t, i) => 0.85 + 0.25 * Math.sin(t * 2.2 + i * 0.7)} />;
}

/** 上の電球のガーランド */
function Garland({ color }: { color: string }) {
  const pts = useMemo(() => Array.from({ length: 13 }, (_, i) => [-2 + (i * 4) / 12, 3.62 - Math.sin((i / 12) * Math.PI) * 0.3, -2.05] as [number, number, number]), []);
  const wire = useDisposable(useMemo(() => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1] + 0.05, p[2]))), 48, 0.006, 4, false), [pts]));
  return (
    <group>
      <mesh geometry={wire}>
        <meshStandardMaterial color="#2A2230" roughness={0.6} />
      </mesh>
      <Bulbs points={pts} colors={{ core: [tone(color, 0.4), '#FFE9B0'], halo: [color, '#FFD27A'] }} radius={0.045} halo={0.42} opacity={0.8} />
    </group>
  );
}

/** 推しの写真の額（いちばん上の段の奥） */
function Portrait({ oshi }: { oshi?: Oshi3D }) {
  const c = oshiColor3D(oshi);
  const tex = usePicture(photoSrc3D(oshi));
  const frame = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(1.12, 1.12, 0.09), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 }), []));
  const gold = useDisposable(useMemo(() => metalMaterial('gold', c), [c]));
  const photo = useDisposable(useMemo(() => coverUV(new THREE.PlaneGeometry(0.92, 0.92), aspectOf(tex), 1, 0.6), [tex]));
  const pm = useDisposable(useMemo(() => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), [tex]));
  return (
    <group position={[0, 2.72, -1.86]} rotation={[-0.06, 0, 0]}>
      <mesh position={[0, 0, -0.4]}>
        <planeGeometry args={[3.2, 3.2]} />
        <meshBasicMaterial map={radialTex()} color={c} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh geometry={frame} material={gold} />
      <mesh position={[0, 0, 0.072]}>
        <planeGeometry args={[0.97, 0.97]} />
        <meshStandardMaterial color={tone(c, -0.6)} />
      </mesh>
      <mesh geometry={photo} material={pm} position={[0, 0, 0.074]} />
    </group>
  );
}

/** 左右のカーテン（ひだのあるベルベット） */
function Curtains({ color }: { color: string }) {
  const geo = useDisposable(useMemo(() => {
    const g = new THREE.PlaneGeometry(1.0, 4.6, 40, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 26) * 0.05);
    g.computeVertexNormals();
    return g;
  }, []));
  const mat = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: tone(color, -0.55), roughness: 0.85, sheen: 0.8, sheenRoughness: 0.35, sheenColor: new THREE.Color(tone(color, 0.05)), side: THREE.DoubleSide, envMapIntensity: 0.25 }), [color]));
  const gold = useDisposable(useMemo(() => metalMaterial('gold', color), [color]));
  return (
    <group>
      {[-1, 1].map((s) => (
        <group key={s} position={[s * 2.3, 2.3, -1.7]}>
          <mesh geometry={geo} material={mat} />
          {/* タッセル */}
          <mesh material={gold} position={[-s * 0.25, -0.35, 0.08]}>
            <torusGeometry args={[0.24, 0.02, 8, 32, Math.PI]} />
          </mesh>
        </group>
      ))}
      <mesh material={gold} position={[0, 4.58, -1.7]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.03, 0.03, 5.6, 12]} />
      </mesh>
    </group>
  );
}

/** 推し色に光るペンライト */
function Penlight({ color, x, rot }: { color: string; x: number; rot: number }) {
  return (
    <group position={[x, tierTop(0), 0.18]} rotation={[0.1, 0, rot]}>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.035, 0.03, 0.24, 16]} />
        <meshPhysicalMaterial color="#1A1A22" roughness={0.3} clearcoat={1} />
      </mesh>
      <mesh position={[0, 0.48, 0]}>
        <cylinderGeometry args={[0.042, 0.042, 0.5, 20]} />
        <meshBasicMaterial color={tone(color, 0.35)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.74, 0]}>
        <sphereGeometry args={[0.042, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshBasicMaterial color={tone(color, 0.5)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.48, 0.05]}>
        <planeGeometry args={[0.5, 1.0]} />
        <meshBasicMaterial map={radialTex()} color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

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

function Slot({ bg, id, i, oshi, selected, still, face, onFaceGone, viewing }: { bg?: string; onFaceGone?: (src: string) => void; id: string | null; i: number; oshi?: Oshi3D; selected: boolean; still: boolean; face?: string; viewing: boolean }) {
  const pos = altarSlotPos(i, bg);
  const it = gachaItemById(id ?? undefined);
  const plan: StagePlan | null = isStage(bg) ? STAGE_PLANS[bg] : null;
  const pool = plan?.pool ?? 1;
  return (
    <Bob i={i} lift={plan?.bob ?? 0} still={still || !plan?.bob}>
      {/* スポットの光だまり */}
      <mesh position={[pos[0], pos[1] + 0.003, pos[2]]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.0, 0.7]} />
        <meshBasicMaterial map={radialTex()} color="#FFE6B8" transparent opacity={(it ? 0.55 : 0.25) * pool} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      {selected ? <PickRing pos={pos} /> : null}
      {it ? (
        <group position={pos}>
          {/* 透明アクリルの台 */}
          <mesh position={[0, 0.015, 0]}>
            <cylinderGeometry args={[0.3, 0.32, 0.03, 40]} />
            <meshPhysicalMaterial color="#FFFFFF" transparent opacity={0.32} roughness={0.04} clearcoat={1} />
          </mesh>
          <group position={[0, 0.03, 0]} rotation={[-0.09, 0, 0]} scale={ITEM_SCALE}>
            <Suspense fallback={null}>
              <Item3D item={it} oshi={oshi} face={face} onFaceGone={onFaceGone} />
            </Suspense>
          </group>
        </group>
      ) : viewing ? null : (
        <EmptyMark pos={pos} active={selected} still={still} />
      )}
    </Bob>
  );
}

/** 奥の壁（上が背景の色、下が暗い） */
function Wall({ wallTop }: { wallTop: string }) {
  const wall = useDisposable(useMemo(() => {
    const g = new THREE.PlaneGeometry(14, 8, 1, 8);
    const p = g.getAttribute('position');
    const top = new THREE.Color(wallTop);
    const bot = new THREE.Color('#07040C');
    const k = new THREE.Color();
    const cols = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      k.copy(bot).lerp(top, p.getY(i) / 8 + 0.5);
      cols.set([k.r, k.g, k.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }, [wallTop]));
  return (
    <mesh geometry={wall} position={[0, 4, -2.3]}>
      <meshBasicMaterial vertexColors />
    </mesh>
  );
}

/**
 * 祭壇の背景（ダイヤで買える背景の id）ごとの色。id がないとき・知らない id は推し色。
 * 背景の id は claude/gacha-value の ALTAR_BGS（wood / night / live / sakura / gold）に合わせてある。
 */
export type Altar3DLook = { cloth: string; sheen: string; wallTop: string; curtain: string; sparkle: string; light: string; extraPenlights?: boolean; trim?: 'gold' | 'silver' };
export function altar3DLook(bg: string | undefined, c: string): Altar3DLook {
  const oshi: Altar3DLook = { cloth: tone(c, -0.62), sheen: tone(c, -0.1), wallTop: tone(c, -0.62), curtain: c, sparkle: tone(c, 0.6), light: c };
  switch (bg) {
    case 'night':
      return { cloth: '#18214D', sheen: '#6F84E8', wallTop: '#1B2A78', curtain: '#3A4A8A', sparkle: '#FFFFFF', light: '#8EA4FF', trim: 'silver' };
    case 'live':
      return { cloth: '#15141C', sheen: '#55556A', wallTop: '#2A1648', curtain: '#4A3A6A', sparkle: tone(c, 0.5), light: c, extraPenlights: true, trim: 'silver' };
    case 'sakura':
      return { cloth: '#C9708F', sheen: '#FFD6E5', wallTop: '#F2A9C4', curtain: '#E58FB0', sparkle: '#FFE3EE', light: '#FFB8D0' };
    case 'gold':
      return { cloth: '#4A3008', sheen: '#E8C873', wallTop: '#7A5410', curtain: '#B8841F', sparkle: '#FFE9A3', light: '#FFD36B' };
    default:
      return oshi;
  }
}

export function AltarScene({ ids, oshi, selected, still = false, bg, faces, onFaceGone, viewing = false }: { onFaceGone?: (src: string) => void; /** 眺めている間は、空いた枠の輪を出さない */ viewing?: boolean; ids: (string | null)[]; oshi?: Oshi3D; selected?: number | null; still?: boolean; bg?: string; faces?: Record<string, string> }) {
  const c = oshiColor3D(oshi);
  const look = altar3DLook(bg, c);
  // この推しの写真・切り抜きを「最近使った」にする（前の推しの分はここで片付く）
  const oshiKey = oshi?.id ?? 'ryusei';
  const photo = photoSrc3D(oshi);
  const cut = cutoutSrc3D(oshi);
  const sticker = cutoutSrc3D(oshi, true);
  useEffect(() => {
    retainOshiTextures(oshiKey, [photo, cut, sticker]);
  }, [oshiKey, photo, cut, sticker]);
  const low = useGlQuality() === 'low';
  const Made = isStage(bg) ? STAGES[bg] : null;
  return (
    <BoardColor value={c}>
      <Env intensity={0.6} />
      {Made ? <Made color={c} oshi={oshi} still={still} low={low} /> : <Hinadan c={c} look={look} oshi={oshi} still={still} />}
      {ids.slice(0, 9).map((id, i) => (
        <Slot key={i} bg={bg} id={id} i={i} oshi={oshi} selected={selected === i} still={still} face={id ? faces?.[id] : undefined} onFaceGone={onFaceGone} viewing={viewing} />
      ))}
    </BoardColor>
  );
}

/** まだ作り直していない背景の、3段のひな壇 */
function Hinadan({ c, look, oshi, still }: { c: string; look: Altar3DLook; oshi?: Oshi3D; still: boolean }) {
  return (
    <>
      <ambientLight intensity={0.35} />
      <hemisphereLight args={['#FFF4E6', tone(c, -0.5), 0.45]} />
      <spotLight position={[0, 5, 4.2]} angle={0.6} penumbra={0.7} intensity={2.6} decay={0} color="#FFF1DD" />
      <directionalLight position={[-3, 4, 3]} intensity={0.7} color="#DDE8FF" />
      <pointLight position={[0, 3.0, -1.4]} intensity={0.9} decay={0} distance={4} color={look.light} />
      <pointLight position={[2.2, 1.2, 1.2]} intensity={0.35} decay={0} distance={5} color={tone(c, 0.3)} />

      <Wall wallTop={look.wallTop} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2.5]}>
        <planeGeometry args={[14, 16]} />
        <meshStandardMaterial color="#060409" roughness={0.6} metalness={0.05} envMapIntensity={0.2} />
      </mesh>
      <SoftShadow w={4.6} d={3.2} pos={[0, 0.002, -0.7]} opacity={0.6} />

      <Suspense fallback={null}>
        <Portrait oshi={oshi} />
      </Suspense>
      <Curtains color={look.curtain} />
      <Garland color={c} />
      <Suspense fallback={null}>
        <Velvet color={c} cloth={look.cloth} sheen={look.sheen} />
      </Suspense>
      <Leds color={c} still={still} />
      <Penlight color={c} x={-1.52} rot={0.2} />
      <Penlight color={c} x={1.52} rot={-0.2} />
      {look.extraPenlights ? (
        <>
          <Penlight color={tone(c, 0.3)} x={-1.3} rot={0.05} />
          <Penlight color={tone(c, 0.3)} x={1.3} rot={-0.05} />
        </>
      ) : null}
      <Sparkles still={still} count={46} area={[4.6, 3.8, 2.4]} center={[0, 2.0, -0.7]} color={look.sparkle} size={0.09} />
    </>
  );
}

const FOV = 40;
const BG = '#07040C';
const ALTAR_AT: [number, number, number] = [0, 1.45, -0.8];
const STAGE_AT: [number, number, number] = [0, 1.65, -0.8];
/** 眺めるときの見せ方：全体から、推しの写真、飾った物を1つずつ（上の段から左右に折り返す） */
export function altarViewScene(ids: (string | null)[], bg?: string): ViewScene {
  const plan = isStage(bg) ? STAGE_PLANS[bg] : null;
  const order = [0, 1, 2, 5, 4, 3, 6, 7, 8].filter((i) => gachaItemById(ids[i] ?? undefined));
  return {
    fov: FOV,
    at: [0, 1.7, -0.7],
    yaw: 0,
    pitch: plan ? 0.2 : 0.27,
    tallPitch: plan ? 0.26 : 0.36,
    must: plan?.must ?? [[-1.78, 0, 0.36], [1.78, 0, 0.36], [-1.82, 1.4, 0.2], [1.82, 1.4, 0.2], [-0.6, 3.4, -1.86], [0.6, 3.4, -1.86]],
    limits: { yaw: [-0.62, 0.62], pitch: [0.02, 0.62], near: 2 },
    box: [[-1.6, 0.4, -1.9], [1.6, 3, 0.2]],
    stops: [
      { at: plan?.photo.at ?? [0, 2.72, -1.8], yaw: 0.12, pitch: 0.4, w: 1.7, h: 1.7 },
      ...order.map((i) => {
        const [x, y, z] = altarSlotPos(i, bg);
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
      start={isStage(bg) ? { yaw: 0, pitch: 0.24, r: 7 } : { yaw: 0, pitch: 0.34, r: 6.6 }}
      limits={{ yaw: [-0.7, 0.7], pitch: [0.0, 0.6], r: [3.8, 8.6] }}
      target={isStage(bg) ? STAGE_AT : ALTAR_AT}
      fov={FOV}
      onFail={onFail}
      onReady={onReady}
      handle={handle}>
      <AltarScene ids={ids} oshi={oshi} selected={selected} still={still} bg={bg} faces={faces} onFaceGone={onFaceGone} />
    </Stage>
  );
}

export default Altar3DView;
