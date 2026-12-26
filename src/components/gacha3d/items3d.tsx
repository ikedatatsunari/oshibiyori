/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// ガチャのアイテム（トレカ・缶バッジ・チェキ・うちわ・デコシール）を立体で作る。
// 画像ファイルを増やさず、推しの写真・切り抜き・推し色と、前もって作った文字の画像から組み立てる。
// どれも「幅およそ1・高さおよそ1.4、原点は下の真ん中、正面は +z」にそろえてある。
import { Suspense, useEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';

import { tone } from '@/components/gacha/items';
import { CHARA_IMAGES } from '@/lib/chara';
import type { GachaItem } from '@/lib/gacha/catalog';
import { ITEM_IMAGES, type ItemImageName } from '@/lib/item-images';
import { noPhotoSrc } from '@/lib/oshi-photo';
import { TEXT3D, type Text3DKey } from '@/lib/text3d';
import type { Oshi } from '@/lib/types';

import type { Src } from './gl';
import { aspectOf, AURA, coverUV, glossyPrint, metalMaterial, radialTex, rainbowAuraTex, rainbowBandTex, roundedRectShape, sparkleTex, starShape, useDisposable, useImage, usePicture, useTex, type MetalKind } from './kit';

export type Oshi3D = Pick<Oshi, 'id' | 'name' | 'colors' | 'photoUri' | 'cutoutUri'>;

export const oshiColor3D = (o?: Oshi3D) => o?.colors[0] ?? '#1E9BFF';
/** 推しの写真。写真のない推し（龍青以外）は推しの色の板（ほかの人の写真は出さない） */
export const photoSrc3D = (o?: Oshi3D): Src => o?.photoUri ?? noPhotoSrc(o) ?? CHARA_IMAGES.ryusei_upper;
/** 切り抜き（あれば）。龍青はちびキャラ */
export const cutoutSrc3D = (o?: Oshi3D, sticker = false): Src | undefined => {
  if (o?.cutoutUri) return o.cutoutUri;
  if (!o || o.id === 'ryusei') return sticker ? CHARA_IMAGES.ryusei_sticker : CHARA_IMAGES.ryusei_chibi;
  return undefined;
};

/* ───────── 部品 ───────── */

/** 写真を貼った板（はみ出して埋める） */
function PhotoPlane({ src, w, h, z = 0, y = 0, x = 0, gloss = true, focusY = 0.5 }: { src: Src; w: number; h: number; z?: number; y?: number; x?: number; gloss?: boolean; focusY?: number }) {
  const tex = usePicture(src);
  const geo = useDisposable(useMemo(() => coverUV(new THREE.PlaneGeometry(w, h), aspectOf(tex), w / h, focusY), [tex, w, h, focusY]));
  const mat = useDisposable(useMemo(() => (gloss ? glossyPrint(tex) : new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })), [tex, gloss]));
  return <mesh geometry={geo} material={mat} position={[x, y, z]} />;
}

