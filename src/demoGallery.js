// ============================================================
//  demoGallery.js —— 示例展厅（24 × 16 m）
//
//  布局把三种经典的美术馆思路放在一起（只借思路，不是照搬哪座建筑）：
//
//    西侧 · 连贯展室：三间房的门洞在一条直线上（x = 3.5），
//           站在南端能一眼看到北端尽头那幅画。参考：伦敦国家美术馆圣斯伯里翼
//    中央 · 自由墙板：四片互不相连的墙像风车一样错开，不围成房间，
//           每走几步看到的画都不一样。参考：密斯的巴塞罗那馆
//    东侧 · 独立展盒：两个小房间放在大空间里，四周都能走，
//           像在小城里逛。参考：金泽 21 世纪美术馆
//
//      0        7          16        24   x（米）
//    0 ┌────────┬──────────┬─────────┐
//      │  展室1 │  ═════   │ ┌─────┐ │
//    5 ├──  ────┤       ║  │ └盒 A ┘ │
//      │  展室2   ║     ║  │         │
//   11 ├──  ────┤  ═════   │ ┌─  ──┐ │
//      │  展室3            │ └盒 B ┘ │
//   16 └────────┴──    ──┴─────────┘
//                   入口                z（向下 = 往南）
//
//  （中央和东侧之间没有墙，图上的竖线只是分区）
// ============================================================

import { CONFIG } from './config.js';

const HEIGHT = { outer: 3.6, room: 3.2, plane: 2.8, box: 3.0 };
const DARK_WALL = '#3a3a40'; // 一片深色墙，压住中央空间

function wall(id, start, end, height, color = CONFIG.wallColor) {
  return { id, start, end, height, thickness: CONFIG.wallThickness, color };
}

function floor(id, x, z, width, depth, color = CONFIG.floorColor) {
  return { id, x, z, width, depth, color, textureId: null, textureScale: 1 };
}

// on：[挂在哪面墙, 哪一面, 离墙起点多远]   size：[宽, 高]
// side 的约定：在平面图上沿"起点→终点"走，1 = 右手边，-1 = 左手边
function artwork(n, on, size, frame, [title, titleEn], [note, noteEn], v = CONFIG.artCenterHeight) {
  return {
    id: `a_${n}`, wallId: on[0], side: on[1], u: on[2], v,
    width: size[0], height: size[1],
    mediaId: `demo_${n}`, mediaType: 'image', frame,
    title, titleEn, note, noteEn,
  };
}

