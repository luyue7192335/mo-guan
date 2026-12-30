// ============================================================
//  ui/shell.js —— 屏幕上的界面（顶栏、工具栏、相机控制、状态栏、作品信息）
//  这里只管"按钮长什么样、按了通知谁"，不管 3D。
//  按钮被按下时，调用 main.js 传进来的回调；
//  别的模块想改界面（比如更新坐标），调用这里返回的函数。
// ============================================================

import { t, applyToPage, onLanguageChange } from './i18n.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => [...document.querySelectorAll(sel)];

// handlers：{ onMode(mode), onTool(tool), onView(view), onCam(cam), onAction(name) }
export function createShell(handlers) {
  applyToPage();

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
  // —— "图纸"菜单：点按钮开关；选了一项、点别处、按 Esc 都会收起 ——
  const menu = $('#file-menu');
  const menuButton = $('#file-menu-button');
  function openMenu(open) {
    menu.hidden = !open;
    menuButton.setAttribute('aria-expanded', String(open));
  }
  menuButton.addEventListener('click', () => openMenu(menu.hidden));
  document.addEventListener('click', (e) => {
    if (!menuButton.contains(e.target)) openMenu(false);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') openMenu(false);
  });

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

  // 语言按钮上写的是"点了会变成什么"
  const updateLanguageButton = () => {
    $('#language-button').textContent = document.documentElement.lang === 'en' ? '中文' : 'EN';
  };
  updateLanguageButton();
  onLanguageChange(updateLanguageButton);

  let toastTimer = null;

  // —— 罗盘刻度：每 5° 一根短线，每 30° 一根长线，四个正方向最长 ——
  const dial = $('#compass-dial');
  const compassLabels = $$('.c-label');
  let lastCompassDeg = Infinity;
  const ticks = [];
  for (let a = 0; a < 360; a += 5) {
    const major = a % 30 === 0;
    const cardinal = a % 90 === 0;
    const inner = cardinal ? 84 : major ? 88 : 92;
    const [x1, y1] = polar(a, 97);
    const [x2, y2] = polar(a, inner);
    const cls = cardinal ? 'c-tick c-tick-cardinal' : major ? 'c-tick c-tick-major' : 'c-tick';
    ticks.push(`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`);
  }
  $('#compass-ticks').innerHTML = ticks.join('');

  return {
    setMode(mode) {
      document.documentElement.dataset.mode = mode;
      setPressed('data-mode-btn', mode);
      if (mode === 'build') hideDossier();
    },
    setTool: (tool) => setPressed('data-tool', tool),
    setView: (view) => setPressed('data-view', view),
    setCam: (cam) => setPressed('data-cam', cam),

    // 工具选项条：显示这个工具的那一组；null 或没有选项的工具 → 整条藏起来
    setToolOptions(tool) {
      let any = false;
      for (const group of $$('[data-options-for]')) {
        const show = group.dataset.optionsFor === tool;
        group.hidden = !show;
        any ||= show;
      }
      $('#tool-options').hidden = !any;
    },

    setOrtho(on) {
      $('[data-action="ortho"]').setAttribute('aria-pressed', String(on));
    },

    // 尺寸标注：x、y 是屏幕像素位置；warn = 红色（比如太小，不会被创建）
    showMeasure(text, x, y, warn = false) {
      const el = $('#measure');
      el.textContent = text;
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -150%)`;
      el.classList.toggle('warn', warn);
      el.hidden = false;
    },
    hideMeasure() {
      $('#measure').hidden = true;
    },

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
      const app = t('app.title');
      document.title = name === app ? app : `${name} · ${app}`;
    },

    // 把顶栏的名字变成输入框。回车或点别处 = 改好了；Esc、清空 = 不改
    editName(current, onDone) {
      const label = $('#gallery-name');
      const input = $('#gallery-name-input');
      label.hidden = true;
      input.hidden = false;
      input.value = current;
      input.focus();
      input.select();
      input.onkeydown = (e) => {
        if (e.isComposing) return; // 中文输入法正在选字，这个回车不算
        if (e.key === 'Escape') input.value = current;
        if (e.key === 'Enter' || e.key === 'Escape') input.blur();
      };
      input.onblur = () => {
        input.onblur = null;
        input.hidden = true;
        label.hidden = false;
        const name = input.value.trim();
        if (name && name !== current) onDone(name);
      };
    },

    // 保存按钮：有没保存的改动时亮起一个紫点
    setUnsaved(on) {
      const btn = $('#save-button');
      btn.classList.toggle('unsaved', on);
      btn.title = t(on ? 'save.unsaved' : 'save.clean');
    },

    // 弹出"选择文件"窗口，选好后调用 onFile(file)
    chooseFile(onFile) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.json,application/json';
      input.addEventListener('change', () => { if (input.files[0]) onFile(input.files[0]); });
      input.click();
    },

    // 弹出"选择图片"窗口，选好后调用 onFiles([文件, …])
    chooseImages(onFiles, { multiple = false } = {}) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.multiple = multiple;
      input.addEventListener('change', () => { if (input.files.length) onFiles([...input.files]); });
      input.click();
    },

    // 作品工具的选项条：还有几张没挂，下一张长什么样
    setArtQueue(count, thumb) {
      const img = $('#art-next');
      img.hidden = !thumb;
      if (thumb) img.src = thumb;
      $('#art-queue').textContent = count ? t('art.queue', { n: count }) : t('art.empty');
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

    // 罗盘：yaw 是相机水平朝向（弧度），0 = 面向北，往左转为正
    setCompass(yaw) {
      const deg = THREE_DEG(yaw);
      if (Math.abs(deg - lastCompassDeg) < 0.05) return; // 没怎么转，就不动界面（省电）
      lastCompassDeg = deg;
      // 刻度盘转过 yaw，N 就落在真正的北边
      dial.setAttribute('transform', `rotate(${deg})`);
      // 四个字母各自反着转回来，保持正立
      for (const label of compassLabels) {
        const a = Number(label.dataset.angle);
        const [x, y] = polar(a, 78);
        label.setAttribute('transform', `translate(${x} ${y}) rotate(${-deg})`);
      }
      // 朝向度数：北 0°、东 90°……
      const heading = ((-deg % 360) + 360) % 360;
      $('#compass-heading').textContent = `${String(Math.round(heading) % 360).padStart(3, '0')}°`;
    },

    showDossier({ index, total, title, note }) {
      const pad = (n) => String(n).padStart(2, '0');
      $('#dossier-index').textContent = `WORK ${pad(index)} / ${pad(total)}`;
      $('#dossier-title').textContent = title || ''; // 没有标题就空着，不替作者起名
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

    toast,
  };

  // 屏幕上方的小提示，几秒后自动消失（写成独立函数，方便直接传给别人用）
  function toast(message) {
    const el = $('#toast');
    el.textContent = message;
    el.hidden = false;
    // 重新播放出现动画
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
  }
}

function hideDossier() {
  document.getElementById('dossier').hidden = true;
}

const THREE_DEG = (rad) => (rad * 180) / Math.PI;

// 罗盘上的点：角度 a（0° 在正上方，顺时针），半径 r → SVG 坐标
function polar(a, r) {
  const t = (a * Math.PI) / 180;
  return [+(Math.sin(t) * r).toFixed(2), +(-Math.cos(t) * r).toFixed(2)];
}

// 正在输入框里打字时，键盘捷径都不应该生效（不然在属性面板里打字会触发快捷键）
export const isTyping = (e) => !!e.target?.closest?.('input, textarea, select');

// 坐标显示成 "X  3.50 m   Z 12.00 m"
export function formatCoord(x, z) {
  const f = (v) => v.toFixed(2).padStart(6, ' ');
  return `X ${f(x)} m   Z ${f(z)} m`;
}
