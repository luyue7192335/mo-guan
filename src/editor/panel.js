// ============================================================
//  editor/panel.js —— 右侧属性面板
//  选中一面墙或一块地面后出现，可以输入精确数值、改颜色、删除。
//
//  每种东西有一张"字段表"（FIELDS）：每个字段说明
//    label：显示的名字（i18n 字典里的键）    get：从图纸里读出数值    set：把新数值变成要改的字段（patch）
//    min：最小值（太小会被拒绝）    step：按键盘 ↑ ↓ 时每次加减多少（默认 0.05）
//    half：占半行（X、Z 并排放，面板矮一些）
//  面板按这张表自动生成输入框。以后想加一个可改的属性，在表里加一行就行。
// ============================================================

import {
  updateWall, updateFloor, updateArtwork, deleteWall, deleteFloor, deleteArtwork,
  findWall, findFloor, findArtwork, countArtworksOnWall,
} from '../state.js';
import { t } from '../ui/i18n.js';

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

// 每种东西怎么找、怎么改、怎么删
const KINDS = {
  wall: { find: findWall, update: updateWall, remove: deleteWall },
  floor: { find: findFloor, update: updateFloor, remove: deleteFloor },
  artwork: { find: findArtwork, update: updateArtwork, remove: deleteArtwork },
};

// type：不写 = 数字，'text' 一行文字，'note' 多行文字，'select' 下拉选择，'color' 颜色
const FIELDS = {
  artwork: [
    { group: 'group.title' },
    { key: 'title', label: 'field.title', type: 'text', get: (a) => a.title, set: (a, v) => ({ title: v }) },
    { key: 'titleEn', label: 'field.titleEn', type: 'text', get: (a) => a.titleEn, set: (a, v) => ({ titleEn: v }) },
    { key: 'note', label: 'field.note', type: 'note', get: (a) => a.note, set: (a, v) => ({ note: v }) },
    { key: 'noteEn', label: 'field.noteEn', type: 'note', get: (a) => a.noteEn, set: (a, v) => ({ noteEn: v }) },
    { group: 'group.size' },
    // 改宽会同时改高（反过来也一样），画不会变形
    { key: 'width', label: 'field.artWidth', unit: 'm', min: 0.1, get: (a) => a.width, set: (a, v) => ({ width: v, height: round(v * (a.height / a.width)) }) },
    { key: 'height', label: 'field.artHeight', unit: 'm', min: 0.1, get: (a) => a.height, set: (a, v) => ({ height: v, width: round(v * (a.width / a.height)) }) },
    { group: 'group.place' },
    { key: 'u', label: 'field.along', unit: 'm', get: (a) => a.u, set: (a, v) => ({ u: v }) },
    { key: 'v', label: 'field.center', unit: 'm', get: (a) => a.v, set: (a, v) => ({ v }) },
    { group: 'group.look' },
    { key: 'frame', label: 'field.frame', type: 'select', options: ['none', 'thin-white', 'thin-black', 'wood'], get: (a) => a.frame, set: (a, v) => ({ frame: v }) },
    { button: 'art.replace' },
  ],
  wall: [
    { group: 'group.start' },
    { key: 'sx', half: true, label: 'field.x', unit: 'm', get: (w) => w.start[0], set: (w, v) => ({ start: [v, w.start[1]] }) },
    { key: 'sz', half: true, label: 'field.z', unit: 'm', get: (w) => w.start[1], set: (w, v) => ({ start: [w.start[0], v] }) },
    { group: 'group.end' },
    { key: 'ex', half: true, label: 'field.x', unit: 'm', get: (w) => w.end[0], set: (w, v) => ({ end: [v, w.end[1]] }) },
    { key: 'ez', half: true, label: 'field.z', unit: 'm', get: (w) => w.end[1], set: (w, v) => ({ end: [w.end[0], v] }) },
    { group: 'group.size' },
    {
      key: 'length', label: 'field.length', unit: 'm', min: 0.1,
      get: wallLength,
      // 改长度：起点和方向不变，终点沿着墙的方向挪
      set: (w, v) => {
        const len = wallLength(w) || 1;
        const ux = (w.end[0] - w.start[0]) / len;
        const uz = (w.end[1] - w.start[1]) / len;
        return { end: [round(w.start[0] + ux * v), round(w.start[1] + uz * v)] };
      },
    },
    { key: 'height', label: 'field.height', unit: 'm', min: 0.3, get: (w) => w.height, set: (w, v) => ({ height: v }) },
    { key: 'thickness', label: 'field.thickness', unit: 'm', min: 0.01, step: 0.01, get: (w) => w.thickness, set: (w, v) => ({ thickness: v }) },
    { group: 'group.look' },
    { key: 'color', label: 'field.color', type: 'color', get: (w) => w.color, set: (w, v) => ({ color: v }) },
  ],
  floor: [
    { group: 'group.position' },
    { key: 'x', half: true, label: 'field.x', unit: 'm', get: (f) => f.x, set: (f, v) => ({ x: v }) },
    { key: 'z', half: true, label: 'field.z', unit: 'm', get: (f) => f.z, set: (f, v) => ({ z: v }) },
    { group: 'group.size' },
    { key: 'width', label: 'field.width', unit: 'm', min: 0.5, get: (f) => f.width, set: (f, v) => ({ width: v }) },
    { key: 'depth', label: 'field.depth', unit: 'm', min: 0.5, get: (f) => f.depth, set: (f, v) => ({ depth: v }) },
    { group: 'group.look' },
    { key: 'color', label: 'field.color', type: 'color', get: (f) => f.color, set: (f, v) => ({ color: v }) },
  ],
};

