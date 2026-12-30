// ============================================================
//  viewer.js —— 展览模式总控
//  两种视角：俯瞰（默认）/ 漫步（第一人称）
//  三种阶段：自由看 → 飞向作品 → 停在作品前（→ 飞回来）
//  所有操作都有屏幕按钮；键盘只是捷径（WASD 移动、Esc 返回）
// ============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { findWall } from '../state.js';
import { OverviewControls } from './overviewControls.js';
import { WalkControls } from './walkControls.js';
import { findOpenSpot } from './collision.js';
import { computeFocusPose, CameraFlight } from './focus.js';
import { formatCoord } from '../ui/shell.js';
import { t, localized, onLanguageChange } from '../ui/i18n.js';

const MOVE_KEYS = {
  KeyW: ['forward', 1], ArrowUp: ['forward', 1],
  KeyS: ['forward', -1], ArrowDown: ['forward', -1],
  KeyD: ['right', 1], ArrowRight: ['right', 1],
  KeyA: ['right', -1], ArrowLeft: ['right', -1],
};

export function createViewer({ camera, canvas, getData, getWorld, shell }) {
  const overview = new OverviewControls();
  const walk = new WalkControls();

  let active = false;
  let view = 'overview';   // 'overview' | 'walk'
  let phase = 'free';      // 'free' | 'flying' | 'focused'
  let flight = null;       // 正在进行的镜头飞行
  let returnPose = null;   // 聚焦前的镜头位置（俯瞰时飞回这里）
  let focusedId = null;

  const keys = new Set();
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  // ---------------- 进入 / 离开展览模式 ----------------
  // orbit：建筑模式当前的视角参数，进来时从同一个角度开始
  function enter(orbit) {
    active = true;
    view = 'overview';
    phase = 'free';
    flight = null;
    focusedId = null;
    if (orbit) {
      overview.copyFrom(orbit);
    } else {
      // 直接以展览模式打开网页时：斜着看整个展厅
      overview.frame(computeBounds(getData()));
      overview.yaw = -0.45;
    }
    overview.apply(camera);
    refreshUi();
  }

  // 离开时把俯瞰参数交回去，建筑模式从这里接着看
  function exit() {
    active = false;
    keys.clear();
    flight = null;
    focusedId = null;
    shell.hideDossier();
    canvas.style.cursor = 'default';
    if (view === 'walk') {
      overview.target.x = walk.position.x;
      overview.target.z = walk.position.z;
      overview.yaw = walk.yaw;
    }
    return overview;
  }

  // ---------------- 每帧调用 ----------------
  function update(dt) {
    if (!active) return;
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
      shell.setStatus({ coord: formatCoord(overview.target.x, overview.target.z) });
    } else {
      walk.update(dt, move, fast, getData().walls);
      walk.apply(camera);
      shell.setStatus({ coord: formatCoord(walk.position.x, walk.position.z) });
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

  // 走近一幅作品
  function focusArtwork(artworkId) {
    const data = getData();
    const index = data.artworks.findIndex((a) => a.id === artworkId);
    const artwork = data.artworks[index];
    const wall = artwork && findWall(data, artwork.wallId);
    if (!wall) return;

    // 从"自由看"出发才记下回程位置；从一幅画跳到另一幅时保留最初的位置
    if (phase === 'free') {
      returnPose = { position: camera.position.clone(), quaternion: camera.quaternion.clone() };
    }
    focusedId = artworkId;
    shell.hideDossier();
    flyTo(computeFocusPose(artwork, wall, camera, shell.focusInsets()), CONFIG.focusDuration, () => {
      phase = 'focused';
      showDossier();
      refreshUi();
    });
    refreshUi();
  }

  // 作品信息面板：按当前语言显示标题和说明
  function showDossier() {
    const { artworks } = getData();
    const index = artworks.findIndex((a) => a.id === focusedId);
    const artwork = artworks[index];
    if (!artwork) return;
    shell.showDossier({
      index: index + 1,
      total: artworks.length,
      title: localized(artwork, 'title'),
      note: localized(artwork, 'note'),
    });
  }

  // 换了语言：状态栏和作品信息重新写一遍
  onLanguageChange(() => {
    if (!active) return;
    refreshUi();
    if (phase === 'focused') showDossier();
  });

  // 上一幅 / 下一幅（按图纸里的顺序）
  function stepArtwork(delta) {
    const list = getData().artworks;
    if (!list.length || phase === 'flying') return;
    const i = list.findIndex((a) => a.id === focusedId);
    const next = list[(i + delta + list.length) % list.length];
    focusArtwork(next.id);
  }

  // 离开作品：俯瞰时飞回原处；漫步时"落地"继续走
  function exitFocus() {
    if (!focusedId || phase === 'flying') return;
    focusedId = null;
    shell.hideDossier();
    if (view === 'overview') {
      flyTo(returnPose, CONFIG.focusDuration, () => { phase = 'free'; refreshUi(); });
    } else {
      walk.setFromCamera(camera);
      walk.update(0, { forward: 0, right: 0 }, false, getData().walls); // 只做一次防穿墙
      flyTo(walk.getPose(), CONFIG.focusDuration * 0.5, () => { phase = 'free'; refreshUi(); });
    }
    refreshUi();
  }

  // 俯瞰 ↔ 漫步
  function setView(next) {
    if (next === view || phase !== 'free') return;
    view = next;
    if (view === 'walk') {
      // 落在俯瞰注视点附近的一块空地上，面朝原来的方向
      const spot = findOpenSpot(overview.target, getData(), CONFIG.bodyRadius);
      walk.position.x = spot.x;
      walk.position.z = spot.z;
      walk.yaw = overview.yaw;
      walk.pitch = 0;
      flyTo(walk.getPose(), CONFIG.focusDuration * 1.2, () => { phase = 'free'; refreshUi(); });
    } else {
      overview.target.x = walk.position.x;
      overview.target.z = walk.position.z;
      overview.yaw = walk.yaw;
      flyTo(overview.getPose(), CONFIG.focusDuration * 1.2, () => { phase = 'free'; refreshUi(); });
    }
    refreshUi();
  }

  // 全景：俯瞰时把整个展厅放进画面
  function frameAll() {
    if (view !== 'overview' || phase !== 'free') return;
    overview.frame(computeBounds(getData()));
  }

  function zoomStep(direction) {
    if (view === 'overview' && phase === 'free') overview.zoom(direction * 300);
  }

  // ---------------- 界面 ----------------
  function refreshUi() {
    shell.setView(view);
    shell.setZoomEnabled(view === 'overview');
    shell.setStatus({
      mode: `EXHIBIT · ${t(view)}${focusedId ? ` · ${t('viewing')}` : ''}`,
      hint: t(focusedId ? 'focused.hint' : `${view}.hint`),
    });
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

  canvas.addEventListener('pointerdown', (e) => {
    if (!active) return;
    if (e.button === 2) {
      dragging = true;
      canvas.setPointerCapture(e.pointerId);
    } else if (e.button === 0) {
      downAt = { x: e.clientX, y: e.clientY };
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!active) return;
    if (dragging) {
      if (phase !== 'free') return;
      (view === 'overview' ? overview : walk).rotate(e.movementX, e.movementY);
      return;
    }
    // 鼠标移到作品上变成小手
    if (phase !== 'flying') {
      canvas.style.cursor = pickArtwork(e.clientX, e.clientY) ? 'pointer' : 'default';
    }
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!active) return;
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
    if (!active) return;
    e.preventDefault();
    if (view === 'overview' && phase === 'free') overview.zoom(e.deltaY);
  }, { passive: false });

  // ---------------- 键盘（捷径） ----------------
  window.addEventListener('keydown', (e) => {
    if (!active) return;
    keys.add(e.code);
    if (MOVE_KEYS[e.code] || e.code === 'Escape') {
      if (phase === 'focused') exitFocus();
      return;
    }
    if (e.code === 'KeyO' && !e.repeat) setView(view === 'overview' ? 'walk' : 'overview');
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  // 切出窗口时松开所有键，免得回来后一直往前走
  window.addEventListener('blur', () => keys.clear());

  return {
    enter,
    exit,
    update,
    setView,
    frameAll,
    zoomStep,
    back: exitFocus,
    prevArtwork: () => stepArtwork(-1),
    nextArtwork: () => stepArtwork(1),
  };
}

// 所有地面和墙的范围，用来让俯瞰一开始就看到整个展厅
export function computeBounds(data) {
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
