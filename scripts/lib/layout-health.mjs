/**
 * 通用 UI 体检：可复用于任意教具页面的视觉不变量
 *  - 零重叠：可见文本叶子节点的包围盒两两不相交
 *  - 零隐身：文字与解析后的背景对比度 ≥ 2.8（拦截黑底黑字/白底白字）
 *  - 零截断：所有叶子节点在视口与其滚动容器内
 *  - 层级（Flow）：轨道在卡片之前绘制，卡片填充不透明
 *  - 弧线（Syntax）：修饰弧末端控制点 x === 终点 x（垂直入场）
 */

export const HEALTH_EXPR = `(() => {
  const vw = innerWidth, vh = innerHeight;
  const out = { overlaps: [], lowContrast: [], clipped: [], layer: null, arcs: [] };

  const parse = (c) => {
    const m = String(c).match(/-?\\d+(\\.\\d+)?/g);
    if (!m || m.length < 3) return null;
    return [Number(m[0]), Number(m[1]), Number(m[2])];
  };
  const lum = (rgb) => {
    const [r, g, b] = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const bgOf = (el) => {
    let n = el;
    while (n && n !== document.documentElement) {
      const c = getComputedStyle(n).backgroundColor;
      const a = c.startsWith('rgba') ? Number(c.split(',')[3]) : 1;
      if (c && c !== 'transparent' && a > 0.6) return c;
      n = n.parentElement;
    }
    return getComputedStyle(document.body).backgroundColor || 'rgb(255,255,255)';
  };

  const leaves = [...document.querySelectorAll('body *')].filter((el) => {
    if (el.closest('svg')) return false;
    if (el.childElementCount > 0) return false;
    if (!(el.textContent || '').trim()) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 4 || r.height < 4) return false;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    if (Number(cs.opacity) < 0.6) return false;
    return true;
  });

  const boxes = leaves.map((el) => ({ el, r: el.getBoundingClientRect() }));

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i].r, b = boxes[j].r;
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 2 && oy > 2) {
        out.overlaps.push({
          a: boxes[i].el.textContent.trim().slice(0, 10),
          b: boxes[j].el.textContent.trim().slice(0, 10),
          ox: Math.round(ox), oy: Math.round(oy),
        });
      }
    }
  }

  for (const { el, r } of boxes) {
    const cs = getComputedStyle(el);
    const fg = parse(cs.color);
    const bg = parse(bgOf(el));
    if (fg && bg) {
      const l1 = lum(fg), l2 = lum(bg);
      const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      if (ratio < 2.8) out.lowContrast.push({ t: el.textContent.trim().slice(0, 12), ratio: +ratio.toFixed(2) });
    }
    if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) {
      out.clipped.push({ t: el.textContent.trim().slice(0, 10), r: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
    }
  }

  /* Flow 层级：轨道必须在卡片之前 */
  const flow = document.querySelector('svg[aria-label="流程关系图"]');
  if (flow) {
    const kids = [...flow.children];
    const trackIdx = kids.findIndex((n) => n.tagName === 'path' && (n.getAttribute('stroke') === '#E5E5EA'));
    const cardIdx = kids.findIndex((n) => n.tagName === 'g' && n.classList.contains('lw-node'));
    const opaque = [...flow.querySelectorAll('g.lw-node rect')].every((r) => {
      const f = r.getAttribute('fill') || '';
      return f === 'var(--surface)' || f === 'var(--accent-weak)' || f === '#fff' || f === '#ffffff';
    });
    out.layer = { trackIdx, cardIdx, trackBeforeCard: trackIdx >= 0 && cardIdx > trackIdx, opaque };
  }

  /* Syntax 弧线：末端垂直入场（只检查主白卡内的教学弧线；
     Dock / 侧栏图标属于装饰性圆角路径，不参与「弧线入场」判定） */
  for (const path of document.querySelectorAll('[data-stage-card] svg path')) {
    const d = path.getAttribute('d') || '';
    const m = d.match(/C\\s*([-\\d.]+)[ ,]([-\\d.]+)[ ,]([-\\d.]+)[ ,]([-\\d.]+)[ ,]([-\\d.]+)[ ,]([-\\d.]+)/);
    if (!m) continue;
    const cp2x = Number(m[3]);
    const ex = Number(m[5]);
    if (Math.abs(cp2x - ex) > 0.6) out.arcs.push({ cp2x, ex, dx: +(cp2x - ex).toFixed(2) });
  }

  /* 卡内子元素零碰撞 + 主讲字号 */
  out.cardCollisions = [];
  out.smallCards = [];
  const cards = [...document.querySelectorAll('svg[aria-label="流程关系图"] g.lw-node, [data-tree-id] > button')];
  for (const c of cards) {
    const leaves = [...c.querySelectorAll('text, span')].filter((el) => (el.textContent || '').trim() && !el.querySelector('*'));
    if (leaves.length < 2) continue;
    const rs = leaves.map((el) => ({ el, r: el.getBoundingClientRect() }));
    for (let i = 0; i < rs.length; i += 1) {
      for (let j = i + 1; j < rs.length; j += 1) {
        const a = rs[i].r, b = rs[j].r;
        const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (ox > 1 && oy > 1) {
          out.cardCollisions.push({
            card: c.textContent.trim().slice(0, 8),
            a: leaves[i].textContent.trim().slice(0, 8),
            b: leaves[j].textContent.trim().slice(0, 8),
            ox: +ox.toFixed(1), oy: +oy.toFixed(1),
          });
        }
      }
    }
    const maxFs = Math.max(...leaves.map((el) => parseFloat(getComputedStyle(el).fontSize) || 0));
    if (maxFs < 18) out.smallCards.push({ card: c.textContent.trim().slice(0, 10), fs: maxFs });
  }

  /* 主舞台核心内容饱满度 */
  out.density = null;
  const stage = document.querySelector('section.card');
  const coreEls = [...document.querySelectorAll('g.lw-node, [data-tree-id], [data-year]')];
  if (stage && coreEls.length) {
    const sr = stage.getBoundingClientRect();
    let l = 1e9, t = 1e9, r = -1e9, b = -1e9;
    for (const el of coreEls) {
      const q = el.getBoundingClientRect();
      if (q.width < 1) continue;
      l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    }
    if (r > l) out.density = { ratio: +((r - l) / sr.width).toFixed(3), coreW: Math.round(r - l), stageW: Math.round(sr.width) };
  }

  return JSON.stringify(out);
})()`;

