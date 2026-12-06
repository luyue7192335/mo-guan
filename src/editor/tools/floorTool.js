// ============================================================
//  tools/floorTool.js —— 地面工具：按住左键拖出一个矩形
//  角点对齐 0.5m 网格；拖的时候显示 "12.0 × 8.0 m"；小于 1×1m 当成误触
// ============================================================

import { addFloor } from '../../state.js';
import { snapPoint } from '../snapping.js';

const MIN_SIZE = 1; // 米

export function createFloorTool(ctx) {
  let start = null; // 按下时的角点；null = 没在拖

  // 两个角点 → 矩形（不管往哪个方向拖都对）
  function rectFrom(a, b) {
    return {
      x: Math.min(a.x, b.x),
      z: Math.min(a.z, b.z),
      width: Math.abs(b.x - a.x),
      depth: Math.abs(b.z - a.z),
    };
  }

  function snap(raw) {
    return snapPoint(raw, { metersPerPixel: ctx.metersPerPixel() });
  }

  function cancel() {
    start = null;
    ctx.overlay.hideFloor();
    ctx.hideMeasure();
  }

  return {
    name: 'floor',
    hint: '<b>左键拖</b> 画矩形地面 · <b>Esc</b> 取消 · <b>右键 / 中键拖</b> 移动视角',

    onPointerDown(raw) {
      if (!raw) return;
      start = snap(raw);
    },

    onPointerMove(raw) {
      if (!raw) return;
      const p = snap(raw);
      ctx.overlay.showCursor(p, p.kind, ctx.metersPerPixel());
      if (!start) return;
      const rect = rectFrom(start, p);
      ctx.overlay.showFloor(rect);
      const tooSmall = rect.width < MIN_SIZE || rect.depth < MIN_SIZE;
      ctx.showMeasure(
        `${rect.width.toFixed(1)} × ${rect.depth.toFixed(1)} m`,
        { x: rect.x + rect.width / 2, z: rect.z + rect.depth / 2 },
        tooSmall,
      );
    },

    onPointerUp(raw) {
      if (!start) return;
      const end = raw ? snap(raw) : start;
      const rect = rectFrom(start, end);
      cancel();
      if (rect.width < MIN_SIZE || rect.depth < MIN_SIZE) {
        // 只是点了一下就不提示了；拖了一点点才提示
        if (rect.width > 0 || rect.depth > 0) ctx.toast('地面至少 1 × 1 米');
        return;
      }
      addFloor(rect);
    },

    cancel,
    deactivate() {
      cancel();
      ctx.overlay.hideCursor();
    },
  };
}
