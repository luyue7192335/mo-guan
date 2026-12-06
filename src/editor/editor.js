// ============================================================
//  editor/editor.js —— 建筑模式总控
//  · 相机：透视 / 平面图，旋转、平移、缩放
//  · 工具：选择 / 地面 / 墙（作品在 M3）。左键交给当前工具，右键和中键管相机
//  · 给工具提供"工具箱"(ctx)：当前图纸、预览层、尺寸标注、正交开关……
// ============================================================

import * as THREE from 'three';
import { BuildCamera } from './buildCamera.js';
import { groundPointAt } from './pointer.js';
import { createOverlay } from './overlay.js';
import { createFloorTool } from './tools/floorTool.js';
import { createWallTool } from './tools/wallTool.js';
import { formatCoord } from '../ui/shell.js';

const TOOL_NAMES = { select: '选择', floor: '地面', wall: '墙', art: '作品' };
const TOOL_KEYS = { KeyV: 'select', KeyF: 'floor', KeyW: 'wall' };

const SELECT_HINT = {
  persp: '<b>左键拖空白</b> 平移 · <b>右键拖</b> 旋转 · <b>中键拖</b> 平移 · <b>滚轮</b> 缩放',
  plan: '<b>左键 / 右键 / 中键拖</b> 平移 · <b>滚轮</b> 缩放',
};

