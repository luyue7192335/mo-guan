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

import { t, localized } from '../ui/i18n.js';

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
    throw new Error(t('data.broken'));
  }
  if (file?.format !== FORMAT) throw new Error(t('data.foreign'));
  if (file.version !== FORMAT_VERSION) throw new Error(t('data.version'));
  return { gallery: checkGallery(file.gallery), savedAt: file.savedAt };
}

// ---------------- 检查图纸 ----------------
// 逐项检查，并且只抄下认识的字段。有一处不对就整份拒绝，不会读进来半个展厅
function checkGallery(g) {
  const seen = new Set();
  const fail = (what) => { throw new Error(t('data.bad', { what })); };
  const num = (v, what) => (Number.isFinite(v) ? v : fail(what));
  const size = (v, what) => (Number.isFinite(v) && v > 0 ? v : fail(what));
  const point = (p, what) => (Array.isArray(p) && p.length === 2
    ? [num(p[0], what), num(p[1], what)] : fail(what));
  const color = (v, what) => (/^#[0-9a-f]{3,8}$/i.test(v) ? v : fail(what));
  const text = (v) => (typeof v === 'string' ? v : '');
  const list = (v, what) => (Array.isArray(v) ? v : fail(what));
  const id = (v, prefix) => {
    if (typeof v !== 'string' || !new RegExp(`^${prefix}_\\d+$`).test(v)) fail(t('data.id', { id: v }));
    if (seen.has(v)) fail(t('data.duplicate', { id: v }));
    seen.add(v);
    return v;
  };

  if (!g || typeof g !== 'object') fail(t('data.empty'));

  const floors = list(g.floors, t('data.floors')).map((f) => ({
    id: id(f?.id, 'f'),
    x: num(f.x, t('data.position', f)),
    z: num(f.z, t('data.position', f)),
    width: size(f.width, t('data.width', f)),
    depth: size(f.depth, t('data.depth', f)),
    color: color(f.color, t('data.color', f)),
    textureId: f.textureId ?? null,
    textureScale: f.textureScale ?? 1,
  }));

  const walls = list(g.walls, t('data.walls')).map((w) => ({
    id: id(w?.id, 'w'),
    start: point(w.start, t('data.start', w)),
    end: point(w.end, t('data.end', w)),
    height: size(w.height, t('data.height', w)),
    thickness: size(w.thickness, t('data.thickness', w)),
    color: color(w.color, t('data.color', w)),
  }));

  const wallIds = new Set(walls.map((w) => w.id));
  const artworks = list(g.artworks, t('data.artworks')).map((a) => ({
    id: id(a?.id, 'a'),
    wallId: wallIds.has(a.wallId) ? a.wallId : fail(t('data.noWall', a)),
    side: a.side === 1 || a.side === -1 ? a.side : fail(t('data.side', a)),
    u: num(a.u, t('data.position', a)),
    v: num(a.v, t('data.position', a)),
    width: size(a.width, t('data.width', a)),
    height: size(a.height, t('data.height', a)),
    mediaId: text(a.mediaId),
    mediaType: a.mediaType === 'video' ? 'video' : 'image',
    frame: text(a.frame) || 'none',
    title: text(a.title),
    titleEn: text(a.titleEn), // 英文标题、说明可以不填
    note: text(a.note),
    noteEn: text(a.noteEn),
  }));

  return {
    version: 1,
    name: text(g.name) || '未命名展厅',
    nameEn: text(g.nameEn),
    floors,
    walls,
    artworks,
  };
}

// ---------------- 存在浏览器里 ----------------
export function saveToBrowser(data) {
  const text = serialize(data);
  try {
    localStorage.setItem(STORAGE_KEY, text);
  } catch {
    // 无痕窗口、浏览器禁止存储、空间满了
    throw new Error(t('data.blocked'));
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
  const safeName = localized(data, 'name').replace(/[\\/:*?"<>|]/g, '_'); // 这些符号 Windows 文件名里不能有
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
