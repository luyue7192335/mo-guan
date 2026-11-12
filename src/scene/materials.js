// 墙 / 地面 / 画框 / 作品画面的材质。
// 同样颜色的材质只建一次，反复用（省显卡内存）。

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { isPlaceholder, paintPlaceholder } from './placeholderArt.js';

const cache = new Map();

function cached(key, create) {
  if (!cache.has(key)) cache.set(key, create());
  return cache.get(key);
}

// 墙：哑光，接近不反光的乳胶漆
export function wallMaterial(color) {
  return cached(`wall:${color}`, () =>
    new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0 }));
}

export function baseboardMaterial() {
  return cached('baseboard', () =>
    new THREE.MeshStandardMaterial({ color: CONFIG.baseboardColor, roughness: 0.7 }));
}

// 地面：磨砂。本身略带光泽，倒影由 floorReflection.js 叠加上去。
// 地面会在一张看不见的"模板"(stencil) 上做记号，倒影只画在有记号的地方，
// 所以倒影不会跑到展厅外的黑暗里
export function floorMaterial(color) {
  return cached(`floor:${color}`, () =>
    new THREE.MeshStandardMaterial({
      color,
      roughness: CONFIG.floorRoughness,
      metalness: 0,
      stencilWrite: true,
      stencilRef: 1,
      stencilZPass: THREE.ReplaceStencilOp,
    }));
}

// 画框样式 → 颜色。'none' 不画框
const FRAME_COLORS = {
  'thin-black': '#1a1a1a',
  'thin-white': '#f4f3ef',
  wood: '#8a6440',
};

export function frameMaterial(frame) {
  const color = FRAME_COLORS[frame];
  if (!color) return null;
  return cached(`frame:${frame}`, () =>
    new THREE.MeshStandardMaterial({ color, roughness: frame === 'wood' ? 0.6 : 0.4 }));
}

// 作品画面。示例画用代码画；真正的图片在 M3 从图库里取
export function artworkMaterial(artwork) {
  const key = `art:${artwork.mediaId}:${artwork.width}x${artwork.height}`;
  return cached(key, () => {
    let texture = null;
    if (isPlaceholder(artwork.mediaId)) {
      const canvas = paintPlaceholder(artwork.mediaId, artwork.width / artwork.height);
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
    }
    // 画面：主要靠射灯照亮；再加一点点"自发光"，关掉射灯时也不至于太暗
    return new THREE.MeshStandardMaterial({
      map: texture,
      color: texture ? '#ffffff' : '#888888',
      roughness: 0.9,
      emissive: '#ffffff',
      emissiveMap: texture,
      emissiveIntensity: CONFIG.artSpotlights ? 0.08 : 0.35,
    });
  });
}
