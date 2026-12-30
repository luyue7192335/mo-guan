// ============================================================
//  storage/mediaStore.js —— 图库：存、取作品的图片
//
//  图片太大，不能放进图纸里。图纸只记编号（mediaId），图片本体在这里按编号找。
//
//  两层：
//    · 内存（blobs）—— 现在屏幕上这个展厅用到的图片。导入文件后先放在这里
//    · 浏览器的 IndexedDB —— 点"保存"以后才写进去，下次打开还在
//
//  上传的图片会先压缩（见 addImage）。
//
//  编号是 "m_" + 图片内容算出来的指纹（见 mediaIdOf）：
//  内容一样编号就一样，不同展厅的图片不会因为编号撞车而互相覆盖。
// ============================================================

const DB_NAME = 'digital-gallery';
const STORE = 'media';
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp'];

const blobs = new Map(); // mediaId → Blob

export const isStoredMedia = (mediaId) => /^m_[0-9a-f]{16}$/.test(mediaId);

export async function mediaIdOf(blob) {
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  const hex = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `m_${hex.slice(0, 16)}`;
}

// ---------------- 收进新图片 ----------------
const MAX_SIDE = 2048; // 最长边超过这么多像素就缩小，不然几张手机原图就会让网页变卡

// file：用户选的图片文件。返回 { mediaId, ratio, thumb }；读不了的格式返回 null
//   一律重新存一遍：缩小、按拍照方向转正，顺便去掉照片里的拍摄地点等隐藏信息
export async function addImage(file) {
  try {
    const picture = await createImageBitmap(file);
    const canvas = drawScaled(picture, MAX_SIDE);
    const type = file.type === 'image/png' && canvas.width * canvas.height < 1e6 ? 'image/png' : 'image/jpeg';
    const blob = await new Promise((resolve) => { canvas.toBlob(resolve, type, 0.92); });
    const mediaId = await mediaIdOf(blob);
    blobs.set(mediaId, blob);
    const ratio = canvas.height / canvas.width;
    const thumb = drawScaled(picture, 64).toDataURL('image/jpeg', 0.8);
    picture.close();
    return { mediaId, ratio, thumb };
  } catch {
    return null;
  }
}

function drawScaled(picture, maxSide) {
  const scale = Math.min(1, maxSide / Math.max(picture.width, picture.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff'; // 透明的地方垫白色，像印在白纸上
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas;
}

// ---------------- 取图片 ----------------
// 先看内存，再看 IndexedDB；都没有就返回 null
export async function getMedia(mediaId) {
  if (blobs.has(mediaId)) return blobs.get(mediaId);
  try {
    const blob = await inStore('readonly', (store) => store.get(mediaId));
    if (blob) blobs.set(mediaId, blob);
    return blob || null;
  } catch {
    return null; // 浏览器禁止存储
  }
}

// ---------------- 保存到浏览器 ----------------
// 把这个展厅用到的图片都写进 IndexedDB。写不进去会抛出错误
export async function persistMedia(mediaIds) {
  for (const id of mediaIds) {
    const blob = blobs.get(id);
    if (blob) await inStore('readwrite', (store) => store.put(blob, id));
  }
}

// 删掉存档里已经没人用的图片，免得越存越多
export async function removeUnusedMedia(usedIds) {
  const used = new Set(usedIds);
  const stored = await inStore('readonly', (store) => store.getAllKeys());
  for (const id of stored) {
    if (!used.has(id)) await inStore('readwrite', (store) => store.delete(id));
  }
}

// ---------------- 图片 ↔ 文字（导出、导入文件用） ----------------
export function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// 文字变回图片；不是允许的图片格式就返回 null
export function dataUrlToBlob(text) {
  const match = typeof text === 'string' && text.match(/^data:([\w/+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match || !ALLOWED.includes(match[1])) return null;
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: match[1] });
}

export function rememberMedia(entries) {
  for (const [id, blob] of entries) blobs.set(id, blob);
}

// ---------------- IndexedDB 小工具 ----------------
let opening = null;

function openDatabase() {
  opening ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

// 做一次读或写，等它真正完成
async function inStore(mode, action) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const request = action(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
