/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
import "@/lib/polyfills";
import { Canvas, useFrame } from "@react-three/fiber/native";
import { Asset } from "expo-asset";
import { Image as ExpoImage } from "expo-image";
import { GLView } from "expo-gl";
import {
  Component,
  Suspense,
  useImperativeHandle,
  useMemo,
  useRef,
  use,
  type ReactNode,
  type Ref,
} from "react";
import { View } from "react-native";
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useSimultaneousGestures,
  useTapGesture,
} from "react-native-gesture-handler";
import * as THREE from "three";

import { RoomTheme3D } from "@/components/room-theme3d";
import { CHARA_IMAGES, type CharaImageName } from "@/lib/chara";
import { ITEM_IMAGES, type ItemImageName } from "@/lib/item-images";
import { itemById } from "@/lib/items";
import { pickSlot, type SlotOnScreen } from "@/lib/room-decor";
import { prizeArtFit } from "@/lib/room-decor";
import { FLOORS, SLOTS, type Slot } from "@/lib/room3d";
import type { GoodsItem, Oshi, Room3D, SlotItem } from "@/lib/types";

type Src = string | number;
const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/** 3D描画が失敗したら2Dに戻すための囲い */
class GLBoundary extends Component<
  { onFail?: (message: string) => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onFail?.(error instanceof Error ? `${error.name}: ${error.message}` : String(error));
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** 読めない画像の代わりに貼る薄いグレー（1画像の失敗で部屋全体を落とさない） */
function placeholderTex() {
  const t = new THREE.DataTexture(new Uint8Array([230, 230, 238, 255]), 1, 1);
  t.needsUpdate = true;
  return t;
}

const texCache = new Map<Src, Promise<THREE.Texture>>();

/**
 * r3f 標準の TextureLoader は RN の Image.getSize を使うが、端末内の写真で失敗することがある。
 * expo-image でサイズを取り、expo-gl が直接読める形（data.localUri）でテクスチャを作る。
 */
async function loadTex(src: Src): Promise<THREE.Texture> {
  try {
    let uri: string;
    if (typeof src === "number") {
      const a = await Asset.fromModule(src).downloadAsync();
      uri = a.localUri ?? a.uri;
    } else {
      uri = src;
    }
    const ref = await ExpoImage.loadAsync(uri);
    const width = Math.round(ref.width * (ref.scale || 1));
    const height = Math.round(ref.height * (ref.scale || 1));
    ref.release?.();
    const t = new THREE.Texture();
    t.image = { data: { localUri: uri }, width, height };
    t.flipY = true;
    (t as unknown as { isDataTexture: boolean }).isDataTexture = true;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  } catch (e) {
    console.warn("3D texture load failed", src, e);
    return placeholderTex();
  }
}

function useTex(src: Src) {
  let p = texCache.get(src);
  if (!p) {
    p = loadTex(src);
    texCache.set(src, p);
  }
  return use(p);
}

function aspectOf(tex: THREE.Texture) {
  const img = tex.image as { width?: number; height?: number } | undefined;
  return img?.width && img?.height ? img.width / img.height : 1;
}

/** カメラの方を向くアクスタ風の立て看板 */
function Standee({
  src,
  pos,
  h,
  base = true,
  border,
}: {
  src: Src;
  pos: [number, number, number];
  h: number;
  base?: boolean;
  border?: boolean;
}) {
  const tex = useTex(src);
  // 余白つきの缶バッジの画像は、余白の分だけ大きくして下げる（前の画像と同じ大きさ・高さに見せる）
  const fit = prizeArtFit(src, aspectOf(tex));
  const a = clamp(aspectOf(tex), 0.4, 1.6);
  const ph = h * fit.scale;
  const w = ph * a;
  const sink = h * fit.drop;
  const turn = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (turn.current)
      turn.current.rotation.y = Math.atan2(
        camera.position.x - pos[0],
        camera.position.z - pos[2],
      );
  });
  const lift = base ? 0.04 : 0;
  return (
    <group position={pos}>
      <group ref={turn}>
        {border ? (
          <mesh position={[0, lift + h / 2, -0.012]}>
            <boxGeometry args={[w + 0.08, h + 0.08, 0.02]} />
            <meshBasicMaterial color="#ffffff" toneMapped={false} />
          </mesh>
        ) : null}
        <mesh position={[0, lift + ph / 2 - sink, 0]}>
          <planeGeometry args={[w, ph]} />
          {/* 部屋の明かりで沈まないよう、絵の色をそのまま出す（夜の部屋でも飾った物が主役に見える） */}
          <meshBasicMaterial
            map={tex}
            transparent
            alphaTest={0.08}
            side={THREE.DoubleSide}
            toneMapped={false}
          />
        </mesh>
      </group>
      {base ? (
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry
            args={[
              Math.max(0.12, w * 0.42),
              Math.max(0.13, w * 0.46),
              0.04,
              32,
            ]}
          />
          <meshPhysicalMaterial
            color="#ffffff"
            transparent
            opacity={0.55}
            roughness={0.1}
            clearcoat={1}
          />
        </mesh>
      ) : (
        // 台のない小物は、足もとに影をつけて浮いて見えないようにする
        <mesh position={[0, 0.004, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[w * 0.36, 28]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.16} depthWrite={false} />
        </mesh>
      )}
    </group>
  );
}

