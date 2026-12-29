/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// ガチャのアイテム（トレカ・缶バッジ・チェキ・うちわ・デコシール）を立体で作る。
// 推しの写真・切り抜きに、前もって立体で描いた絵（assets/goods3d）と文字の画像を、少しずつ奥行きをつけて重ねる。
// どれも「幅およそ1・高さおよそ1.4、原点は下の真ん中、正面は +z」にそろえてある。
import { Suspense, useEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';

import { tone } from '@/components/gacha/items';
import { GOODS_ASSETS, type GoodsAsset } from '@/components/goods3d-assets';
import { readableTextColor } from '@/lib/colors';
import { CHARA_IMAGES } from '@/lib/chara';
import type { GachaItem } from '@/lib/gacha/catalog';
import type { Crop, OwnPhoto } from '@/lib/goods-photo';
import { CARD_WINDOW, GOODS_VIEW, goodsArtId, goodsShape, inkOn, type GoodsArtId } from '@/lib/goods3d';
import { noPhotoSrc } from '@/lib/oshi-photo';
import { TEXT3D, type Text3DKey } from '@/lib/text3d';
import type { Oshi } from '@/lib/types';

import type { Src } from './gl';
import { aspectOf, AURA, coverUV, cropUV, glossyPrint, metalMaterial, radialTex, rainbowAuraTex, rainbowBandTex, roundedRectShape, useDisposable, useImage, usePicture, useTex, type MetalKind } from './kit';

export type Oshi3D = Pick<Oshi, 'id' | 'name' | 'colors' | 'photoUri' | 'cutoutUri'> & { /** グッズに選んだ写真（アイテムID → 写真） */ goods?: Record<string, OwnPhoto>; /** 見ているグッズに選んだ写真の見せ方。photoUri がその写真のとき */ crop?: Crop };

export const oshiColor3D = (o?: Oshi3D) => o?.colors[0] ?? '#1E9BFF';
/** 推しの写真。写真のない推し（龍青以外）は推しの色の板（ほかの人の写真は出さない） */
export const photoSrc3D = (o?: Oshi3D): Src => o?.photoUri ?? noPhotoSrc(o) ?? CHARA_IMAGES.ryusei_upper;
/** 切り抜き（あれば）。龍青はちびキャラ */
export const cutoutSrc3D = (o?: Oshi3D, sticker = false): Src | undefined => {
  if (o?.crop) return undefined;
  if (o?.cutoutUri) return o.cutoutUri;
  if (!o || o.id === 'ryusei') return sticker ? CHARA_IMAGES.ryusei_sticker : CHARA_IMAGES.ryusei_chibi;
  return undefined;
};

/* ───────── 部品 ───────── */

/** たて長の写真の上をそろえるときの、coverUV の focusY */
const topFocus = (tex: number, plane: number) => (tex < plane ? 1 - tex / plane / 2 : 0.5);

/** 写真を貼った板（はみ出して埋める） */
function PhotoPlane({ src, w, h, z = 0, y = 0, x = 0, gloss = true, top = false, crop }: { crop?: Crop; src: Src; w: number; h: number; z?: number; y?: number; x?: number; gloss?: boolean; /** たて長の写真は上をそろえる */ top?: boolean }) {
  const tex = usePicture(src);
  const geo = useDisposable(useMemo(() => (crop ? cropUV(new THREE.PlaneGeometry(w, h), aspectOf(tex), w / h, crop) : coverUV(new THREE.PlaneGeometry(w, h), aspectOf(tex), w / h, top ? topFocus(aspectOf(tex), w / h) : 0.5)), [tex, w, h, top, crop]));
  const mat = useDisposable(useMemo(() => (gloss ? glossyPrint(tex) : new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), [tex, gloss]));
  return <mesh geometry={geo} material={mat} position={[x, y, z]} />;
}

/** 写真を丸く貼った板 */
function PhotoDisc({ src, r, z = 0, y = 0, x = 0, top = false, crop }: { crop?: Crop; src: Src; r: number; z?: number; y?: number; x?: number; top?: boolean }) {
  const tex = usePicture(src);
  const geo = useDisposable(useMemo(() => (crop ? cropUV(new THREE.CircleGeometry(r, 48), aspectOf(tex), 1, crop) : coverUV(new THREE.CircleGeometry(r, 48), aspectOf(tex), 1, top ? topFocus(aspectOf(tex), 1) : 0.55)), [tex, r, top, crop]));
  const mat = useDisposable(useMemo(() => glossyPrint(tex), [tex]));
  return <mesh geometry={geo} material={mat} position={[x, y, z]} />;
}

/** 切り抜き（透過画像）を、はみ出さずに入る大きさで立てる。下ぞろえ */
function CutoutPlane({ src, maxW, maxH, x = 0, y = 0, z = 0, center = false }: { src: Src; maxW: number; maxH: number; x?: number; y?: number; z?: number; center?: boolean }) {
  const tex = usePicture(src);
  const a = aspectOf(tex);
  const h = Math.min(maxH, maxW / a);
  const w = h * a;
  return (
    <mesh position={[x, center ? y : y + h / 2, z]}>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={tex} transparent alphaTest={0.06} toneMapped={false} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** 前もって作った文字の画像。line があればフチを後ろに重ねる */
export function TextPlane({ k, h, color, line, shadow, x = 0, y = 0, z = 0, rot = 0, glow, order }: { /** 立体の絵より後に描く（2）。位置が絵のまん中から離れていても、絵にかくれない */ order?: number; k: Text3DKey; h: number; color: string; line?: string; shadow?: string; x?: number; y?: number; z?: number; rot?: number; glow?: boolean }) {
  const t = TEXT3D[k];
  const fill = useTex(t.fill);
  const lineTex = useTex((t.line ?? t.fill) as number);
  const w = h * t.aspect;
  return (
    <group position={[x, y, z]} rotation={[0, 0, rot]}>
      {shadow ? (
        <mesh renderOrder={order} position={[0, -h * 0.04, -0.002]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={t.line ? lineTex : fill} color={shadow} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      ) : null}
      {line && t.line ? (
        <mesh renderOrder={order} position={[0, 0, -0.001]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={lineTex} color={line} transparent depthWrite={false} toneMapped={!glow} />
        </mesh>
      ) : null}
      <mesh renderOrder={order}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={fill} color={color} transparent depthWrite={false} toneMapped={!glow} />
      </mesh>
    </group>
  );
}

/** 虹の帯を足す形に、真ん中（推しの顔）は 0、ふちは 1 の強さを付ける */
function edgeWeighted(g: THREE.BufferGeometry, hw: number, hh: number) {
  const p = g.getAttribute('position');
  const cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i) / hw, p.getY(i) / hh);
    cols.fill(THREE.MathUtils.smoothstep(r, 0.62, 1.12), i * 3, i * 3 + 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  return g;
}

/** カードのふち寄りを流れる虹の帯（下の絵に光だけを足す。推しの顔のある真ん中には重ねない） */
function RainbowFilm({ w, h, z, strength = 1 }: { w: number; h: number; z: number; strength?: number }) {
  const geo = useDisposable(useMemo(() => edgeWeighted(new THREE.PlaneGeometry(w, h, 14, 18), w / 2, h / 2), [w, h]));
  return (
    <mesh position={[0, 0, z]} geometry={geo} renderOrder={2}>
      <meshBasicMaterial map={rainbowBandTex()} vertexColors transparent opacity={0.75 * strength} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

const RARITY_KEY: Text3DKey[] = ['r_R', 'r_SR', 'r_SSR', 'r_UR'];
const RARITY_INK = ['#BFE3FF', '#EEF2F8', '#FFE27A', '#FFFFFF'];
const RARITY_LINE = ['#0B3A6B', '#2B3448', '#5A3A00', '#7A3DB8'];

/* ───────── 立体の絵の板 ───────── */

const { w: VW, h: VH } = GOODS_VIEW;

/**
 * グッズの絵1枚の板（絵のまん中が原点）。ふち・飾り・つやは、前もって立体で描いた絵なので、光を当て直さずそのまま出す。
 * color: 推し色の部分。r: 丸く切る（缶バッジ）。win: 四角く切る（写真の窓の奥の絵）
 */
function ArtPlane({ src, z, color, r, win, order }: { src: number; z: number; order?: number; color?: string; r?: number; win?: { w: number; h: number } }) {
  const tex = useTex(src);
  const w = win?.w;
  const h = win?.h;
  const geo = useDisposable(useMemo(() => {
    const g = r ? new THREE.CircleGeometry(r, 48) : new THREE.PlaneGeometry(w ?? VW, h ?? VH);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / VW + 0.5, pos.getY(i) / VH + 0.5);
    uv.needsUpdate = true;
    return g;
  }, [r, w, h]));
  return (
    <mesh renderOrder={order} geometry={geo} position={[0, 0, z]}>
      <meshBasicMaterial map={tex} color={color ?? '#FFFFFF'} transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/**
 * 手前の絵（推し色の部分と、ふち・飾り・つや）。
 * すける板の重なる順は、板のまん中までの奥行きで決まる。まん中の高さが切り抜きと違うと前後が入れかわるので、order で必ず後に描く
 */
function FrontArt({ art, color, z, r }: { art: GoodsAsset; color: string; z: number; r?: number }) {
  return (
    <>
      {art.tint3d ? <ArtPlane src={art.tint3d} color={color} z={z} r={r} order={1} /> : null}
      <ArtPlane order={1} src={art.over3d} z={z + 0.004} r={r} />
    </>
  );
}

/* ───────── 缶バッジ ───────── */

const RIM_ART: Partial<Record<MetalKind, GoodsArtId>> = { oshi: 'badge-0', holo: 'badge-1', gold: 'badge-2', aurora: 'badge-3' };

/** ガチャの缶バッジ（直径 d の丸い本体。まん中が原点、正面 +z）。deco: まわりの飾り（リボンなど）も出す */
function GoodsBadge3D({ id, src, crop, d, color, deco }: { crop?: Crop; id: GoodsArtId; src: Src; d: number; color: string; deco?: boolean }) {
  const coin = goodsShape(id).coin ?? 0.5;
  const back = useDisposable(useMemo(() => new THREE.CylinderGeometry(0.42, 0.4, 0.05, 40).rotateX(Math.PI / 2), []));
  const metal = useDisposable(useMemo(() => metalMaterial('silver', color), [color]));
  return (
    <group scale={d / 2 / coin}>
      <mesh geometry={back} material={metal} position={[0, 0, -0.03]} />
      <PhotoDisc src={src} crop={crop} r={0.435} top />
      <FrontArt art={GOODS_ASSETS[id]} color={color} z={0.012} r={deco ? undefined : coin} />
    </group>
  );
}

/** 缶バッジ（直径 d、中心が原点、正面 +z）。ガチャの物は立体の絵、手持ちグッズの物は少しふくらんだ面に写真と銀のふち */
export function Badge3D(p: { src: Src; /** 自分で選んだ写真の見せ方 */ crop?: Crop; rim: MetalKind; d: number; color: string }) {
  const art = RIM_ART[p.rim];
  return art ? <GoodsBadge3D id={art} src={p.src} crop={p.crop} d={p.d} color={p.color} /> : <PlainBadge3D {...p} />;
}

function PlainBadge3D({ src, rim, d, color }: { src: Src; rim: MetalKind; d: number; color: string }) {
  const tex = usePicture(src);
  const R = d / 2;
  const fr = R * 0.93;
  const dome = R * 0.085;
  const face = useDisposable(useMemo(() => {
    const g = new THREE.CircleGeometry(fr, 48, 0, Math.PI * 2);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const q = Math.hypot(p.getX(i), p.getY(i)) / fr;
      p.setZ(i, dome * (1 - q * q));
    }
    g.computeVertexNormals();
    return coverUV(g, aspectOf(tex), 1, 0.56);
  }, [tex, fr, dome]));
  const ring = useDisposable(useMemo(() => {
    const pts = [
      new THREE.Vector2(fr * 0.995, 0.002 * d),
      new THREE.Vector2(R * 0.975, 0.006 * d),
      new THREE.Vector2(R * 0.995, -0.004 * d),
      new THREE.Vector2(R, -0.03 * d),
      new THREE.Vector2(R * 0.99, -0.055 * d),
      new THREE.Vector2(R * 0.95, -0.065 * d),
    ];
    const g = new THREE.LatheGeometry(pts, 48);
    g.rotateX(Math.PI / 2);
    return g;
  }, [fr, R, d]));
  const faceMat = useDisposable(useMemo(() => glossyPrint(tex), [tex]));
  const rimMat = useDisposable(useMemo(() => metalMaterial(rim, color), [rim, color]));
  return (
    <group>
      <mesh geometry={face} material={faceMat} />
      <mesh geometry={ring} material={rimMat} />
      {/* 裏（銀色のピン） */}
      <mesh position={[0, 0, -0.064 * d]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[R * 0.95, 40]} />
        <meshStandardMaterial color="#C9CED6" metalness={0.9} roughness={0.35} />
      </mesh>
    </group>
  );
}

/* ───────── トレカ ───────── */

/** カードの厚みになる板（絵のふちより少し小さい） */
function CardBody({ kind, color, tint }: { kind: MetalKind; color: string; tint?: string }) {
  const geo = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(0.96, 1.36, 0.05), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 10 }), []));
  const mat = useDisposable(useMemo(() => (tint ? new THREE.MeshPhysicalMaterial({ color: tint, metalness: 0.75, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.08 }) : metalMaterial(kind, color)), [kind, color, tint]));
  return (
    <>
      <mesh geometry={geo} material={mat} position={[0, 0, -0.028]} />
      <mesh position={[0, 0, -0.036]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[0.92, 1.3]} />
        <meshStandardMaterial color={tone(color, -0.55)} roughness={0.5} metalness={0.3} />
      </mesh>
    </>
  );
}

/** 上から下へ濃くなる色の板 */
function FadePlane({ w, h, color, bottom, y = 0, z }: { w: number; h: number; color: string; bottom: number; y?: number; z: number }) {
  const geo = useDisposable(useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h, 1, 4);
    const pos = g.getAttribute('position');
    const col = new THREE.Color(color);
    const cols = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) cols.set([col.r, col.g, col.b, pos.getY(i) < 0 ? bottom : 0], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 4));
    return g;
  }, [w, h, color, bottom]));
  return (
    <mesh geometry={geo} position={[0, y, z]}>
      <meshBasicMaterial vertexColors transparent depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

const CARD_METAL: MetalKind[] = ['oshi', 'silver', 'gold', 'aurora'];

function Card3D({ item, oshi }: { item: GachaItem; oshi?: Oshi3D }) {
  const c = oshiColor3D(oshi);
  const id = goodsArtId(item);
  const art = GOODS_ASSETS[id];
  const { backOf, cut: place = { bottom: 0, height: 0.95 } } = goodsShape(id);
  const backId = backOf ?? id;
  const back = GOODS_ASSETS[backId].back3d;
  // 切り抜きが読めないときは、写真で見せる
  const cutSrc = cutoutSrc3D(oshi);
  const cut = useImage(cutSrc) ? cutSrc : undefined;
  const { w, h } = CARD_WINDOW;
  return (
    <group position={[0, -art.box[1], 0]}>
      <CardBody kind={CARD_METAL[item.rarity]} color={c} tint={item.tint?.[1]} />
      {cut && back ? (
        <>
          <mesh position={[0, 0, 0.001]}>
            <planeGeometry args={[w, h]} />
            <meshBasicMaterial color={c} toneMapped={false} />
          </mesh>
          <ArtPlane src={back} win={CARD_WINDOW} z={0.002} />
          {backId === 'card-1' ? <FadePlane w={w} h={h} color={c} bottom={0.5} z={0.003} /> : null}
          {/* 切り抜きは少し手前に浮かせて、角度を変えると飛び出して見える */}
          <CutoutPlane src={cut} maxW={w * 1.0} maxH={h * place.height} y={(place.bottom - 0.5) * h} z={0.03} />
        </>
      ) : (
        <PhotoPlane src={photoSrc3D(oshi)} crop={oshi?.crop} w={w} h={h} z={0.002} top gloss={false} />
      )}
      <FadePlane w={w} h={h * 0.22} color="#000000" bottom={0.62} y={-h * 0.39} z={0.034} />
      {item.series === 'shop' || item.type !== 'frame' ? null : <TextPlane order={2} k={RARITY_KEY[item.rarity]} h={0.1} color={RARITY_INK[item.rarity]} line={RARITY_LINE[item.rarity]} x={-w / 2 + 0.14} y={-h / 2 + 0.09} z={0.036} />}
      <FrontArt art={art} color={c} z={0.04} />
      {item.rarity === 3 ? <RainbowFilm w={w} h={h} z={0.05} strength={0.7} /> : null}
    </group>
  );
}

/* ───────── 絵を貼るカード（誕生日カード） ───────── */

/** 写した絵を貼ったカード。絵が読めなければ instead（立体のカード）を見せて、知らせる */
function FaceCard({ item, src, instead, onGone }: { item: GachaItem; src: string; instead: ReactNode; onGone?: (src: string) => void }) {
  const tex = useImage(src);
  const gone = !tex;
  useEffect(() => {
    if (gone) onGone?.(src);
  }, [gone, src, onGone]);
  return tex ? <FaceCard3D item={item} tex={tex} /> : instead;
}

/** 写したお祝いカードの絵（まわりは透明）を、厚みのあるカードの前に立てる */
function FaceCard3D({ item, tex }: { item: GachaItem; tex: THREE.Texture }) {
  return (
    <group position={[0, 0.7, 0]}>
      {/* 厚みの板は、絵の形からはみ出さない大きさにする */}
      <group scale={item.type === 'cheki' ? 0.78 : 0.88} rotation={[0, 0, item.type === 'cheki' ? -0.05 : 0]}>
        <CardBody kind={item.rarity === 3 ? 'aurora' : item.rarity === 2 ? 'gold' : 'white'} color="#FFFFFF" />
      </group>
      <mesh position={[0, 0, 0.004]} renderOrder={1}>
        <planeGeometry args={[1, 1.4]} />
        <meshBasicMaterial map={tex} transparent depthWrite={false} toneMapped={false} />
      </mesh>
      {item.rarity === 3 && item.type !== 'cheki' ? <RainbowFilm w={0.78} h={1.1} z={0.012} strength={0.7} /> : null}
    </group>
  );
}

/* ───────── チェキ ───────── */

const CHEKI_TEXT: Record<string, Text3DKey> = {
  今日も推しが尊い: 'c_toutoi',
  ずっと応援してる: 'c_ouen',
  出会えてよかった: 'c_deaete',
  いつもありがとう: 'c_arigato',
};

function Cheki3D({ item, oshi }: { item: GachaItem; oshi?: Oshi3D }) {
  const c = oshiColor3D(oshi);
  const id = goodsArtId(item);
  const art = GOODS_ASSETS[id];
  const slot = goodsShape(id).slot;
  const body = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(0.8, 1.27, 0.02), { depth: 0.014, bevelEnabled: false, curveSegments: 4 }), []));
  const mat = useDisposable(useMemo(() => metalMaterial(item.style === 'foil' ? 'gold' : 'white', c), [item.style, c]));
  const sign = useDisposable(useMemo(() => {
    if (item.style !== 'sign') return null;
    const pts = [
      [-0.18, -0.02],
      [-0.12, 0.06],
      [-0.08, -0.04],
      [-0.03, 0.07],
      [0.0, -0.05],
      [0.05, 0.05],
      [0.1, -0.03],
      [0.16, 0.04],
      [0.2, -0.06],
    ].map(([x, y]) => new THREE.Vector3(x, y, 0));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.008, 6, false);
  }, [item.style]));
  const gold = useDisposable(useMemo(() => metalMaterial('gold', c), [c]));
  if ('r' in slot) return null;
  return (
    <group position={[0, -art.box[1], 0]}>
      <group rotation={[0, 0, (slot.rot * Math.PI) / 180]}>
        <mesh geometry={body} material={mat} position={[0, 0, -0.016]} />
      </group>
      <group position={[slot.x, slot.y, 0]} rotation={[0, 0, (slot.rot * Math.PI) / 180]}>
        <PhotoPlane src={photoSrc3D(oshi)} crop={oshi?.crop} w={slot.w + 0.01} h={slot.h + 0.01} z={0.001} top gloss={false} />
        {sign ? (
          <group position={[slot.w * 0.16, -slot.h * 0.33, 0.016]} rotation={[0, 0, 0.25]}>
            <mesh geometry={sign} material={gold} />
            <TextPlane order={2} k="heart" h={0.08} color="#FFE27A" x={0.25} y={0.02} z={0.002} />
          </group>
        ) : null}
      </group>
      <FrontArt art={art} color={c} z={0.006} />
      <TextPlane order={2} k={CHEKI_TEXT[item.text ?? ''] ?? 'c_toutoi'} h={0.08} color={item.style === 'foil' ? '#5A3A00' : c} y={-0.5} z={0.014} rot={(slot.rot * Math.PI) / 180} />
    </group>
  );
}

