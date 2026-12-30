// ============================================================
//  main.js —— 入口 + 模式切换
//  启动 3D 场景 → 读入数据 → 按数据建出展厅 →
//  建筑模式交给 editor，展览模式交给 viewer；这里负责在两者之间切换。
// ============================================================

import * as THREE from 'three';
import { CONFIG } from './config.js';
import {
  state, loadInitialData, onChange, loadBlankGallery, loadDemoGallery,
  replaceData, hasUnsavedChanges, markSaved,
} from './state.js';
import {
  saveToBrowser, readFromBrowser, hasSavedGallery, exportToFile, readFromFile,
} from './storage/io.js';
import { createLighting, createGrid } from './scene/lighting.js';
import { buildWorld, disposeWorld } from './scene/world.js';
import { createViewer, computeBounds } from './viewer/viewer.js';
import { createEditor } from './editor/editor.js';
import { createShell, isTyping } from './ui/shell.js';

// ---------------- 画布与渲染器 ----------------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
stage.appendChild(renderer.domElement);
const canvas = renderer.domElement;

const scene = new THREE.Scene();
// 透视相机：展览模式、建筑模式的"透视"都用它
const perspCamera = new THREE.PerspectiveCamera(
  CONFIG.fieldOfView, window.innerWidth / window.innerHeight, 0.05, 200,
);
// 正交相机：建筑模式的"平面图"用它（没有近大远小）
const orthoCamera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);

const lighting = createLighting(scene);
const grid = createGrid();
scene.add(grid);
// 网格放在"第 1 层"：主相机能看到，拍地面倒影的镜像相机（只看第 0 层）看不到，
// 否则网格会出现在地面倒影里
grid.traverse((o) => o.layers.set(1));
perspCamera.layers.enable(1);
orthoCamera.layers.enable(1);

// ---------------- 按图纸施工 ----------------
// 有上次保存的就读上次保存的；存的内容坏了就先用示例展厅，界面好了再提示
let startupError = null;
let saved = null;
try {
  saved = readFromBrowser();
} catch (err) {
  startupError = err;
}
loadInitialData(saved?.gallery);
// 屏幕上的展厅是不是"保存的那一份"。不是的话，点保存会盖掉另一个展厅，要先问一句
let isSavedGallery = saved !== null;
let world = buildWorld(state.data);
scene.add(world.root);

// 拆掉旧画面、按当前图纸重建。展览模式才造倒影和射灯
function rebuildWorld() {
  scene.remove(world.root);
  disposeWorld(world);
  world = buildWorld(state.data, { exhibit: mode === 'exhibit' });
  scene.add(world.root);
  worldDirty = false;
}

// 图纸一变（加了一面墙、拖动了地面……），就按新图纸重建。
// 这就是"数据是图纸，3D 按图施工"：从来不直接去改 3D 物体。
// 拖动时图纸一秒变几十次，所以这里只做个记号，真正的重建放到下一帧画之前，一帧最多重建一次
let worldDirty = false;
onChange((data) => {
  worldDirty = true;
  shell.setStats(data);
  shell.setGalleryName(data.name);
  shell.setUnsaved(hasUnsavedChanges());
});

// ---------------- 界面 + 两个模式 ----------------
let mode = null;

const shell = createShell({
  onMode: (m) => setMode(m),
  onTool: (t) => editor.setTool(t),
  onView: (v) => viewer.setView(v),
  onCam: (c) => editor.setCamView(c),
  onAction: handleAction,
});
shell.setGalleryName(state.data.name);
shell.setStats(state.data);

const editor = createEditor({
  canvas,
  scene,
  getData: () => state.data,
  getWorld: () => world,
  perspCamera,
  orthoCamera,
  shell,
  getBounds: () => computeBounds(state.data),
});

const viewer = createViewer({
  camera: perspCamera,
  canvas,
  getData: () => state.data,
  getWorld: () => world,
  shell,
});

// 建筑 ↔ 展览。两边交接"俯瞰参数"，所以切换时视角是连着的
function setMode(next) {
  if (next === mode) return;
  const previous = mode;
  mode = next;
  shell.setMode(mode);
  lighting.setMode(mode);
  rebuildWorld(); // 展览模式要加上倒影和射灯，建筑模式要去掉
  grid.setMode(mode);

  if (mode === 'exhibit') {
    editor.deactivate();
    viewer.enter(previous ? editor.orbit : null);
  } else {
    const orbit = previous ? viewer.exit() : null;
    editor.activate(orbit);
  }
}

// 屏幕按钮（data-action）
function handleAction(name) {
  const inBuild = mode === 'build';
  switch (name) {
    case 'zoom-in': inBuild ? editor.zoomStep(-1) : viewer.zoomStep(-1); break;
    case 'zoom-out': inBuild ? editor.zoomStep(1) : viewer.zoomStep(1); break;
    case 'frame': inBuild ? editor.frameAll() : viewer.frameAll(); break;
    case 'grid': toggleGrid(); break;
    case 'back': viewer.back(); break;
    case 'prev-work': viewer.prevArtwork(); break;
    case 'next-work': viewer.nextArtwork(); break;
    case 'ortho': editor.toggleOrtho(); break;
    case 'end-wall': editor.finishWall(); break;
    case 'save': saveGallery(); break;
    case 'export': exportGallery(); break;
    case 'import': shell.chooseFile(importGallery); break;
    case 'open-saved': openSaved(); break;
    case 'new-gallery':
      if (confirmDiscard('新建一个空白展厅？')) switchGallery(loadBlankGallery);
      break;
    case 'load-demo':
      if (confirmDiscard('打开示例展厅？')) switchGallery(loadDemoGallery);
      break;
    default: break;
  }
}

