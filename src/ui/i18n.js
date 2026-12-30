// ============================================================
//  ui/i18n.js —— 中英文切换
//
//  · 所有界面文字都在下面的字典里：名字: [中文, English]
//  · 代码里用 t('save.done') 取当前语言的文字；{x} 会换成传进来的值：
//      t('export.done', { file: 'a.json' })
//  · HTML 里写 data-i18n="save"，文字由 applyToPage 填进去
//    （data-i18n-label 填的是读屏软件念的名字，data-i18n-title 是鼠标停留时的提示）
//  · 展厅和作品自己的名字不在字典里，跟着图纸走：title / titleEn，用 localized() 取
//
//  第一次打开时按浏览器的语言选；手动切换过以后就记住选择。
// ============================================================

const TEXT = {
  'app.title': ['莫馆', 'Mo Guan'],
  rename: ['点击改名', 'Click to rename'],
  'language.switch': ['Switch to English', '切换到中文'],

  // —— 顶栏 ——
  mode: ['模式', 'Mode'],
  build: ['建筑', 'Build'],
  exhibit: ['展览', 'Exhibit'],
  floor: ['地面', 'Floor'],
  wall: ['墙', 'Wall'],
  art: ['作品', 'Artwork'],
  'stats.floors': ['地面', 'Floors'],
  'stats.walls': ['墙', 'Walls'],
  'stats.artworks': ['作品', 'Works'],

  // —— 保存和文件 ——
  save: ['保存', 'Save'],
  'save.unsaved': ['有没保存的改动（Ctrl + S）', 'Unsaved changes (Ctrl + S)'],
  'save.clean': ['没有需要保存的改动', 'No changes to save'],
  'save.done': ['已保存，下次打开还在', 'Saved. It will be here next time'],
  'save.failed': ['没有保存成功：{reason}', 'Not saved: {reason}'],
  'save.none': ['还没有保存过展厅', 'Nothing has been saved yet'],
  'save.overwrite': [
    '浏览器里只能保存一个展厅。\n继续保存，会盖掉之前保存的那个展厅。\n\n想两个都留着，就先取消，用"导出文件"保存现在这个。',
    'The browser keeps only one gallery.\nSaving now replaces the one you saved before.\n\nTo keep both, cancel and use "Export file" for this one.',
  ],
  'file.menu': ['图纸', 'File'],
  'file.export': ['导出文件', 'Export file'],
  'file.export.note': ['存成文件，可以备份、带到别的电脑', 'Back it up or move it to another computer'],
  'file.import': ['导入文件', 'Import file'],
  'file.import.note': ['打开以前导出的展厅', 'Open a gallery you exported'],
  'file.saved': ['回到上次保存', 'Back to last save'],
  'file.new': ['新建空白展厅', 'New blank gallery'],
  'file.demo': ['打开示例展厅', 'Open demo gallery'],
  'export.done': ['已导出：{file}', 'Exported: {file}'],
  'export.failed': ['没有导出成功：{reason}', 'Not exported: {reason}'],
  'import.done': ['已导入。想下次打开还在，记得点保存', 'Imported. Press Save to keep it for next time'],
  'import.failed': ['没有导入：{reason}', 'Not imported: {reason}'],
  'open.failed': ['读不出来：{reason}', 'Could not open it: {reason}'],
  'open.broken': [
    '上次保存的展厅读不出来（{reason}），先打开示例',
    'Your saved gallery could not be read ({reason}). Showing the demo',
  ],
  'ask.new': ['新建一个空白展厅？', 'Start a new blank gallery?'],
  'ask.demo': ['打开示例展厅？', 'Open the demo gallery?'],
  'ask.import': ['导入「{name}」？', 'Import "{name}"?'],
  'ask.saved': ['回到上次保存的样子？', 'Go back to your last save?'],
  'ask.discard': [
    '{question}\n\n现在这个展厅有没保存的改动，会丢掉。',
    '{question}\n\nUnsaved changes in this gallery will be lost.',
  ],

  // —— 导入文件时的检查 ——
  'data.broken': ['文件内容不完整或已损坏', 'the file is incomplete or damaged'],
  'data.foreign': ['这不是莫馆导出的文件', 'this file was not exported from Mo Guan'],
  'data.version': ['这个文件来自不同版本的莫馆，暂时读不了', 'this file comes from a different version'],
  'data.bad': ['图纸数据有问题：{what}', 'problem in the gallery data: {what}'],
  'data.blocked': ['浏览器不让保存，请改用"导出文件"', 'the browser blocked it. Use "Export file" instead'],
  'data.empty': ['没有图纸', 'no gallery found'],
  'data.id': ['编号 {id}', 'ID {id}'],
  'data.duplicate': ['编号 {id} 重复', 'duplicate ID {id}'],
  'data.noWall': ['{id} 挂的墙不存在', '{id} hangs on a missing wall'],
  'data.noImage': ['{id} 的图片缺失或损坏', 'the image of {id} is missing or damaged'],
  'data.floors': ['地面列表', 'list of floors'],
  'data.walls': ['墙列表', 'list of walls'],
  'data.artworks': ['作品列表', 'list of artworks'],
  'data.position': ['{id} 的位置', 'position of {id}'],
  'data.start': ['{id} 的起点', 'start of {id}'],
  'data.end': ['{id} 的终点', 'end of {id}'],
  'data.width': ['{id} 的宽', 'width of {id}'],
  'data.depth': ['{id} 的深', 'depth of {id}'],
  'data.height': ['{id} 的高', 'height of {id}'],
  'data.thickness': ['{id} 的厚度', 'thickness of {id}'],
  'data.color': ['{id} 的颜色', 'colour of {id}'],
  'data.side': ['{id} 的朝向', 'side of {id}'],

  // —— 建筑模式 ——
  tools: ['建筑工具', 'Building tools'],
  select: ['选择', 'Select'],
  artwork: ['作品', 'Artwork'],
  'art.choose': ['选择图片', 'Choose images'],
  'art.empty': ['挂新的：先选图片，再点墙 · 改已有的：直接点那幅画', 'New: choose images, then click a wall · Edit: click a work'],
  'art.queue': ['还有 {n} 张没挂 · 点墙面挂上这一张', '{n} left · click a wall to hang this one'],
  'art.hint': ['<b>点画</b> 修改它 · <b>选择图片</b> 挂新的', '<b>Click a work</b> to edit it · <b>Choose images</b> to hang new ones'],
  'art.hint.hang': [
    '<b>点墙面</b> 挂上 · <b>Esc</b> 不挂了 · <b>右键拖</b> 转到墙的另一面',
    '<b>Click a wall</b> to hang · <b>Esc</b> stop · <b>Right drag</b> to see other walls',
  ],
  'art.replace': ['换图片', 'Replace image'],
  'art.unreadable': ['读不了这张图片：{file}', 'Could not read this image: {file}'],
  'floor.note': [
    '按住左键拖出矩形 · 角点对齐 0.5 m 网格 · 至少 1 × 1 m',
    'Drag out a rectangle · snaps to a 0.5 m grid · at least 1 × 1 m',
  ],
  'floor.small': ['地面至少 1 × 1 米', 'A floor must be at least 1 × 1 m'],
  'floor.hint': [
    '<b>左键拖</b> 画矩形地面 · <b>Esc</b> 取消 · <b>右键 / 中键拖</b> 移动视角',
    '<b>Drag</b> to draw a floor · <b>Esc</b> cancel · <b>Right / middle drag</b> move the view',
  ],
  ortho: ['正交', 'Ortho'],
  'ortho.note': ['只画横竖', 'straight lines only'],
  'wall.end': ['结束这条墙', 'Finish wall'],
  'wall.note': ['靠近端点自动吸附 · 点回起点自动闭合', 'Snaps to wall ends · click the start point to close'],
  'wall.hint': [
    '<b>左键点</b> 墙的起点 · <b>Shift</b> 临时正交 · <b>中键拖</b> 移动视角',
    '<b>Click</b> to start a wall · <b>Shift</b> ortho · <b>Middle drag</b> move the view',
  ],
  'wall.hint.drawing': [
    '<b>左键点</b> 下一个点 · <b>右键 / 双击 / Esc</b> 结束 · <b>Shift</b> 临时正交',
    '<b>Click</b> the next point · <b>Right-click / double-click / Esc</b> finish · <b>Shift</b> ortho',
  ],
  'wall.drawing': ['画墙中', 'Drawing'],
  'select.hint': [
    '<b>点</b> 选中作品、墙或地面 · <b>拖选中的</b> 移动 · <b>拖空白</b> 平移 · <b>Delete</b> 删除',
    '<b>Click</b> a work, wall or floor · <b>Drag it</b> to move · <b>Drag empty space</b> to pan · <b>Delete</b>',
  ],
  'select.moved': ['移动 {distance} m', 'Moved {distance} m'],

  // —— 属性面板 ——
  props: ['属性', 'Properties'],
  deselect: ['取消选择', 'Deselect'],
  delete: ['删除', 'Delete'],
  'group.title': ['标题 TITLE', 'TITLE'],
  'group.place': ['挂在哪 PLACE', 'PLACE'],
  'group.start': ['起点 START', 'START'],
  'group.end': ['终点 END', 'END'],
  'group.size': ['尺寸 SIZE', 'SIZE'],
  'group.look': ['外观 LOOK', 'LOOK'],
  'group.position': ['位置 POSITION（左上角）', 'POSITION (top-left corner)'],
  'field.x': ['X', 'X'],
  'field.z': ['Z', 'Z'],
  'field.length': ['长度', 'Length'],
  'field.height': ['高度', 'Height'],
  'field.thickness': ['厚度', 'Thickness'],
  'field.width': ['宽（东西）', 'Width E–W'],
  'field.depth': ['深（南北）', 'Depth N–S'],
  'field.title': ['标题', 'Chinese'],
  'field.titleEn': ['英文标题', 'English'],
  'field.note': ['说明', 'Note (zh)'],
  'field.noteEn': ['英文说明', 'Note (en)'],
  'field.artWidth': ['宽', 'Width'],
  'field.artHeight': ['高', 'Height'],
  'field.along': ['离墙头', 'Along wall'],
  'field.center': ['中心离地', 'Centre'],
  'field.frame': ['画框', 'Frame'],
  'frame.none': ['无框', 'None'],
  'frame.thin-white': ['细白框', 'Thin white'],
  'frame.thin-black': ['细黑框', 'Thin black'],
  'frame.wood': ['木框', 'Wood'],
  'field.color': ['颜色', 'Colour'],
  'field.min': ['{field}至少 {min} m', '{field} must be at least {min} m'],
  'field.number': ['{field}需要是数字', '{field} must be a number'],
  'delete.wall': ['删除这面墙（{id}）？', 'Delete this wall ({id})?'],
  'delete.floor': ['删除这块地面（{id}）？', 'Delete this floor ({id})?'],
  'delete.artwork': ['删除这幅作品（{id}）？', 'Delete this artwork ({id})?'],
  'delete.artworks': ['这面墙上挂着 {n} 幅作品，会一起删掉。', 'Artworks on this wall that will also be deleted: {n}.'],
  'delete.final': ['删除后无法撤销。', 'This cannot be undone.'],

  // —— 相机 ——
  camera: ['相机', 'Camera'],
  persp: ['透视', 'Perspective'],
  plan: ['平面图', 'Plan'],
  'zoom.out': ['拉远', 'Zoom out'],
  'zoom.in': ['拉近', 'Zoom in'],
  frame: ['全景', 'Fit'],
  grid: ['网格', 'Grid'],

  // —— 展览模式 ——
  view: ['视角', 'View'],
  overview: ['俯瞰', 'Overview'],
  walk: ['漫步', 'Walk'],
  viewing: ['观看作品', 'Viewing a work'],
  prev: ['‹ 上一幅', '‹ Previous'],
  back: ['返回', 'Back'],
  next: ['下一幅 ›', 'Next ›'],
  'overview.hint': [
    '<b>WASD</b> 平移 · <b>右键拖</b> 旋转 · <b>滚轮</b> 缩放 · <b>点作品</b> 走近看',
    '<b>WASD</b> pan · <b>Right drag</b> rotate · <b>Wheel</b> zoom · <b>Click a work</b> to approach',
  ],
  'walk.hint': [
    '<b>WASD</b> 走动 · <b>Shift</b> 快走 · <b>右键拖</b> 转头 · <b>点作品</b> 走近看',
    '<b>WASD</b> walk · <b>Shift</b> faster · <b>Right drag</b> look around · <b>Click a work</b> to approach',
  ],
  'focused.hint': [
    '<b>返回</b> 或 <b>Esc</b> / 任意移动键离开',
    '<b>Back</b>, <b>Esc</b> or any movement key to leave',
  ],
};

