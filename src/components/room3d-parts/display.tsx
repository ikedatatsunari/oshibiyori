/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// 飾った物：アクスタ風に立てる物（床・棚・机）と、額に入れて壁に掛ける物
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

import type { LoopShape } from '@/lib/item3d';
import { prizeArtFit } from '@/lib/room-decor';
import type { Slot } from '@/lib/room3d';

import { tone } from '../gacha/items';
import { useFrame, type Src } from '../gacha3d/gl';
import { aspectOf, clamp, radialTex, roundedRectShape, SoftShadow, useDisposable, useGlQuality, usePicture } from '../gacha3d/kit';
import { roomGold } from './gold';

/** 飾った絵を描く順。舞う花びら・星（room-theme3d）や光の筋よりあとに描き、推しの顔に重ならないようにする */
const ART_ORDER = 3;

/** 床に映る絵の板。足もとだけ濃く、すぐに消える（顔まで映ると、床に別の顔があるように見える） */
function footFade(w: number, h: number) {
  const g = new THREE.PlaneGeometry(w, h, 1, 12);
  const p = g.getAttribute('position');
  const cols = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) cols.set([1, 1, 1, Math.max(0, 1 - (p.getY(i) / h + 0.5) / 0.42) ** 1.4 * 0.65], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(cols, 4));
  return g;
}

/** 板（横と縦に等しく分けた面）に、コマを並べた絵の k 番目だけを貼る */
function frameUV(g: THREE.BufferGeometry, { frames, cols }: LoopShape, k: number) {
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  const rows = Math.ceil(frames / cols);
  for (let i = 0; i < p.count; i++) uv.setXY(i, ((k % cols) + (p.getX(i) - min.x) / (max.x - min.x)) / cols, 1 - (Math.floor(k / cols) + 1 - (p.getY(i) - min.y) / (max.y - min.y)) / rows);
  uv.needsUpdate = true;
}

/**
 * コマを並べた絵を、となりのコマと混ぜながら流す材質の足し分。コマは1秒に7〜10枚なので、段々に替えると止まって見える。
 * 板には1コマ目の場所を貼っておき、見せる2コマまでのずれと、混ぜる割合だけを渡す
 */
function sheetFlow({ frames, cols, secs }: LoopShape) {
  const u = { sheetA: { value: new THREE.Vector2() }, sheetB: { value: new THREE.Vector2() }, sheetK: { value: 0 } };
  const rows = Math.ceil(frames / cols);
  const to = (v: THREE.Vector2, k: number) => v.set((k % cols) / cols, -Math.floor(k / cols) / rows);
  return {
    at(t: number) {
      const f = (t / secs) * frames;
      const k = Math.floor(f);
      to(u.sheetA.value, k % frames);
      to(u.sheetB.value, (k + 1) % frames);
      u.sheetK.value = f - k;
    },
    props: {
      customProgramCacheKey: () => 'sheet-flow',
      onBeforeCompile(sh: { uniforms: Record<string, unknown>; fragmentShader: string }) {
        Object.assign(sh.uniforms, u);
        // 透けたふちに色がにじまないよう、濃さを掛けてから混ぜる
        sh.fragmentShader = `uniform vec2 sheetA;\nuniform vec2 sheetB;\nuniform float sheetK;\n${sh.fragmentShader}`.replace(
          '#include <map_fragment>',
          `vec4 sheet0 = texture2D(map, vMapUv + sheetA);
          vec4 sheet1 = texture2D(map, vMapUv + sheetB);
          float sheetAlpha = mix(sheet0.a, sheet1.a, sheetK);
          diffuseColor *= vec4(mix(sheet0.rgb * sheet0.a, sheet1.rgb * sheet1.a, sheetK) / max(sheetAlpha, 0.0001), sheetAlpha);`,
        );
      },
    },
  };
}

