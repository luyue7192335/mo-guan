// 不穿墙：把人看成平面上半径 r 的圆，墙看成线段（带厚度）。
// 太近了就把人沿垂直方向推出去。不需要物理引擎。

// position: { x, z }，会被直接修改
export function resolveCollisions(position, walls, radius) {
  // 推几轮：在墙角同时碰到两面墙时，一轮可能推不干净
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const wall of walls) {
      const minDist = radius + wall.thickness / 2;
      const p = closestPointOnSegment(position, wall.start, wall.end, wall.thickness / 2);
      const dx = position.x - p.x;
      const dz = position.z - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist < minDist) {
        if (dist < 1e-6) continue; // 正好在墙中线上，极少见，放过
        const push = (minDist - dist) / dist;
        position.x += dx * push;
        position.z += dz * push;
        moved = true;
      }
    }
    if (!moved) break;
  }
}

// 找一个能站人的空地：从 start 开始，一圈一圈往外找，
// 要求站在某块地面上、离所有墙都有一点距离。找不到就原地返回。
// 用在"按漫步进入第一人称"时，免得一落地就卡在墙里
export function findOpenSpot(start, data, radius) {
  const clearance = radius + 0.25;
  const isOpen = (p) => onSomeFloor(p, data.floors, clearance) && data.walls.every((w) => {
    const c = closestPointOnSegment(p, w.start, w.end, w.thickness / 2);
    return Math.hypot(p.x - c.x, p.z - c.z) > clearance + w.thickness / 2;
  });

  if (isOpen(start)) return { ...start };
  for (let r = 0.5; r <= 8; r += 0.5) {
    const steps = Math.ceil(r * 8);
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const p = { x: start.x + Math.cos(a) * r, z: start.z + Math.sin(a) * r };
      if (isOpen(p)) return p;
    }
  }
  return { ...start };
}

function onSomeFloor(p, floors, margin) {
  if (!floors.length) return true; // 还没有地面：哪里都算
  return floors.some((f) =>
    p.x > f.x + margin && p.x < f.x + f.width - margin &&
    p.z > f.z + margin && p.z < f.z + f.depth - margin);
}

// 线段上离点最近的位置。墙两端各多伸出 extend（和画墙时一致，转角才没有缝）
function closestPointOnSegment(p, [x1, z1], [x2, z2], extend) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const len = Math.hypot(dx, dz) || 1e-6;
  const ux = dx / len;
  const uz = dz / len;
  let t = (p.x - x1) * ux + (p.z - z1) * uz;
  t = Math.max(-extend, Math.min(len + extend, t));
  return { x: x1 + ux * t, z: z1 + uz * t };
}
