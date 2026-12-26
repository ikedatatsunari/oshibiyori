import type * as THREE from 'three';

/**
 * 描いている途中の例外を受け止めて onFail に渡し、描くのをやめる。
 * 毎コマの処理は React の外で動くので、受け止めないと iPhone ではアプリごと落ちる。
 */
export function catchRender(renderer: THREE.WebGLRenderer, onFail?: (message: string) => void) {
  const render = renderer.render.bind(renderer);
  let stopped = false;
  renderer.render = (scene, camera) => {
    if (stopped) return;
    try {
      render(scene, camera);
    } catch (e) {
      stopped = true;
      onFail?.(e instanceof Error ? `${e.name}: ${e.message}` : String(e));
    }
  };
}
