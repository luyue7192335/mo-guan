// ============================================================
//  storage/io.js —— 保存、导出、导入
//
//  · 保存：图纸变成一段文字（JSON），存进这个浏览器（localStorage）
//  · 导出：同一段文字，变成一个 .gallery.json 文件下载下来
//  · 导入：读文件 → 检查 → 变回图纸
//
//  三件事用的是同一种格式，所以"保存得了就导出得了，导出得了就导入得回来"。
//  这里只管"图纸 ↔ 文字"，不碰界面；出问题时抛出中文错误，由 main.js 显示出来。
// ============================================================

const STORAGE_KEY = 'digital-gallery:saved';
const FORMAT = 'digital-gallery'; // 写在文件开头，导入时用来认出"这是我们的文件"
const FORMAT_VERSION = 1;

// ---------------- 图纸 ↔ 文字 ----------------
function serialize(data) {
  const text = JSON.stringify({
    format: FORMAT,
    version: FORMAT_VERSION,
    savedAt: new Date().toISOString(),
    gallery: data,
  }, null, 2);
  parse(text); // 写出去之前先自己读一遍：读不回来的东西绝不能存
  return text;
}

// 返回 { gallery, savedAt }；内容不对就抛出错误
function parse(text) {
  let file;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('文件内容不完整或已损坏');
  }
  if (file?.format !== FORMAT) throw new Error('这不是数字美术馆导出的文件');
  if (file.version !== FORMAT_VERSION) throw new Error('这个文件来自不同版本的数字美术馆，暂时读不了');
  return { gallery: checkGallery(file.gallery), savedAt: file.savedAt };
}

// ---------------- 检查图纸 ----------------
// 逐项检查，并且只抄下认识的字段。有一处不对就整份拒绝，不会读进来半个展厅
function checkGallery(g) {
  const seen = new Set();
  const fail = (what) => { throw new Error(`图纸数据有问题：${what}`); };
  const num = (v, what) => (Number.isFinite(v) ? v : fail(what));
  const size = (v, what) => (Number.isFinite(v) && v > 0 ? v : fail(what));
  const point = (p, what) => (Array.isArray(p) && p.length === 2
    ? [num(p[0], what), num(p[1], what)] : fail(what));
  const color = (v, what) => (/^#[0-9a-f]{3,8}$/i.test(v) ? v : fail(what));
  const text = (v) => (typeof v === 'string' ? v : '');
  const list = (v, what) => (Array.isArray(v) ? v : fail(what));
  const id = (v, prefix) => {
    if (typeof v !== 'string' || !new RegExp(`^${prefix}_\\d+$`).test(v)) fail(`编号 ${v}`);
    if (seen.has(v)) fail(`编号 ${v} 重复`);
    seen.add(v);
    return v;
  };

  if (!g || typeof g !== 'object') fail('没有图纸');

  const floors = list(g.floors, '地面列表').map((f) => ({
    id: id(f?.id, 'f'),
    x: num(f.x, `${f.id} 的位置`),
    z: num(f.z, `${f.id} 的位置`),
    width: size(f.width, `${f.id} 的宽`),
    depth: size(f.depth, `${f.id} 的深`),
    color: color(f.color, `${f.id} 的颜色`),
    textureId: f.textureId ?? null,
    textureScale: f.textureScale ?? 1,
  }));

  const walls = list(g.walls, '墙列表').map((w) => ({
    id: id(w?.id, 'w'),
    start: point(w.start, `${w.id} 的起点`),
    end: point(w.end, `${w.id} 的终点`),
    height: size(w.height, `${w.id} 的高度`),
    thickness: size(w.thickness, `${w.id} 的厚度`),
    color: color(w.color, `${w.id} 的颜色`),
  }));

  const wallIds = new Set(walls.map((w) => w.id));
  const artworks = list(g.artworks, '作品列表').map((a) => ({
    id: id(a?.id, 'a'),
    wallId: wallIds.has(a.wallId) ? a.wallId : fail(`${a.id} 挂的墙不存在`),
    side: a.side === 1 || a.side === -1 ? a.side : fail(`${a.id} 的朝向`),
    u: num(a.u, `${a.id} 的位置`),
    v: num(a.v, `${a.id} 的位置`),
    width: size(a.width, `${a.id} 的宽`),
    height: size(a.height, `${a.id} 的高`),
    mediaId: text(a.mediaId),
    mediaType: a.mediaType === 'video' ? 'video' : 'image',
    frame: text(a.frame) || 'none',
    title: text(a.title),
    note: text(a.note),
  }));

  return { version: 1, name: text(g.name) || '未命名展厅', floors, walls, artworks };
}

// ---------------- 存在浏览器里 ----------------
export function saveToBrowser(data) {
  const text = serialize(data);
  try {
    localStorage.setItem(STORAGE_KEY, text);
  } catch {
    // 无痕窗口、浏览器禁止存储、空间满了
    throw new Error('浏览器不让保存，请改用"导出文件"');
  }
}

// 返回 { gallery, savedAt }；从没保存过就返回 null；存的内容坏了会抛出错误
export function readFromBrowser() {
  let text = null;
  try {
    text = localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
  return text === null ? null : parse(text);
}

export function hasSavedGallery() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

// ---------------- 文件 ----------------
// 下载成 "展厅名-2026-12-30.gallery.json"，返回文件名
export function exportToFile(data) {
  const blob = new Blob([serialize(data)], { type: 'application/json' });
  const safeName = data.name.replace(/[\\/:*?"<>|]/g, '_'); // 这些符号 Windows 文件名里不能有
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const fileName = `${safeName}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.gallery.json`;

  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return fileName;
}

export async function readFromFile(file) {
  return parse(await file.text());
}
