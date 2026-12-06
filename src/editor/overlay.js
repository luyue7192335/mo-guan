// ============================================================
//  editor/overlay.js —— 画图时的"预览层"
//  鼠标位置的小圆圈、拖地面时的紫色矩形、画墙时的紫色预览墙……
//  这些不是图纸的一部分，只是提示，所以单独放一层，不经过 world.js。
//  它们永远画在最上面（不被墙挡住），方便看清。
// ============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';

const PURPLE = '#b14dff';

// 一个"永远在最上面"的材质
function topMaterial(params) {
  return new THREE.MeshBasicMaterial({
    transparent: true,
    depthTest: false,
    depthWrite: false,
    ...params,
  });
}

export function createOverlay(scene) {
  const group = new THREE.Group();
  group.renderOrder = 999;
  scene.add(group);

  // —— 鼠标位置：一个小圆环；吸到墙端点时，外面再多一圈 ——
  const cursor = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 1, 32), topMaterial({ color: PURPLE }));
  const halo = new THREE.Mesh(new THREE.RingGeometry(1.6, 1.8, 40), topMaterial({ color: '#ffffff', opacity: 0.9 }));
  for (const m of [ring, halo]) {
    m.rotation.x = -Math.PI / 2;
    m.renderOrder = 1001;
  }
  cursor.add(ring, halo);
  cursor.position.y = 0.02;
  cursor.visible = false;

  // —— 地面预览：半透明紫色矩形 + 实线边 ——
  const floorFill = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    topMaterial({ color: PURPLE, opacity: 0.22 }),
  );
  const floorEdge = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    new THREE.LineBasicMaterial({ color: PURPLE, depthTest: false, transparent: true }),
  );
  const floorPreview = new THREE.Group();
  floorPreview.add(floorFill, floorEdge);
  floorPreview.position.y = 0.015;
  floorPreview.visible = false;

  // —— 墙预览：半透明紫色长方体（和真墙一样高、一样厚）——
  const wallPreview = new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    topMaterial({ color: PURPLE, opacity: 0.4 }),
  );
  wallPreview.visible = false;

  for (const obj of [floorPreview, wallPreview]) obj.renderOrder = 1000;
  group.add(cursor, floorPreview, wallPreview);

  return {
    // p：{ x, z }；kind：吸附类型；metersPerPixel：让圆环在屏幕上大小固定
    showCursor(p, kind, metersPerPixel) {
      cursor.visible = true;
      cursor.position.x = p.x;
      cursor.position.z = p.z;
      cursor.scale.setScalar(Math.max(6 * metersPerPixel, 0.02));
      halo.visible = kind === 'endpoint';
    },
    hideCursor() { cursor.visible = false; },

    // rect：{ x, z, width, depth }
    showFloor(rect) {
      floorPreview.visible = true;
      floorPreview.position.x = rect.x + rect.width / 2;
      floorPreview.position.z = rect.z + rect.depth / 2;
      floorPreview.scale.set(Math.max(rect.width, 0.01), 1, Math.max(rect.depth, 0.01));
    },
    hideFloor() { floorPreview.visible = false; },

    // a、b：{ x, z }
    showWall(a, b) {
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const length = Math.hypot(dx, dz);
      if (length < 0.01) { wallPreview.visible = false; return; }
      const t = CONFIG.wallThickness;
      const h = CONFIG.wallHeight;
      wallPreview.visible = true;
      wallPreview.scale.set(length + t, h, t);
      wallPreview.position.set((a.x + b.x) / 2, h / 2, (a.z + b.z) / 2);
      wallPreview.rotation.y = Math.atan2(-dz, dx);
    },
    hideWall() { wallPreview.visible = false; },

    hideAll() {
      cursor.visible = false;
      floorPreview.visible = false;
      wallPreview.visible = false;
    },
  };
}
