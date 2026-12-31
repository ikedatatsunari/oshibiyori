/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 3Dのマイホーム。部屋の形・家具・明かり・飾った物は room3d-parts に分けてあり、
// 材質・映り込み・描く回数の調整は祭壇・痛バ（gacha3d/kit.tsx）と同じ道具を使う
import { Suspense, useEffect, useImperativeHandle, useMemo, useRef, type ReactNode, type Ref } from "react";
import { View } from "react-native";
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import * as THREE from "three";

import { tone } from "@/components/gacha/items";
import { neonOf, RoomTheme3D } from "@/components/room-theme3d";
import { CHARA_IMAGES, type CharaImageName } from "@/lib/chara";
import { ITEM_IMAGES, type ItemImageName } from "@/lib/item-images";
import { easeBy } from "@/lib/gl-quality";
import type { LoopShape } from "@/lib/item3d";
import { itemById } from "@/lib/items";
import { pickSlot, type SlotOnScreen } from "@/lib/room-decor";
import { SLOTS, type Slot } from "@/lib/room3d";
import type { GoodsItem, Oshi, Room3D, SlotItem } from "@/lib/types";
import type { ViewScene, ViewStop } from "@/lib/view-mode";

import { Canvas, GL_PROPS, protectGL, snapshotGL, useFrame, type Src } from "./gacha3d/gl";
import { BoardColor, clamp, Env, FixedGL, FrameDriver, FrameLog, GLBoundary, Grab, QualityWatch, releaseTexture, shrink, SLIDE, Sparkles, useGlQuality } from "./gacha3d/kit";
import { useVisible } from "@/lib/use-visible";
import { ROOM_SHEETS } from "./item3d-assets";
import { ViewStage, type ViewSession } from "./gacha3d/viewer";
import { Poster, Standee } from "./room3d-parts/display";
import { Desk, Rug, Shelf } from "./room3d-parts/furniture";
import { Garland, NeonSign, RoomLights } from "./room3d-parts/lights";
import { roomLook, type RoomLook } from "./room3d-parts/look";
import { Floor, Trims, Walls, Window, WindowLight } from "./room3d-parts/shell";

function srcFor(
  it: SlotItem,
  oshis: Oshi[],
  goods: GoodsItem[],
): { src?: Src; photo?: boolean; sheet?: LoopShape } {
  if (it.kind === "goods")
    return { src: goods.find((g) => g.id === it.ref)?.imageUri };
  if (it.kind === "gacha") return { src: it.ref };
  const o = oshis.find((x) => x.id === it.ref);
  if (it.kind === "cutout") return { src: o?.cutoutUri };
  if (it.kind === "oshi") return { src: o?.photoUri, photo: true };
  const sheet = ROOM_SHEETS[it.ref];
  if (sheet) return { src: sheet.src, sheet };
  const img = itemById(it.ref)?.img;
  if (!img) return {};
  return {
    src: (ITEM_IMAGES[img as ItemImageName] ??
      CHARA_IMAGES[img as CharaImageName]) as number | undefined,
  };
}

function SlotThing({
  slot,
  it,
  oshis,
  goods,
  accent,
  night,
  mirrored,
  still = false,
}: {
  slot: Slot;
  it: SlotItem;
  oshis: Oshi[];
  goods: GoodsItem[];
  accent: string;
  night: boolean;
  /** 床に映る分（床の下に逆さに置く） */
  mirrored?: boolean;
  still?: boolean;
}) {
  const { src, photo, sheet } = srcFor(it, oshis, goods);
  if (!src) return null;
  if (slot.kind === "wall") return <Poster src={src} sheet={sheet} slot={slot} accent={accent} night={night} />;
  return <Standee src={src} sheet={sheet} still={still} slot={slot} base={it.kind !== "item"} border={photo} accent={accent} night={night} mirrored={mirrored} />;
}