/** 写真を丸く貼った板 */
function PhotoDisc({ src, r, z = 0, y = 0, x = 0 }: { src: Src; r: number; z?: number; y?: number; x?: number }) {
  const tex = usePicture(src);
  const geo = useDisposable(useMemo(() => coverUV(new THREE.CircleGeometry(r, 48), aspectOf(tex), 1, 0.55), [tex, r]));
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
export function TextPlane({ k, h, color, line, shadow, x = 0, y = 0, z = 0, rot = 0, glow }: { k: Text3DKey; h: number; color: string; line?: string; shadow?: string; x?: number; y?: number; z?: number; rot?: number; glow?: boolean }) {
  const t = TEXT3D[k];
  const fill = useTex(t.fill);
  const lineTex = useTex((t.line ?? t.fill) as number);
  const w = h * t.aspect;
  return (
    <group position={[x, y, z]} rotation={[0, 0, rot]}>
      {shadow ? (
        <mesh position={[0, -h * 0.04, -0.002]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={t.line ? lineTex : fill} color={shadow} transparent opacity={0.35} depthWrite={false} />
        </mesh>
      ) : null}
      {line && t.line ? (
        <mesh position={[0, 0, -0.001]}>
          <planeGeometry args={[w, h]} />
          <meshBasicMaterial map={lineTex} color={line} transparent depthWrite={false} toneMapped={!glow} />
        </mesh>
      ) : null}
      <mesh>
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
function RainbowFilm({ w, h, z, strength = 1, disc = false }: { w: number; h: number; z: number; strength?: number; disc?: boolean }) {
  const geo = useDisposable(useMemo(() => edgeWeighted(disc ? new THREE.RingGeometry(w * 0.3, w / 2, 48, 4) : new THREE.PlaneGeometry(w, h, 14, 18), w / 2, h / 2), [w, h, disc]));
  return (
    <mesh position={[0, 0, z]} geometry={geo}>
      <meshBasicMaterial map={rainbowBandTex()} vertexColors transparent opacity={0.75 * strength} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

function Glints({ w, h, z, n = 8, color = '#FFFFFF' }: { w: number; h: number; z: number; n?: number; color?: string }) {
  const pts = useMemo(() => Array.from({ length: n }, (_, i) => [(((i * 37) % 29) / 29 - 0.5) * w, (((i * 53) % 31) / 31 - 0.5) * h, 0.02 + ((i * 7) % 5) * 0.012] as const), [n, w, h]);
  return (
    <group position={[0, 0, z]}>
      {pts.map(([x, y, s], i) => (
        <mesh key={i} position={[x, y, 0]}>
          <planeGeometry args={[s * 3, s * 3]} />
          <meshBasicMaterial map={sparkleTex()} color={color} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
    </group>
  );
}

const RARITY_KEY: Text3DKey[] = ['r_R', 'r_SR', 'r_SSR', 'r_UR'];
const RARITY_INK = ['#BFE3FF', '#EEF2F8', '#FFE27A', '#FFFFFF'];
const RARITY_LINE = ['#0B3A6B', '#2B3448', '#5A3A00', '#7A3DB8'];

/* ───────── 缶バッジ ───────── */

/** 缶バッジ（直径 d、中心が原点、正面 +z）。少しふくらんだ面に写真、巻き込んだ金属のふち、裏はピン */
export function Badge3D({ src, rim, d, color }: { src: Src; rim: MetalKind; d: number; color: string }) {
  const tex = usePicture(src);
  const R = d / 2;
  // 虹のふちは少し太くして、並べたときも虹とわかるようにする
  const shiny = rim === 'aurora' || rim === 'holo';
  const fr = R * (shiny ? 0.89 : 0.93);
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
      {rim === 'aurora' ? <RainbowFilm disc w={fr * 2} h={fr * 2} z={dome * 0.6 + 0.004 * d} strength={0.7} /> : null}
      {/* 裏（銀色のピン） */}
      <mesh position={[0, 0, -0.064 * d]} rotation={[0, Math.PI, 0]}>
        <circleGeometry args={[R * 0.95, 40]} />
        <meshStandardMaterial color="#C9CED6" metalness={0.9} roughness={0.35} />
      </mesh>
    </group>
  );
}

/* ───────── トレカ ───────── */

function Card3D({ item, oshi }: { item: GachaItem; oshi?: Oshi3D }) {
  const c = oshiColor3D(oshi);
  const w = 1;
  const h = 1.4;
  const t = 0.022;
  const bev = 0.006;
  const zf = t + bev;
  const pat = item.pattern ?? 'basic';
  const kind: MetalKind = item.rarity === 3 ? 'aurora' : pat === 'basic' ? 'oshi' : pat === 'lace' ? 'silver' : pat === 'stars' ? 'gold' : 'aurora';
  const body = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(w - bev * 2, h - bev * 2, 0.05), { depth: t, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 2, curveSegments: 10 }), []));
  // ショップの色違いは、ふちの色だけ変える
  const rimTint = item.tint?.[1];
  const mat = useDisposable(useMemo(() => (rimTint ? new THREE.MeshPhysicalMaterial({ color: rimTint, metalness: 0.75, roughness: 0.22, clearcoat: 0.9, clearcoatRoughness: 0.08 }) : metalMaterial(kind, c)), [kind, c, rimTint]));
  const cw = w * 0.88;
  const ch = h * 0.9;
  // 切り抜きが読めないときは、写真で見せる
  const cutSrc = cutoutSrc3D(oshi);
  const cut = useImage(cutSrc) ? cutSrc : undefined;
  const band = useDisposable(useMemo(() => {
    const g = new THREE.PlaneGeometry(cw, ch * 0.22, 1, 4);
    const pos = g.getAttribute('position');
    const cols = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) cols.set([0, 0, 0, pos.getY(i) < 0 ? 0.72 : 0], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 4));
    return g;
  }, [cw, ch]));
  const tint = useDisposable(useMemo(() => {
    const g = new THREE.PlaneGeometry(cw, ch, 1, 4);
    const pos = g.getAttribute('position');
    // 2Dのカードと同じく、SSRは金、URは紫の光を下から（R・SRは推し色）
    const col = new THREE.Color(kind === 'gold' ? '#F2C75C' : kind === 'aurora' ? '#C49CFF' : c);
    const cols = new Float32Array(pos.count * 4);
    for (let i = 0; i < pos.count; i++) cols.set([col.r, col.g, col.b, pos.getY(i) < 0 ? 0.45 : kind === 'aurora' ? 0.18 : 0], i * 4);
    g.setAttribute('color', new THREE.BufferAttribute(cols, 4));
    return g;
  }, [cw, ch, c, kind]));
  return (
    <group position={[0, h / 2, 0]}>
      <mesh geometry={body} material={mat} />
      {/* 裏面 */}
      <mesh position={[0, 0, -bev - 0.001]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[w * 0.92, h * 0.93]} />
        <meshStandardMaterial color={tone(c, -0.55)} roughness={0.5} metalness={0.3} />
      </mesh>
      {/* ふちの細い彫り */}
      <mesh position={[0, 0, zf + 0.0005]}>
        <planeGeometry args={[cw + 0.02, ch + 0.02]} />
        <meshBasicMaterial color="#FFFFFF" transparent opacity={0.75} />
      </mesh>
      <group position={[0, 0, zf + 0.001]}>
        {cut ? (
          <>
            <PhotoPlane src={require('../../../assets/gacha/cardbg.jpg')} w={cw} h={ch} gloss={false} />
            <mesh geometry={tint} position={[0, 0, 0.001]}>
              <meshBasicMaterial vertexColors transparent depthWrite={false} />
            </mesh>
            {/* 切り抜きは少し手前に浮かせて、角度を変えると飛び出して見える */}
            <CutoutPlane src={cut} maxW={cw * (kind === 'aurora' ? 1.08 : 0.98)} maxH={ch * (kind === 'aurora' ? 0.98 : 0.94)} y={-ch / 2} z={0.03} />
          </>
        ) : (
          <PhotoPlane src={photoSrc3D(oshi)} w={cw} h={ch} />
        )}
        <mesh geometry={band} position={[0, -ch / 2 + ch * 0.11, 0.034]}>
          <meshBasicMaterial vertexColors transparent depthWrite={false} />
        </mesh>
        {item.series === 'shop' ? null : <TextPlane k={RARITY_KEY[item.rarity]} h={0.1} color={RARITY_INK[item.rarity]} line={RARITY_LINE[item.rarity]} x={-cw / 2 + 0.12} y={-ch / 2 + 0.08} z={0.036} />}
        {item.rarity >= 2 ? <RainbowFilm w={cw} h={ch} z={0.04} strength={item.rarity === 3 ? 1 : 0.4} /> : null}
        {item.rarity === 3 ? <Glints w={cw} h={ch} z={0.042} n={10} /> : null}
      </group>
      {pat === 'lace'
        ? Array.from({ length: 22 }, (_, i) => {
            const side = i < 6 ? 0 : i < 11 ? 1 : i < 17 ? 2 : 3;
            const k = side === 0 ? i : side === 1 ? i - 6 : side === 2 ? i - 11 : i - 17;
            const x = side === 0 || side === 2 ? ((k + 0.5) / 6 - 0.5) * w : (side === 1 ? 1 : -1) * (w / 2 - 0.028);
            const y = side === 1 || side === 3 ? ((k + 0.5) / 5 - 0.5) * h : (side === 0 ? 1 : -1) * (h / 2 - 0.028);
            return (
              <mesh key={i} position={[x, y, zf + 0.004]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.02, 0.02, 0.008, 16]} />
                <meshPhysicalMaterial color="#FFFFFF" roughness={0.25} clearcoat={1} />
              </mesh>
            );
          })
        : null}
      {pat === 'stars' ? <CardStars w={w} h={h} z={zf} /> : null}
      {/* URは角に推し色の宝石（SSRは金の星が角を飾る） */}
      {pat === 'aurora' ? <CornerGems w={w} h={h} z={zf} color={c} /> : null}
    </group>
  );
}

function CornerGems({ w, h, z, color }: { w: number; h: number; z: number; color: string }) {
  const geo = useDisposable(useMemo(() => new THREE.OctahedronGeometry(1, 0), []));
  const mat = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color, metalness: 0.1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, emissive: new THREE.Color(color), emissiveIntensity: 0.18 }), [color]));
  const d = 0.028;
  return (
    <group>
      {[
        [-1, 1],
        [1, 1],
        [1, -1],
        [-1, -1],
      ].map(([sx, sy], i) => (
        <mesh key={i} geometry={geo} material={mat} position={[sx * (w / 2 - d * 1.3), sy * (h / 2 - d * 1.3), z + d * 0.5]} scale={[d, d, d * 0.55]} />
      ))}
    </group>
  );
}

