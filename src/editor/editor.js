// ============================================================
//  editor/editor.js —— 建筑模式总控
//  · 相机：透视 / 平面图，旋转、平移、缩放
//  · 工具：选择 / 地面 / 墙 / 作品。左键交给当前工具，右键和中键管相机
//  · 选中：记住"现在选中了谁"，每帧画高亮，让右侧属性面板跟着变
//  · 给工具提供"工具箱"(ctx)：当前图纸、预览层、尺寸标注、正交开关、选中……
// ============================================================

import * as THREE from 'three';
import { state, updateArtwork, findArtwork } from '../state.js';
import { addImage } from '../storage/mediaStore.js';
import { BuildCamera } from './buildCamera.js';
import { groundPointAt, pickBuildObject, wallPointAt } from './pointer.js';
import { createOverlay } from './overlay.js';
import { createPanel } from './panel.js';
import { createSelectTool } from './tools/selectTool.js';
import { createFloorTool } from './tools/floorTool.js';
import { createWallTool } from './tools/wallTool.js';
import { createArtTool } from './tools/artTool.js';
import { formatCoord, isTyping } from '../ui/shell.js';
import { t, onLanguageChange } from '../ui/i18n.js';

const TOOLS = ['select', 'floor', 'wall', 'art'];
const TOOL_KEYS = { KeyV: 'select', KeyF: 'floor', KeyW: 'wall', KeyA: 'art' };

