/* eslint-disable react/no-unknown-property -- three.js の要素は独自の属性を持つ */
// SSR・URのお部屋に舞う小さな立体（花びら・氷のつぶ・紙吹雪）。1つの形をくり返し描くので、何個あっても描く回数は1回
import { useMemo, useRef } from 'react';
import * as THREE from 'three';

import { useFrame } from '../gacha3d/gl';

/** 決まった並びの乱数（いつも同じ並びになる） */
export function dice(seed: number) {
  let s = seed;
  return (lo = 0, hi = 1) => {
    s = (s * 16807) % 2147483647;
    return lo + ((s - 1) / 2147483646) * (hi - lo);
  };
}

const TOP = 4.0;

type Props = {
  geometry: THREE.BufferGeometry;
  /** 透けて重なる材質にしておく（飾った推しの顔の上に重ねないため、飾った物より先に描く） */
  material: THREE.Material;
  count: number;
  size: [number, number];
  /** 落ちる速さ。マイナスなら昇る */
  speed: [number, number];
  still: boolean;
  colors?: string[];
  seed?: number;
};

export function Drift3D({ geometry, material, count, size, speed, still, colors, seed = 77 }: Props) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const list = useMemo(() => {
    const d = dice(seed);
    return Array.from({ length: count }, () => ({ x: d(-2.6, 2.2), z: d(-2.3, 2.2), y: d(0, TOP), v: d(...speed), a: d(0, 6.28), spin: d(0.7, 1.6) * (d() < 0.5 ? -1 : 1), s: d(...size) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 大きさと速さは部屋ごとに決まった値
  }, [count, seed]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), p: new THREE.Vector3(), q: new THREE.Quaternion(), e: new THREE.Euler(), s: new THREE.Vector3() }), []);
  const placed = useRef(false);
  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh || (still && placed.current)) return;
    if (!placed.current && colors) {
      const c = new THREE.Color();
      list.forEach((_, i) => mesh.setColorAt(i, c.set(colors[i % colors.length])));
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
    placed.current = true;
    const t = still ? 0 : clock.elapsedTime;
    // 風: ゆっくり強くなったり弱くなったりする
    const wind = Math.sin(t * 0.33) * 0.5 + Math.sin(t * 0.21 + 1.3) * 0.5;
    list.forEach((f, i) => {
      const y = TOP - ((((f.y + t * f.v) % TOP) + TOP) % TOP);
      // 出るときと床に着くときは小さくして、急に現れたり消えたりしないようにする
      const k = Math.min(1, (TOP - y) * 2.5, y * 6);
      tmp.p.set(f.x + Math.sin(t * 0.8 + f.a) * 0.3 + wind * 0.25 * (1 - y / TOP), y + 0.03, f.z + Math.cos(t * 0.6 + f.a * 2) * 0.22);
      tmp.q.setFromEuler(tmp.e.set(f.a + t * f.spin, f.a * 2 + t * 0.5, Math.sin(t * 1.3 + f.a) * 0.9));
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s.setScalar(Math.max(0.001, f.s * k))));
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return <instancedMesh key={count} ref={ref} args={[geometry, material, count]} frustumCulled={false} renderOrder={1} />;
}