export function checkHealth(raw, assert, tag) {
  const h = JSON.parse(raw);
  assert(h.overlaps.length === 0, `[${tag}] 零重叠：无可见文本相交`, h.overlaps.slice(0, 3));
  assert(h.lowContrast.length === 0, `[${tag}] 零隐身：文字对比度均 ≥2.8`, h.lowContrast.slice(0, 3));
  assert(h.clipped.length === 0, `[${tag}] 零截断：元素均在视口内`, h.clipped.slice(0, 3));
  if (h.layer) {
    assert(h.layer.trackBeforeCard, `[${tag}] 层级：轨道先于卡片绘制`, h.layer);
    assert(h.layer.opaque, `[${tag}] 层级：卡片填充不透明`, h.layer);
  }
  assert(h.arcs.length === 0, `[${tag}] 弧线垂直入场（cp2.x === endX）`, h.arcs.slice(0, 2));
  assert(h.cardCollisions.length === 0, `[${tag}] 卡内子元素零碰撞（序号/标题/副标）`, h.cardCollisions.slice(0, 3));
  assert(h.smallCards.length === 0, `[${tag}] 主讲卡片字号 ≥18px`, h.smallCards.slice(0, 3));
  if (h.density) assert(h.density.ratio >= 0.48, `[${tag}] 核心内容宽度占舞台 ≥48%`, h.density);
  return h;
}
