// ============================================================
//  state.js —— 数据（"图纸"）
//  整个美术馆就是一份普通 JSON。3D 画面永远根据它画出来。
//  打开时读上次保存的展厅，没保存过就用示例展厅。
//  存取文件的部分在 storage/io.js；撤销/重做以后再加。
// ============================================================

import { CONFIG } from './config.js';
import { newId, syncIds } from './ids.js';

// 一面墙的简写：起点、终点
function wall(id, start, end) {
  return {
    id, start, end,
    height: CONFIG.wallHeight,
    thickness: CONFIG.wallThickness,
    color: CONFIG.wallColor,
  };
}

// 写死的示例展厅：12 × 8 m 地面，四面围墙，中间一道隔断，几幅示例画
// 坐标：x 向右，z 向下（往"南"），单位米
function createDemoGallery() {
  return {
    version: 1,
    name: '示例展厅',
    floors: [
      {
        id: 'f_1',
        x: 0, z: 0,
        width: 12, depth: 8,
        color: CONFIG.floorColor,
        textureId: null,
        textureScale: 1,
      },
    ],
    walls: [
      wall('w_1', [0, 0], [12, 0]),   // 北墙
      wall('w_2', [12, 0], [12, 8]),  // 东墙
      wall('w_3', [12, 8], [0, 8]),   // 南墙
      wall('w_4', [0, 8], [0, 0]),    // 西墙
      wall('w_5', [6, 2.5], [6, 8]),  // 中间隔断（从南墙伸出来）
    ],
    // side：墙的哪一面。在平面图上沿"起点→终点"方向走，1 = 右手边，-1 = 左手边
    // 上面四面围墙在平面图上是顺时针画的，所以 side 1 都朝向展厅里面
    artworks: [
      {
        id: 'a_1', wallId: 'w_1', side: 1,
        u: 3, v: 1.5, width: 1.6, height: 1.2,
        mediaId: 'demo_1', mediaType: 'image', frame: 'thin-black',
        title: '晨雾 No.1', note: '示例作品 · 色块与留白',
      },
      {
        id: 'a_2', wallId: 'w_1', side: 1,
        u: 9, v: 1.5, width: 1.0, height: 1.3,
        mediaId: 'demo_2', mediaType: 'image', frame: 'thin-white',
        title: '圆', note: '示例作品 · 一个圆，几道线',
      },
      {
        id: 'a_3', wallId: 'w_5', side: 1,
        u: 2.8, v: 1.5, width: 1.4, height: 1.0,
        mediaId: 'demo_3', mediaType: 'image', frame: 'wood',
        title: '远山', note: '示例作品 · 层层叠叠的山',
      },
      {
        id: 'a_4', wallId: 'w_5', side: -1,
        u: 2.8, v: 1.5, width: 0.9, height: 0.9,
        mediaId: 'demo_4', mediaType: 'image', frame: 'none',
        title: '无题', note: '示例作品 · 无框',
      },
    ],
  };
}

// 空白展厅：什么都没有，从零开始画
function createBlankGallery() {
  return { version: 1, name: '未命名展厅', floors: [], walls: [], artworks: [] };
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
export function markSaved() {
  state.savedRevision = state.revision;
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

// ---------------- 修改东西 ----------------
// patch：要改的字段，比如 { height: 4 } 或 { start: [1, 2], end: [5, 2] }
export function updateWall(id, patch) {
  const w = findWall(state.data, id);
  if (!w) return;
  Object.assign(w, patch);
  keepArtworksOnWall(w);
  emitChange();
}

// 墙变短了：挂在上面的画往回挪，保证整幅画还在墙上（不会一半悬空）
function keepArtworksOnWall(w) {
  const length = Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1]);
  for (const a of state.data.artworks) {
    if (a.wallId !== w.id) continue;
    const half = a.width / 2;
    a.u = half * 2 > length ? length / 2 : Math.min(Math.max(a.u, half), length - half);
  }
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

// ---------------- 查找 ----------------
export function findWall(data, wallId) {
  return data.walls.find((w) => w.id === wallId) || null;
}

export function findFloor(data, floorId) {
  return data.floors.find((f) => f.id === floorId) || null;
}

// 这面墙上挂着几幅作品（删墙前提醒用）
export function countArtworksOnWall(data, wallId) {
  return data.artworks.filter((a) => a.wallId === wallId).length;
}
