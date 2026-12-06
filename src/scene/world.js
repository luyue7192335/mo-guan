// ============================================================
//  world.js —— 按图纸施工
//  输入一份数据（state.data），生成地面、墙、作品、射灯的 3D 物体。
//  规则：从不直接改 3D 物体去"修"画面；数据变了就整体重建。
// ============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { findWall } from '../state.js';
import { wallAxes, artworkPose } from './wallMath.js';
import {
  wallMaterial, baseboardMaterial, floorMaterial, frameMaterial, artworkMaterial,
} from './materials.js';
import { createFloorReflection } from './floorReflection.js';
import { createArtSpotlight } from './lighting.js';

// 生成整个世界。返回：
//   root      —— 放进场景的总组
//   artworks  —— 可以被点中的作品物体（射线检测用）
//   setMode   —— 建筑/展览切换时调用
export function buildWorld(data) {
  const root = new THREE.Group();
  root.name = 'world';

  for (const floor of data.floors) root.add(createFloor(floor));
  const reflection = createFloorReflection(data.floors);
  if (reflection) {
    reflection.userData.exhibitOnly = true; // 倒影只在展览模式有
    root.add(reflection);
  }

  for (const wall of data.walls) root.add(createWall(wall));

  const artworks = [];
  for (const artwork of data.artworks) {
    const wall = findWall(data, artwork.wallId);
    if (!wall) continue; // 墙被删了，画也就不画
    const obj = createArtwork(artwork, wall);
    root.add(obj);
    artworks.push(obj);
    if (CONFIG.artSpotlights) root.add(createArtSpotlight(artwork, wall));
  }

  // 切换模式：倒影、射灯这些"展览专用"的东西，建筑模式里关掉
  function setMode(mode) {
    for (const obj of root.children) {
      if (obj.userData.exhibitOnly) obj.visible = mode === 'exhibit';
    }
  }

  return { root, artworks, setMode };
}

// 拆掉一个旧世界：把它占用的显卡内存还回去（图纸变了、要重建之前调用）。
// 材质是多个世界共用的（见 materials.js 的缓存），所以不拆材质，只拆形状和倒影
export function disposeWorld(world) {
  world.root.traverse((obj) => {
    if (obj.isReflector) obj.dispose();
    else if (obj.geometry) obj.geometry.dispose();
  });
}

// —— 地面：一块平板，左上角在 (x, z) ——
function createFloor(floor) {
  const geometry = new THREE.PlaneGeometry(floor.width, floor.depth);
  geometry.rotateX(-Math.PI / 2); // 平放
  const mesh = new THREE.Mesh(geometry, floorMaterial(floor.color));
  mesh.position.set(floor.x + floor.width / 2, 0, floor.z + floor.depth / 2);
  mesh.userData = { kind: 'floor', id: floor.id };
  return mesh;
}

// —— 墙：一个长方体，两端各多伸出半个墙厚，转角处就没有缝 ——
function createWall(wall) {
  const { length, dir } = wallAxes(wall);
  const fullLength = length + wall.thickness;
  const group = new THREE.Group();
  group.position.set(
    (wall.start[0] + wall.end[0]) / 2, 0,
    (wall.start[1] + wall.end[1]) / 2,
  );
  // 长方体本身沿 x 轴放；转到墙的方向
  group.rotation.y = Math.atan2(-dir.z, dir.x);
  group.userData = { kind: 'wall', id: wall.id };

  const body = box(fullLength, wall.height, wall.thickness, wallMaterial(wall.color));
  body.position.y = wall.height / 2;
  group.add(body);

  // 踢脚线：比墙两面各凸出 1cm 的深色细条
  const bh = CONFIG.baseboardHeight;
  const baseboard = box(fullLength + 0.02, bh, wall.thickness + 0.02, baseboardMaterial());
  baseboard.position.y = bh / 2;
  group.add(baseboard);

  return group;
}

// —— 作品：画框（可选）+ 画面，贴在墙面上 ——
function createArtwork(artwork, wall) {
  const { position, facing } = artworkPose(artwork, wall);
  const group = new THREE.Group();
  group.position.copy(position);
  // 让组的 +z 方向对准"画面朝向"
  group.rotation.y = Math.atan2(facing.x, facing.z);

  const frameMat = frameMaterial(artwork.frame);
  const depth = 0.03; // 画框厚度
  if (frameMat) {
    const fw = CONFIG.frameWidth;
    const frame = box(artwork.width + fw * 2, artwork.height + fw * 2, depth, frameMat);
    frame.position.z = depth / 2;
    group.add(frame);
  }

  const picture = new THREE.Mesh(
    new THREE.PlaneGeometry(artwork.width, artwork.height),
    artworkMaterial(artwork),
  );
  picture.position.z = frameMat ? depth + 0.001 : 0.004;
  group.add(picture);

  // 点中画框或画面都算点中这幅作品
  group.userData = { kind: 'artwork', id: artwork.id };
  group.traverse((o) => { o.userData.artworkId = artwork.id; });
  return group;
}

function box(w, h, d, material) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
}
