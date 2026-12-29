import * as THREE from 'three';

/** 部屋の金具の金。部屋は祭壇のような正面のスポットがなく、鏡のような金だと黒く沈むので、少し自分でも光らせる */
export function roomGold() {
  return new THREE.MeshPhysicalMaterial({ color: '#F2C86A', metalness: 0.62, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.12, emissive: '#7A4E10', emissiveIntensity: 0.55 });
}
