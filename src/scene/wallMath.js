// 墙的几何小工具：方向、法线、作品在墙上的位置。
// 世界坐标 = 平面图坐标：x 向右，z 向下（往南），y 向上。

import * as THREE from 'three';

// 一面墙的"坐标轴"
//   dir    ：起点→终点的单位方向（平面）
//   normal ：side = 1 那一面朝外的方向（平面图上沿墙走的右手边）
export function wallAxes(wall) {
  const [x1, z1] = wall.start;
  const [x2, z2] = wall.end;
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz) || 1e-6;
  const dir = { x: dx / length, z: dz / length };
  const normal = { x: -dir.z, z: dir.x };
  return { length, dir, normal };
}

// 作品挂在墙上的位置与朝向
//   position：画面中心，贴着墙面（世界坐标）
//   facing  ：画面朝哪个方向（单位向量，水平）
export function artworkPose(artwork, wall) {
  const { dir, normal } = wallAxes(wall);
  const s = artwork.side;
  const offset = wall.thickness / 2;
  const position = new THREE.Vector3(
    wall.start[0] + dir.x * artwork.u + normal.x * s * offset,
    artwork.v,
    wall.start[1] + dir.z * artwork.u + normal.z * s * offset,
  );
  const facing = new THREE.Vector3(normal.x * s, 0, normal.z * s);
  return { position, facing };
}
