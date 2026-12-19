// ============================================================
//  editor/panel.js —— 右侧属性面板
//  选中一面墙或一块地面后出现，可以输入精确数值、改颜色、删除。
//
//  每种东西有一张"字段表"（FIELDS）：每个字段说明
//    label：显示的名字    get：从图纸里读出数值    set：把新数值变成要改的字段（patch）
//    min：最小值（太小会被拒绝）    step：按键盘 ↑ ↓ 时每次加减多少（默认 0.05）
//    half：占半行（X、Z 并排放，面板矮一些）
//  面板按这张表自动生成输入框。以后想加一个可改的属性，在表里加一行就行。
// ============================================================

import {
  updateWall, updateFloor, deleteWall, deleteFloor,
  findWall, findFloor, countArtworksOnWall,
} from '../state.js';

const $ = (sel) => document.querySelector(sel);
const round = (v) => Math.round(v * 1000) / 1000; // 显示时去掉 0.30000000004 这种尾巴
// 读数字：顺手接受逗号小数点（"2,5" → 2.5）和多余空格
const parseNumber = (text) => {
  const t = String(text).trim().replace(',', '.');
  return t === '' ? NaN : Number(t);
};

function wallLength(w) {
  return Math.hypot(w.end[0] - w.start[0], w.end[1] - w.start[1]);
}

const FIELDS = {
  wall: [
    { group: '起点 START' },
    { key: 'sx', half: true, label: 'X', unit: 'm', get: (w) => w.start[0], set: (w, v) => ({ start: [v, w.start[1]] }) },
    { key: 'sz', half: true, label: 'Z', unit: 'm', get: (w) => w.start[1], set: (w, v) => ({ start: [w.start[0], v] }) },
    { group: '终点 END' },
    { key: 'ex', half: true, label: 'X', unit: 'm', get: (w) => w.end[0], set: (w, v) => ({ end: [v, w.end[1]] }) },
    { key: 'ez', half: true, label: 'Z', unit: 'm', get: (w) => w.end[1], set: (w, v) => ({ end: [w.end[0], v] }) },
    { group: '尺寸 SIZE' },
    {
      key: 'length', label: '长度', unit: 'm', min: 0.1,
      get: wallLength,
      // 改长度：起点和方向不变，终点沿着墙的方向挪
      set: (w, v) => {
        const len = wallLength(w) || 1;
        const ux = (w.end[0] - w.start[0]) / len;
        const uz = (w.end[1] - w.start[1]) / len;
        return { end: [round(w.start[0] + ux * v), round(w.start[1] + uz * v)] };
      },
    },
    { key: 'height', label: '高度', unit: 'm', min: 0.3, get: (w) => w.height, set: (w, v) => ({ height: v }) },
    { key: 'thickness', label: '厚度', unit: 'm', min: 0.01, step: 0.01, get: (w) => w.thickness, set: (w, v) => ({ thickness: v }) },
    { group: '外观 LOOK' },
    { key: 'color', label: '颜色', type: 'color', get: (w) => w.color, set: (w, v) => ({ color: v }) },
  ],
  floor: [
    { group: '位置 POSITION（左上角）' },
    { key: 'x', half: true, label: 'X', unit: 'm', get: (f) => f.x, set: (f, v) => ({ x: v }) },
    { key: 'z', half: true, label: 'Z', unit: 'm', get: (f) => f.z, set: (f, v) => ({ z: v }) },
    { group: '尺寸 SIZE' },
    { key: 'width', label: '宽（东西）', unit: 'm', min: 0.5, get: (f) => f.width, set: (f, v) => ({ width: v }) },
    { key: 'depth', label: '深（南北）', unit: 'm', min: 0.5, get: (f) => f.depth, set: (f, v) => ({ depth: v }) },
    { group: '外观 LOOK' },
    { key: 'color', label: '颜色', type: 'color', get: (f) => f.color, set: (f, v) => ({ color: v }) },
  ],
};

const TITLES = { wall: ['墙', 'WALL'], floor: ['地面', 'FLOOR'] };