/** 置き場所の○。空いている所はうすく、選んでいる所は濃い○と上の矢印で示す */
function Marker({ slot, selected, filled, still }: { slot: Slot; selected: boolean; filled: boolean; still: boolean }) {
  const ring = useRef<THREE.Mesh>(null);
  const arrow = useRef<THREE.Mesh>(null);
  const wall = slot.kind === "wall";
  const [x, y, z] = slot.pos;
  const tip = (wall ? y + slot.h / 2 : y + (filled ? slot.h : 0)) + 0.26;
  useFrame(({ clock }) => {
    if (!selected || still) return;
    const t = Math.sin(clock.elapsedTime * 4);
    ring.current?.scale.setScalar(1 + t * 0.06);
    if (arrow.current) arrow.current.position.y = tip + t * 0.05;
  });
  // 飾った物の台に隠れない大きさ
  const r = wall ? 0.26 : slot.kind === "floor" ? (filled ? slot.h * 0.42 : 0.3) : filled ? 0.26 : 0.17;
  const rot: [number, number, number] = !wall ? [-Math.PI / 2, 0, 0] : slot.face === "left" ? [0, Math.PI / 2, 0] : [0, 0, 0];
  // 飾ってある場所の○は、選んだときだけ出す
  if (filled && !selected) return null;
  return (
    <group>
      {wall && filled ? null : (
        <mesh ref={ring} position={wall ? [slot.face === "left" ? x + 0.05 : x, y, slot.face === "left" ? z : z + 0.05] : [x, y + 0.03, z]} rotation={rot} renderOrder={5}>
          <ringGeometry args={[r - (selected ? 0.08 : 0.05), r, 48]} />
          <meshBasicMaterial color={selected ? "#FF3D87" : "#FFFFFF"} transparent opacity={selected ? 1 : 0.9} side={THREE.DoubleSide} depthTest={!selected} toneMapped={false} />
        </mesh>
      )}
      {!selected && !wall ? (
        // 白い床や棚でも○が見えるように、下に濃い色を敷く
        <mesh position={[x, y + 0.028, z]} rotation={rot}>
          <circleGeometry args={[r * 1.12, 40]} />
          <meshBasicMaterial color="#FF5C9A" transparent opacity={0.45} toneMapped={false} />
        </mesh>
      ) : null}
      {!selected && wall ? (
        <mesh position={slot.face === "left" ? [x + 0.045, y, z] : [x, y, z + 0.045]} rotation={rot}>
          <circleGeometry args={[r * 1.12, 40]} />
          <meshBasicMaterial color="#FF5C9A" transparent opacity={0.45} toneMapped={false} />
        </mesh>
      ) : null}
      {selected ? (
        <mesh ref={arrow} position={[wall && slot.face === "left" ? x + 0.12 : x, tip, wall && slot.face === "back" ? z + 0.12 : z]} rotation={[Math.PI, 0, 0]} renderOrder={6}>
          <coneGeometry args={[0.11, 0.2, 20]} />
          <meshBasicMaterial color="#FF3D87" transparent depthTest={false} toneMapped={false} />
        </mesh>
      ) : null}
    </group>
  );
}

/** 置き場所が画面のどこに映っているか */
function slotsOnScreen(camera: THREE.Camera, size: { w: number; h: number }, room: Room3D): SlotOnScreen[] {
  const at = (x: number, y: number, z: number) => {
    const v = new THREE.Vector3(x, y, z).project(camera);
    return { x: ((v.x + 1) / 2) * size.w, y: ((1 - v.y) / 2) * size.h };
  };
  return SLOTS.map((s) => {
    const [x, y, z] = s.pos;
    const filled = !!room.slots[s.id];
    const wall = s.kind === "wall";
    const base = at(x, wall && filled ? y - s.h / 2 : y, z);
    const top = at(x, wall ? y + (filled ? s.h / 2 : 0) : y + (filled ? s.h : 0), z);
    return { id: s.id, filled, base, top, half: Math.max(12, Math.abs(base.y - top.y) * 0.36), depth: camera.position.distanceTo(new THREE.Vector3(x, y, z)) };
  });
}

const SPARKLE_AREA: [number, number, number] = [5, 3.2, 4.4];
const SPARKLE_CENTER: [number, number, number] = [-0.4, 1.9, -0.6];

type Cam = { theta: number; r: number };