function CardStars({ w, h, z }: { w: number; h: number; z: number }) {
  const geo = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(starShape(1), { depth: 0.25, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.08, bevelSegments: 1 }), []));
  const mat = useDisposable(useMemo(() => metalMaterial('gold', '#F4C95A'), []));
  const spots: [number, number, number][] = [
    [-0.46, 0.47, 0.03],
    [0.47, 0.45, 0.022],
    [-0.47, -0.15, 0.018],
    [0.47, 0.08, 0.026],
    [0.0, 0.482, 0.018],
    [0.46, -0.47, 0.03],
    [-0.2, -0.482, 0.016],
    [-0.47, 0.2, 0.016],
  ];
  return (
    <group>
      {spots.map(([x, y, s], i) => (
        <mesh key={i} geometry={geo} material={mat} position={[x * w, y * h, z]} scale={[s, s, s]} rotation={[0, 0, i * 0.4]} />
      ))}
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

/** 2Dで描いたカードの絵（画像）を、厚みのあるカードの表に貼る */
function FaceCard3D({ item, tex }: { item: GachaItem; tex: THREE.Texture }) {
  const w = 1;
  const h = 1.4;
  const body = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(w - 0.012, h - 0.012, 0.05), { depth: 0.022, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, curveSegments: 10 }), []));
  const edge = useDisposable(useMemo(() => metalMaterial(item.rarity === 3 ? 'aurora' : item.rarity === 2 ? 'gold' : 'white', '#FFFFFF'), [item.rarity]));
  const faceGeo = useDisposable(useMemo(() => {
    const g = new THREE.ShapeGeometry(roundedRectShape(w, h, 0.05), 10);
    const pos = g.getAttribute('position');
    const uv = g.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / w + 0.5, pos.getY(i) / h + 0.5);
    uv.needsUpdate = true;
    return g;
  }, []));
  const faceMat = useDisposable(useMemo(() => glossyPrint(tex), [tex]));
  // SSR以上は、絵のまわりに少し盛り上がった金・虹のふちを付ける
  const rim = useDisposable(useMemo(() => {
    if (item.rarity < 2) return null;
    const s = roundedRectShape(w, h, 0.05);
    s.holes.push(roundedRectShape(w - 0.055, h - 0.055, 0.03));
    return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 10 });
  }, [item.rarity]));
  return (
    <group position={[0, h / 2, 0]}>
      <mesh geometry={body} material={edge} />
      <mesh geometry={faceGeo} material={faceMat} position={[0, 0, 0.0285]} />
      {rim ? <mesh geometry={rim} material={edge} position={[0, 0, 0.026]} /> : null}
      {item.rarity === 3 ? <RainbowFilm w={w * 0.95} h={h * 0.96} z={0.031} strength={0.9} /> : null}
      {item.rarity === 3 ? <Glints w={w * 0.9} h={h * 0.9} z={0.032} n={10} /> : null}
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
  const style = item.style ?? 'white';
  const cw = 0.86;
  const ch = cw * (86 / 54);
  const body = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(cw, ch, 0.012), { depth: 0.012, bevelEnabled: false, curveSegments: 4 }), [cw, ch]));
  const mat = useDisposable(useMemo(() => (style === 'foil' ? metalMaterial('gold', c) : metalMaterial('white', c)), [style, c]));
  const pw = cw * 0.85;
  const ph = pw * (62 / 46);
  const py = ch / 2 - cw * 0.09 - ph / 2;
  const key = CHEKI_TEXT[item.text ?? ''] ?? 'c_toutoi';
  const sign = useDisposable(useMemo(() => {
    if (style !== 'sign') return null;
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
  }, [style]));
  const gold = useDisposable(useMemo(() => metalMaterial('gold', c), [c]));
  return (
    <group position={[0, ch / 2, 0]} rotation={[0, 0, -0.05]}>
      <mesh geometry={body} material={mat} position={[0, 0, -0.012]} />
      <mesh position={[0, 0, -0.0125]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[cw * 0.98, ch * 0.98]} />
        <meshStandardMaterial color="#2B2B2B" roughness={0.8} />
      </mesh>
      {style === 'dots'
        ? Array.from({ length: 36 }, (_, i) => {
            const col = i % 6;
            const row = Math.floor(i / 6);
            const x = (col + 0.5 + (row % 2) * 0.5) * (cw / 6.5) - cw / 2;
            const y = ch / 2 - (row + 0.5) * (ch / 6);
            return (
              <mesh key={i} position={[x, y, 0.0006]}>
                <circleGeometry args={[cw * 0.022, 16]} />
                <meshBasicMaterial color={c} transparent opacity={0.45} />
              </mesh>
            );
          })
        : null}
      <mesh position={[0, py, 0.001]}>
        <planeGeometry args={[pw + 0.006, ph + 0.006]} />
        <meshBasicMaterial color="#1C1C1C" />
      </mesh>
      <PhotoPlane src={photoSrc3D(oshi)} w={pw} h={ph} y={py} z={0.002} />
      {sign ? (
        <group position={[pw * 0.18, py - ph * 0.3, 0.006]} rotation={[0, 0, 0.25]}>
          <mesh geometry={sign} material={gold} />
          <TextPlane k="heart" h={0.09} color="#FFE27A" x={0.27} y={0.02} z={0.002} />
        </group>
      ) : null}
      <TextPlane k={key} h={cw * 0.1} color={style === 'foil' ? '#5A3A00' : c} x={0} y={-ch / 2 + cw * 0.12} z={0.002} rot={-0.03} />
      {/* マステ */}
      <mesh position={[0, ch / 2 + 0.005, 0.004]} rotation={[0, 0, 0.07]}>
        <planeGeometry args={[cw * 0.38, cw * 0.12]} />
        <meshStandardMaterial color={tone(c, 0.5)} transparent opacity={0.78} roughness={0.9} />
      </mesh>
    </group>
  );
}

