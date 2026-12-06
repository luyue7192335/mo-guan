// ============================================================
//  editor/snapping.js —— 吸附：让鼠标点"自动对齐"到好位置
//
//  规则按优先级从高到低：
//  1. 端点：靠近已有墙的端点 → 吸到端点上（墙角自然闭合）
//  2. 正交：打开"正交"时 → 只能水平或垂直于上一个点，长度再对齐网格
//  3. 网格：其他情况 → 对齐到 gridSnap（0.5m）网格
//
//  返回 { x, z, kind }，kind 说明是哪条规则生效的（画面上的提示会用到）
// ============================================================

import { CONFIG } from '../config.js';

// raw：鼠标在地面上的原始位置 { x, z }
// options：
//   walls          —— 当前所有墙（找端点用）
//   anchor         —— 上一个点 { x, z }（画墙时才有；正交以它为基准）
//   ortho          —— 是否正交
//   metersPerPixel —— 一个屏幕像素等于多少米（缩放远了，端点吸附范围按屏幕放大，手感一致）
export function snapPoint(raw, { walls = [], anchor = null, ortho = false, metersPerPixel = 0 } = {}) {
  // 1. 端点
  const radius = Math.max(CONFIG.endpointSnap, 14 * metersPerPixel);
  const endpoint = nearestEndpoint(raw, walls, radius);
  if (endpoint) return { ...endpoint, kind: 'endpoint' };

  // 2. 正交：看鼠标离上一个点是横向远还是纵向远，就锁那个方向
  if (ortho && anchor) {
    const dx = raw.x - anchor.x;
    const dz = raw.z - anchor.z;
    if (Math.abs(dx) >= Math.abs(dz)) {
      return { x: anchor.x + snapToGrid(dx), z: anchor.z, kind: 'ortho' };
    }
    return { x: anchor.x, z: anchor.z + snapToGrid(dz), kind: 'ortho' };
  }

  // 3. 网格
  return { x: snapToGrid(raw.x), z: snapToGrid(raw.z), kind: 'grid' };
}

export function snapToGrid(value, step = CONFIG.gridSnap) {
  // 加 0 是为了把 -0 变成 0，显示时不会出现 "-0.00"
  return Math.round(value / step) * step + 0;
}

// 所有墙的端点里，离 p 最近、且在 radius 以内的那个
function nearestEndpoint(p, walls, radius) {
  let best = null;
  let bestDist = radius;
  for (const w of walls) {
    for (const [x, z] of [w.start, w.end]) {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d <= bestDist) {
        bestDist = d;
        best = { x, z };
      }
    }
  }
  return best;
}