/* ───────── うちわ ───────── */

function Uchiwa3D({ item, oshi }: { item: GachaItem; oshi?: Oshi3D }) {
  const c = oshiColor3D(oshi);
  const id = goodsArtId(item);
  const art = GOODS_ASSETS[id];
  const slot = goodsShape(id).slot;
  const disc = useDisposable(useMemo(() => new THREE.CylinderGeometry(0.44, 0.44, 0.016, 48).rotateX(Math.PI / 2), []));
  const plastic = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: tone(c, 0.1), roughness: 0.22, clearcoat: 1, metalness: 0.05 }), [c]));
  if (!('r' in slot)) return null;
  return (
    <group position={[0, -art.box[1], 0]}>
      <mesh geometry={disc} material={plastic} position={[0, slot.y, -0.012]} />
      <PhotoDisc src={photoSrc3D(oshi)} crop={oshi?.crop} r={slot.r + 0.005} x={slot.x} y={slot.y} z={0.001} top />
      <FrontArt art={art} color={tone(c, inkOn(id, readableTextColor(c) !== '#FFFFFF'))} z={0.008} />
    </group>
  );
}

/* ───────── デコシール ───────── */

function Sticker3D({ item, oshi }: { item: GachaItem; oshi?: Oshi3D }) {
  const c = oshiColor3D(oshi);
  const id = goodsArtId(item);
  const art = GOODS_ASSETS[id];
  const { slot, die } = goodsShape(id);
  const cutSrc = cutoutSrc3D(oshi, true);
  const cut = useImage(cutSrc) ? cutSrc : undefined;
  if (!('r' in slot) || !die) return null;
  return (
    <group position={[0, -art.box[1], 0]}>
      {art.back3d ? <ArtPlane src={art.back3d} z={0} /> : null}
      {cut ? <CutoutPlane src={cut} maxW={die.w} maxH={die.h} x={die.x} y={die.y} z={0.008} center /> : <PhotoDisc src={photoSrc3D(oshi)} crop={oshi?.crop} r={slot.r} x={slot.x} y={slot.y} z={0.006} top />}
      <FrontArt art={art} color={c} z={0.012} />
      <TextPlane order={2} k="deco" h={0.045} color={tone(c, -0.15)} x={0.22} y={art.box[1] + 0.065} z={0.018} />
    </group>
  );
}