// ---------------- 保存 / 导出 / 导入 ----------------
function saveGallery() {
  commitTyping();
  if (!isSavedGallery && hasSavedGallery()
    && !window.confirm('浏览器里只能保存一个展厅。\n继续保存，会盖掉之前保存的那个展厅。\n\n想两个都留着，就先取消，用"导出文件"保存现在这个。')) return;
  try {
    saveToBrowser(state.data);
  } catch (err) {
    shell.toast(`没有保存成功：${err.message}`);
    return;
  }
  isSavedGallery = true;
  markSaved();
  shell.setUnsaved(false);
  shell.toast('已保存，下次打开还在');
}

function exportGallery() {
  commitTyping();
  try {
    shell.toast(`已导出：${exportToFile(state.data)}`);
  } catch (err) {
    shell.toast(`没有导出成功：${err.message}`);
  }
}

async function importGallery(file) {
  let result;
  try {
    result = await readFromFile(file);
  } catch (err) {
    shell.toast(`没有导入：${err.message}`);
    return; // 现在画的东西原样不动
  }
  if (!confirmDiscard(`导入「${result.gallery.name}」？`)) return;
  // 导入的展厅只在屏幕上，还没存进浏览器，所以算"未保存"
  switchGallery(() => replaceData(result.gallery), { unsaved: true });
  shell.toast('已导入。想下次打开还在，记得点保存');
}

function openSaved() {
  let result;
  try {
    result = readFromBrowser();
  } catch (err) {
    shell.toast(`读不出来：${err.message}`);
    return;
  }
  if (!result) {
    shell.toast('还没有保存过展厅');
    return;
  }
  if (!confirmDiscard('回到上次保存的样子？')) return;
  switchGallery(() => replaceData(result.gallery), { isSaved: true });
}

// 换掉整份图纸之前：有没保存的改动才问
function confirmDiscard(question) {
  commitTyping();
  return !hasUnsavedChanges()
    || window.confirm(`${question}\n\n现在这个展厅有没保存的改动，会丢掉。`);
}

function switchGallery(load, { unsaved = false, isSaved = false } = {}) {
  editor.resetTools();
  load();
  isSavedGallery = isSaved;
  if (!unsaved) markSaved();
  shell.setUnsaved(hasUnsavedChanges());
  editor.frameAll();
}

// 属性面板里正在输入的数字，要离开输入框才生效；先让它生效，免得漏掉最后一个改动
function commitTyping() {
  if (document.activeElement?.matches('input')) document.activeElement.blur();
}

// 关网页 / 刷新时，有没保存的改动就让浏览器拦一下
window.addEventListener('beforeunload', (e) => {
  if (hasUnsavedChanges()) e.preventDefault();
});

function toggleGrid() {
  grid.visible = !grid.visible;
  shell.setGrid(grid.visible);
}

// 全局捷径：Tab 切换模式、G 网格（两个模式都能用）
window.addEventListener('keydown', (e) => {
  // Ctrl + S 保存（在输入框里也有效），顺便挡住浏览器自己的"保存网页"
  if ((e.ctrlKey || e.metaKey) && e.code === 'KeyS') {
    e.preventDefault();
    if (!e.repeat) saveGallery();
    return;
  }
  if (isTyping(e)) return;
  if (e.code === 'Tab') {
    e.preventDefault();
    setMode(mode === 'build' ? 'exhibit' : 'build');
  } else if (e.code === 'KeyG' && !e.repeat) {
    toggleGrid();
  }
});

// 右键菜单、中键自动滚动都会打断拖动，在画布上关掉
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });

setMode(CONFIG.startMode);
if (startupError) shell.toast(`上次保存的展厅读不出来（${startupError.message}），先打开示例`);

// ---------------- 主循环：每帧更新相机，然后画一帧 ----------------
const clock = new THREE.Clock();
const lookDir = new THREE.Vector3();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.1); // 卡顿时别一下子"瞬移"
  if (worldDirty) rebuildWorld();
  let camera = perspCamera;
  if (mode === 'build') {
    editor.update(dt);
    camera = editor.camera;
  } else {
    viewer.update(dt);
  }
  // 指北针：平面图永远北朝上；其他时候按相机朝向转
  if (camera === orthoCamera) {
    shell.setCompass(0);
  } else {
    camera.getWorldDirection(lookDir);
    shell.setCompass(Math.atan2(-lookDir.x, -lookDir.z));
  }
  renderer.render(scene, camera);
});

// ---------------- 窗口大小变化 ----------------
window.addEventListener('resize', () => {
  perspCamera.aspect = window.innerWidth / window.innerHeight;
  perspCamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 调试用：在浏览器控制台输入 gallery.data 可以看到当前的"图纸"
window.gallery = state;