/** カメラの方を向くアクスタ風の立て看板 */
export function Standee({ src, sheet, slot, base = true, border, accent, night, mirrored = false, still = false }: { src: Src; /** コマを並べた、動く3Dの絵 */ sheet?: LoopShape; still?: boolean; slot: Slot; base?: boolean; border?: boolean; accent: string; night: boolean; mirrored?: boolean }) {
  const tex = usePicture(src);
  const { pos, h } = slot;
  // 余白つきの缶バッジの画像は、余白の分だけ大きくして下げる（前の画像と同じ大きさ・高さに見せる）
  const shape = sheet ? 1 : aspectOf(tex);
  const fit = prizeArtFit(src, shape);
  const a = clamp(shape, 0.4, 1.6);
  const ph = h * fit.scale;
  const w = ph * a;
  const sink = h * fit.drop;
  const turn = useRef<THREE.Group>(null);
  useFrame(({ camera }) => {
    if (turn.current) turn.current.rotation.y = Math.atan2(camera.position.x - pos[0], camera.position.z - pos[2]);
  });
  const lift = base ? 0.04 : 0;
  const card = useDisposable(useMemo(() => (border ? new THREE.ExtrudeGeometry(roundedRectShape(w + 0.07, h + 0.07, 0.05), { depth: 0.02, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 1, curveSegments: 4 }) : null), [border, w, h]));
  // 動く絵は、板に1コマ目の場所を貼っておく
  const first = (g: THREE.BufferGeometry) => {
    if (sheet) frameUV(g, sheet, 0);
    return g;
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- first は sheet だけで決まる
  const fade = useDisposable(useMemo(() => (mirrored ? first(footFade(w, ph)) : null), [mirrored, sheet, w, ph]));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- first は sheet だけで決まる
  const art = useDisposable(useMemo(() => (sheet && !mirrored ? first(new THREE.PlaneGeometry(w, ph)) : null), [sheet, mirrored, w, ph]));
  const flow = useMemo(() => (sheet ? sheetFlow(sheet) : null), [sheet]);
  useFrame(({ clock }) => flow?.at(still ? 0 : clock.elapsedTime));
  const r = Math.max(0.12, w * 0.4);
  const floor = slot.kind === 'floor';
  const low = useGlQuality() === 'low';
  return (
    <group position={pos}>
      <group ref={turn}>
        {/* 夜は、床に立てた物の後ろに推し色の光をにじませる */}
        {floor && night && !mirrored && !low ? (
          <mesh position={[0, lift + h * 0.5, -0.08]}>
            <planeGeometry args={[w * 2.1, h * 1.7]} />
            <meshBasicMaterial map={radialTex()} color={accent} transparent opacity={0.4} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
          </mesh>
        ) : null}
        {card && !mirrored ? (
          <mesh geometry={card} position={[0, lift + h / 2, -0.032]}>
            <meshPhysicalMaterial color="#FFFFFF" roughness={0.18} clearcoat={1} emissive="#FFFFFF" emissiveIntensity={night ? 0.25 : 0.1} />
          </mesh>
        ) : null}
        {mirrored ? (
          // 床の映り込み：足もとほど濃く、上へいくほど消える。つやのある床より先に描く
          <mesh geometry={fade ?? undefined} position={[0, lift + ph / 2 - sink, 0]} renderOrder={-20}>
            <meshBasicMaterial key={sheet ? 'flow' : 'plain'} {...flow?.props} map={tex} vertexColors transparent alphaTest={0.02} side={THREE.DoubleSide} toneMapped={false} />
          </mesh>
        ) : (
        <mesh position={[0, lift + ph / 2 - sink, 0]} renderOrder={ART_ORDER}>
          {art ? <primitive object={art} attach="geometry" /> : <planeGeometry args={[w, ph]} />}
          {/* 部屋の明かりで沈まないよう、絵の色をそのまま出す（夜の部屋でも飾った物が主役に見える） */}
          <meshBasicMaterial key={sheet ? 'flow' : 'plain'} {...flow?.props} map={tex} transparent alphaTest={0.08} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
        )}
      </group>
      {mirrored ? null : base ? (
        <>
          {/* 足もとの光だまりと、透明アクリルの丸い台 */}
          <mesh position={[0, 0.006, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[r * 4, r * 3.2]} />
            <meshBasicMaterial map={radialTex()} color={night ? tone(accent, 0.35) : '#000000'} transparent opacity={night ? 0.7 : 0.38} blending={night ? THREE.AdditiveBlending : THREE.NormalBlending} depthWrite={false} toneMapped={false} />
          </mesh>
          <mesh position={[0, 0.02, 0]}>
            <cylinderGeometry args={[r, r * 1.04, 0.035, 36]} />
            <meshPhysicalMaterial color={tone(accent, 0.85)} transparent opacity={0.34} roughness={0.05} clearcoat={1} envMapIntensity={1.2} depthWrite={false} />
          </mesh>
          <mesh position={[0, 0.036, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[r, 0.006, 4, 40]} />
            <meshBasicMaterial color={night ? tone(accent, 0.6) : '#FFFFFF'} transparent opacity={0.85} toneMapped={false} />
          </mesh>
        </>
      ) : (
        // 台のない小物は、足もとに影をつけて浮いて見えないようにする
        <SoftShadow w={w * 1.25} d={w * 0.6} pos={[0, 0.004, 0]} opacity={0.55} />
      )}
    </group>
  );
}

const DEPTH = 0.05;

/** 壁に掛ける額。金属の枠・台紙・壁に落ちる影・上からの明かり */
export function Poster({ src, sheet, slot, accent, night }: { src: Src; /** 壁の額の中では、いちばんきれいなコマで止める */ sheet?: LoopShape; slot: Slot; accent: string; night: boolean }) {
  const tex = usePicture(src);
  const shape = sheet ? 1 : aspectOf(tex);
  const a = clamp(shape, 0.5, 1.6);
  // 余白つきの缶バッジの画像は、余白の分だけ大きくして下げる（前の画像と同じ大きさ・位置に見せる）
  const fit = prizeArtFit(src, shape);
  const h = slot.h * fit.scale;
  const w = h * a;
  const down = slot.h * fit.center;
  const frame = useDisposable(
    useMemo(() => {
      const s = roundedRectShape(w + 0.13, h + 0.13, 0.035);
      s.holes.push(roundedRectShape(w + 0.02, h + 0.02, 0.01));
      return new THREE.ExtrudeGeometry(s, { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 2, curveSegments: 3 });
    }, [w, h]),
  );
  const metal = useDisposable(useMemo(() => roomGold(), []));
  const art = useDisposable(
    useMemo(() => {
      const g = new THREE.PlaneGeometry(w, h);
      if (sheet) frameUV(g, sheet, 0);
      return g;
    }, [w, h, sheet]),
  );
  return (
    <group position={slot.pos} rotation={slot.face === 'left' ? [0, Math.PI / 2, 0] : [0, 0, 0]}>
      <mesh position={[0.05, -0.09, 0.004]}>
        <planeGeometry args={[(w + 0.1) * 1.75, (h + 0.1) * 1.6]} />
        <meshBasicMaterial map={radialTex()} color="#000000" transparent opacity={night ? 0.7 : 0.4} depthWrite={false} />
      </mesh>
      <mesh position={[0, h * 0.4, 0.006]}>
        <planeGeometry args={[w * 2.2, h * 1.7]} />
        <meshBasicMaterial map={radialTex()} color="#FFE2B0" transparent opacity={night ? 0.34 : 0.3} blending={THREE.AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <mesh geometry={frame} material={metal} position={[0, 0, 0.012]} />
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[w + 0.04, h + 0.04]} />
        <meshBasicMaterial color={night ? tone(accent, -0.72) : tone(accent, 0.86)} toneMapped={false} />
      </mesh>
      <mesh geometry={art} position={[0, -down, 0.035]} renderOrder={ART_ORDER}>
        <meshBasicMaterial map={tex} transparent alphaTest={0.08} toneMapped={false} />
      </mesh>
    </group>
  );
}
