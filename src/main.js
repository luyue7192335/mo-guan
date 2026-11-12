// ============================================================
//  main.js —— 入口
//  启动 3D 场景 → 读入数据 → 按数据建出展厅 → 交给展览模式控制镜头
//  （M2 起这里还负责切换 建筑 / 展览 模式）
// ============================================================

import * as THREE from 'three';
import { CONFIG } from './config.js';
import { state, loadInitialData } from './state.js';
import { setupLighting, createGrid } from './scene/lighting.js';
import { buildWorld } from './scene/world.js';
import { createViewer } from './viewer/viewer.js';

// —— 画布与渲染器 ——
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(
  CONFIG.fieldOfView, window.innerWidth / window.innerHeight, 0.05, 200,
);

setupLighting(scene);
const grid = createGrid();
scene.add(grid);
// 网格放在"第 1 层"：主相机能看到，拍地面倒影的镜像相机（只看第 0 层）看不到，
// 否则网格会出现在地面倒影里
grid.traverse((o) => o.layers.set(1));
camera.layers.enable(1);

// —— 按图纸施工 ——
const data = loadInitialData();
document.getElementById('gallery-name').textContent = data.name;
let world = buildWorld(state.data);
scene.add(world.root);

// —— 展览模式 ——
const viewer = createViewer({
  camera,
  canvas: renderer.domElement,
  getData: () => state.data,
  getWorld: () => world,
  grid,
  toast,
});

// —— 主循环：每帧更新镜头，然后画一帧 ——
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1); // 卡顿时别一下子"瞬移"
  viewer.update(dt);
  renderer.render(scene, camera);
});

// —— 窗口大小变化 ——
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// —— 屏幕中间的小提示，2 秒后自动消失 ——
let toastTimer = null;
function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 2000);
}

// 调试用：在浏览器控制台输入 gallery.data 可以看到当前的"图纸"
window.gallery = state;
