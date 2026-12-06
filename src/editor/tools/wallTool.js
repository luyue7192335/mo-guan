// ============================================================
//  tools/wallTool.js —— 墙工具：一下一下点，画折线墙
//
//  anchor = "上一个点"。还没点过时是 null。
//  · 第一次点：只记下 anchor
//  · 之后每点一次：从 anchor 到这里生成一段墙，然后这里成为新的 anchor
//  · 结束（右键 / 双击 / Esc / "结束这条墙"按钮）：anchor 回到 null
//  · 点回这条折线的起点 → 自动结束（围成一圈了）
// ============================================================

import { addWall } from '../../state.js';
import { snapPoint } from '../snapping.js';

const MIN_LENGTH = 0.1; // 米：比这短的墙当成手抖

export function createWallTool(ctx) {
  let anchor = null;     // 上一个点
  let chainStart = null; // 这条折线的第一个点
  let last = null;       // 鼠标当前（吸附后）的位置

  function snap(raw) {
    return snapPoint(raw, {
      walls: ctx.getData().walls,
      anchor,
      ortho: ctx.ortho(),
      metersPerPixel: ctx.metersPerPixel(),
    });
  }

  // 预览墙 + 长度标注
  function updatePreview() {
    if (!anchor || !last) {
      ctx.overlay.hideWall();
      ctx.hideMeasure();
      return;
    }
    ctx.overlay.showWall(anchor, last);
    const dx = last.x - anchor.x;
    const dz = last.z - anchor.z;
    const length = Math.hypot(dx, dz);
    // 角度：0° 朝东，逆时针为正（和平面图上看到的一致：z 向下，所以取 -dz）
    const angle = ((Math.atan2(-dz, dx) * 180) / Math.PI + 360) % 360;
    ctx.showMeasure(
      `${length.toFixed(2)} m · ${Math.round(angle)}°`,
      { x: (anchor.x + last.x) / 2, z: (anchor.z + last.z) / 2 },
      length < MIN_LENGTH,
    );
  }

  function finish() {
    anchor = null;
    chainStart = null;
    ctx.overlay.hideWall();
    ctx.hideMeasure();
    ctx.refreshStatus();
  }

  const same = (a, b) => a && b && Math.hypot(a.x - b.x, a.z - b.z) < 1e-6;

  return {
    name: 'wall',
    get hint() {
      return anchor
        ? '<b>左键点</b> 下一个点 · <b>右键 / 双击 / Esc</b> 结束 · <b>Shift</b> 临时正交'
        : '<b>左键点</b> 墙的起点 · <b>Shift</b> 临时正交 · <b>中键拖</b> 移动视角';
    },
    get drawing() { return anchor !== null; },

    onPointerDown(raw) {
      if (!raw) return;
      const p = snap(raw);
      if (!anchor) {
        anchor = { x: p.x, z: p.z };
        chainStart = anchor;
        ctx.refreshStatus();
        return;
      }
      if (Math.hypot(p.x - anchor.x, p.z - anchor.z) < MIN_LENGTH) return; // 双击的第二下也会落在这里
      addWall([anchor.x, anchor.z], [p.x, p.z]);
      if (same(p, chainStart)) {
        finish(); // 回到起点，围成一圈了
        return;
      }
      anchor = { x: p.x, z: p.z };
      updatePreview();
    },

    onPointerMove(raw) {
      if (!raw) return;
      last = snap(raw);
      ctx.overlay.showCursor(last, last.kind, ctx.metersPerPixel());
      updatePreview();
    },

    onPointerUp() {},
    onRightClick: finish,
    onDoubleClick: finish,
    cancel: finish,
    finish,

    // 正交开关变了：用新规则重新算一下预览
    refresh() {
      if (last && ctx.lastRaw()) last = snap(ctx.lastRaw());
      updatePreview();
    },

    deactivate() {
      finish();
      ctx.overlay.hideCursor();
    },
  };
}
