// ============================================================
//  editor/overlay.js —— 画图时的"预览层"
//  鼠标位置的小圆圈、拖地面时的紫色矩形、画墙时的紫色预览墙……
//  这些不是图纸的一部分，只是提示，所以单独放一层，不经过 world.js。
//  它们永远画在最上面（不被墙挡住），方便看清。
// ============================================================

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { artworkPose } from '../scene/wallMath.js';
import { artworkMaterial } from '../scene/materials.js';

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

  // —— 平面图辅助线：每面墙上叠一条"屏幕上固定粗细"的线 ——
  // 墙很薄时（比如 6cm）平面图里几乎看不见，这条线只是显示辅助，不改墙的真实厚度
  const aidGroup = new THREE.Group();
  aidGroup.renderOrder = 998;
  const aidMaterial = topMaterial({ color: '#f2f1ee', opacity: 0.9 });
  const aidSelectedMaterial = topMaterial({ color: PURPLE });
  const aidGeometry = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  let aidRevision = -1;
  group.add(aidGroup);

  // —— 选中高亮 ——
  const outlineMaterial = new THREE.LineBasicMaterial({ color: PURPLE, depthTest: false, transparent: true });
  const wallOutline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), outlineMaterial);
  // 地面高亮会被墙挡住（depthTest 打开），不然紫色会"透"到前面的墙上
  const floorOutline = new THREE.Group();
  floorOutline.add(
    new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
      new THREE.LineBasicMaterial({ color: PURPLE }),
    ),
    new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      topMaterial({ color: PURPLE, opacity: 0.14, depthTest: true }),
    ),
  );
  floorOutline.position.y = 0.02;
  for (const obj of [wallOutline, floorOutline]) {
    obj.renderOrder = 1002;
    obj.visible = false;
    group.add(obj);
  }

  // —— 作品：选中时的紫色线框；挂画时跟着鼠标的半透明预览 ——
  //    线框用四条窄长方形拼，因为 WebGL 的线只能画 1 像素粗，在小画上看不清
  const makeFrame = (color) => {
    const frame = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), topMaterial({ color, side: THREE.DoubleSide }));
      bar.renderOrder = 1003;
      frame.add(bar);
    }
    return frame;
  };
  const artOutline = makeFrame(PURPLE);    // 选中
  const artHover = makeFrame('#d3b0ff');   // 鼠标移上去：浅一点，表示"可以点"
  const artPreview = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    topMaterial({ opacity: 0.8, side: THREE.DoubleSide }),
  );
  for (const obj of [artOutline, artHover, artPreview]) {
    obj.renderOrder = 1003;
    obj.visible = false;
    group.add(obj);
  }
  // 平面图里每幅画也有一条短线，贴在它挂的那一侧
  const artAidMaterial = topMaterial({ color: '#d3b0ff' });

  // 把一个 1×1 的平面摆到作品的位置上；margin：比画大一圈多少米
  function placeOnWall(obj, art, wall, margin) {
    const { position, facing } = artworkPose(art, wall);
    obj.position.copy(position).addScaledVector(facing, 0.04);
    obj.rotation.y = Math.atan2(facing.x, facing.z);
    obj.scale.set(art.width + margin, art.height + margin, 1);
    obj.visible = true;
  }

  // 围着画摆一圈线框；thickness：线多粗（米）
  function placeFrame(frame, target, data, thickness) {
    const a = target?.kind === 'artwork' && data.artworks.find((x) => x.id === target.id);
    const w = a && data.walls.find((x) => x.id === a.wallId);
    frame.visible = !!w;
    if (!w) return;
    placeOnWall(frame, a, w, 0);
    frame.scale.set(1, 1, 1);
    const x = (a.width + thickness) / 2;
    const y = (a.height + thickness) / 2;
    const [top, bottom, left, right] = frame.children;
    top.position.y = y; bottom.position.y = -y;
    left.position.x = -x; right.position.x = x;
    for (const bar of [top, bottom]) bar.scale.set(a.width + thickness * 2, thickness, 1);
    for (const bar of [left, right]) bar.scale.set(thickness, a.height, 1);
  }

  // 墙和画的辅助线：图纸变了才重新摆（revision 是 state.js 的修改计数）
  function syncAids({ walls, artworks }, revision) {
    if (revision === aidRevision) return;
    aidRevision = revision;
    aidGroup.clear();
    for (const w of walls) {
      const m = new THREE.Mesh(aidGeometry, aidMaterial);
      const dx = w.end[0] - w.start[0];
      const dz = w.end[1] - w.start[1];
      m.position.set((w.start[0] + w.end[0]) / 2, w.height + 0.02, (w.start[1] + w.end[1]) / 2);
      m.rotation.y = Math.atan2(-dz, dx);
      m.userData = { id: w.id, length: Math.hypot(dx, dz) + w.thickness, thickness: w.thickness };
      m.renderOrder = 998;
      aidGroup.add(m);
    }
    for (const a of artworks) {
      const wall = walls.find((w) => w.id === a.wallId);
      if (!wall) continue;
      const { position, facing } = artworkPose(a, wall);
      const m = new THREE.Mesh(aidGeometry, artAidMaterial);
      m.rotation.y = Math.atan2(facing.x, facing.z);
      m.userData = { artId: a.id, width: a.width, facing, base: position.setY(wall.height + 0.03) };
      m.renderOrder = 999;
      aidGroup.add(m);
    }
  }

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

    // 挂画预览：art 还不在图纸里，只是"如果点下去会挂成这样"
    showArtwork(art, wall) {
      artPreview.material.map = artworkMaterial(art).map;
      placeOnWall(artPreview, art, wall, 0);
    },
    hideArtwork() { artPreview.visible = false; },

    // 每帧调用：摆好平面图辅助线和选中高亮
    //   data、revision：当前图纸和它的修改计数
    //   selection：{ kind, id } 或 null；hover：鼠标正指着的，格式一样
    //   planView：是不是平面图（辅助线只在平面图里显示）
    update({ data, revision, selection, hover, planView, metersPerPixel }) {
      syncAids(data, revision);
      aidGroup.visible = planView;
      for (const m of aidGroup.children) {
        if (m.userData.artId) {
          const picked = selection?.kind === 'artwork' && selection.id === m.userData.artId;
          m.material = picked ? aidSelectedMaterial : artAidMaterial;
          m.position.copy(m.userData.base).addScaledVector(m.userData.facing, 5 * metersPerPixel);
          m.scale.set(m.userData.width, 1, 4 * metersPerPixel);
          continue;
        }
        const selected = selection?.kind === 'wall' && selection.id === m.userData.id;
        const px = selected ? 5 : 3; // 屏幕上的粗细（像素）
        m.material = selected ? aidSelectedMaterial : aidMaterial;
        m.scale.set(m.userData.length, 1, Math.max(m.userData.thickness, px * metersPerPixel));
      }

      wallOutline.visible = false;
      floorOutline.visible = false;
      placeFrame(artOutline, planView ? null : selection, data, Math.max(3 * metersPerPixel, 0.03));
      const hovering = hover && hover.id !== selection?.id && !planView;
      placeFrame(artHover, hovering ? hover : null, data, Math.max(2 * metersPerPixel, 0.02));
      if (selection?.kind === 'wall') {
        const w = data.walls.find((x) => x.id === selection.id);
        if (w) {
          const dx = w.end[0] - w.start[0];
          const dz = w.end[1] - w.start[1];
          // 比墙大一丁点，线框才不会和墙面重合闪烁
          wallOutline.scale.set(Math.hypot(dx, dz) + w.thickness + 0.04, w.height + 0.04, w.thickness + 0.04);
          wallOutline.position.set((w.start[0] + w.end[0]) / 2, w.height / 2, (w.start[1] + w.end[1]) / 2);
          wallOutline.rotation.y = Math.atan2(-dz, dx);
          wallOutline.visible = !planView; // 平面图里由紫色辅助线表示
        }
      } else if (selection?.kind === 'floor') {
        const f = data.floors.find((x) => x.id === selection.id);
        if (f) {
          floorOutline.scale.set(f.width, 1, f.depth);
          floorOutline.position.x = f.x + f.width / 2;
          floorOutline.position.z = f.z + f.depth / 2;
          floorOutline.visible = true;
        }
      }
    },

    hideAll() {
      cursor.visible = false;
      floorPreview.visible = false;
      wallPreview.visible = false;
      aidGroup.visible = false;
      wallOutline.visible = false;
      floorOutline.visible = false;
      artOutline.visible = false;
      artHover.visible = false;
      artPreview.visible = false;
    },
  };
}