/* ───────── うちわ ───────── */

const UCHIWA_TEXT: Record<string, Text3DKey> = {
  こっち: 'u_kocchi',
  見て: 'u_mite',
  ピース: 'u_peace',
  して: 'u_shite',
  ウインク: 'u_wink',
  だい: 'u_dai',
  すき: 'u_suki',
};

function Uchiwa3D({ item, oshi }: { item: GachaItem; oshi?: Oshi3D }) {
  const c = oshiColor3D(oshi);
  const style = item.style ?? 'basic';
  const neon = style === 'neon';
  const r = 0.5;
  const cy = 0.45 + r;
  const face = useDisposable(useMemo(() => {
    const g = new THREE.CircleGeometry(r * 0.97, 64);
    const pos = g.getAttribute('position');
    const a = new THREE.Color(neon ? '#1E1240' : '#FFFFFF');
    const b = new THREE.Color(neon ? '#120A24' : tone(c, 0.82));
    const k = new THREE.Color();
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      k.copy(a).lerp(b, Math.min(1, Math.hypot(pos.getX(i), pos.getY(i)) / (r * 0.97)));
      cols.set([k.r, k.g, k.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  }, [neon, c]));
  const ribs = useMemo(() => {
    const out: { x: number; y: number; len: number; rot: number }[] = [];
    const py = -r * 0.9;
    for (let i = 0; i < 17; i++) {
      const th = ((i - 8) * 10.5 * Math.PI) / 180;
      const dx = Math.sin(th);
      const dy = Math.cos(th);
      // 支点から円のふちまでの長さ
      const b = py * dy;
      const len = -b + Math.sqrt(b * b - (py * py - (r * 0.95) ** 2));
      out.push({ x: (dx * len) / 2, y: py + (dy * len) / 2, len, rot: -th });
    }
    return out;
  }, []);
  const rimMat = useDisposable(useMemo(() => {
    if (style === 'gold') return metalMaterial('gold', c);
    if (neon) return new THREE.MeshStandardMaterial({ color: c, emissive: new THREE.Color(c), emissiveIntensity: 2.2, roughness: 0.3, toneMapped: false });
    if (style === 'double') return new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.25, clearcoat: 1 });
    return new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.25, clearcoat: 1, metalness: 0.1 });
  }, [style, neon, c]));
  const handle = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(0.13, 0.52, 0.06), { depth: 0.03, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 2 }), []));
  const plastic = useDisposable(useMemo(() => new THREE.MeshPhysicalMaterial({ color: tone(c, 0.1), roughness: 0.22, clearcoat: 1, metalness: 0.05 }), [c]));
  const [l1, l2] = item.lines ?? ['こっち', '見て'];
  const ink = neon ? '#FFFFFF' : c;
  const line = neon ? c : '#FFFFFF';
  return (
    <group>
      {/* 持ち手 */}
      <mesh geometry={handle} material={plastic} position={[0, 0.27, -0.022]} />
      <mesh position={[0, 0.05, 0.02]}>
        <circleGeometry args={[0.022, 20]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.55} />
      </mesh>
      {Array.from({ length: 6 }, (_, i) => (
        <mesh key={i} position={[0, 0.42 - i * 0.045, 0.02]}>
          <planeGeometry args={[0.09, 0.006]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.18} />
        </mesh>
      ))}
      <mesh position={[0, 0.5, 0]}>
        <boxGeometry args={[0.22, 0.1, 0.04]} />
        <meshPhysicalMaterial color={tone(c, -0.1)} roughness={0.3} clearcoat={1} />
      </mesh>
      <group position={[0, cy, 0]}>
        {neon ? (
          <mesh position={[0, 0, -0.03]}>
            <planeGeometry args={[r * 3.2, r * 3.2]} />
            <meshBasicMaterial map={radialTex()} color={c} transparent opacity={0.75} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ) : null}
        {/* 面（表・裏） */}
        <mesh geometry={face}>
          <meshPhysicalMaterial vertexColors roughness={0.45} clearcoat={0.6} side={THREE.DoubleSide} />
        </mesh>
        {ribs.map((b, i) => (
          <mesh key={i} position={[b.x, b.y, 0.001]} rotation={[0, 0, b.rot]}>
            <planeGeometry args={[i === 8 ? 0.008 : 0.004, b.len]} />
            <meshBasicMaterial color={neon ? '#FFFFFF' : tone(c, -0.3)} transparent opacity={neon ? 0.08 : 0.16} depthWrite={false} />
          </mesh>
        ))}
        <mesh material={rimMat}>
          <torusGeometry args={[r * 0.975, 0.018, 12, 96]} />
        </mesh>
        {style === 'double' ? (
          <mesh position={[0, 0, 0.002]}>
            <ringGeometry args={[r * 0.88, r * 0.9, 96]} />
            <meshBasicMaterial color={c} />
          </mesh>
        ) : null}
        {/* 推しの写真 */}
        <mesh position={[0, 0, 0.004]}>
          <circleGeometry args={[r * 0.43, 48]} />
          <meshBasicMaterial color="#FFFFFF" />
        </mesh>
        <PhotoDisc src={photoSrc3D(oshi)} r={r * 0.4} z={0.006} />
        <TextPlane k={UCHIWA_TEXT[l1] ?? 'u_kocchi'} h={0.27} color={ink} line={line} shadow={neon ? undefined : '#000000'} y={r * 0.62} z={0.012} glow={neon} />
        <TextPlane k={UCHIWA_TEXT[l2] ?? 'u_mite'} h={0.27} color={ink} line={line} shadow={neon ? undefined : '#000000'} y={-r * 0.62} z={0.012} glow={neon} />
      </group>
    </group>
  );
}

