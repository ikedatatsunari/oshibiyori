import type { RenderCallback } from '@react-three/fiber';
import type * as THREE from 'three';

type Watch = { stopped: boolean; stop: (e: unknown) => void };
const watches = new WeakMap<object, Watch>();

/**
 * 描いている途中の例外を受け止めて onFail に渡し、描くのをやめる。
 * 毎コマの処理は React の外で動くので、受け止めないと iPhone ではアプリごと落ちる。
 */
export function catchRender(renderer: THREE.WebGLRenderer, onFail?: (message: string) => void) {
  const render = renderer.render.bind(renderer);
  const watch: Watch = {
    stopped: false,
    stop(e) {
      if (watch.stopped) return;
      watch.stopped = true;
      onFail?.(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    },
  };
  watches.set(renderer, watch);
  renderer.render = (scene, camera) => {
    if (watch.stopped) return;
    try {
      render(scene, camera);
    } catch (e) {
      watch.stop(e);
    }
  };
}

/** 毎コマの処理（useFrame）の例外も、描く途中の例外と同じに扱う */
export const catchFrame =
  (each: RenderCallback): RenderCallback =>
  (state, delta, frame) => {
    const watch = watches.get(state.gl);
    if (watch?.stopped) return;
    try {
      each(state, delta, frame);
    } catch (e) {
      if (!watch) throw e;
      watch.stop(e);
    }
  };
