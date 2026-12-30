// ============================================================
//  tools/selectTool.js —— 选择工具
//  · 点物体：选中它（紫色高亮，右侧出现属性面板）
//  · 按住物体拖：移动它。地面整块平移、墙整段平移，起点/左上角对齐 0.5m 网格
//    作品沿着墙面滑动，也可以直接拖到另一面墙上
//  · 点空白：取消选择；拖空白：平移视角（和以前一样）
//  · Delete 键 / 面板里的删除按钮：删除（会先问一句）
// ============================================================

import { CONFIG } from '../../config.js';
import {
  updateWall, updateFloor, updateArtwork, findWall, findFloor, findArtwork,
} from '../../state.js';
import { snapToGrid } from '../snapping.js';
import { t } from '../../ui/i18n.js';

const DRAG_THRESHOLD = 4; // 像素：按下后移动超过这么多才算"拖"，否则算"点"

export function createSelectTool(ctx) {
  // 正在进行的手势：
  //   { kind: 'move', target, startGround, original, startX, startY, moved }
  //   { kind: 'pan' }
  let gesture = null;

  function onPointerDown(raw, e) {
    const target = ctx.pick(e);
    if (!target) {
      ctx.select(null);
      gesture = { kind: 'pan' };
      ctx.setCursor('grabbing');
      return;
    }
    ctx.select(target);
    // 记下按下时的位置和物体原来的样子，拖动时都从这里算，不会越拖越偏
    const data = ctx.getData();
    const find = { wall: findWall, floor: findFloor, artwork: findArtwork }[target.kind];
    const item = find(data, target.id);
    gesture = {
      kind: 'move',
      target,
      startGround: raw,
      startWall: target.kind === 'artwork' ? ctx.wallPoint(e) : null,
      original: structuredClone(item),
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  }

  function onPointerMove(raw, e) {
    if (!gesture) {
      // 没按着：鼠标移到可选的东西上变成小手
      const target = e && ctx.pick(e);
      ctx.setHover(target);
      ctx.setCursor(target ? 'pointer' : 'default');
      return;
    }
    if (gesture.kind === 'pan') {
      ctx.pan(e.movementX, e.movementY);
      return;
    }
    // 移动物体
    if (!gesture.moved) {
      if (Math.hypot(e.clientX - gesture.startX, e.clientY - gesture.startY) < DRAG_THRESHOLD) return;
      gesture.moved = true;
      ctx.setCursor('move');
    }
    if (gesture.target.kind === 'artwork') {
      moveArtwork(e);
      return;
    }
    if (!raw || !gesture.startGround) return;
    const dx = raw.x - gesture.startGround.x;
    const dz = raw.z - gesture.startGround.z;
    const o = gesture.original;

    if (gesture.target.kind === 'floor') {
      const x = snapToGrid(o.x + dx);
      const z = snapToGrid(o.z + dz);
      const current = findFloor(ctx.getData(), o.id);
      if (current && (current.x !== x || current.z !== z)) updateFloor(o.id, { x, z });
      ctx.showMeasure(`X ${x.toFixed(1)}  Z ${z.toFixed(1)}`, { x: x + o.width / 2, z: z + o.depth / 2 });
    } else {
      // 墙：起点对齐网格，终点跟着平移同样的距离（长度、方向都不变）
      const sx = snapToGrid(o.start[0] + dx);
      const sz = snapToGrid(o.start[1] + dz);
      const ox = sx - o.start[0];
      const oz = sz - o.start[1];
      const current = findWall(ctx.getData(), o.id);
      if (current && (current.start[0] !== sx || current.start[1] !== sz)) {
        updateWall(o.id, { start: [sx, sz], end: [o.end[0] + ox, o.end[1] + oz] });
      }
      ctx.showMeasure(t('select.moved', { distance: Math.hypot(ox, oz).toFixed(2) }), {
        x: (sx + o.end[0] + ox) / 2,
        z: (sz + o.end[1] + oz) / 2,
      });
    }
  }

  // 拖作品：抓住画的哪一点，那一点就一直跟着鼠标
  function moveArtwork(e) {
    const { original: o, startWall } = gesture;
    const spot = ctx.wallPoint(e);
    if (!spot || !startWall) return; // 没指着墙：停在原处
    const u = Math.round((spot.u + o.u - startWall.u) * 20) / 20; // 5 厘米一格
    let { v } = o; // 平面图里看不到高度，就不动它
    if (spot.v !== null && startWall.v !== null) {
      v = Math.round((spot.v + o.v - startWall.v) * 20) / 20;
      if (Math.abs(v - CONFIG.artCenterHeight) < 0.08) v = CONFIG.artCenterHeight; // 靠近标准中线就吸上去
    }
    const { wallId, side } = spot;
    const now = findArtwork(ctx.getData(), o.id);
    if (!now || (now.wallId === wallId && now.side === side && now.u === u && now.v === v)) return;
    updateArtwork(o.id, { wallId, side, u, v });
  }

  function onPointerUp() {
    if (gesture?.kind === 'move' && gesture.moved) ctx.hideMeasure();
    gesture = null;
    ctx.setCursor('default');
  }

  return {
    name: 'select',
    get hint() { return t('select.hint'); },
    onPointerDown,
    onPointerMove,
    onPointerUp,
    cancel() {
      gesture = null;
      ctx.hideMeasure();
      ctx.select(null);
    },
    deactivate() {
      gesture = null;
      ctx.hideMeasure();
    },
  };
}
