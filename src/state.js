// ============================================================
//  state.js —— 数据（"图纸"）
//  整个美术馆就是一份普通 JSON。3D 画面永远根据它画出来。
//  打开时读上次保存的展厅，没保存过就用示例展厅。
//  存取文件的部分在 storage/io.js；撤销/重做以后再加。
// ============================================================

import { CONFIG } from './config.js';
import { newId, syncIds } from './ids.js';
import { createDemoGallery } from './demoGallery.js';

// 一面墙的简写：起点、终点
function wall(id, start, end) {
  return {
    id, start, end,
    height: CONFIG.wallHeight,
    thickness: CONFIG.wallThickness,
    color: CONFIG.wallColor,
  };
}

// 程序自带的名字：[中文, 英文]
const DEFAULT_NAMES = [['未命名展厅', 'Untitled gallery'], ['示例展厅', 'Demo gallery']];

// 空白展厅：什么都没有，从零开始画
function createBlankGallery() {
  return { version: 1, name: DEFAULT_NAMES[0][0], nameEn: DEFAULT_NAMES[0][1], floors: [], walls: [], artworks: [] };
}

export const state = {
  data: null,
  revision: 0, // 图纸每改一次就 +1；别的模块用它判断"图纸变过没有"
  savedRevision: 0, // 上次保存时的 revision；和现在不一样 = 有没保存的改动
};

// ---------------- "图纸变了"的通知 ----------------
// 谁关心图纸变化，就用 onChange 登记一个函数；每次改完图纸，这些函数都会被调用。
// main.js 登记了"重建 3D 画面 + 更新统计数字"。
// 规则：所有改图纸的操作都要经过下面这些函数，最后调用 emitChange()，不要在别处直接改 state.data。
const listeners = new Set();

export function onChange(fn) {
  listeners.add(fn);
}

function emitChange() {
  state.revision += 1;
  for (const fn of listeners) fn(state.data);
}

// ---------------- 读入整份图纸 ----------------
// saved：上次保存的图纸；没有就用示例展厅
export function loadInitialData(saved = null) {
  state.data = saved || createDemoGallery();
  syncIds(state.data);
  return state.data;
}

// 整份换掉
export function replaceData(data) {
  state.data = data;
  syncIds(data);
  emitChange();
}

export const loadDemoGallery = () => replaceData(createDemoGallery());
export const loadBlankGallery = () => replaceData(createBlankGallery());

// ---------------- 有没有未保存的改动 ----------------
export const hasUnsavedChanges = () => state.revision !== state.savedRevision;

// 记下"现在这个样子不需要再保存"（刚保存完，或者刚换上一份还没动过的图纸）
// revision：保存的是哪一次修改时的样子（保存图片要花点时间，期间可能又改了）
export function markSaved(revision = state.revision) {
  state.savedRevision = revision;
}

// ---------------- 展厅名字 ----------------
// 改的是当前界面语言的名字。另一种语言如果还是程序自带的名字，就跟着一起换，
// 不然中文叫"莫馆"、英文界面还显示 "Untitled gallery"
export function renameGallery(name, english) {
  const { data } = state;
  if (english) {
    data.nameEn = name;
    if (DEFAULT_NAMES.some(([zh]) => zh === data.name)) data.name = name;
  } else {
    data.name = name;
    if (DEFAULT_NAMES.some(([, en]) => en === data.nameEn)) data.nameEn = ''; // 空着就显示中文名
  }
  emitChange();
}

// ---------------- 添加东西 ----------------
// 地面：rect = { x, z, width, depth }（左上角 + 长宽，米）
export function addFloor(rect) {
  const floor = {
    id: newId('f'),
    x: rect.x, z: rect.z,
    width: rect.width, depth: rect.depth,
    color: CONFIG.floorColor,
    textureId: null,
    textureScale: 1,
  };
  state.data.floors.push(floor);
  emitChange();
  return floor;
}

// 墙：start、end = [x, z]
export function addWall(start, end) {
  const w = wall(newId('w'), [start[0], start[1]], [end[0], end[1]]);
  state.data.walls.push(w);
  emitChange();
  return w;
}

// 作品：art = { wallId, side, u, v, width, height, mediaId, frame }
export function addArtwork(art) {
  const a = {
    id: newId('a'),
    mediaType: 'image',
    title: '', titleEn: '',
    note: '', noteEn: '',
    ...art,
  };
  state.data.artworks.push(a);
  emitChange();
  return a;
}

// ---------------- 修改东西 ----------------
// patch：要改的字段，比如 { height: 4 } 或 { start: [1, 2], end: [5, 2] }
export function updateWall(id, patch) {
  const w = findWall(state.data, id);
  if (!w) return;
  Object.assign(w, patch);
  keepArtworksOnWall(w);
  emitChange();
}

// 墙变短、变矮了：挂在上面的画往回挪，保证整幅画还在墙上（不会一半悬空）
function keepArtworksOnWall(w) {
  for (const a of state.data.artworks) {
    if (a.wallId === w.id) fitArtwork(a, w);
  }
}

// 把一幅画挪到完全在墙面之内；画比墙还大时就居中
export function fitArtwork(a, w) {
  const length = Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1]);
  const inside = (center, size, total) => (size > total
    ? total / 2
    : Math.min(Math.max(center, size / 2), total - size / 2));
  a.u = inside(a.u, a.width, length);
  a.v = inside(a.v, a.height, w.height);
  return a;
}

// patch 里可以有 wallId：把画挪到另一面墙上
export function updateArtwork(id, patch) {
  const a = findArtwork(state.data, id);
  if (!a) return;
  Object.assign(a, patch);
  fitArtwork(a, findWall(state.data, a.wallId));
  emitChange();
}

export function updateFloor(id, patch) {
  const f = findFloor(state.data, id);
  if (!f) return;
  Object.assign(f, patch);
  emitChange();
}

// ---------------- 删除东西 ----------------
// 删墙时，挂在这面墙上的作品也一起删掉（画不能悬在半空）
export function deleteWall(id) {
  state.data.walls = state.data.walls.filter((w) => w.id !== id);
  state.data.artworks = state.data.artworks.filter((a) => a.wallId !== id);
  emitChange();
}

export function deleteFloor(id) {
  state.data.floors = state.data.floors.filter((f) => f.id !== id);
  emitChange();
}

export function deleteArtwork(id) {
  state.data.artworks = state.data.artworks.filter((a) => a.id !== id);
  emitChange();
}

// ---------------- 查找 ----------------
export function findWall(data, wallId) {
  return data.walls.find((w) => w.id === wallId) || null;
}

export function findFloor(data, floorId) {
  return data.floors.find((f) => f.id === floorId) || null;
}

export function findArtwork(data, artworkId) {
  return data.artworks.find((a) => a.id === artworkId) || null;
}

// 这面墙上挂着几幅作品（删墙前提醒用）
export function countArtworksOnWall(data, wallId) {
  return data.artworks.filter((a) => a.wallId === wallId).length;
}
