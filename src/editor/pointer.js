// 把鼠标在屏幕上的位置，换算成"地面上的坐标"（平面图上的 x、z，单位米），
// 以及"鼠标点中了哪面墙/哪块地面"。
// 做法：从相机穿过鼠标位置射出一条线（射线），看它先碰到什么。
// 还有"鼠标指着墙上哪一点"（挂画、拖画用）。

import * as THREE from 'three';
import { wallAxes } from '../scene/wallMath.js';

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hit = new THREE.Vector3();

function aim(clientX, clientY, camera, canvas) {
  const rect = canvas.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
}

// 返回 { x, z }；如果视线没有碰到地面（比如看向天空），返回 null
export function groundPointAt(clientX, clientY, camera, canvas) {
  aim(clientX, clientY, camera, canvas);
  if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
  return { x: hit.x, z: hit.z };
}

// ============================================================
//  建筑模式里"鼠标点中了什么"：返回 { kind: 'wall' | 'floor' | 'artwork', id } 或 null
//  三步，先到先得：
//  1. 从相机射一条线，先碰到哪面墙（透视里墙是立体的，这样最准）
//     先碰到墙上的画 → 就是这幅画
//     没点中画，但旁边 10 像素以内有画 → 也算点中（侧着看的画只有几个像素宽，很难点准）
//     平面图是从正上方看，墙和画都只是细线，这一步跳过
//  2. 鼠标在地面上的位置离某面墙的中线够近（约 8 个屏幕像素）→ 这面墙
//     （平面图里墙只是一条细线，很难正好点中，所以放宽一点）
//     平面图里，点在画的那一侧、画的宽度范围内 → 这幅画
//  3. 鼠标在某块地面范围内 → 这块地面（重叠时选后画的那块）
// ============================================================
export function pickBuildObject(clientX, clientY, { camera, canvas, world, data, metersPerPixel, planView }) {
  aim(clientX, clientY, camera, canvas);

  // 1. 射线碰到的墙
  if (!planView) {
    const owner = firstOwner(world);
    if (owner?.kind !== 'artwork') {
      const near = artworkNearby(clientX, clientY, camera, canvas, world);
      if (near) return near;
      aim(clientX, clientY, camera, canvas); // 找旁边时射线挪走了，转回来
    }
    // 先碰到的是地面：墙如果在后面，被挡住了，不算
    if (owner && owner.kind !== 'floor') return { kind: owner.kind, id: owner.id };
  }

  const ground = raycaster.ray.intersectPlane(groundPlane, hit) ? { x: hit.x, z: hit.z } : null;
  if (!ground) return null;

  // 2. 离墙中线够近
  const near = nearestWall(ground, data.walls, 8 * metersPerPixel);
  if (near) {
    if (planView) {
      const { u, side } = alongWall(ground, near);
      const art = data.artworks.find((a) => a.wallId === near.id && a.side === side && Math.abs(a.u - u) <= a.width / 2);
      if (art) return { kind: 'artwork', id: art.id };
    }
    return { kind: 'wall', id: near.id };
  }

  // 3. 在地面范围内（倒着找：后画的在"上面"）
  for (let i = data.floors.length - 1; i >= 0; i--) {
    const f = data.floors[i];
    if (ground.x >= f.x && ground.x <= f.x + f.width && ground.z >= f.z && ground.z <= f.z + f.depth) {
      return { kind: 'floor', id: f.id };
    }
  }
  return null;
}

// ============================================================
//  挂画、拖画用：鼠标指着墙上哪一点
//  返回 { wallId, side, u, v }（和作品记位置的方式一样）；没指着墙返回 null
//  平面图里看不出高度，v 是 null
// ============================================================
export function wallPointAt(clientX, clientY, { camera, canvas, world, data, metersPerPixel, planView }) {
  aim(clientX, clientY, camera, canvas);

  if (planView) {
    if (!raycaster.ray.intersectPlane(groundPlane, hit)) return null;
    const wall = nearestWall(hit, data.walls, 16 * metersPerPixel);
    return wall && { wallId: wall.id, ...alongWall(hit, wall), v: null };
  }

  const owner = firstOwner(world);
  if (!owner || owner.kind === 'floor') return null;
  // 指着的是已经挂着的画：算它所在的那面墙
  const art = owner.kind === 'artwork' && data.artworks.find((a) => a.id === owner.id);
  const wall = data.walls.find((w) => w.id === (art ? art.wallId : owner.id));
  if (!wall) return null;
  const { u, side } = alongWall(owner.point, wall);
  return { wallId: wall.id, u, side, v: owner.point.y };
}

// 在鼠标周围由近到远试一圈点，看有没有画。被墙挡住的画碰不到，所以不会隔墙选中
function artworkNearby(clientX, clientY, camera, canvas, world) {
  for (const radius of [5, 10]) {
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2;
      aim(clientX + Math.cos(angle) * radius, clientY + Math.sin(angle) * radius, camera, canvas);
      const owner = firstOwner(world);
      if (owner?.kind === 'artwork') return { kind: 'artwork', id: owner.id };
    }
  }
  return null;
}

// 射线最先碰到的墙 / 地面 / 作品：{ kind, id, point }
function firstOwner(world) {
  for (const h of raycaster.intersectObject(world.root, true)) {
    const owner = findOwner(h.object);
    if (owner) return { kind: owner.kind, id: owner.id, point: h.point };
  }
  return null;
}

// 点 p 沿墙走了多远（u）、在墙的哪一面（side）
function alongWall(p, wall) {
  const { dir, normal } = wallAxes(wall);
  const dx = p.x - wall.start[0];
  const dz = p.z - wall.start[1];
  return { u: dx * dir.x + dz * dir.z, side: dx * normal.x + dz * normal.z >= 0 ? 1 : -1 };
}

// 离点 p 最近、并且在 reach 米以内的墙
function nearestWall(p, walls, reach) {
  let best = null;
  let bestDist = Infinity;
  for (const w of walls) {
    const d = distanceToSegment(p, w.start, w.end);
    if (d <= Math.max(w.thickness / 2, reach) && d < bestDist) {
      best = w;
      bestDist = d;
    }
  }
  return best;
}

// 往上找带 kind 标记的那一层（墙是一个组，射线碰到的是组里的长方体）
function findOwner(obj) {
  for (let o = obj; o; o = o.parent) {
    if (o.userData?.kind) return o.userData;
  }
  return null;
}

// 点到线段的距离（平面）
export function distanceToSegment(p, [x1, z1], [x2, z2]) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len2 = dx * dx + dz * dz || 1e-9;
  const t = Math.max(0, Math.min(1, ((p.x - x1) * dx + (p.z - z1) * dz) / len2));
  return Math.hypot(p.x - (x1 + dx * t), p.z - (z1 + dz * t));
}