// onDeselect：要取消选择时调用（删除之后、点 × 关闭面板时）；toast：提示
// onReplaceImage(id)：点了"换图片"
export function createPanel({ getData, onDeselect, onReplaceImage, toast }) {
  const panel = $('#props');
  const body = $('#props-body');
  let current = null; // { kind, id }
  const inputs = new Map(); // key → input

  function find(sel) {
    return KINDS[sel.kind].find(getData(), sel.id);
  }

  // 选中了别的东西：按字段表重新生成输入框
  function show(sel) {
    commit();
    if (!sel) { hide(); return; }
    const item = find(sel);
    if (!item) { hide(); return; }
    const isNew = !current || current.kind !== sel.kind || current.id !== sel.id;
    current = sel;
    if (isNew) build(sel.kind);
    refresh();
    panel.hidden = false;
  }

  // 正在输入的内容先生效，再换到别的东西上；不然最后一次输入会丢，或者写到别人头上
  function commit() {
    if (body.contains(document.activeElement)) document.activeElement.blur();
  }

  function hide() {
    commit();
    current = null;
    panel.hidden = true;
  }

  function build(kind) {
    $('#props-title').textContent = t(kind);
    body.innerHTML = '';
    inputs.clear();
    let row = null; // 正在填的"半行"容器
    for (const field of FIELDS[kind]) {
      if (field.group) {
        const h = document.createElement('p');
        h.className = 'props-group';
        h.textContent = t(field.group);
        body.appendChild(h);
        row = null;
        continue;
      }
      if (field.button) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'opt-btn props-btn';
        button.textContent = t(field.button);
        button.addEventListener('click', () => onReplaceImage(current.id));
        body.appendChild(button);
        continue;
      }
      const label = document.createElement('label');
      label.className = field.half ? 'field half' : 'field';
      const name = document.createElement('span');
      name.textContent = t(field.label);
      const input = document.createElement({ note: 'textarea', select: 'select' }[field.type] || 'input');
      if (field.type === 'color') {
        input.type = 'color';
      } else if (field.type === 'select') {
        for (const value of field.options) input.add(new Option(t(`frame.${value}`), value));
      } else if (field.type === 'note') {
        input.rows = 2;
      } else if (field.type === 'text') {
        input.type = 'text';
      } else {
        // 用普通文本框而不是数字框：数字框会按电脑的语言显示成 "2,5"，这里统一显示 "2.5"
        input.type = 'text';
        input.inputMode = 'decimal';
        input.spellcheck = false;
      }
      // 改完（按回车或点别处）才生效；颜色是选好就生效
      input.addEventListener('change', () => apply(field, input));
      input.addEventListener('keydown', (e) => {
        if (e.isComposing) return; // 中文输入法正在选字，这个回车不算
        if (e.key === 'Enter' && field.type !== 'note') input.blur(); // 说明里回车是换行
        // ↑ ↓ 微调
        if (!field.type && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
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
    $('#props-kicker').textContent = `${kind.toUpperCase()} · ${current.id}`;
  }

  // 把输入框里的值写回图纸
  function apply(field, input) {
    const item = current && find(current);
    if (!item) return;
    let value = input.value;
    if (!field.type) {
      value = parseNumber(value);
      if (!Number.isFinite(value) || (field.min !== undefined && value < field.min)) {
        toast(t(field.min !== undefined ? 'field.min' : 'field.number', { field: t(field.label), min: field.min }));
        refresh(); // 恢复原来的值
        return;
      }
      value = round(value);
    }
    const patch = field.set(item, value);
    KINDS[current.kind].update(current.id, patch);
  }

  // 图纸变了（比如拖动了）：把数值更新到输入框（正在输入的那个不打扰）
  function refresh() {
    const item = current && find(current);
    if (!item) return;
    for (const { input, field } of inputs.values()) {
      if (document.activeElement === input) continue;
      const v = field.get(item);
      input.value = field.type ? v ?? '' : round(v);
    }
  }

  // 删除：先问一句。现在还没有撤销功能，所以提示写清楚
  function requestDelete() {
    if (!current) return;
    const data = getData();
    let message = t(`delete.${current.kind}`, current);
    if (current.kind === 'wall') {
      const n = countArtworksOnWall(data, current.id);
      if (n > 0) message += `\n${t('delete.artworks', { n })}`;
    }
    message += `\n\n${t('delete.final')}`;
    if (!window.confirm(message)) return;
    const sel = current;
    hide();
    KINDS[sel.kind].remove(sel.id);
    onDeselect();
  }

  $('#props-delete').addEventListener('click', requestDelete);
  $('#props-close').addEventListener('click', () => onDeselect());

  // 换了语言：按新语言重新生成
  function relabel() {
    if (!current) return;
    build(current.kind);
    refresh();
  }

  return { show, hide, refresh, relabel, requestDelete, get current() { return current; } };
}