export function createEditor({ canvas, scene, perspCamera, orthoCamera, shell, getData, getBounds }) {
  const cam = new BuildCamera(perspCamera, orthoCamera);
  cam.frame(getBounds());
  cam.orbit.yaw = -0.45;

  const overlay = createOverlay(scene);
  overlay.hideAll();

  let active = false;
  let orthoLocked = false;   // 屏幕上"正交"按钮的状态
  let shiftHeld = false;     // 按住 Shift = 临时正交
  let lastRaw = null;        // 鼠标最近一次在地面上的原始位置
  let drag = null;           // 相机拖动：{ kind: 'pan' | 'rotate', button, startX, startY, moved }

  // ---------------- 给工具的"工具箱" ----------------
  const ctx = {
    getData,
    overlay,
    toast: shell.toast,
    metersPerPixel: () => cam.metersPerPixel(),
    ortho: () => orthoLocked || shiftHeld,
    lastRaw: () => lastRaw,
    refreshStatus: () => refreshStatus(),
    // 尺寸标注：在 3D 里某一点（地面上）旁边显示一行字；warn = 红字（比如太小）
    showMeasure(text, point, warn = false) {
      const v = new THREE.Vector3(point.x, 0, point.z).project(cam.camera);
      const rect = canvas.getBoundingClientRect();
      shell.showMeasure(
        text,
        rect.left + ((v.x + 1) / 2) * rect.width,
        rect.top + ((1 - v.y) / 2) * rect.height,
        warn,
      );
    },
    hideMeasure: () => shell.hideMeasure(),
  };

  const tools = {
    floor: createFloorTool(ctx),
    wall: createWallTool(ctx),
  };
  let toolName = 'select';
  const currentTool = () => tools[toolName] || null; // 选择工具（M2c）暂时没有单独模块

  // ---------------- 进入 / 离开 ----------------
  // orbit：从展览模式带过来的俯瞰参数（视角接得上）；没有就保持上次的样子
  function activate(orbit) {
    active = true;
    if (orbit) cam.orbit.copyFrom(orbit);
    cam.apply();
    shell.setToolOptions(toolName);
    refreshStatus();
  }

  function deactivate() {
    active = false;
    drag = null;
    currentTool()?.deactivate();
    overlay.hideAll();
    shell.setToolOptions(null);
  }

  function update() {
    cam.apply();
  }

  // ---------------- 按钮调用 ----------------
  function setCamView(view) {
    cam.view = view;
    shell.setCam(view);
    cam.apply();
    refreshStatus();
  }

  function setTool(name) {
    if (!(name in TOOL_NAMES) || name === 'art') return; // 作品工具 M3 才开放
    currentTool()?.deactivate();
    toolName = name;
    shell.setTool(name);
    shell.setToolOptions(name);
    canvas.style.cursor = name === 'select' ? 'default' : 'crosshair';
    refreshStatus();
  }

  function setOrtho(on) {
    orthoLocked = on;
    shell.setOrtho(orthoLocked);
    currentTool()?.refresh?.();
  }

  function finishWall() {
    tools.wall.finish();
  }

  function zoomStep(direction) {
    cam.zoom(direction * 300); // 相当于滚轮滚了几格
  }

  function frameAll() {
    cam.frame(getBounds());
  }

  function refreshStatus() {
    const tool = currentTool();
    const drawing = tool?.drawing ? ' · 画墙中' : '';
    shell.setStatus({
      mode: `BUILD · ${TOOL_NAMES[toolName]}${drawing} · ${cam.view === 'plan' ? '平面图' : '透视'}`,
      hint: tool ? tool.hint : SELECT_HINT[cam.view],
    });
  }

  // ---------------- 鼠标 ----------------
  const ground = (e) => groundPointAt(e.clientX, e.clientY, cam.camera, canvas);

  canvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    const tool = currentTool();

    // 左键：有工具就交给工具；选择工具下拖空白 = 平移（M2c 起点到物体上就是拖物体）
    if (e.button === 0 && tool) {
      canvas.setPointerCapture(e.pointerId);
      tool.onPointerDown(ground(e));
      return;
    }

    // 相机：右键（透视时旋转，平面图时平移）、中键平移、选择工具下左键平移
    let kind = null;
    if (e.button === 1) kind = 'pan';
    if (e.button === 2) kind = cam.view === 'plan' ? 'pan' : 'rotate';
    if (e.button === 0 && !tool) kind = 'pan';
    if (!kind) return;
    e.preventDefault();
    drag = { kind, button: e.button, startX: e.clientX, startY: e.clientY, moved: false };
    canvas.setPointerCapture(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!active) return;
    if (drag) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) > 4) {
        drag.moved = true;
        canvas.style.cursor = drag.kind === 'pan' ? 'grabbing' : 'move';
      }
      if (drag.kind === 'pan') cam.pan(e.movementX, e.movementY);
      else cam.rotate(e.movementX, e.movementY);
      cam.apply();
    }
    lastRaw = ground(e);
    currentTool()?.onPointerMove(lastRaw);
    // 状态栏显示鼠标指着的地面坐标
    shell.setStatus({ coord: lastRaw ? formatCoord(lastRaw.x, lastRaw.z) : 'X —  Z —' });
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!active) return;
    const tool = currentTool();
    if (e.button === 0 && tool) {
      tool.onPointerUp(ground(e));
      return;
    }
    if (!drag || e.button !== drag.button) return;
    // 右键"点一下"（没拖动）= 交给工具（比如结束画墙）
    if (drag.button === 2 && !drag.moved) tool?.onRightClick?.();
    drag = null;
    canvas.style.cursor = toolName === 'select' ? 'default' : 'crosshair';
  });

  canvas.addEventListener('pointercancel', () => { drag = null; });

  canvas.addEventListener('dblclick', () => {
    if (active) currentTool()?.onDoubleClick?.();
  });

  // 鼠标离开画布：藏起光标圆环
  canvas.addEventListener('pointerleave', () => {
    if (active && !drag) overlay.hideCursor();
  });

  canvas.addEventListener('wheel', (e) => {
    if (!active) return;
    e.preventDefault();
    cam.zoom(e.deltaY);
    // 缩放后标注要跟着挪位置
    if (lastRaw) currentTool()?.onPointerMove(lastRaw);
  }, { passive: false });

  // ---------------- 键盘（捷径） ----------------
  window.addEventListener('keydown', (e) => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Shift' && !shiftHeld) {
      shiftHeld = true;
      currentTool()?.refresh?.();
    } else if (e.code === 'Escape') {
      currentTool()?.cancel();
    } else if (TOOL_KEYS[e.code] && !e.repeat) {
      setTool(TOOL_KEYS[e.code]);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') {
      shiftHeld = false;
      if (active) currentTool()?.refresh?.();
    }
  });
  window.addEventListener('blur', () => { shiftHeld = false; });

  return {
    activate,
    deactivate,
    update,
    setCamView,
    setTool,
    setOrtho,
    toggleOrtho: () => setOrtho(!orthoLocked),
    finishWall,
    zoomStep,
    frameAll,
    // 图纸被整体换掉（新建/示例）时：放下正在画的东西
    resetTools() { currentTool()?.cancel(); },
    get camera() { return cam.camera; },
    get orbit() { return cam.orbit; },
    get view() { return cam.view; },
  };
}