/** 触っていないときは、ゆっくり小さくゆれて立体感を見せる（idle） */
function Rig({ cam, cameraRef, idle, touchAtRef }: { cam: { current: Cam }; cameraRef: { current: THREE.Camera | null }; idle: boolean; touchAtRef: { current: number } }) {
  const target = useMemo(() => new THREE.Vector3(-0.2, 1.1, -0.6), []);
  const want = useMemo(() => new THREE.Vector3(), []);
  const sway = useRef(0);
  useFrame(({ camera, clock }, delta) => {
    const { r } = cam.current;
    // 触ったら、ゆれをすっと消す（急に向きを変えない）
    const dt = Math.min(delta, 0.1);
    sway.current = clamp(sway.current + (idle && Date.now() - touchAtRef.current > 2500 ? dt / 2 : -dt / 0.4), 0, 1);
    const theta = cam.current.theta + Math.sin(clock.elapsedTime * 0.32) * 0.07 * THREE.MathUtils.smoothstep(sway.current, 0, 1);
    want.set(
      Math.sin(theta) * r - 0.2,
      2.6 + r * 0.12,
      Math.cos(theta) * r - 0.6,
    );
    camera.position.lerp(want, easeBy(0.18, delta));
    camera.lookAt(target);
    cameraRef.current = camera;
  });
  return null;
}

/** 床に映る部屋（上下を逆にして床の下に置く）。床が少し透けているので、つやのある床の映り込みに見える */
function Reflection({ look, accent, children }: { look: RoomLook; accent: string; children: ReactNode }) {
  return (
    <group scale={[1, -1, 1]}>
      <Walls look={look} accent={accent} />
      <Shelf look={look} accent={accent} mirrored />
      <Desk look={look} accent={accent} mirrored />
      {children}
    </group>
  );
}

const FOV = 42;
const EXPOSURE = 1.1;
/** 眺めるときの見せ方：部屋全体から、飾った物を場所ごとに見せる */
export function roomViewScene(filled: string[]): ViewScene {
  const has = SLOTS.filter((s) => filled.includes(s.id));
  // 物のまん中と、端の点
  const mid = (s: Slot): [number, number, number] => [s.pos[0], s.kind === "wall" ? s.pos[1] : s.pos[1] + s.h / 2, s.pos[2]];
  const ends = has.flatMap((s) => {
    const [x, y, z] = mid(s);
    const k = s.h / 2;
    return (s.face === "left" ? [[x, y, z - k], [x, y, z + k]] : [[x - k, y, z], [x + k, y, z]]).flatMap(([a, , c]) => [y - k, y + k].map((b) => [a, b, c] as [number, number, number]));
  });
  const near = (s: Slot): ViewStop => ({
    at: mid(s),
    yaw: s.kind === "floor" ? 0.62 : s.face === "left" ? 1.2 : 0.3,
    pitch: s.kind === "floor" ? 0.1 : 0.05,
    w: s.h * 1.25,
    h: s.h * 1.5,
  });
  const group = (kind: Slot["kind"], stop: ViewStop) => (has.some((s) => s.kind === kind) ? [stop] : []);
  const of = (kind: Slot["kind"]) => has.filter((s) => s.kind === kind).map(near);
  return {
    fov: FOV,
    at: [-0.35, 1.45, -0.6],
    yaw: 0.78,
    pitch: 0.17,
    tallPitch: 0.44,
    // 棚と机は、何も飾っていなくても入れる
    must: [...ends, [-1.2, 0, -2.6], [1.2, 2.6, -2.6], [2.3, 0.8, 1.4]],
    limits: { yaw: [0.12, 1.45], pitch: [0.02, 0.6], near: 2.2 },
    box: [[-2.8, 0.3, -2.8], [2.3, 3, 2]],
    stops: [
      ...of("floor"),
      ...of("wall"),
      // 床に立てた推しの頭ごしに見る
      ...group("shelf", { at: [0, 1.55, -2.62], yaw: 0.3, pitch: 0.34, w: 2.15, h: 2.3 }),
      ...group("desk", { at: [2.1, 1.05, 0.6], yaw: 0.5, pitch: 0.16, w: 1.5, h: 1.2 }),
    ],
  };
}

export type RoomViewProps = { room: Room3D; oshis: Oshi[]; goods: GoodsItem[]; accent: string; playing: boolean };

