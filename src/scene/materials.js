// 墙 / 地面 / 画框 / 作品画面的材质。
// 同样颜色的材质只建一次，反复用（省显卡内存）。

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { isPlaceholder, paintPlaceholder } from './placeholderArt.js';
import { getMedia } from '../storage/mediaStore.js';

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

// 图片还没读出来（或者找不到）时先用的灰色画面
const BLANK = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255]), 1, 1);
BLANK.colorSpace = THREE.SRGBColorSpace;
BLANK.needsUpdate = true;

function prepare(texture) {
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

// 从图库里读出图片，换到材质上。读图片要一点时间，所以是"先灰后有画"
async function loadPicture(material, mediaId, key) {
  const blob = await getMedia(mediaId);
  if (!blob) {
    cache.delete(key); // 不记住失败，下次重建时再试
    return;
  }
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    material.map = prepare(new THREE.Texture(image));
    material.emissiveMap = material.map;
  } catch {
    cache.delete(key);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// 作品画面。示例画用代码画；真正的图片从图库里取
export function artworkMaterial(artwork) {
  // 图片和尺寸无关，改大小时不用重新读；示例画是按长宽比现画的，比例不同要重画
  const key = isPlaceholder(artwork.mediaId)
    ? `art:${artwork.mediaId}:${(artwork.width / artwork.height).toFixed(2)}`
    : `art:${artwork.mediaId}`;
  return cached(key, () => {
    const texture = isPlaceholder(artwork.mediaId)
      ? prepare(new THREE.CanvasTexture(paintPlaceholder(artwork.mediaId, artwork.width / artwork.height)))
      : BLANK;
    // 画面：主要靠射灯照亮；再加一点点"自发光"，关掉射灯时也不至于太暗
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.9,
      emissive: '#ffffff',
      emissiveMap: texture,
      emissiveIntensity: CONFIG.artSpotlights ? 0.08 : 0.35,
    });
    if (texture === BLANK) loadPicture(material, artwork.mediaId, key);
    return material;
  });
}
