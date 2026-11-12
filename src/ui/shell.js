// ============================================================
//  ui/shell.js —— 屏幕上的界面（顶栏、工具栏、相机控制、状态栏、作品信息）
//  这里只管"按钮长什么样、按了通知谁"，不管 3D。
//  按钮被按下时，调用 main.js 传进来的回调；
//  别的模块想改界面（比如更新坐标），调用这里返回的函数。
// ============================================================

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

// handlers：{ onMode(mode), onTool(tool), onView(view), onCam(cam), onAction(name) }
export function createShell(handlers) {
  // —— 按钮 → 回调 ——
  for (const btn of $$('[data-mode-btn]')) {
    btn.addEventListener('click', () => handlers.onMode(btn.dataset.modeBtn));
  }
  for (const btn of $$('[data-tool]')) {
    btn.addEventListener('click', () => handlers.onTool(btn.dataset.tool));
  }
  for (const btn of $$('[data-view]')) {
    btn.addEventListener('click', () => handlers.onView(btn.dataset.view));
  }
  for (const btn of $$('[data-cam]')) {
    btn.addEventListener('click', () => handlers.onCam(btn.dataset.cam));
  }
  for (const btn of $$('[data-action]')) {
    btn.addEventListener('click', () => handlers.onAction(btn.dataset.action));
  }
  // 点完按钮把焦点还给 3D 画面，免得之后按空格/回车又触发了这个按钮
  document.addEventListener('click', (e) => {
    if (e.target.closest('button') && e.detail > 0) e.target.closest('button').blur();
  });

  // —— 让一组按钮里只有 value 那个是"按下"状态 ——
  function setPressed(attr, value) {
    for (const btn of $$(`[${attr}]`)) {
      const key = btn.getAttribute(attr);
      btn.setAttribute('aria-pressed', String(key === value));
    }
  }

  let toastTimer = null;

  return {
    setMode(mode) {
      document.documentElement.dataset.mode = mode;
      setPressed('data-mode-btn', mode);
      if (mode === 'build') hideDossier();
    },
    setTool: (tool) => setPressed('data-tool', tool),
    setView: (view) => setPressed('data-view', view),
    setCam: (cam) => setPressed('data-cam', cam),

    setGrid(on) {
      $('[data-action="grid"]').setAttribute('aria-pressed', String(on));
    },

    // 拉近/拉远按钮：第一人称时没意义，变灰
    setZoomEnabled(on) {
      for (const btn of $$('[data-action="zoom-in"], [data-action="zoom-out"], [data-action="frame"]')) {
        btn.disabled = !on;
      }
    },

    setGalleryName(name) {
      $('#gallery-name').textContent = name;
      document.title = `${name} · 数字美术馆`;
    },

    setStats(data) {
      $('#stat-floors').textContent = data.floors.length;
      $('#stat-walls').textContent = data.walls.length;
      $('#stat-artworks').textContent = data.artworks.length;
    },

    // 状态栏：左边模式、中间坐标、右边操作提示（可以带 <b>）
    setStatus({ mode, coord, hint }) {
      if (mode !== undefined) $('#status-mode').textContent = mode;
      if (coord !== undefined) $('#status-coord').textContent = coord;
      if (hint !== undefined) $('#status-hint').innerHTML = hint;
    },

    // 指北针：yaw 是相机水平朝向（弧度），0 = 面向北
    setCompass(yaw) {
      $('#compass-needle').style.transform = `rotate(${yaw}rad)`;
    },

    showDossier({ index, total, title, note }) {
      const pad = (n) => String(n).padStart(2, '0');
      $('#dossier-index').textContent = `WORK ${pad(index)} / ${pad(total)}`;
      $('#dossier-title').textContent = title || '无题';
      $('#dossier-note').textContent = note || '';
      $('#dossier').hidden = false;
    },
    hideDossier,

    // 看作品时，屏幕四边被界面挡住多少像素（让画避开这些地方）
    focusInsets() {
      const css = getComputedStyle(document.documentElement);
      const px = (name) => parseFloat(css.getPropertyValue(name)) || 0;
      const gap = px('--gap');
      const top = px('--topbar-h') + gap;
      const bottom = px('--status-h') + gap;
      if (window.innerWidth > 760) {
        // 宽屏：左边工具栏，右边作品信息面板
        const dossierW = Math.min(320, window.innerWidth - 2 * gap);
        return { top, bottom, left: px('--rail-w') + gap * 2, right: dossierW + gap * 2 };
      }
      // 窄屏：相机面板在顶栏下面，作品信息和工具栏在底部
      // 两者都直接量出实际位置（作品信息此时还没显示，先"隐身"摆出来量一下）
      const dockBottom = $('.dock').getBoundingClientRect().bottom;
      const dossier = $('#dossier');
      const wasHidden = dossier.hidden;
      dossier.style.visibility = 'hidden';
      dossier.hidden = false;
      const dossierTop = dossier.getBoundingClientRect().top;
      dossier.hidden = wasHidden;
      dossier.style.visibility = '';
      return {
        top: Math.max(top, dockBottom + gap),
        bottom: Math.max(bottom, window.innerHeight - dossierTop + gap),
        left: 0,
        right: 0,
      };
    },

    toast(message) {
      const el = $('#toast');
      el.textContent = message;
      el.hidden = false;
      // 重新播放出现动画
      el.style.animation = 'none';
      void el.offsetWidth;
      el.style.animation = '';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { el.hidden = true; }, 2200);
    },
  };
}

function hideDossier() {
  document.getElementById('dossier').hidden = true;
}

// 坐标显示成 "X  3.50 m   Z 12.00 m"
export function formatCoord(x, z) {
  const f = (v) => v.toFixed(2).padStart(6, ' ');
  return `X ${f(x)} m   Z ${f(z)} m`;
}