// onDeselect：要取消选择时调用（删除之后、点 × 关闭面板时）；toast：提示
export function createPanel({ getData, onDeselect, toast }) {
  const panel = $('#props');
  const body = $('#props-body');
  let current = null; // { kind, id }
  const inputs = new Map(); // key → input

  function find(sel) {
    const data = getData();
    return sel.kind === 'wall' ? findWall(data, sel.id) : findFloor(data, sel.id);
  }

  // 选中了别的东西：按字段表重新生成输入框
  function show(sel) {
    if (!sel) { hide(); return; }
    const item = find(sel);
    if (!item) { hide(); return; }
    const isNew = !current || current.kind !== sel.kind || current.id !== sel.id;
    current = sel;
    if (isNew) build(sel.kind);
    refresh();
    panel.hidden = false;
  }

  function hide() {
    current = null;
    panel.hidden = true;
  }

  function build(kind) {
    const [zh, en] = TITLES[kind];
    $('#props-title').textContent = zh;
    body.innerHTML = '';
    inputs.clear();
    let row = null; // 正在填的"半行"容器
    for (const field of FIELDS[kind]) {
      if (field.group) {
        const h = document.createElement('p');
        h.className = 'props-group';
        h.textContent = field.group;
        body.appendChild(h);
        row = null;
        continue;
      }
      const label = document.createElement('label');
      label.className = field.half ? 'field half' : 'field';
      const name = document.createElement('span');
      name.textContent = field.label;
      const input = document.createElement('input');
      if (field.type === 'color') {
        input.type = 'color';
      } else {
        // 用普通文本框而不是数字框：数字框会按电脑的语言显示成 "2,5"，这里统一显示 "2.5"
        input.type = 'text';
        input.inputMode = 'decimal';
        input.spellcheck = false;
      }
      // 改完（按回车或点别处）才生效；颜色是选好就生效
      input.addEventListener('change', () => apply(field, input));
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') input.blur();
        // ↑ ↓ 微调
        if (field.type !== 'color' && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          const step = (field.step ?? 0.05) * (e.key === 'ArrowUp' ? 1 : -1);
          input.value = round(parseNumber(input.value) + step);
          apply(field, input);
        }
      });
      label.append(name, input);
      if (field.unit) {
        const unit = document.createElement('em');
        unit.textContent = field.unit;
        label.appendChild(unit);
      }
      if (field.half) {
        // 两个半行字段放进同一行
        if (!row || row.children.length >= 2) {
          row = document.createElement('div');
          row.className = 'field-row';
          body.appendChild(row);
        }
        row.appendChild(label);
      } else {
        body.appendChild(label);
        row = null;
      }
      inputs.set(field.key, { input, field });
    }
    $('#props-kicker').textContent = `${en} · ${current.id}`;
  }

  // 把输入框里的值写回图纸
  function apply(field, input) {
    const item = current && find(current);
    if (!item) return;
    let value = input.value;
    if (field.type !== 'color') {
      value = parseNumber(value);
      if (!Number.isFinite(value) || (field.min !== undefined && value < field.min)) {
        toast(`${field.label}${field.min !== undefined ? `至少 ${field.min} m` : '需要是数字'}`);
        refresh(); // 恢复原来的值
        return;
      }
      value = round(value);
    }
    const patch = field.set(item, value);
    if (current.kind === 'wall') updateWall(current.id, patch);
    else updateFloor(current.id, patch);
  }

  // 图纸变了（比如拖动了）：把数值更新到输入框（正在输入的那个不打扰）
  function refresh() {
    const item = current && find(current);
    if (!item) return;
    for (const { input, field } of inputs.values()) {
      if (document.activeElement === input) continue;
      const v = field.get(item);
      input.value = field.type === 'color' ? v : round(v);
    }
  }

  // 删除：先问一句。撤销要到 M4 才有，所以提示写清楚
  function requestDelete() {
    if (!current) return;
    const data = getData();
    const [zh] = TITLES[current.kind];
    let message = `删除这${current.kind === 'wall' ? '面' : '块'}${zh}（${current.id}）？`;
    if (current.kind === 'wall') {
      const n = countArtworksOnWall(data, current.id);
      if (n > 0) message += `\n这面墙上挂着 ${n} 幅作品，会一起删掉。`;
    }
    message += '\n\n删除后无法撤销（撤销功能在 M4 才有）。';
    if (!window.confirm(message)) return;
    const sel = current;
    hide();
    if (sel.kind === 'wall') deleteWall(sel.id);
    else deleteFloor(sel.id);
    onDeselect();
  }

  $('#props-delete').addEventListener('click', requestDelete);
  $('#props-close').addEventListener('click', () => onDeselect());

  return { show, hide, refresh, requestDelete, get current() { return current; } };
}