// ---------------- 当前语言 ----------------
const STORAGE_KEY = 'digital-gallery:language';
let language = readChoice() || (navigator.language?.toLowerCase().startsWith('zh') ? 'zh' : 'en');
const listeners = new Set();

function readChoice() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === 'zh' || v === 'en' ? v : null;
  } catch {
    return null; // 浏览器禁止存储：每次按浏览器语言来
  }
}

// 语言变了以后要重新写字的地方，用它登记
export function onLanguageChange(fn) {
  listeners.add(fn);
}

export function toggleLanguage() {
  language = language === 'zh' ? 'en' : 'zh';
  try {
    localStorage.setItem(STORAGE_KEY, language);
  } catch { /* 存不了就只在这次有效 */ }
  applyToPage();
  for (const fn of listeners) fn();
}

export const isEnglish = () => language === 'en';

// ---------------- 取文字 ----------------
export function t(key, params = {}) {
  const entry = TEXT[key];
  if (!entry) {
    console.warn(`i18n: 字典里没有 "${key}"`);
    return key;
  }
  return entry[language === 'zh' ? 0 : 1].replace(/\{(\w+)\}/g, (all, name) => params[name] ?? all);
}

// 图纸里的名字：英文界面优先用 xxxEn，没填就用原来的
export function localized(item, field) {
  return (language === 'en' && item[`${field}En`]) || item[field];
}

// 把整页带 data-i18n 标记的文字换成当前语言
export function applyToPage() {
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
}
