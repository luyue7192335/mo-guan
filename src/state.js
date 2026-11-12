// ============================================================
//  state.js —— 数据（"图纸"）
//  整个美术馆就是一份普通 JSON。3D 画面永远根据它画出来。
//  M0–M1：先用写死的示例展厅；M4 再加自动保存、撤销/重做。
// ============================================================

import { CONFIG } from './config.js';
import { syncIds } from './ids.js';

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

export const state = {
  data: null,
};

export function loadInitialData() {
  state.data = createDemoGallery();
  syncIds(state.data);
  return state.data;
}

// 按编号找墙
export function findWall(data, wallId) {
  return data.walls.find((w) => w.id === wallId) || null;
}
