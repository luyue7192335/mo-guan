// ============================================================
//  lighting.js —— 灯光、背景、网格
//
//  展览模式的目标（参考深色顶棚的画廊）：墙和画亮，地面暗，四周是虚无的黑。
//  建筑模式另有一套均匀的亮光，只为画图看得清。
//  展览模式三种光：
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

// 建立两套灯：展览用的"画廊灯光"，建筑用的"均匀亮光"（画图时什么都看得清）。
// 返回 setMode(mode)，切换模式时调用，换灯、换背景、开关雾
export function createLighting(scene) {
  // —— 展览：画廊灯光 ——
  const exhibit = new THREE.Group();
  // 1. 环境光：上方白，下方黑
  exhibit.add(new THREE.HemisphereLight('#ffffff', '#000000', CONFIG.ambientIntensity));
  // 2. 洗墙光
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const light = new THREE.DirectionalLight('#ffffff', CONFIG.wallWashIntensity);
    // 平行光只看"从哪个方向来"：位置在 (cos, tilt, sin) 方向，照向原点
    light.position.set(Math.cos(angle), CONFIG.wallWashTilt, Math.sin(angle));
    exhibit.add(light);
  }

  // —— 建筑：均匀亮光 ——
  const build = new THREE.Group();
  build.add(new THREE.HemisphereLight('#ffffff', '#55555a', CONFIG.buildLightIntensity));
  const sun = new THREE.DirectionalLight('#ffffff', CONFIG.buildLightIntensity * 0.7);
  sun.position.set(4, 10, 6);
  const fill = new THREE.DirectionalLight('#ffffff', CONFIG.buildLightIntensity * 0.35);
  fill.position.set(-5, 8, -7);
  build.add(sun, fill);

  scene.add(exhibit, build);

  // 远处自然暗下去：雾的颜色和背景一样，越远越融进黑里（只在展览模式）
  const fog = new THREE.Fog(CONFIG.background, 18, 55);

  function setMode(mode) {
    const isExhibit = mode === 'exhibit';
    exhibit.visible = isExhibit;
    build.visible = !isExhibit;
    scene.background = new THREE.Color(isExhibit ? CONFIG.background : CONFIG.buildBackground);
    scene.fog = isExhibit ? fog : null;
  }

  // 展厅大时俯瞰要站得更高，离展厅更远，雾会把整个展厅压暗。
  // 所以镜头每比 12.5 m 高出一段，雾就往后退同样远；走在展厅里时完全不受影响
  const { near, far } = fog;
  function setViewHeight(height) {
    const extra = Math.max(0, height - 12.5) * 1.3; // 俯瞰是斜着看的，距离比高度大一些
    fog.near = near + extra;
    fog.far = far + extra;
  }

  return { setMode, setViewHeight };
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
  group.userData.exhibitOnly = true; // 只在展览模式亮
  return group;
}

// 地上的网格：1m 细线，每 5m 一条粗线。
// 返回 setMode(mode)：
//   建筑模式 —— 网格浮在地面上方一点点，画图时在地面上也看得见
//   展览模式 —— 沉到地面下方，展厅地面把它盖住，只在展厅外的"黑暗"里看得见
export function createGrid(size = 100) {
  const group = new THREE.Group();
  const minor = new THREE.GridHelper(size, size, CONFIG.gridColor, CONFIG.gridColor);
  const major = new THREE.GridHelper(size, size / 5, CONFIG.gridMajorColor, CONFIG.gridMajorColor);
  major.position.y = 0.002; // 粗线比细线高一点点，交叉处粗线在上
  group.add(minor, major);

  group.setMode = (mode) => {
    group.position.y = mode === 'build' ? 0.01 : -0.02;
  };
  return group;
}