/** 部屋の中身（明かり・壁・床・家具・飾った物） */
function RoomScene({ room, oshis, goods, accent, playing, still, look }: RoomViewProps & { still: boolean; look: RoomLook }) {
  const { night } = look;
  // 遅い機種では、床の映り込みと、きらめき・にじむ光をやめる
  const reflect = useGlQuality() === "high";
  return (
    <BoardColor value={accent}>
      <Env intensity={look.light.env} />
      <RoomLights look={look} accent={accent} />
      <Suspense fallback={null}>
        {reflect ? <Reflection look={look} accent={accent}>
          {SLOTS.map((s) => {
            const it = room.slots[s.id];
            // 映り込みは、床に立てた物だけ
            return it && s.kind === "floor" ? (
              <Suspense key={s.id} fallback={null}>
                <SlotThing slot={s} it={it} oshis={oshis} goods={goods} accent={accent} night={night} still={still} mirrored />
              </Suspense>
            ) : null;
          })}
        </Reflection> : null}
        <Walls look={look} accent={accent} />
        <Trims look={look} />
        <Floor look={look} reflect={reflect} />
        <Window look={look} accent={accent} />
        <Rug look={look} />
        <Shelf look={look} accent={accent} />
        <Desk look={look} accent={accent} />
      </Suspense>
      <WindowLight night={night} />
      <Garland color={accent} playing={playing} still={still} glow={look.glow} />
      <NeonSign shape={neonOf(room.theme)} color={accent} glow={look.glow} />
      <RoomTheme3D id={room.theme} still={still} night={night} />
      {SLOTS.map((s) => {
        const it = room.slots[s.id];
        return it ? (
          <Suspense key={s.id} fallback={null}>
            <SlotThing slot={s} it={it} oshis={oshis} goods={goods} accent={accent} night={night} still={still} />
          </Suspense>
        ) : null;
      })}
      <Sparkles still={still} count={night ? 30 : 14} area={SPARKLE_AREA} center={SPARKLE_CENTER} color={night ? tone(accent, 0.65) : "#FFFFFF"} size={0.08} />
    </BoardColor>
  );
}

/** 全画面で眺める部屋（ふだんの部屋とは別に、新しく開く3D） */
export function RoomFull({ session, ...props }: RoomViewProps & { session: ViewSession }) {
  const { room, accent } = props;
  const look = useMemo(() => roomLook({ wall: room.wall, floor: room.floor, theme: room.theme }, accent), [room.wall, room.floor, room.theme, accent]);
  const scene = useMemo(() => roomViewScene(SLOTS.flatMap((x) => (room.slots[x.id] ? [x.id] : []))), [room.slots]);
  return (
    <ViewStage session={session} scene={scene} bg={look.bg} exposure={EXPOSURE}>
      <RoomScene {...props} still={session.still} look={look} />
    </ViewStage>
  );
}

export type Room3DHandle = { snapshot: () => Promise<string | null> };