export function createDemoGallery() {
  const { outer, room, plane, box } = HEIGHT;
  return {
    version: 1,
    name: '示例展厅',
    nameEn: 'Demo gallery',

    floors: [
      floor('f_1', 0, 0, 7, 16, '#85817a'),      // 西侧展室
      floor('f_2', 7, 0, 9, 16),                 // 中央大厅
      floor('f_3', 16, 0, 8, 16, '#7c7b7d'),     // 东侧
      floor('f_4', 9.5, 16, 5, 2, '#6f6d69'),    // 入口平台
    ],

    walls: [
      // 外墙（平面图上顺时针，side 1 都朝里），南面留出 3 m 宽的入口
      wall('w_1', [0, 0], [24, 0], outer),
      wall('w_2', [24, 0], [24, 16], outer),
      wall('w_3', [24, 16], [13.5, 16], outer),
      wall('w_4', [10.5, 16], [0, 16], outer),
      wall('w_5', [0, 16], [0, 0], outer),

      // 西侧和大厅之间，留两个 2 m 的门洞
      wall('w_6', [7, 0], [7, 1.5], room),
      wall('w_7', [7, 3.5], [7, 12.5], room),
      wall('w_8', [7, 14.5], [7, 16], room),
      // 三间展室之间，门洞都在 x = 2.6 ~ 4.4，连成一条轴线
      wall('w_9', [0, 5], [2.6, 5], room),
      wall('w_10', [4.4, 5], [7, 5], room),
      wall('w_11', [0, 11], [2.6, 11], room),
      wall('w_12', [4.4, 11], [7, 11], room),

      // 中央：四片自由墙板
      wall('w_13', [10, 10.5], [14.5, 10.5], plane),
      wall('w_14', [15, 2.5], [15, 7.5], plane, DARK_WALL),
      wall('w_15', [9, 4], [13, 4], plane),
      wall('w_16', [9.2, 6], [9.2, 9], plane),

      // 展盒 A：门朝西
      wall('w_17', [17.5, 2.5], [22, 2.5], box),
      wall('w_18', [22, 2.5], [22, 6.5], box),
      wall('w_19', [22, 6.5], [17.5, 6.5], box),
      wall('w_20', [17.5, 6.5], [17.5, 5.3], box),
      wall('w_21', [17.5, 3.7], [17.5, 2.5], box),

      // 展盒 B：门朝北
      wall('w_22', [18, 9.5], [19.4, 9.5], box),
      wall('w_23', [21.1, 9.5], [22.5, 9.5], box),
      wall('w_24', [22.5, 9.5], [22.5, 13.5], box),
      wall('w_25', [22.5, 13.5], [18, 13.5], box),
      wall('w_26', [18, 13.5], [18, 9.5], box),
    ],

    // 顺序就是"上一幅 / 下一幅"的参观路线：入口 → 西侧三间 → 中央 → 两个展盒
    artworks: [
      artwork(1, ['w_13', 1, 2.25], [2.6, 1.6], 'thin-black',
        ['晨雾', 'Morning Mist'], ['迎着入口的第一幅。色块与留白', 'The first work you meet. Colour fields and empty space']),
      artwork(2, ['w_5', 1, 2.5], [1.2, 1.5], 'thin-white',
        ['圆', 'Circle'], ['一个圆，几道线', 'One circle, a few lines']),
      artwork(3, ['w_5', 1, 8], [2.2, 1.4], 'wood',
        ['远山', 'Distant Mountains'], ['层层叠叠的山', 'Range behind range']),
      artwork(4, ['w_7', 1, 4.5], [1.4, 1.4], 'none',
        ['方格', 'Grid'], ['五乘五，六种颜色', 'Five by five, in a handful of colours']),
      artwork(5, ['w_1', 1, 3.5], [1.6, 2.1], 'thin-black',
        ['门', 'Doorways'], ['轴线尽头的画：门里还有门', 'At the end of the axis: a door within a door'], 1.6),
      artwork(6, ['w_1', 1, 11.5], [2.4, 1.2], 'thin-black',
        ['潮汐', 'Tide'], ['同一条线，慢慢变成浪', 'One line slowly becoming a wave']),
      artwork(7, ['w_15', 1, 2], [1.5, 1.5], 'thin-white',
        ['网点', 'Halftone'], ['走远一点看，是一个球', 'Step back and it becomes a sphere']),
      artwork(8, ['w_16', -1, 1.5], [1.0, 1.6], 'wood',
        ['竹', 'Bamboo'], ['几笔竖线，几处停顿', 'Vertical strokes, and where they pause']),
      artwork(9, ['w_14', 1, 2.5], [2.6, 1.4], 'thin-white',
        ['夜航', 'Night Flight'], ['从飞机上看见的城市', 'A city seen from the air']),
      artwork(10, ['w_13', -1, 2.25], [1.8, 1.3], 'none',
        ['折', 'Fold'], ['半透明的纸，叠在一起', 'Translucent sheets, overlapped']),
      artwork(11, ['w_18', 1, 2], [2.0, 1.4], 'thin-black',
        ['等高线', 'Contours'], ['一座不存在的岛', 'An island that does not exist']),
      artwork(12, ['w_19', -1, 2.25], [1.6, 1.6], 'none',
        ['弧', 'Arcs'], ['从四个角出发', 'Setting out from the corners']),
      artwork(13, ['w_26', -1, 2], [1.4, 1.8], 'wood',
        ['织物', 'Weave'], ['经线和纬线', 'Warp and weft']),
      artwork(14, ['w_25', 1, 2.25], [1.8, 1.8], 'thin-black',
        ['日晷', 'Sundial'], ['最后一幅。影子转了一圈', 'The last work. A shadow comes full circle']),
    ],
  };
}
