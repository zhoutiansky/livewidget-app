import React from 'react';

/**
 * 教具库本地持久化（IndexedDB，零依赖）
 *
 * 设计要点：
 *  - 每次 /api/generate 成功后由 App 调用 upsertWidget()，同标题视为"微调同题"，原地更新而不是堆副本；
 *  - 记录里存**完整教具 JSON**（可秒开继续推演），另外带一份轻量"缩略图标识"
 *    （accent + kind + template），列表渲染不需要解析整份数据、也不存二进制；
 *  - 用极简订阅器把「生成成功 → 侧栏角标 / 库视图」连起来，避免各页面各自轮询。
 */


const DB_NAME = 'livewidget';
const DB_VERSION = 1;
const STORE = 'library';

const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export function subscribeLibrary(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function openDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('当前环境不支持 IndexedDB'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function tx(mode, run) {
  return openDB().then(
    (db) =>
      new Promise((resolve, reject) => {
        const t = db.transaction(STORE, mode);
        const store = t.objectStore(STORE);
        let out;
        try {
          out = run(store);
        } catch (e) {
          reject(e);
          return;
        }
        t.oncomplete = () => resolve(out && out.__req ? out.__req.result : out);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
      }),
  );
}

const reqWrap = (r) => ({ __req: r });

const uid = () =>
  typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

/** 极简缩略图标识：只留渲染小图需要的字段 */
export function coverOf(widget) {
  return {
    accent: widget?.meta?.accent || 'inkTeal',
    kind: widget?.data?.kind || 'timeline',
    template: widget?.template || 'TimelineMapStage',
  };
}

export function toRecord(widget, { source = 'generated', id, thumb = null, thumbVersion = 0, image = null } = {}) {
  const now = Date.now();
  return {
    id: id || uid(),
    title: widget?.meta?.title || '未命名教具',
    subject: widget?.meta?.subject || '未分类',
    grade: widget?.meta?.grade || '',
    template: widget?.template || '',
    kind: widget?.data?.kind || '',
    source,
    cover: coverOf(widget),
    /* 真实缩略图（dataURL）。Canvas 引擎在渲染稳定后抓帧；DOM/SVG 引擎留空，
       列表按 data.kind 渲染对应的结构缩略图，避免所有教具共用同一张占位图。 */
    thumb: thumb || null,
    /* 2 = 真实舞台抓帧；0/1 = 旧记录（打开时自动补抓回写） */
    thumbVersion: thumbVersion || 0,
    /* 生成所依据的原题图片（dataURL）；再次打开时「查看完整原题」仍能置顶还原 */
    image: image?.dataUrl || null,
    imageName: image?.name || null,
    createdAt: now,
    updatedAt: now,
    widget,
  };
}

export async function listLibrary() {
  const rows = await tx('readonly', (store) => reqWrap(store.getAll()));
  return (rows || []).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getLibraryItem(id) {
  return tx('readonly', (store) => reqWrap(store.get(id)));
}

/**
 * 落库：同标题（同学科）视为"同一件教具的又一次生成/微调"，原地更新。
 * @returns {Promise<{record:object, created:boolean}>}
 */
export async function upsertWidget(widget, opts = {}) {
  const existing = await listLibrary();
  const hit = existing.find((x) => x.title === widget?.meta?.title && x.subject === widget?.meta?.subject);
  const record = toRecord(widget, {
    source: opts.source || 'generated',
    id: hit?.id,
    thumb: opts.thumb || hit?.thumb || null,
    thumbVersion: opts.thumb ? opts.thumbVersion || 2 : hit?.thumbVersion || 0,
    image: opts.image ?? hit?.image ?? null,
  });
  if (hit) record.createdAt = hit.createdAt;
  await tx('readwrite', (store) => {
    store.put(record);
  });
  emit();
  return { record, created: !hit };
}

export async function renameLibraryItem(id, title) {
  const rec = await getLibraryItem(id);
  if (!rec) return null;
  const next = { ...rec, title: title.trim() || rec.title, updatedAt: Date.now() };
  await tx('readwrite', (store) => {
    store.put(next);
  });
  emit();
  return next;
}

export async function removeLibraryItem(id) {
  await tx('readwrite', (store) => {
    store.delete(id);
  });
  emit();
}

export async function clearLibrary() {
  await tx('readwrite', (store) => {
    store.clear();
  });
  emit();
}

/** React 侧读取（null = 尚未读完，用于区分"加载中"与"真的空"） */
export function useLibrary() {
  const [items, setItems] = React.useState(null);
  React.useEffect(() => {
    let alive = true;
    const load = () =>
      listLibrary()
        .then((v) => alive && setItems(v))
        .catch(() => alive && setItems([]));
    load();
    const un = subscribeLibrary(load);
    return () => {
      alive = false;
      un();
    };
  }, []);
  return items;
}

/** 中文相对时间：刚刚 / N 分钟前 / N 小时前 / N 天前 */
export function timeAgo(ts) {
  const d = Math.max(0, Date.now() - ts);
  const m = Math.floor(d / 60000);
  if (m < 1) return '刚刚';
  if (m < 60) return `${m} 分钟前`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} 小时前`;
  return `${Math.floor(h / 24)} 天前`;
}

