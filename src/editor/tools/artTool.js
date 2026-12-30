// ============================================================
//  tools/artTool.js —— 作品工具：选图片，然后一张一张挂上墙
//
//  选好的图片排成一队（queue）。鼠标移到墙上，队首那张出现半透明的预览，
//  点一下就挂上，轮到下一张。全部挂完后自动换回选择工具，并选中最后挂的那幅，
//  这样右侧属性面板直接打开，可以接着改大小、画框。
//
//  没有图片在排队时，点已经挂着的画 = 选中它来修改；点墙 = 打开选图片的窗口。
// ============================================================

import { CONFIG } from '../../config.js';
import { addArtwork, fitArtwork, findWall } from '../../state.js';
import { addImage } from '../../storage/mediaStore.js';
import { t } from '../../ui/i18n.js';

export function createArtTool(ctx) {
  const queue = []; // { mediaId, ratio（高 ÷ 宽）, thumb }

  // 选了一批文件：逐张压缩、放进图库、排进队伍
  async function addFiles(files) {
    for (const file of files) {
      const image = await addImage(file);
      if (image) queue.push(image);
      else ctx.toast(t('art.unreadable', { file: file.name }));
      showQueue();
    }
  }

  function showQueue() {
    ctx.showArtQueue(queue.length, queue[0]?.thumb);
    ctx.refreshStatus();
  }

  // 鼠标指着的墙上，队首那张图会挂成什么样；没指着墙就返回 null
  function candidate(e) {
    const spot = queue.length && ctx.wallPoint(e);
    if (!spot) return null;
    const wall = findWall(ctx.getData(), spot.wallId);
    const width = CONFIG.artDefaultWidth;
    return fitArtwork({
      wallId: spot.wallId,
      side: spot.side,
      u: spot.u,
      v: CONFIG.artCenterHeight, // 默认都挂在同一条中线上，看起来整齐；挂好后可以再拖
      width,
      height: Math.round(width * queue[0].ratio * 1000) / 1000,
      mediaId: queue[0].mediaId,
      frame: isDark(wall.color) ? 'thin-white' : 'thin-black', // 框和墙要有反差
    }, wall);
  }

  return {
    name: 'art',
    get hint() { return t(queue.length ? 'art.hint.hang' : 'art.hint'); },
    addFiles,
    showQueue,

    onPointerDown(raw, e) {
      if (!queue.length) {
        const target = ctx.pick(e);
        if (target?.kind === 'artwork') ctx.editArtwork(target.id);
        else if (target?.kind === 'wall') ctx.chooseImages();
        return;
      }
      const art = candidate(e);
      if (!art) return;
      queue.shift();
      const added = addArtwork(art);
      ctx.overlay.hideArtwork();
      showQueue();
      if (!queue.length) ctx.editArtwork(added.id);
    },

    onPointerMove(raw, e) {
      if (!queue.length) {
        const target = ctx.pick(e);
        ctx.setHover(target?.kind === 'artwork' ? target : null);
        ctx.setCursor(target?.kind === 'artwork' ? 'pointer' : 'crosshair');
        return;
      }
      ctx.setHover(null);
      const art = candidate(e);
      if (art) ctx.overlay.showArtwork(art, findWall(ctx.getData(), art.wallId));
      else ctx.overlay.hideArtwork();
    },

    onPointerUp() {},

    // Esc：不挂了，清空队伍
    cancel() {
      queue.length = 0;
      ctx.overlay.hideArtwork();
      showQueue();
    },
    // 只是换个工具：队伍留着，回来可以接着挂
    deactivate() {
      ctx.overlay.hideArtwork();
    },
  };
}

function isDark(hex) {
  const full = hex.length < 6 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  return r * 0.3 + g * 0.6 + b * 0.1 < 110;
}