export function createEditor({ canvas, scene, perspCamera, orthoCamera, shell, getData, getWorld, getBounds }) {
  const cam = new BuildCamera(perspCamera, orthoCamera);
  cam.frame(getBounds());
  cam.orbit.yaw = -0.45;

  const overlay = createOverlay(scene);
  overlay.hideAll();

  let active = false;
  let orthoLocked = false;   // 屏幕上"正交"按钮的状态
  let shiftHeld = false;     // 按住 Shift = 临时正交
  let lastRaw = null;        // 鼠标最近一次在地面上的原始位置
  let drag = null;           // 相机拖动（右键/中键）：{ kind, button, startX, startY, moved }
  let selection = null;      // 选中了谁：{ kind: 'wall' | 'floor' | 'artwork', id } 或 null
  let hover = null;          // 鼠标正指着谁（还没点）
  let seenRevision = -1;     // 上次看到的图纸修改计数（图纸变了就刷新面板）

  const panel = createPanel({
    getData,
    onDeselect: () => select(null),
    onReplaceImage: replaceImage,
    toast: shell.toast,
  });

  // 判断"点中了什么"要用到的东西
  const view3d = () => ({
    camera: cam.camera,
    canvas,
    world: getWorld(),
    data: getData(),
    metersPerPixel: cam.metersPerPixel(),
    planView: cam.view === 'plan',
  });

  // ---------------- 给工具的"工具箱" ----------------
  const ctx = {
    getData,
    overlay,
    toast: shell.toast,
    metersPerPixel: () => cam.metersPerPixel(),
    ortho: () => orthoLocked || shiftHeld,
    lastRaw: () => lastRaw,
    refreshStatus: () => refreshStatus(),
    pan: (dx, dy) => { cam.pan(dx, dy); cam.apply(); },
    setCursor: (c) => { canvas.style.cursor = c; },
    select: (sel) => select(sel),
    setHover: (sel) => { hover = sel; },
    // 鼠标点中了哪面墙 / 哪块地面
    pick: (e) => pickBuildObject(e.clientX, e.clientY, view3d()),
    // 鼠标指着墙上哪一点（挂画、拖画用）
    wallPoint: (e) => wallPointAt(e.clientX, e.clientY, view3d()),
    chooseImages: () => chooseImages(),
    showArtQueue: (count, thumb) => shell.setArtQueue(count, thumb),
    // 换回选择工具，选中这幅画，直接打开属性面板
    editArtwork(id) {
      setTool('select');
      select({ kind: 'artwork', id });
    },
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
    select: createSelectTool(ctx),
    floor: createFloorTool(ctx),
    wall: createWallTool(ctx),
    art: createArtTool(ctx),
  };
  let toolName = 'select';
  const currentTool = () => tools[toolName];

  // ---------------- 选中 ----------------
  function select(sel) {
    selection = sel;
    panel.show(sel);
    refreshStatus();
  }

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
    hover = null;
    currentTool().deactivate();
    select(null);
    overlay.hideAll();
    shell.setToolOptions(null);
    shell.hideMeasure();
  }

  // 每帧调用
  function update() {
    cam.apply();
    const data = getData();
    // 图纸变了：选中的东西可能已经被删掉了；面板上的数值要跟着更新
    if (state.revision !== seenRevision) {
      seenRevision = state.revision;
      if (selection && !exists(selection, data)) select(null);
      else panel.refresh();
    }
    overlay.update({
      data,
      revision: state.revision,
      selection,
      hover,
      planView: cam.view === 'plan',
      metersPerPixel: cam.metersPerPixel(),
    });
  }

  function exists(sel, data) {
    const list = { wall: data.walls, floor: data.floors, artwork: data.artworks }[sel.kind];
    return list.some((x) => x.id === sel.id);
  }

  // ---------------- 按钮调用 ----------------
  function chooseImages() {
    shell.chooseImages((files) => tools.art.addFiles(files), { multiple: true });
  }

  // 换图片：宽度不变，高度按新图片的比例来
  function replaceImage(id) {
    shell.chooseImages(async ([file]) => {
      const image = await addImage(file);
      const art = findArtwork(getData(), id);
      if (!image) shell.toast(t('art.unreadable', { file: file.name }));
      else if (art) updateArtwork(id, { mediaId: image.mediaId, height: Math.round(art.width * image.ratio * 1000) / 1000 });
    });
  }

  function setCamView(view) {
    cam.view = view;
    shell.setCam(view);
    cam.apply();
    refreshStatus();
  }

  function setTool(name) {
    if (!TOOLS.includes(name)) return;
    currentTool().deactivate();
    hover = null;
    if (name !== 'select') select(null); // 换去画东西时，取消选择
    toolName = name;
    shell.setTool(name);
    shell.setToolOptions(name);
    canvas.style.cursor = name === 'select' ? 'default' : 'crosshair';
    refreshStatus();
  }

  function setOrtho(on) {
    orthoLocked = on;
    shell.setOrtho(orthoLocked);
    currentTool().refresh?.();
  }

  function refreshStatus() {
    if (!active) return; // 展览模式里状态栏归 viewer 管
    const tool = currentTool();
    const drawing = tool.drawing ? ` · ${t('wall.drawing')}` : '';
    const picked = selection ? ` · ${t(selection.kind)} ${selection.id}` : '';
    shell.setStatus({
      mode: `BUILD · ${t(toolName)}${drawing}${picked} · ${t(cam.view)}`,
      hint: tool.hint,
    });
  }

  // 换了语言：状态栏和属性面板重新写一遍
  onLanguageChange(() => {
    if (active) refreshStatus();
    panel.relabel();
    tools.art.showQueue();
  });

  // ---------------- 鼠标 ----------------
  const ground = (e) => groundPointAt(e.clientX, e.clientY, cam.camera, canvas);

  canvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    // 左键：交给当前工具
    if (e.button === 0) {
      canvas.setPointerCapture(e.pointerId);
      currentTool().onPointerDown(ground(e), e);
      return;
    }
    // 相机：右键（透视时旋转，平面图时平移）、中键平移
    let kind = null;
    if (e.button === 1) kind = 'pan';
    if (e.button === 2) kind = cam.view === 'plan' ? 'pan' : 'rotate';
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
    if (!drag) currentTool().onPointerMove(lastRaw, e);
    // 状态栏显示鼠标指着的地面坐标
    shell.setStatus({ coord: lastRaw ? formatCoord(lastRaw.x, lastRaw.z) : 'X —  Z —' });
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!active) return;
    if (e.button === 0) {
      currentTool().onPointerUp(ground(e), e);
      return;
    }
    if (!drag || e.button !== drag.button) return;
    // 右键"点一下"（没拖动）= 交给工具（比如结束画墙）
    if (drag.button === 2 && !drag.moved) currentTool().onRightClick?.();
    drag = null;
    canvas.style.cursor = toolName === 'select' ? 'default' : 'crosshair';
  });

  canvas.addEventListener('pointercancel', () => { drag = null; });

  canvas.addEventListener('dblclick', () => {
    if (active) currentTool().onDoubleClick?.();
  });

  // 鼠标离开画布：藏起光标圆环
  canvas.addEventListener('pointerleave', () => {
    hover = null;
    if (active && !drag) overlay.hideCursor();
  });

  canvas.addEventListener('wheel', (e) => {
    if (!active) return;
    e.preventDefault();
    cam.zoom(e.deltaY);
    // 缩放后标注要跟着挪位置
    if (lastRaw && toolName !== 'select') currentTool().onPointerMove(lastRaw, e);
  }, { passive: false });

  // ---------------- 键盘（捷径） ----------------
  window.addEventListener('keydown', (e) => {
    if (!active || isTyping(e) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Shift' && !shiftHeld) {
      shiftHeld = true;
      currentTool().refresh?.();
    } else if (e.code === 'Escape') {
      currentTool().cancel();
    } else if ((e.code === 'Delete' || e.code === 'Backspace') && selection) {
      e.preventDefault();
      panel.requestDelete();
    } else if (TOOL_KEYS[e.code] && !e.repeat) {
      setTool(TOOL_KEYS[e.code]);
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') {
      shiftHeld = false;
      if (active) currentTool().refresh?.();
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
    finishWall: () => tools.wall.finish(),
    chooseImages,
    zoomStep: (direction) => cam.zoom(direction * 300), // 相当于滚轮滚了几格
    frameAll: () => cam.frame(getBounds()),
    // 图纸被整体换掉（新建/示例）时：放下正在画的东西、取消选择
    resetTools() {
      currentTool().cancel();
      tools.art.cancel();
      select(null);
    },
    get camera() { return cam.camera; },
    get orbit() { return cam.orbit; },
    get view() { return cam.view; },
  };
}