/* ───────── まとめ ───────── */

export const BADGE_RIM: Record<NonNullable<GachaItem['rim']>, MetalKind> = { oshi: 'oshi', holo: 'holo', gold: 'gold', aurora: 'aurora' };

/** アイテム1つ（幅およそ1、原点は下の真ん中）。缶バッジは小さなイーゼルに立てる */
export function Item3D({ item, oshi: base, face, onFaceGone }: { item: GachaItem; oshi?: Oshi3D; face?: string; /** 写した絵が読めなかった */ onFaceGone?: (src: string) => void }) {
  const own = base?.goods?.[item.id];
  const oshi = own && base ? { ...base, photoUri: own.photo.small, crop: own.crop } : base;
  const c = oshiColor3D(oshi);
  let body;
  if (item.type === 'frame') body = <Card3D item={item} oshi={oshi} />;
  else if (item.type === 'cheki') body = <Cheki3D item={item} oshi={oshi} />;
  else if (item.type === 'uchiwa') body = <Uchiwa3D item={item} oshi={oshi} />;
  else if (item.type === 'sticker') body = <Sticker3D item={item} oshi={oshi} />;
  // まだ立体の形がない種類（今後足すアイテム）は、トレカの形で出す
  else if (item.type !== 'badge') body = <Card3D item={{ ...item, pattern: item.pattern ?? 'basic' }} oshi={oshi} />;
  else
    body = (
      <group>
        <group position={[0, 0.62, 0.02]}>
          <GoodsBadge3D id={goodsArtId(item)} src={photoSrc3D(oshi)} crop={oshi?.crop} d={0.98} color={c} deco />
        </group>
        {/* イーゼル（透明アクリル） */}
        <mesh position={[0, 0.34, -0.1]} rotation={[-0.32, 0, 0]}>
          <boxGeometry args={[0.16, 0.7, 0.015]} />
          <meshPhysicalMaterial color="#FFFFFF" transparent opacity={0.28} roughness={0.05} clearcoat={1} />
        </mesh>
        <mesh position={[0, 0.06, 0.07]}>
          <boxGeometry args={[0.5, 0.03, 0.08]} />
          <meshPhysicalMaterial color="#FFFFFF" transparent opacity={0.35} roughness={0.05} clearcoat={1} />
        </mesh>
      </group>
    );
  return (
    <Suspense fallback={null}>
      {/* SSR以上は後ろに光の輪（祭壇に並べても、レア度が遠目でわかる） */}
      {item.rarity >= 2 ? <RarityHalo item={item} /> : null}
      {/* 2Dの絵を写した画像があれば、それをカードの表に貼る。画像を読み込む間は、立体のまま見せておく（消えて見えないように） */}
      {face ? (
        <Suspense fallback={body}>
          <FaceCard item={item} src={face} instead={body} onGone={onFaceGone} />
        </Suspense>
      ) : (
        body
      )}
    </Suspense>
  );
}

/** 後ろの光（加算の板1枚。動かない）。SSRは金、URは形のふちに沿った虹 */
function RarityHalo({ item }: { item: GachaItem }) {
  if (item.rarity < 3)
    return (
      <mesh position={[0, 0.7, -0.035]}>
        <planeGeometry args={[2.8, 3.0]} />
        <meshBasicMaterial map={radialTex()} color="#FFD36B" transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
    );
  const disc = item.type === 'badge' || item.type === 'uchiwa';
  const y = item.type === 'badge' ? 0.55 : item.type === 'uchiwa' ? 0.95 : 0.7;
  const size = AURA * (item.type === 'badge' ? 0.88 : 1.02);
  return (
    <mesh position={[0, y, -0.035]}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial map={rainbowAuraTex(disc ? 'disc' : 'card')} transparent opacity={0.8} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}
