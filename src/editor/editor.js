// ============================================================
//  editor/editor.js —— 建筑模式总控
//  M2a：相机（透视/平面图、旋转、平移、缩放）+ 鼠标坐标显示
//  M2b 起：在这里切换工具（地面、墙……），把鼠标事件交给当前工具
// ============================================================

import { BuildCamera } from './buildCamera.js';
import { groundPointAt } from './pointer.js';
import { formatCoord } from '../ui/shell.js';

const HINT = {
  persp: '<b>左键拖空白</b> 平移 · <b>右键拖</b> 旋转 · <b>中键拖</b> 平移 · <b>滚轮</b> 缩放',
  plan: '<b>左键 / 右键 / 中键拖</b> 平移 · <b>滚轮</b> 缩放',
};

const TOOL_NAMES = { select: '选择', floor: '地面', wall: '墙', art: '作品' };

export function createEditor({ canvas, perspCamera, orthoCamera, shell, getBounds }) {
  const cam = new BuildCamera(perspCamera, orthoCamera);
  cam.frame(getBounds());
  cam.orbit.yaw = -0.45;

  let active = false;
  let tool = 'select';
  let drag = null; // { kind: 'pan' | 'rotate', x, y }

  // ---------------- 进入 / 离开 ----------------
  // orbit：从展览模式带过来的俯瞰参数（视角接得上）；没有就保持上次的样子
  function activate(orbit) {
    active = true;
    if (orbit) cam.orbit.copyFrom(orbit);
    cam.apply();
    refreshStatus();
  }

  function deactivate() {
    active = false;
    drag = null;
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
    tool = name;
    shell.setTool(name);
    refreshStatus();
  }

  function zoomStep(direction) {
    cam.zoom(direction * 300); // 相当于滚轮滚了几格
  }

  function frameAll() {
    cam.frame(getBounds());
  }

  function refreshStatus() {
    shell.setStatus({
      mode: `BUILD · ${TOOL_NAMES[tool]} · ${cam.view === 'plan' ? '平面图' : '透视'}`,
      hint: HINT[cam.view],
    });
  }

  // ---------------- 鼠标 ----------------
  canvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    // 左键：选择工具下拖空白 = 平移（M2c 起点到物体上就是拖物体）
    // 右键：透视时旋转，平面图时平移；中键：平移
    let kind = null;
    if (e.button === 1) kind = 'pan';
    if (e.button === 2) kind = cam.view === 'plan' ? 'pan' : 'rotate';
    if (e.button === 0 && tool === 'select') kind = 'pan';
    if (!kind) return;
    e.preventDefault();
    drag = { kind };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = kind === 'pan' ? 'grabbing' : 'move';
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!active) return;
    if (drag) {
      if (drag.kind === 'pan') cam.pan(e.movementX, e.movementY);
      else cam.rotate(e.movementX, e.movementY);
      cam.apply();
    }
    // 状态栏显示鼠标指着的地面坐标
    const p = groundPointAt(e.clientX, e.clientY, cam.camera, canvas);
    shell.setStatus({ coord: p ? formatCoord(p.x, p.z) : 'X —  Z —' });
  });

  const endDrag = () => {
    if (!drag) return;
    drag = null;
    canvas.style.cursor = 'default';
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('wheel', (e) => {
    if (!active) return;
    e.preventDefault();
    cam.zoom(e.deltaY);
  }, { passive: false });

  return {
    activate,
    deactivate,
    update,
    setCamView,
    setTool,
    zoomStep,
    frameAll,
    get camera() { return cam.camera; },
    get orbit() { return cam.orbit; },
    get view() { return cam.view; },
  };
}
