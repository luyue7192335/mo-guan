// 把鼠标在屏幕上的位置，换算成"地面上的坐标"（平面图上的 x、z，单位米），
// 以及"鼠标点中了哪面墙/哪块地面"。
// 做法：从相机穿过鼠标位置射出一条线（射线），看它先碰到什么。
// M3 起还会加"墙上哪一点"（挂画用）。

import * as THREE from 'three';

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
//  建筑模式里"鼠标点中了什么"：返回 { kind: 'wall' | 'floor', id } 或 null
//  三步，先到先得：
//  1. 从相机射一条线，先碰到哪面墙（透视里墙是立体的，这样最准）
//     碰到的是墙上的画 → 算作点中这面墙（画在 M3 才能单独选）
//  2. 鼠标在地面上的位置离某面墙的中线够近（约 8 个屏幕像素）→ 这面墙
//     （平面图里墙只是一条细线，很难正好点中，所以放宽一点）
//  3. 鼠标在某块地面范围内 → 这块地面（重叠时选后画的那块）
// ============================================================
export function pickBuildObject(clientX, clientY, { camera, canvas, world, data, metersPerPixel }) {
  aim(clientX, clientY, camera, canvas);

  // 1. 射线碰到的墙
  for (const h of raycaster.intersectObject(world.root, true)) {
    const owner = findOwner(h.object);
    if (!owner) continue;
    if (owner.kind === 'wall') return { kind: 'wall', id: owner.id };
    if (owner.kind === 'artwork') {
      const art = data.artworks.find((a) => a.id === owner.id);
      if (art) return { kind: 'wall', id: art.wallId };
    }
    break; // 先碰到的是地面：墙如果在后面，被挡住了，不算
  }

  const ground = raycaster.ray.intersectPlane(groundPlane, hit) ? { x: hit.x, z: hit.z } : null;
  if (!ground) return null;

  // 2. 离墙中线够近
  let best = null;
  let bestDist = Infinity;
  for (const w of data.walls) {
    const d = distanceToSegment(ground, w.start, w.end);
    const tolerance = Math.max(w.thickness / 2, 8 * metersPerPixel);
    if (d <= tolerance && d < bestDist) {
      best = w;
      bestDist = d;
    }
  }
  if (best) return { kind: 'wall', id: best.id };

  // 3. 在地面范围内（倒着找：后画的在"上面"）
  for (let i = data.floors.length - 1; i >= 0; i--) {
    const f = data.floors[i];
    if (ground.x >= f.x && ground.x <= f.x + f.width && ground.z >= f.z && ground.z <= f.z + f.depth) {
      return { kind: 'floor', id: f.id };
    }
  }
  return null;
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