export function Room3DView({
  room,
  oshis,
  goods,
  accent,
  playing,
  width,
  fullHeight,
  height,
  selected,
  onSelect,
  still = false,
  onFail,
  onReady,
  handle,
}: {
  room: Room3D;
  oshis: Oshi[];
  goods: GoodsItem[];
  accent: string;
  playing: boolean;
  width: number;
  /** 3Dの高さ（途中で変えない） */
  fullHeight: number;
  /** 見せる高さ。低くすると、3Dの大きさは変えずに全体を縮めて見せる（模様替え中） */
  height: number;
  /** 選んでいる置き場所。null なら選ばない（壁・床を選んでいるとき） */
  selected?: string | null;
  /** 渡すと、置き場所の○を出し、タップで選べる（模様替え中） */
  onSelect?: (slotId: string) => void;
  /** 「視差効果を減らす」のとき、○と矢印を動かさない */
  still?: boolean;
  onFail?: (message: string) => void;
  /** 最初のコマを描けたら呼ばれる */
  onReady?: () => void;
  handle?: Ref<Room3DHandle | null>;
}) {
  // 左の壁・手前と床・手前に飾った物まで、切れずに映る距離
  const cam = useRef<Cam>({ theta: 0.78, r: 8.5 });
  const start = useRef<Cam>({ theta: 0.78, r: 8.5 });
  const glRef = useRef<THREE.WebGLRenderer | null>(null);
  const visible = useVisible();
  // 最後に触った・部屋を変えた時刻（開いた直後も2秒は毎フレーム描いて、画像の読み込みを待つ）
  const touchAt = useRef(0);
  useEffect(() => {
    touchAt.current = Date.now();
  }, [room, selected, height]);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const size = useRef({ w: 1, h: 1 });
  const look = useMemo(() => roomLook({ wall: room.wall, floor: room.floor, theme: room.theme }, accent), [room.wall, room.floor, room.theme, accent]);

  // 部屋から外したガチャ景品の画像は、テクスチャを片付ける（端末のメモリを返す）
  const shown = useRef<{ uris: string[] }>({ uris: [] });
  useEffect(() => {
    const now = Object.values(room.slots).flatMap((v) => (v?.kind === "gacha" ? [v.ref] : []));
    shown.current.uris.filter((u) => !now.includes(u)).forEach(releaseTexture);
    shown.current.uris = now;
  }, [room.slots]);

  useImperativeHandle(handle, () => ({
    snapshot: async () => (glRef.current ? snapshotGL(glRef.current) : null),
  }));

  const pan = usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    activeOffsetX: [-8, 8],
    failOffsetY: [-14, 14],
    onBegin: () => {
      touchAt.current = Date.now();
      start.current = { ...cam.current };
    },
    onUpdate: (e) => {
      touchAt.current = Date.now();
      cam.current = {
        ...cam.current,
        theta: clamp(start.current.theta - e.translationX / 260, 0.12, 1.45),
      };
    },
    onDeactivate: (e) => {
      if (still) return;
      // 離したときの勢いの分だけ、すべらせて止める
      cam.current = { ...cam.current, theta: clamp(cam.current.theta - (e.velocityX * SLIDE) / 260, 0.12, 1.45) };
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onBegin: () => {
      touchAt.current = Date.now();
      start.current = { ...cam.current };
    },
    onUpdate: (e) => {
      touchAt.current = Date.now();
      cam.current = {
        ...cam.current,
        r: clamp(start.current.r / e.scale, 4.6, 10),
      };
    },
  });
  const tap = useTapGesture({
    runOnJS: true,
    enabled: !!onSelect,
    maxDistance: 10,
    onActivate: (e) => {
      if (!cameraRef.current) return;
      const id = pickSlot(slotsOnScreen(cameraRef.current, size.current, room), e.x, e.y, selected ?? undefined);
      if (id) onSelect?.(id);
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, tap);
  const full = { w: width, h: fullHeight };
  const box = shrink(full, height);

  return (
    <GLBoundary onFail={onFail}>
      <GestureDetector gesture={gesture}>
        <View
          onLayout={(e) => {
            size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
          }}
          style={{
            width: box.w,
            height: box.h,
            alignSelf: "center",
            borderRadius: 24,
            overflow: "hidden",
            backgroundColor: look.bg,
          }}
        >
          <FixedGL base={full} scale={(gl) => box.h / gl.h}>
          <Canvas
            camera={{ position: [5, 3.5, 5], fov: FOV }}
            gl={GL_PROPS}
            onCreated={({ gl }) => {
              gl.toneMapping = THREE.ACESFilmicToneMapping;
              gl.toneMappingExposure = EXPOSURE;
              protectGL(gl, onFail);
            }}
          >
            <color attach="background" args={[look.bg]} />
            <FrameLog label="部屋" active={visible} onFrame={onReady} />
            <Grab grabRef={glRef} />
            <FrameDriver active={visible} touchAtRef={touchAt} reduce={still} />
            <QualityWatch touchAtRef={touchAt} />
            <Rig cam={cam} cameraRef={cameraRef} idle={!still && !onSelect} touchAtRef={touchAt} />
            <RoomScene room={room} oshis={oshis} goods={goods} accent={accent} playing={playing} still={still} look={look} />
            {onSelect && selected !== null
              ? SLOTS.map((sl) => (
                  <Marker key={`${sl.id}-${selected === sl.id}`} slot={sl} selected={selected === sl.id} filled={!!room.slots[sl.id]} still={still} />
                ))
              : null}
          </Canvas>
          </FixedGL>
        </View>
      </GestureDetector>
    </GLBoundary>
  );
}
