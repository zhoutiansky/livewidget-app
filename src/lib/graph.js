/**
 * 图 / 树结构的唯一性与层级归一（全引擎共用）
 *
 * 只做"结构不变量"层面的收敛，不改任何教学内容：
 *   1. 任何列表按 id 去重（保留首次出现），杜绝同一 id 渲染两次；
 *   2. 有有效 parentId / linkTo 的节点，剥离它作为"顶层/主干"的标记，
 *      保证层级关系只有一个真源（parent），不会既当主干又当子节点；
 *   3. 打断自环与循环引用，避免无限递归 / 重复挂载。
 *
 * 纯函数、无副作用，前端与后端共用同一套语义。
 */

export function dedupeById(list, idKey = 'id') {
  const seen = new Set();
  const out = [];
  for (const item of Array.isArray(list) ? list : []) {
    const id = item && item[idKey];
    if (id == null || id === '' || seen.has(id)) continue;
    seen.add(id);
    out.push(item);
  }
  return out;
}

/**
 * 解析树：parent 为唯一层级真源。
 * @returns {{list:Array, byId:Map, parentOf:Map, kidsOf:Map, roots:Array, dropped:Array}}
 */
export function resolveTree(items, { idKey = 'id', parentKey = 'parentId', mainKey = 'main' } = {}) {
  const list = dedupeById(items, idKey).map((it) => ({ ...it }));
  const byId = new Map(list.map((it) => [it[idKey], it]));
  const parentOf = new Map();
  const dropped = [];

  for (const it of list) {
    const self = it[idKey];
    const p = it[parentKey];
    if (p != null && p !== '' && p !== self && byId.has(p)) {
      parentOf.set(self, p);
      // 有有效父节点的节点不能再当主干/顶层
      if (mainKey && it[mainKey]) {
        delete it[mainKey];
        dropped.push(`${self}: 有父节点 ${p}，已剥离 ${mainKey} 标记`);
      }
    } else if (p != null && p !== '' && !byId.has(p)) {
      // 指向不存在的父节点：视为顶层，清掉悬空引用
      delete it[parentKey];
      dropped.push(`${self}: 父节点 ${p} 不存在，已按顶层处理`);
    } else if (p === self) {
      delete it[parentKey];
      dropped.push(`${self}: 自环已打断`);
    }
  }

  // 打断循环引用
  for (const start of [...parentOf.keys()]) {
    const seen = new Set([start]);
    let cur = start;
    let guard = 0;
    while (parentOf.has(cur) && guard < 64) {
      cur = parentOf.get(cur);
      if (seen.has(cur)) {
        parentOf.delete(start);
        const node = byId.get(start);
        if (node) delete node[parentKey];
        dropped.push(`${start}: 循环引用已打断`);
        break;
      }
      seen.add(cur);
      guard += 1;
    }
  }

  const kidsOf = new Map();
  for (const [id, p] of parentOf) {
    if (!kidsOf.has(p)) kidsOf.set(p, []);
    kidsOf.get(p).push(byId.get(id));
  }
  const roots = list.filter((it) => !parentOf.has(it[idKey]));

  return { list, byId, parentOf, kidsOf, roots, dropped };
}

/** 把元素平滑滚到可视区中央（若已在视口内则什么都不做） */
export function focusIntoView(el, container) {
  if (!el) return false;
  const box = (container || el.ownerDocument?.documentElement)?.getBoundingClientRect?.();
  const r = el.getBoundingClientRect();
  if (box && r.top >= box.top + 4 && r.bottom <= box.bottom - 4) return false;
  el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
  return true;
}
