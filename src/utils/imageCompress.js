/**
 * 图片压缩：把用户上传/粘贴/拖拽的图片压成适合随 JSON 一起发送的 DataURL。
 *
 *  - 只接受 image/*；
 *  - 原图上限 15MB（超过直接给友好提示，不做静默丢弃）；
 *  - Canvas 等比缩放，长边最多 1280px；
 *  - 统一输出 image/jpeg（quality 0.8），透明 PNG 先铺白底再转 JPEG，避免发黑。
 */

export const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
export const MAX_EDGE = 1280;
export const JPEG_QUALITY = 0.8;
export const DEFAULT_IMAGE_PROMPT = '请识别图片中的题目，并生成适合大屏课堂讲解的交互式教学教具';

const err = (message, code) => Object.assign(new Error(message), { code });

export function isImageFile(file) {
  return !!file && typeof file.type === 'string' && file.type.startsWith('image/');
}

async function loadBitmap(file) {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file);
    } catch {
      /* 回退到 Image 解码 */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(err('图片解码失败，换一张试试', 'DECODE_FAILED'));
      el.src = url;
    });
    return img;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/**
 * @param {File|Blob} file
 * @returns {Promise<{dataUrl:string, width:number, height:number, bytes:number, name:string}>}
 */
export async function compressImage(file, { maxEdge = MAX_EDGE, quality = JPEG_QUALITY } = {}) {
  if (!isImageFile(file)) throw err('只支持图片文件（PNG / JPG / WebP）', 'BAD_TYPE');
  if (file.size > MAX_SOURCE_BYTES) throw err('图片超过 15MB，请压缩或换一张', 'TOO_LARGE');

  const bitmap = await loadBitmap(file);
  const sw = bitmap.width || bitmap.naturalWidth || 0;
  const sh = bitmap.height || bitmap.naturalHeight || 0;
  if (!sw || !sh) throw err('图片尺寸异常，换一张试试', 'BAD_SIZE');

  const scale = Math.min(1, maxEdge / Math.max(sw, sh));
  const w = Math.max(1, Math.round(sw * scale));
  const h = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw err('当前浏览器不支持图片处理', 'NO_CANVAS');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bitmap, 0, 0, w, h);
  if (bitmap.close) bitmap.close();

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = dataUrl.split(',')[1] || '';
  return {
    dataUrl,
    width: w,
    height: h,
    bytes: Math.round((base64.length * 3) / 4),
    name: file.name || '粘贴的图片',
  };
}

/** 从粘贴/拖拽事件里挑出第一张图片 */
export function pickImageFile(dataTransfer) {
  if (!dataTransfer) return null;
  const items = dataTransfer.items ? [...dataTransfer.items] : [];
  for (const it of items) {
    if (it.kind === 'file' && it.type && it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) return f;
    }
  }
  const files = dataTransfer.files ? [...dataTransfer.files] : [];
  return files.find((f) => f && f.type && f.type.startsWith('image/')) || null;
}