/* ───────── デコシール ───────── */

const STICKER_SETS: Record<NonNullable<GachaItem['set']>, ItemImageName[]> = {
  heart: ['pink_heart', 'sparkling_heart', 'two_hearts', 'heart_with_ribbon', 'red_heart'],
  star: ['glowing_star', 'star', 'shooting_star', 'sparkles', 'dizzy'],
  crown: ['crown', 'gem_stone', 'ring', 'trophy', 'sparkles'],
  holo: ['rainbow', 'unicorn', 'milky_way', 'crystal_ball', 'sparkling_heart'],
};
const SPOTS = [
  { x: 0.2, y: 0.24, s: 0.24, r: -12 },
  { x: 0.79, y: 0.3, s: 0.24, r: 10 },
  { x: 0.81, y: 0.86, s: 0.2, r: 14 },
  { x: 0.17, y: 0.86, s: 0.19, r: -8 },
  { x: 0.5, y: 0.1, s: 0.17, r: 4 },
];

function Sticker3D({ item, oshi }: { item: GachaItem; oshi?: Oshi3D }) {
  const c = oshiColor3D(oshi);
  const sw = 0.92;
  const sh = sw * 1.25;
  const holo = item.set === 'holo';
  const body = useDisposable(useMemo(() => new THREE.ExtrudeGeometry(roundedRectShape(sw, sh, 0.045), { depth: 0.008, bevelEnabled: false, curveSegments: 8 }), [sw, sh]));
  const mat = useDisposable(useMemo(() => (holo ? metalMaterial('holo', c) : new THREE.MeshPhysicalMaterial({ color: '#FFFFFF', roughness: 0.4, clearcoat: 0.6 })), [holo, c]));
  const cutSrc = cutoutSrc3D(oshi, true);
  const cut = useImage(cutSrc) ? cutSrc : undefined;
  const imgs = STICKER_SETS[item.set ?? 'heart'];
  return (
    <group position={[0, sh / 2, 0]} rotation={[0, 0, 0.035]}>
      <mesh geometry={body} material={mat} position={[0, 0, -0.008]} />
      <mesh position={[0, 0, 0.0005]}>
        <planeGeometry args={[sw * 0.93, sh * 0.94]} />
        <meshBasicMaterial color={holo ? '#F4F0FF' : tone(c, 0.9)} transparent opacity={holo ? 0.25 : 0.7} />
      </mesh>
      {/* 推しのシール */}
      {cut ? (
        <CutoutPlane src={cut} maxW={sw * 0.62} maxH={sw * 0.62} y={sh * 0.03} z={0.004} center />
      ) : (
        <>
          <mesh position={[0, sh * 0.03, 0.003]}>
            <circleGeometry args={[sw * 0.31, 48]} />
            <meshBasicMaterial color="#FFFFFF" />
          </mesh>
          <PhotoDisc src={photoSrc3D(oshi)} r={sw * 0.28} y={sh * 0.03} z={0.004} />
        </>
      )}
      {imgs.map((name, i) => {
        const p = SPOTS[i];
        const s = sw * p.s;
        return (
          <group key={i} position={[(p.x - 0.5) * sw, (0.5 - p.y) * sh, 0.006 + i * 0.001]} rotation={[0, 0, (p.r * Math.PI) / 180]}>
            <mesh>
              <circleGeometry args={[s / 2, 32]} />
              <meshPhysicalMaterial color="#FFFFFF" roughness={0.3} clearcoat={1} />
            </mesh>
            <Emoji name={name} size={s * 0.88} />
          </group>
        );
      })}
      <TextPlane k="deco" h={sw * 0.05} color={c} x={sw * 0.24} y={-sh * 0.45} z={0.004} />
      {holo ? <RainbowFilm w={sw * 0.95} h={sh * 0.95} z={0.012} strength={0.8} /> : null}
    </group>
  );
}

function Emoji({ name, size }: { name: ItemImageName; size: number }) {
  const tex = useTex(ITEM_IMAGES[name] as number);
  return (
    <mesh position={[0, 0, 0.001]}>
      <planeGeometry args={[size, size]} />
      <meshStandardMaterial map={tex} transparent alphaTest={0.05} roughness={0.4} />
    </mesh>
  );
}

/* ───────── まとめ ───────── */

export const BADGE_RIM: Record<NonNullable<GachaItem['rim']>, MetalKind> = { oshi: 'oshi', holo: 'holo', gold: 'gold', aurora: 'aurora' };

/** アイテム1つ（幅およそ1、原点は下の真ん中）。缶バッジは小さなイーゼルに立てる */
export function Item3D({ item, oshi, face, onFaceGone }: { item: GachaItem; oshi?: Oshi3D; face?: string; /** 写した絵が読めなかった */ onFaceGone?: (src: string) => void }) {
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
        <group position={[0, 0.55, 0.02]}>
          <Badge3D src={photoSrc3D(oshi)} rim={BADGE_RIM[item.rim ?? 'oshi']} d={0.86} color={c} />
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
