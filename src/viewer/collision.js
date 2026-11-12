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