/** 壁に貼るポスター（額つき） */
function Poster({
  src,
  slot,
  frame = true,
  frameColor,
}: {
  src: Src;
  slot: Slot;
  frame?: boolean;
  frameColor: string;
}) {
  const tex = useTex(src);
  const a = clamp(aspectOf(tex), 0.5, 1.6);
  // 余白つきの缶バッジの画像は、余白の分だけ大きくして下げる（前の画像と同じ大きさ・位置に見せる）
  const fit = prizeArtFit(src, aspectOf(tex));
  const h = slot.h * fit.scale;
  const w = h * a;
  const down = slot.h * fit.center;
  const rot: [number, number, number] =
    slot.face === "left" ? [0, Math.PI / 2, 0] : [0, 0, 0];
  return (
    <group position={slot.pos} rotation={rot}>
      {frame ? (
        <mesh position={[0, 0, 0.015]}>
          <boxGeometry args={[w + 0.12, h + 0.12, 0.03]} />
          <meshStandardMaterial
            color={frameColor}
            metalness={0.5}
            roughness={0.3}
          />
        </mesh>
      ) : null}
      <mesh position={[0, -down, 0.035]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial
          map={tex}
          transparent
          alphaTest={0.08}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
}

function srcFor(
  it: SlotItem,
  oshis: Oshi[],
  goods: GoodsItem[],
): { src?: Src; photo?: boolean } {
  if (it.kind === "goods")
    return { src: goods.find((g) => g.id === it.ref)?.imageUri };
  if (it.kind === "gacha") return { src: it.ref };
  const o = oshis.find((x) => x.id === it.ref);
  if (it.kind === "cutout") return { src: o?.cutoutUri };
  if (it.kind === "oshi") return { src: o?.photoUri, photo: true };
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
}: {
  slot: Slot;
  it: SlotItem;
  oshis: Oshi[];
  goods: GoodsItem[];
  accent: string;
}) {
  const { src, photo } = srcFor(it, oshis, goods);
  if (!src) return null;
  if (slot.kind === "wall")
    return <Poster src={src} slot={slot} frame={photo} frameColor={accent} />;
  return (
    <Standee
      src={src}
      pos={slot.pos}
      h={slot.h}
      base={it.kind !== "item"}
      border={photo}
    />
  );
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

function Furniture({
  wall,
  floor,
  accent,
  dark,
}: {
  wall: string;
  floor: string;
  accent: string;
  dark: boolean;
}) {
  const wood = dark ? "#3B3F5C" : "#E9DCCB";
  const rows = [0.6, 1.3, 2.0, 2.7];
  // 壁と床は、見える範囲より広く張る（上や手前に部屋の外の色が出ないように）。左奥の角の位置は変わらない
  const L = 16;
  const H = 8;
  const mid = L / 2 - 3;
  return (
    <group>
      {/* 床と壁 */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[mid, 0, mid]}>
        <planeGeometry args={[L, L]} />
        <meshStandardMaterial color={floor} roughness={0.8} />
      </mesh>
      {Array.from({ length: 13 }, (_, i) => -2.4 + i * 1.2).map((x) => (
        <mesh
          key={x}
          position={[x + 0.6, 0.002, mid]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[0.01, L]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.06} />
        </mesh>
      ))}
      <mesh position={[mid, H / 2, -3]}>
        <planeGeometry args={[L, H]} />
        <meshStandardMaterial color={wall} roughness={0.9} />
      </mesh>
      <mesh position={[-3, H / 2, mid]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[L, H]} />
        <meshStandardMaterial color={wall} roughness={0.9} />
      </mesh>
      <mesh position={[mid, 0.06, -2.98]}>
        <boxGeometry args={[L, 0.12, 0.03]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      <mesh position={[-2.98, 0.06, mid]}>
        <boxGeometry args={[0.03, 0.12, L]} />
        <meshStandardMaterial color="#ffffff" />
      </mesh>
      {/* ラグ */}
      <mesh position={[0.2, 0.012, 0.6]}>
        <cylinderGeometry args={[1.45, 1.45, 0.02, 48]} />
        <meshStandardMaterial
          color={accent}
          roughness={1}
          transparent
          opacity={0.55}
        />
      </mesh>
      {/* 棚 */}
      <group position={[0, 0, -2.65]}>
        {[-1.15, 1.15].map((x) => (
          <mesh key={x} position={[x, 1.35, 0]}>
            <boxGeometry args={[0.06, 2.7, 0.5]} />
            <meshStandardMaterial color={wood} roughness={0.6} />
          </mesh>
        ))}
        {rows.map((y) => (
          <mesh key={y} position={[0, y, 0]}>
            <boxGeometry args={[2.36, 0.05, 0.5]} />
            <meshStandardMaterial color={wood} roughness={0.6} />
          </mesh>
        ))}
        <mesh position={[0, 0.3, 0]}>
          <boxGeometry args={[2.36, 0.6, 0.5]} />
          <meshStandardMaterial color={wood} roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.35, -0.24]}>
          <boxGeometry args={[2.3, 2.7, 0.02]} />
          <meshStandardMaterial
            color={accent}
            roughness={0.8}
            transparent
            opacity={0.35}
          />
        </mesh>
      </group>
      {/* 窓 */}
      <group position={[1.75, 2.05, -2.97]}>
        <mesh>
          <boxGeometry args={[1.5, 1.15, 0.05]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
        <mesh position={[0, 0, 0.03]}>
          <planeGeometry args={[1.36, 1.0]} />
          <meshBasicMaterial color={dark ? "#1B2A5A" : "#BFE6FF"} />
        </mesh>
        <mesh position={[0, 0, 0.04]}>
          <boxGeometry args={[0.04, 1.0, 0.02]} />
          <meshStandardMaterial color="#ffffff" />
        </mesh>
      </group>
      {/* 机 */}
      <group position={[2.15, 0, 0.65]}>
        <mesh position={[0, 0.78, 0]}>
          <boxGeometry args={[0.8, 0.05, 1.7]} />
          <meshStandardMaterial color={wood} roughness={0.5} />
        </mesh>
        {[
          [-0.35, -0.78],
          [0.35, -0.78],
          [-0.35, 0.78],
          [0.35, 0.78],
        ].map(([x, z]) => (
          <mesh key={`${x}${z}`} position={[x, 0.38, z]}>
            <boxGeometry args={[0.05, 0.76, 0.05]} />
            <meshStandardMaterial color={wood} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** 推し色のガーランドライト。曲が流れていると明滅する */
function Garland({ color, playing }: { color: string; playing: boolean }) {
  const mats = useRef<(THREE.MeshStandardMaterial | null)[]>([]);
  const light = useRef<THREE.PointLight>(null);
  const bulbs = useMemo(() => {
    const out: [number, number, number][] = [];
    for (let i = 0; i < 11; i++)
      out.push([
        -2.9 + i * 0.55,
        3.25 - Math.sin((i / 10) * Math.PI) * 0.25,
        -2.92,
      ]);
    for (let i = 1; i < 10; i++)
      out.push([
        -2.92,
        3.25 - Math.sin((i / 10) * Math.PI) * 0.25,
        -2.9 + i * 0.55,
      ]);
    return out;
  }, []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    mats.current.forEach((m, i) => {
      if (m)
        m.emissiveIntensity = playing
          ? 1.2 + Math.sin(t * 6 + i * 0.9) * 1.0
          : 0.9;
    });
    if (light.current)
      light.current.intensity = playing ? 6 + Math.sin(t * 4) * 3 : 3;
  });
  return (
    <group>
      {bulbs.map((p, i) => (
        <mesh key={i} position={p}>
          <sphereGeometry args={[0.06, 12, 12]} />
          <meshStandardMaterial
            ref={(m) => {
              mats.current[i] = m;
            }}
            color={color}
            emissive={color}
            emissiveIntensity={1}
          />
        </mesh>
      ))}
      <pointLight
        ref={light}
        position={[0, 3, 0]}
        color={color}
        intensity={3}
        distance={9}
        decay={1.2}
      />
    </group>
  );
}

type Cam = { theta: number; r: number };

function Rig({ cam, cameraRef }: { cam: { current: Cam }; cameraRef: { current: THREE.Camera | null } }) {
  const target = useMemo(() => new THREE.Vector3(-0.2, 1.1, -0.6), []);
  useFrame(({ camera }) => {
    const { theta, r } = cam.current;
    const want = new THREE.Vector3(
      Math.sin(theta) * r - 0.2,
      2.6 + r * 0.12,
      Math.cos(theta) * r - 0.6,
    );
    camera.position.lerp(want, 0.18);
    camera.lookAt(target);
    cameraRef.current = camera;
  });
  return null;
}

export type Room3DHandle = { snapshot: () => Promise<string | null> };

export function Room3DView({
  room,
  oshis,
  goods,
  accent,
  playing,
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
  height: number;
  /** 選んでいる置き場所。null なら選ばない（壁・床を選んでいるとき） */
  selected?: string | null;
  /** 渡すと、置き場所の○を出し、タップで選べる（模様替え中） */
  onSelect?: (slotId: string) => void;
  /** 「視差効果を減らす」のとき、○と矢印を動かさない */
  still?: boolean;
  onFail?: (message: string) => void;
  /** 3秒ほど問題なく描けたら呼ばれる */
  onReady?: () => void;
  handle?: Ref<Room3DHandle | null>;
}) {
  // 左の壁・手前と床・手前に飾った物まで、切れずに映る距離
  const cam = useRef<Cam>({ theta: 0.78, r: 8.5 });
  const start = useRef<Cam>({ theta: 0.78, r: 8.5 });
  const glRef = useRef<WebGL2RenderingContext | null>(null);
  const cameraRef = useRef<THREE.Camera | null>(null);
  const size = useRef({ w: 1, h: 1 });
  const floor =
    FLOORS.find((f) => f.id === room.floor)?.color ?? FLOORS[0].color;
  const dark =
    room.floor === "night" || ["#2A2F4A", "#10306B"].includes(room.wall);

  useImperativeHandle(handle, () => ({
    snapshot: async () => {
      const gl = glRef.current;
      if (!gl) return null;
      const r = await GLView.takeSnapshotAsync(gl as never, { format: "png" });
      return typeof r.uri === "string" ? r.uri : null;
    },
  }));

  const pan = usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    activeOffsetX: [-8, 8],
    failOffsetY: [-14, 14],
    onBegin: () => {
      start.current = { ...cam.current };
    },
    onUpdate: (e) => {
      cam.current = {
        ...cam.current,
        theta: clamp(start.current.theta - e.translationX / 260, 0.12, 1.45),
      };
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onBegin: () => {
      start.current = { ...cam.current };
    },
    onUpdate: (e) => {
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

  return (
    <GLBoundary onFail={onFail}>
      <GestureDetector gesture={gesture}>
        <View
          onLayout={(e) => {
            size.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
          }}
          style={{
            height,
            borderRadius: 24,
            overflow: "hidden",
            backgroundColor: dark ? "#0B1020" : "#FBEFF4",
          }}
        >
          <Canvas
            camera={{ position: [5, 3.5, 5], fov: 42 }}
            gl={{ antialias: true }}
            onCreated={({ gl }) => {
              glRef.current = gl.getContext() as WebGL2RenderingContext;
              setTimeout(() => onReady?.(), 3000);
              gl.toneMapping = THREE.ACESFilmicToneMapping;
            }}
          >
            <color attach="background" args={[dark ? "#0B1020" : "#FBEFF4"]} />
            <Rig cam={cam} cameraRef={cameraRef} />
            <ambientLight intensity={dark ? 0.55 : 1.1} />
            <hemisphereLight args={["#ffffff", floor, dark ? 0.4 : 0.8]} />
            <directionalLight
              position={[4, 6, 3]}
              intensity={dark ? 0.6 : 1.6}
            />
            <Furniture
              wall={room.wall}
              floor={floor}
              accent={accent}
              dark={dark}
            />
            <Garland color={accent} playing={playing} />
            <RoomTheme3D id={room.theme} still={still} />
            {SLOTS.map((s) => {
              const it = room.slots[s.id];
              return it ? (
                <Suspense key={s.id} fallback={null}>
                  <SlotThing
                    slot={s}
                    it={it}
                    oshis={oshis}
                    goods={goods}
                    accent={accent}
                  />
                </Suspense>
              ) : null;
            })}
            {onSelect && selected !== null
              ? SLOTS.map((sl) => (
                  <Marker key={`${sl.id}-${selected === sl.id}`} slot={sl} selected={selected === sl.id} filled={!!room.slots[sl.id]} still={still} />
                ))
              : null}
          </Canvas>
        </View>
      </GestureDetector>
    </GLBoundary>
  );
}
