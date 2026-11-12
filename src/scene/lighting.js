// ============================================================
//  lighting.js —— 灯光、背景、网格
//
//  目标（参考深色顶棚的画廊）：墙和画亮，地面暗，四周是虚无的黑。
//  三种光：
//  1. 环境光：很弱，只是让暗处不至于死黑
//  2. 洗墙光：8 盏几乎水平的平行光，从八个方向照过来。
//     光是"横着"来的，竖直的墙被照得很亮，水平的地面几乎照不到——
//     这就是"光只在墙上"的秘诀。8 个方向均匀分布，所以无论墙朝哪边，亮度都差不多
//  3. 射灯：每幅画上方一盏（在 world.js 里按作品生成），
//     在墙上打出柔和的光斑，也会在画下方的地面洒一点光
// ============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { artworkPose } from './wallMath.js';

export function setupLighting(scene) {
  scene.background = new THREE.Color(CONFIG.background);
  // 远处自然暗下去：雾的颜色和背景一样，越远越融进黑里
  scene.fog = new THREE.Fog(CONFIG.background, 18, 55);

  // 1. 环境光：上方偏暖白，下方几乎为黑
  scene.add(new THREE.HemisphereLight('#ffffff66', '#000000', CONFIG.ambientIntensity));

  // 2. 洗墙光
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const light = new THREE.DirectionalLight('#fff8ee62', CONFIG.wallWashIntensity);
    // 平行光只看"从哪个方向来"：位置在 (cos, tilt, sin) 方向，照向原点
    light.position.set(Math.cos(angle), CONFIG.wallWashTilt, Math.sin(angle));
    scene.add(light);
  }
}

// 3. 一幅画的射灯：装在墙顶高度、离墙一段距离的地方，对准画的中心
export function createArtSpotlight(artwork, wall) {
  const { position: center, facing } = artworkPose(artwork, wall);
  const group = new THREE.Group();

  const lampPos = center.clone().addScaledVector(facing, CONFIG.artSpotDistance);
  lampPos.y = wall.height;
  const distance = lampPos.distanceTo(center);

  // 光束角度：刚好罩住整幅画，再多留一些让边缘柔和地散开
  const halfSize = Math.max(artwork.width, artwork.height) / 2;
  const angle = Math.min(Math.atan((halfSize * 1.6) / distance), Math.PI / 3);

  const spot = new THREE.SpotLight(
    '#fff4e2',                 // 略暖的白光，像卤素射灯
    CONFIG.artSpotIntensity,
    0,                         // 照射距离不设上限
    angle,
    CONFIG.artSpotSoftness,
    2,                         // 真实的衰减：越远越暗
  );
  spot.position.copy(lampPos);
  spot.target.position.copy(center);
  group.add(spot, spot.target);
  return group;
}

// 地上的网格：1m 细线，每 5m 一条粗线。放在地面下方一点点，
// 所以展厅地面会把它盖住，只在展厅外的"黑暗"里看得见
export function createGrid(size = 100) {
  const group = new THREE.Group();
  const minor = new THREE.GridHelper(size, size, CONFIG.gridColor, CONFIG.gridColor);
  const major = new THREE.GridHelper(size, size / 5, CONFIG.gridMajorColor, CONFIG.gridMajorColor);
  minor.position.y = -0.02;
  major.position.y = -0.015;
  group.add(minor, major);
  return group;
}
