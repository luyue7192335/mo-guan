// ============================================================
//  viewer.js —— 展览模式总控
//  两种视角：俯瞰（默认）/ 第一人称（按 O 切换）
//  三种状态：自由看 → 飞向作品 → 停在作品前（→ 飞回来）
// ============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { findWall } from '../state.js';
import { OverviewControls } from './overviewControls.js';
import { WalkControls } from './walkControls.js';
import { computeFocusPose, CameraFlight, showInfoCard, hideInfoCard } from './focus.js';

const MOVE_KEYS = {
  KeyW: ['forward', 1], ArrowUp: ['forward', 1],
  KeyS: ['forward', -1], ArrowDown: ['forward', -1],
  KeyD: ['right', 1], ArrowRight: ['right', 1],
  KeyA: ['right', -1], ArrowLeft: ['right', -1],
};

const HINTS = {
  overview: [
    ['WASD', '平移'], ['右键拖动', '旋转'], ['滚轮', '缩放'],
    ['左键', '点作品'], ['O', '第一人称'], ['G', '网格'],
  ],
  walk: [
    ['WASD', '走动'], ['Shift', '快走'], ['右键拖动', '转头'],
    ['左键', '点作品'], ['O', '回到俯瞰'],
  ],
};

export function createViewer({ camera, canvas, getData, getWorld, grid, toast }) {
  const overview = new OverviewControls();
  const walk = new WalkControls();

  let view = 'overview';   // 'overview' | 'walk'
  let phase = 'free';      // 'free' | 'flying' | 'focused'
  let flight = null;       // 正在进行的镜头飞行
  let returnPose = null;   // 聚焦前的镜头位置（俯瞰时飞回这里）
  let focusedId = null;

  const keys = new Set();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  // —— 初始：俯瞰整个展厅，斜着一点看更有立体感 ——
  overview.frame(computeBounds(getData()));
  overview.yaw = -0.45;
  overview.apply(camera);
  updateHud();

  // ---------------- 每帧调用 ----------------
  function update(dt) {
    if (flight) {
      flight.update(dt);
      return;
    }
    if (phase !== 'free') return;

    const move = readMove();
    const fast = keys.has('ShiftLeft') || keys.has('ShiftRight');
    if (view === 'overview') {
      overview.update(dt, move, fast);
      overview.apply(camera);
    } else {
      walk.update(dt, move, fast, getData().walls);
      walk.apply(camera);
    }
  }

  function readMove() {
    const move = { forward: 0, right: 0 };
    for (const code of keys) {
      const m = MOVE_KEYS[code];
      if (m) move[m[0]] += m[1];
    }
    move.forward = Math.sign(move.forward);
    move.right = Math.sign(move.right);
    return move;
  }

  // ---------------- 镜头飞行 ----------------
  function flyTo(pose, duration, onDone) {
    phase = 'flying';
    flight = new CameraFlight(camera, pose, duration, () => {
      flight = null;
      onDone();
    });
  }

  // 点了一幅作品：飞到它正前方
  function focusArtwork(artworkId) {
    const data = getData();
    const artwork = data.artworks.find((a) => a.id === artworkId);
    const wall = artwork && findWall(data, artwork.wallId);
    if (!wall) return;

    // 从"自由看"出发才记下回程位置；从一幅画跳到另一幅时保留最初的位置
    if (phase === 'free') {
      returnPose = { position: camera.position.clone(), quaternion: camera.quaternion.clone() };
    }
    focusedId = artworkId;
    hideInfoCard();
    setHintVisible(false); // 看画时收起左下角的操作提示
    flyTo(computeFocusPose(artwork, wall, camera), CONFIG.focusDuration, () => {
      phase = 'focused';
      showInfoCard(artwork);
    });
  }

  // 离开作品：俯瞰时飞回原处；第一人称时"落地"继续走
  function exitFocus() {
    if (!focusedId) return;
    focusedId = null;
    hideInfoCard();
    setHintVisible(true);
    if (view === 'overview') {
      flyTo(returnPose, CONFIG.focusDuration, () => { phase = 'free'; });
    } else {
      walk.setFromCamera(camera);
      walk.update(0, { forward: 0, right: 0 }, false, getData().walls); // 只做一次防穿墙
      flyTo(walk.getPose(), CONFIG.focusDuration * 0.5, () => { phase = 'free'; });
    }
  }

  // 俯瞰 ↔ 第一人称
  function toggleView() {
    if (phase !== 'free') return;
    if (view === 'overview') {
      view = 'walk';
      walk.position.x = overview.target.x;
      walk.position.z = overview.target.z;
      walk.yaw = overview.yaw;
      walk.pitch = 0;
      walk.update(0, { forward: 0, right: 0 }, false, getData().walls);
      flyTo(walk.getPose(), CONFIG.focusDuration * 1.2, () => { phase = 'free'; });
    } else {
      view = 'overview';
      overview.target.x = walk.position.x;
      overview.target.z = walk.position.z;
      overview.yaw = walk.yaw;
      flyTo(overview.getPose(), CONFIG.focusDuration * 1.2, () => { phase = 'free'; });
    }
    updateHud();
  }

  // ---------------- 界面 ----------------
  function updateHud() {
    document.getElementById('mode-label').textContent =
      view === 'overview' ? '展览 · 俯瞰' : '展览 · 第一人称';
    document.getElementById('hint').innerHTML = HINTS[view]
      .map(([key, label]) => `<kbd>${key}</kbd>${label}`)
      .join('&emsp;');
  }

  function setHintVisible(visible) {
    document.getElementById('hint').style.opacity = visible ? '1' : '0';
  }

  // ---------------- 鼠标 ----------------
  function pickArtwork(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    // 和整个世界做检测，这样被墙挡住的画点不到
    const hits = raycaster.intersectObject(getWorld().root, true);
    const hit = hits.find((h) => h.object.visible && !h.object.userData.ignorePick);
    return hit?.object.userData.artworkId || null;
  }

  let dragging = false;
  let downAt = null;

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button === 2) {
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
    } else if (e.button === 0) {
      downAt = { x: e.clientX, y: e.clientY };
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (dragging) {
      if (phase !== 'free') return;
      const c = view === 'overview' ? overview : walk;
      c.rotate(e.movementX, e.movementY);
      return;
    }
    // 鼠标移到作品上变成小手
    if (phase !== 'flying') {
      canvas.style.cursor = pickArtwork(e.clientX, e.clientY) ? 'pointer' : 'default';
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (e.button === 2) {
      dragging = false;
      return;
    }
    if (e.button === 0 && downAt) {
      const moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
      downAt = null;
      if (moved > 5 || phase === 'flying') return;
      const id = pickArtwork(e.clientX, e.clientY);
      if (id && id !== focusedId) focusArtwork(id);
    }
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (view === 'overview' && phase === 'free') overview.zoom(e.deltaY);
  }, { passive: false });

  // ---------------- 键盘 ----------------
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab') {
      e.preventDefault();
      toast('建筑模式会在 M2 加入');
      return;
    }
    keys.add(e.code);

    if (MOVE_KEYS[e.code] || e.code === 'Escape') {
      if (phase === 'focused') exitFocus();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyO') toggleView();
    if (e.code === 'KeyG') grid.visible = !grid.visible;
  });

  window.addEventListener('keyup', (e) => keys.delete(e.code));
  // 切出窗口时松开所有键，免得回来后一直往前走
  window.addEventListener('blur', () => keys.clear());

  return { update };
}

// 所有地面和墙的范围，用来让俯瞰一开始就看到整个展厅
function computeBounds(data) {
  const b = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  const add = (x, z) => {
    b.minX = Math.min(b.minX, x); b.maxX = Math.max(b.maxX, x);
    b.minZ = Math.min(b.minZ, z); b.maxZ = Math.max(b.maxZ, z);
  };
  for (const f of data.floors) { add(f.x, f.z); add(f.x + f.width, f.z + f.depth); }
  for (const w of data.walls) { add(...w.start); add(...w.end); }
  if (b.minX === Infinity) return { minX: -5, maxX: 5, minZ: -5, maxZ: 5 };
  return b;
}
