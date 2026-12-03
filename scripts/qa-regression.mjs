#!/usr/bin/env node
/**
 * LiveWidget 永久回归验收（Edge + CDP）
 *
 *   npm run qa
 *
 * 覆盖：
 *  1) 往返切页压力路径（苏轼→折射→细胞→单位圆→苏轼）
 *  2) 切回后的曲线硬几何断言（左右各留 ≥8px）
 *  3) 深浅色往返复测
 *  4) 生物页：双细胞间距 / 按钮矩阵一致性 / 禁用态 / 选中回退
 *  5) 批注：工具条 / 穿透 / 清空 / 撤销
 *  6) 批注落点 **像素级命中**：1920×1080(1x)、1280×720、1920×1080@1.5dpr 各跑一遍，
 *     并验证窗口缩放后旧笔迹仍贴合原位置
 *
 * 任一断言不通过 → 打印全部失败项并以退出码 1 结束。
 */
import { readFileSync, existsSync } from 'node:fs';
import { connect, openPage, goto, screenshot, evaluate, click, drag } from './cdp.mjs';
import { HEALTH_EXPR, checkHealth } from './lib/layout-health.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const SHOTS = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';

const failures = [];
const logs = [];
const consoleIssues = [];
const assert = (cond, msg, detail) => {
  logs.push({ ok: !!cond, msg, detail });
  if (!cond) failures.push(`${msg}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`);
};

const cdp = await connect();
cdp.on('Runtime.exceptionThrown', (p) => consoleIssues.push('exception: ' + (p?.exceptionDetails?.text || '')));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') {
    consoleIssues.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
  }
});

const page = await openPage(cdp);
const J = async (expr, p = page) => JSON.parse(await evaluate(p, expr));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitTitle(text, p = page, timeout = 8000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const t = await evaluate(p, `document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : ''`);
    if (t === text) return true;
    await sleep(120);
  }
  return false;
}

const centerOf = async (selector, p = page) =>
  J(
    `(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return 'null';
      const r = el.getBoundingClientRect();
      return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
    })()`,
    p,
  );

async function clickAt(selector, p = page) {
  const pos = await centerOf(selector, p);
  if (!pos) throw new Error(`找不到元素：${selector}`);
  await click(p, pos.x, pos.y);
}

async function clickByText(text, { nth = 0 } = {}) {
  const pos = await J(`(() => {
    const els = [...document.querySelectorAll('button')].filter((b) => b.textContent.includes(${JSON.stringify(text)}));
    const el = els[${nth}];
    if (!el) return 'null';
    const r = el.getBoundingClientRect();
    return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
  })()`);
  if (!pos) throw new Error(`找不到按钮：${text}`);
  await click(page, pos.x, pos.y);
}

const PRESET_BY_TITLE = {
  '苏轼行迹与情绪图谱': 'sushi',
  '光的折射与全反射': 'refraction',
  '真核细胞交互解剖台': 'cell',
  '单位圆与三角函数': 'unitcircle',
};

/** 新版外壳：教具页没有侧栏也没有预设胶囊，切换走「返回首页 → 点推荐卡」这条真实路径 */
async function switchPreset(title, p = page) {
  const key = PRESET_BY_TITLE[title];
  if (!key) throw new Error(`未知预设：${title}`);
  const back = await J(
    `(() => { const b = document.querySelector('[data-testid="dock-back"]'); if (!b) return 'null';
      const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`,
    p,
  );
  if (back) {
    await click(p, back.x, back.y);
    await sleep(320);
  }
  const pos = await J(
    `(() => { const b = document.querySelector('[data-showcase="${key}"]'); if (!b) return 'null';
      const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`,
    p,
  );
  // 首页只放 4 张引擎卡；其余教具（如单位圆）走深链，等价于用户从广场/收藏打开
  if (!pos) {
    await goto(p, `${BASE}?preset=${key}`, 1200);
    if (!(await waitTitle(title, p))) throw new Error(`切换模板失败（深链）：${title}`);
    await sleep(280);
    return;
  }
  await click(p, pos.x, pos.y);
  if (!(await waitTitle(title, p))) throw new Error(`切换模板失败：${title}`);
  await sleep(280);
}

/** 主题切换已移入首页侧栏（设计稿 02 的教具页无侧栏），因此往返一次首页 */
async function setTheme(target, p = page) {
  const back = await J(
    `(() => { const b = document.querySelector('[data-testid="dock-back"]'); if (!b) return 'null';
      const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`,
    p,
  );
  if (back) {
    await click(p, back.x, back.y);
    await sleep(320);
  }
  const pos = await J(
    `(() => { const b = document.querySelector('[data-theme-set="${target}"]'); if (!b) return 'null';
      const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`,
    p,
  );
  if (!pos) throw new Error('找不到主题切换');
  await click(p, pos.x, pos.y);
  await sleep(380);
  await switchPreset('苏轼行迹与情绪图谱', p);
}

const globalScroll = () =>
  J(`JSON.stringify({ sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth, ih: innerHeight, iw: innerWidth })`);

/* ══════════ 0. 首页外壳 ══════════ */
await goto(page, BASE, 1400);
const home = await J(`(() => {
  const r = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
  return JSON.stringify({
    view: document.querySelector('[data-view]')?.getAttribute('data-view'),
    sidebar: r('[data-sidebar]'),
    cards: document.querySelectorAll('[data-showcase]').length,
    prompt: r('[data-prompt-bar="home"]'),
    dock: r('[data-dock]'),
    title: document.querySelector('h1')?.textContent.trim(),
  });
})()`);
assert(home.view === 'home', '默认进入首页', home.view);
assert(home.sidebar && home.sidebar.w === 240, '首页左侧导航栏宽 240（贴边固定宽）', home.sidebar);
assert(home.cards === 4, '首页 4 张推荐教具卡', home.cards);
assert(home.prompt && home.prompt.w > 800, '首页输入条随容器流式拉伸（>800）', home.prompt);
assert(!home.dock, '首页不出现教具页 Dock', home.dock);

/* ══════════ 1. 往返切页压力路径 ══════════ */
await switchPreset('苏轼行迹与情绪图谱');
await waitTitle('苏轼行迹与情绪图谱');
for (const title of ['光的折射与全反射', '真核细胞交互解剖台', '单位圆与三角函数', '苏轼行迹与情绪图谱']) {
  await switchPreset(title);
}
assert(true, '往返切页路径完整（4 次切换后回到苏轼页）');

/* ══════════ 2. 切回苏轼页后的硬几何断言 ══════════ */
async function curveGeometry() {
  return J(`(() => {
    const c = document.querySelector('[data-curve]');
    const cb = c.getBoundingClientRect();
    const labels = [...document.querySelectorAll('[data-year]')].map((el) => {
      const r = el.getBoundingClientRect();
      return { year: el.textContent.trim(), left: +r.left.toFixed(1), right: +r.right.toFixed(1) };
    });
    const dots = [...document.querySelectorAll('[aria-label^="跳到"] > span')].map((el) => {
      const r = el.getBoundingClientRect();
      return { left: +r.left.toFixed(1), right: +r.right.toFixed(1) };
    });
    const inside = (r) => r.left >= cb.left + 8 - 0.5 && r.right <= cb.right - 8 + 0.5;
    return JSON.stringify({
      container: { left: +cb.left.toFixed(1), right: +cb.right.toFixed(1) },
      labels, dots,
      labelsOk: labels.every(inside),
      dotsOk: dots.every(inside),
      count: labels.length,
      years: labels.map((l) => l.year)
    });
  })()`);
}

const g1 = await curveGeometry();
assert(g1.count === 6, '切回苏轼页后 6 个年份标签齐全', g1.years);
assert(g1.labelsOk, '年份标签全部落在容器内（左右各留 ≥8px）', g1);
assert(g1.dotsOk, '节点圆点全部落在容器内（左右各留 ≥8px）');
assert(g1.years.includes('1100'), '末节点 1100 未被截断');
checkHealth(await evaluate(page, HEALTH_EXPR), assert, 'sushi');
await screenshot(page, `${SHOTS}/qa-sushi-return.png`);

/* ══════════ 3. 深浅色往返后复测 ══════════ */
await setTheme('board');
assert(await evaluate(page, `!!document.querySelector('[data-theme="board"]')`), '切换到暖黑板深色模式');
await setTheme('paper');
assert(await evaluate(page, `!!document.querySelector('[data-theme="paper"]')`), '切回纸感浅色模式');
const g2 = await curveGeometry();
assert(g2.labelsOk && g2.dotsOk, '深浅色往返后几何仍然正确', g2);

/* ══════════ 4. 生物页：几何 + 统一按钮矩阵 ══════════ */
await switchPreset('真核细胞交互解剖台');
let compareOn = await evaluate(page, `!!document.querySelector('svg[aria-label="植物细胞"]')`);
if (!compareOn) {
  await clickByText('对比模式');
  await sleep(520);
  compareOn = await evaluate(page, `!!document.querySelector('svg[aria-label="植物细胞"]')`);
}
assert(compareOn, '已进入对比模式（双细胞视口存在）');

const compare = await J(`(() => {
  const a = document.querySelector('svg[aria-label="动物细胞"] > g').getBoundingClientRect();
  const b = document.querySelector('svg[aria-label="植物细胞"] > g').getBoundingClientRect();
  return JSON.stringify({ gap: +(b.left - a.right).toFixed(1) });
})()`);
assert(compare.gap >= 32, '对比模式两细胞间距 ≥ 32px', compare);

const matrix = await J(`(() => {
  const btns = [...document.querySelectorAll('aside button')];
  return JSON.stringify(btns.map((b) => {
    const cs = getComputedStyle(b);
    const dots = b.querySelector('span[aria-hidden="true"]');
    return {
      name: b.textContent.trim(),
      bg: cs.backgroundColor,
      borderStyle: cs.borderTopStyle,
      borderColor: cs.borderTopColor,
      borderWidth: cs.borderTopWidth,
      selected: b.getAttribute('aria-pressed') === 'true',
      disabled: b.disabled,
      dotCount: dots ? dots.children.length : 0,
      hasBadge: b.textContent.includes('仅植物')
    };
  }));
})()`);
assert(matrix.length === 8, '结构按钮共 8 个', matrix.length);
const unselected = matrix.filter((b) => !b.selected);
const bgs = [...new Set(unselected.map((b) => b.bg))];
const borders = [...new Set(unselected.map((b) => `${b.borderStyle}|${b.borderColor}|${b.borderWidth}`))];
assert(unselected.length === 7, '未选中项 7 个', unselected.length);
assert(bgs.length === 1, '未选中按钮底色完全一致', bgs);
assert(borders.length === 1, '未选中按钮描边完全一致', borders);
assert(unselected[0].borderStyle === 'solid', '描边为实线（虚线已移除）', unselected[0].borderStyle);
assert(matrix.every((b) => !b.hasBadge), '已移除「仅植物」角标');
assert(matrix.every((b) => b.dotCount === 2), '每个按钮都常驻前置双微点');
assert(matrix.find((b) => b.selected).dotCount === 2, '选中项同样保留前置微点');
checkHealth(await evaluate(page, HEALTH_EXPR), assert, 'cell');
await screenshot(page, `${SHOTS}/qa-cell-matrix.png`);

await clickByText('细胞壁');
await sleep(420);
assert((await evaluate(page, `document.querySelector('[data-structure-name]').textContent.trim()`)) === '细胞壁', '植物模式下可选中细胞壁');

await clickByText('动物细胞');
await sleep(620);
const animal = await J(`(() => {
  const btns = [...document.querySelectorAll('aside button')];
  const last3 = btns.slice(-3).map((b) => ({ name: b.textContent.trim(), disabled: b.disabled, cursor: getComputedStyle(b).cursor }));
  return JSON.stringify({
    last3,
    current: document.querySelector('[data-structure-name]').textContent.trim(),
    plantGone: !document.querySelector('svg[aria-label="植物细胞"]'),
    allDisabled: last3.every((b) => b.disabled),
    anyEnabled: btns.slice(0, 5).some((b) => b.disabled)
  });
})()`);
assert(animal.plantGone, '已切到动物细胞单物种模式');
assert(animal.allDisabled, '后 3 项全部 disabled', animal.last3);
assert(!animal.anyEnabled, '前 5 项仍可点击');
assert(animal.last3.every((b) => b.cursor === 'not-allowed'), '禁用项 cursor: not-allowed');
assert(animal.current === '细胞膜', '选中植物特有结构后切模式 → 自动回退到细胞膜', animal.current);

/* ══════════ 5. 批注行为（当前页） ══════════ */
await clickAt('[aria-label="批注"]');
await sleep(460);

const toolbar = await J(`(() => {
  const t = document.querySelector('[data-annotation-toolbar]');
  if (!t) return 'null';
  const r = t.getBoundingClientRect();
  return JSON.stringify({
    inks: t.querySelectorAll('[data-ink]').length,
    undo: !!t.querySelector('[data-tool="undo"]'),
    clear: !!t.querySelector('[data-tool="clear"]'),
    done: !!t.querySelector('[data-tool="done"]'),
    insideViewport: r.top > 0 && r.bottom < innerHeight
  });
})()`);
assert(toolbar, '批注工具条出现');
assert(toolbar && toolbar.inks === 3, '工具条提供 3 个笔色');
assert(toolbar && toolbar.undo && toolbar.clear && toolbar.done, '工具条包含撤销/清空/完成');
assert(toolbar && toolbar.insideViewport, '工具条完整落在视口内');

const canvasInfo = (p = page) =>
  J(
    `(() => {
      const c = document.querySelector('[data-annotation-canvas]');
      if (!c) return 'null';
      const rect = c.getBoundingClientRect();
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let ink = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 0) ink += 1;
      return JSON.stringify({
        w: c.width, h: c.height, ink,
        rectW: +rect.width.toFixed(1), rectH: +rect.height.toFixed(1),
        dpr: +(window.devicePixelRatio || 1).toFixed(2),
        backingMatchesRect: c.width === Math.round(rect.width * (window.devicePixelRatio || 1)),
        pointerEvents: getComputedStyle(c).pointerEvents,
        touchAction: getComputedStyle(c).touchAction
      });
    })()`,
    p,
  );

const beforeInk = await canvasInfo();
assert(beforeInk, '批注层 canvas 存在');
assert(beforeInk && beforeInk.ink === 0, '初始无笔迹');
assert(beforeInk && beforeInk.pointerEvents === 'auto', '批注模式下 canvas 捕获指针');
assert(beforeInk && beforeInk.touchAction === 'none', 'canvas 设置 touch-action: none');

const legacy = await evaluate(page, `document.querySelectorAll('[title^="批注 "]').length`);
assert(legacy === 0, '旧版落点标注 DOM 已移除', legacy);

await drag(page, { x: 620, y: 300 }, { x: 1180, y: 470 }, 26);
await sleep(460);
const afterInk = await canvasInfo();
assert(afterInk && afterInk.ink > 300, '拖拽后在 canvas 上留下有效像素', afterInk && { ink: afterInk.ink });
await screenshot(page, `${SHOTS}/qa-annotation.png`);

await clickAt('[data-tool="done"]');
await sleep(460);
const afterDone = await canvasInfo();
assert(afterDone && afterDone.ink >= afterInk.ink * 0.9, '结束批注后笔迹仍然保留');
assert(afterDone && afterDone.pointerEvents === 'none', '结束批注后 canvas 事件穿透');
assert(await evaluate(page, `!document.querySelector('[data-annotation-toolbar]')`), '结束批注后工具条收起');

await clickAt('[aria-label="批注"]');
await sleep(380);
await clickAt('[data-tool="clear"]');
await sleep(380);
assert((await canvasInfo()).ink === 0, '清空笔迹后画布像素归零');

await drag(page, { x: 700, y: 320 }, { x: 900, y: 420 }, 12);
await sleep(320);
const one = await canvasInfo();
await clickAt('[data-tool="undo"]');
await sleep(340);
const undone = await canvasInfo();
assert(one.ink > 0 && undone.ink === 0, '撤销一笔移除最后一笔', { before: one.ink, after: undone.ink });
await clickAt('[data-tool="done"]');
await sleep(240);

/* ══════════ 6. 批注落点像素级命中（多缩放） ══════════ */

/** 在指定 viewport/dpr 下画一笔，并采样 M/B/偏移点；返回误差指标 */
async function hitTest({ label, width, height, dpr = 1, expectLetters = true }) {
  const p = await openPage(cdp, { width, height, dpr });
  try {
    await goto(p, `${BASE}?preset=sushi`, 1300);
    const enabled = await evaluate(p, `!!document.querySelector('[data-annotation-canvas]')`);
    if (!enabled) throw new Error('canvas 未挂载');
    await clickAt('[aria-label="批注"]', p);
    await sleep(480);

    const rect = await J(
      `(() => { const r = document.querySelector('[data-annotation-canvas]').getBoundingClientRect();
        return JSON.stringify({ left: r.left, top: r.top, w: r.width, h: r.height }); })()`,
      p,
    );
    const inside = (x, y) => x > rect.left + 24 && x < rect.left + rect.w - 24 && y > rect.top + 24 && y < rect.top + rect.h - 24;
    let A;
    let B;
    if (expectLetters && inside(500, 400) && inside(900, 600)) {
      A = { x: 500, y: 400 };
      B = { x: 900, y: 600 };
    } else {
      A = { x: rect.left + rect.w * 0.26, y: rect.top + rect.h * 0.3 };
      B = { x: rect.left + rect.w * 0.7, y: rect.top + rect.h * 0.64 };
    }

    await drag(p, A, B, 30);
    await sleep(460);

    const probe = await J(
      `(() => {
        const c = document.querySelector('[data-annotation-canvas]');
        const rect = c.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const ctx = c.getContext('2d');
        const W = c.width, H = c.height;
        const data = ctx.getImageData(0, 0, W, H).data;
        const alphaAt = (x, y) => {
          const xi = Math.round(x), yi = Math.round(y);
          if (xi < 0 || yi < 0 || xi >= W || yi >= H) return 0;
          return data[(yi * W + xi) * 4 + 3];
        };
        const maxAlpha = (x, y, r) => {
          let m = 0;
          for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) m = Math.max(m, alphaAt(x + dx, y + dy));
          return m;
        };
        const toDev = (v) => ({ x: (v.x - rect.left) * dpr, y: (v.y - rect.top) * dpr });
        const A = toDev(${JSON.stringify(A)});
        const B = toDev(${JSON.stringify(B)});
        const M = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
        const dx = B.x - A.x, dy = B.y - A.y;
        const len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;

        let sw = 0, st = 0;
        for (let t = -12; t <= 12; t += 1) {
          const a = maxAlpha(M.x + nx * t, M.y + ny * t, 1);
          if (a > 100) { sw += a; st += a * t; }
        }
        const offsetDev = sw ? st / sw : null;
        const offPt = { x: M.x + nx * 60 * dpr, y: M.y + ny * 60 * dpr };

        return JSON.stringify({
          dpr: +dpr.toFixed(2),
          rect: { left: +rect.left.toFixed(1), top: +rect.top.toFixed(1), w: +rect.width.toFixed(1), h: +rect.height.toFixed(1) },
          backing: { w: W, h: H },
          backingMatchesRect: W === Math.round(rect.width * dpr) && H === Math.round(rect.height * dpr),
          A, B, M,
          alphaM: maxAlpha(M.x, M.y, 4),
          alphaB: maxAlpha(B.x, B.y, 4),
          alphaA: maxAlpha(A.x, A.y, 4),
          alphaOff: maxAlpha(offPt.x, offPt.y, 1),
          offsetDev,
          offsetCss: offsetDev === null ? null : +(offsetDev / dpr).toFixed(2)
        });
      })()`,
      p,
    );

    const tag = `${label}`;
    assert(probe.backingMatchesRect, `[${tag}] 后备缓冲区 = 可视尺寸 × dpr`, { backing: probe.backing, rect: probe.rect, dpr: probe.dpr });
    assert(probe.alphaM > 100, `[${tag}] 中点 M 命中笔迹（alpha>100）`, { alpha: probe.alphaM });
    assert(probe.alphaB > 100, `[${tag}] 终点 B 命中笔迹（alpha>100）`, { alpha: probe.alphaB });
    assert(probe.alphaA > 100, `[${tag}] 起点 A 命中笔迹（alpha>100）`, { alpha: probe.alphaA });
    assert(probe.alphaOff === 0, `[${tag}] 偏离直线 60px 处为空（alpha=0）`, { alpha: probe.alphaOff });
    assert(probe.offsetCss !== null && Math.abs(probe.offsetCss) <= 2, `[${tag}] 笔迹横向偏差 ≤2px`, {
      offsetCss: probe.offsetCss,
    });

    return { p, probe, A, B, label };
  } catch (e) {
    assert(false, `[${label}] 命中测试执行失败：${e.message}`);
    try {
      await p.send('Target.closeTarget', { targetId: p.targetId });
    } catch {
      /* ignore */
    }
    return null;
  }
}

const hit1920 = await hitTest({ label: '1920×1080 dpr1', width: 1920, height: 1080, dpr: 1 });
if (hit1920) {
  await screenshot(hit1920.p, `${SHOTS}/qa-hit-1920.png`);
  try {
    await hit1920.p.send('Target.closeTarget', { targetId: hit1920.p.targetId });
  } catch {
    /* ignore */
  }
}

const hit1280 = await hitTest({ label: '1280×720 dpr1', width: 1280, height: 720, dpr: 1 });
if (hit1280) {
  await screenshot(hit1280.p, `${SHOTS}/qa-hit-1280.png`);
  try {
    await hit1280.p.send('Target.closeTarget', { targetId: hit1280.p.targetId });
  } catch {
    /* ignore */
  }
}

const hit15 = await hitTest({ label: '1920×1080 dpr1.5', width: 1920, height: 1080, dpr: 1.5 });
if (hit15) {
  await screenshot(hit15.p, `${SHOTS}/qa-hit-dpr15.png`);
  try {
    await hit15.p.send('Target.closeTarget', { targetId: hit15.p.targetId });
  } catch {
    /* ignore */
  }
}

/* ── 6b. 缩放后旧笔迹不变形（这是本轮 Bug 的原始场景） ── */
const resizeTest = await hitTest({ label: '缩放前基准', width: 1920, height: 1080, dpr: 1 });
if (resizeTest) {
  const p = resizeTest.p;
  const normA = await J(
    `(() => {
      const c = document.querySelector('[data-annotation-canvas]');
      const r = c.getBoundingClientRect();
      return JSON.stringify({
        ax: (${resizeTest.A.x} - r.left) / r.width, ay: (${resizeTest.A.y} - r.top) / r.height,
        bx: (${resizeTest.B.x} - r.left) / r.width, by: (${resizeTest.B.y} - r.top) / r.height
      });
    })()`,
    p,
  );

  await p.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await sleep(1100); // 等 React 重算 scale + canvas 重新 fit

  const after = await J(
    `(() => {
      const c = document.querySelector('[data-annotation-canvas]');
      const rect = c.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const ctx = c.getContext('2d');
      const W = c.width, H = c.height;
      const data = ctx.getImageData(0, 0, W, H).data;
      const maxAlpha = (x, y, r) => {
        let m = 0;
        for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
          const xi = Math.round(x + dx), yi = Math.round(y + dy);
          if (xi < 0 || yi < 0 || xi >= W || yi >= H) continue;
          m = Math.max(m, data[(yi * W + xi) * 4 + 3]);
        }
        return m;
      };
      const px = (nx, ny) => ({ x: nx * rect.width * dpr, y: ny * rect.height * dpr });
      const mid = { nx: (${normA.ax} + ${normA.bx}) / 2, ny: (${normA.ay} + ${normA.by}) / 2 };
      const m = px(mid.nx, mid.ny);
      return JSON.stringify({
        dpr: +dpr.toFixed(2),
        backing: { w: W, h: H },
        backingMatchesRect: W === Math.round(rect.width * dpr) && H === Math.round(rect.height * dpr),
        alphaMid: maxAlpha(m.x, m.y, 5),
        alphaEnd: maxAlpha(px(${normA.bx}, ${normA.by}).x, px(${normA.bx}, ${normA.by}).y, 5)
      });
    })()`,
    p,
  );

  assert(after.backingMatchesRect, '[缩放后] 后备缓冲区已跟随可视尺寸重建', after);
  assert(after.alphaMid > 100, '[缩放后] 原笔迹仍贴合同一相对位置（中点）', after);
  assert(after.alphaEnd > 100, '[缩放后] 原笔迹终点仍贴合', after);
  await screenshot(p, `${SHOTS}/qa-hit-resized.png`);
  try {
    await p.send('Target.closeTarget', { targetId: p.targetId });
  } catch {
    /* ignore */
  }
}

/* ══════════ 6b. 通用 UI 体检（flow / syntax） ══════════ */
const GEN = 'D:/agent工作区/livewidget-sandbox/docs/generated';

async function injectWidget(widget) {
  const titleNow = () => evaluate(page, `document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : ''`);
  /* 弹层动画期间按钮位置会移动，点到空处就会静默失败；
     这里等坐标连续两帧不变再点，并在标题未变化时重试一次 */
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await goto(page, `${BASE}?preset=sushi&json=1`, 1000);
    await sleep(360);
    await evaluate(
      page,
      `(() => { const ta=document.querySelector('textarea'); if (!ta) return;
        const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
        set.call(ta, ${JSON.stringify(JSON.stringify(widget))}); ta.dispatchEvent(new Event('input',{bubbles:true})); })()`,
    );
    let last = null;
    for (let i = 0; i < 14; i += 1) {
      const p = await J(`(() => {
        const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('校验并渲染'));
        if (!b) return 'null';
        const r = b.getBoundingClientRect();
        return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
      })()`);
      if (!p) break;
      if (last && Math.abs(p.x - last.x) < 0.5 && Math.abs(p.y - last.y) < 0.5) {
        await click(page, p.x, p.y);
        break;
      }
      last = p;
      await sleep(80);
    }
    await sleep(900);
    const t = await titleNow();
    if (t === widget.meta.title) return t;
  }
  return titleNow();
}

for (const key of ['heart', 'syntax']) {
  const file = `${GEN}/${key}.json`;
  if (!existsSync(file)) {
    assert(false, `[${key}] 缺少已生成的 JSON`);
    continue;
  }
  const widget = JSON.parse(readFileSync(file, 'utf8'));
  const title = await injectWidget(widget);
  assert(title === widget.meta.title, `[${key}] 注入并渲染`, title);
  await sleep(400);
  checkHealth(await evaluate(page, HEALTH_EXPR), assert, key);
  await screenshot(page, `${SHOTS}/qa-health-${key}.png`);
}


/* ══════════ 8. 对抗门禁：图结构唯一性（后端归一 + 前端渲染守卫） ══════════ */
const dirtySyntax = {
  schemaVersion: '1.0',
  template: 'AnatomyBlockStage',
  meta: { title: '脏数据句法', subject: '英语', accent: 'terracotta', grade: '高中' },
  pedagogy: { keyPoint: '对抗夹具：重复 id / 主干父节点冲突 / 自环 / 悬空父', misconceptions: ['无'], variables: ['无'] },
  caption: { text: '对抗夹具', tone: 'insight' },
  data: {
    kind: 'syntax',
    sentence: 'A B C D',
    blocks: [
      { id: 'a', text: 'A', role: '主语', main: true },
      { id: 'a', text: 'A-dup', role: '主语', main: true },
      { id: 'b', text: 'B', role: '定语从句', main: true, linkTo: 'a', linkLabel: '修饰' },
      { id: 'c', text: 'C', role: '并列', main: true, linkTo: 'c' },
      { id: 'd', text: 'D', role: '补充', main: false, linkTo: 'zzz' },
    ],
    roles: [{ id: 's', label: '主语' }],
  },
};

const schema = JSON.parse(readFileSync(new URL('../skill/schema.json', import.meta.url), 'utf8'));
const { validateAndRepair } = await import('../server/livewidget.mjs');
const backend = validateAndRepair(JSON.parse(JSON.stringify(dirtySyntax)), schema);
const cleaned = (backend.widget && backend.widget.data && backend.widget.data.blocks) || [];
assert(cleaned.length === 4, '[对抗1] 后端去重：5 块 → 4 块', cleaned.map((b) => b.id));
assert(new Set(cleaned.map((b) => b.id)).size === cleaned.length, '[对抗1] 后端 id 全局唯一');
assert(cleaned.find((b) => b.id === 'b')?.main !== true, '[对抗1] 有父节点的块被剥离 main');
assert(!('linkTo' in (cleaned.find((b) => b.id === 'c') || {})), '[对抗1] 自环 linkTo 被切断');

await injectWidget(dirtySyntax);
const dedupeDom = await J(`(() => {
  const tree = [...document.querySelectorAll('[data-tree-id]')].map((el) => el.getAttribute('data-tree-id'));
  const strip = [...document.querySelectorAll('[data-block-id]')].map((el) => el.getAttribute('data-block-id'));
  return JSON.stringify({ tree, strip });
})()`);
assert(dedupeDom.tree.length === new Set(dedupeDom.tree).size, '[对抗1] 画布节点 id 唯一（无重复卡片）', dedupeDom.tree);
assert(dedupeDom.strip.length === new Set(dedupeDom.strip).size, '[对抗1] 原句条 id 唯一（无重复词块）', dedupeDom.strip);

/* ══════════ 9. 对抗门禁：刻度轴「三点一线 + 端点闭合」全节点扫描 ══════════ */
await goto(page, `${BASE}?preset=sushi`, 1200);
const axisGeometry = async (idx) => {
  await evaluate(
    page,
    `(() => { const el = document.querySelector('.lw-axis__input'); if (!el) return;
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(el, '${idx}'); el.dispatchEvent(new Event('input', { bubbles: true })); })()`,
  );
  await sleep(260);
  return J(`(() => {
    const mid = (r) => r.left + r.width / 2;
    const thumb = document.querySelector('[data-tl-thumb]');
    const tick = document.querySelector('[data-tl-tick][data-on="true"]');
    const label = document.querySelector('[data-tl-label][data-active="true"]') || document.querySelectorAll('[data-tl-label]')[${idx}];
    const allTicks = [...document.querySelectorAll('[data-tl-tick]')].map((e) => mid(e.getBoundingClientRect()));
    const labels = [...document.querySelectorAll('[data-tl-label]')].map((e) => e.getBoundingClientRect());
    const track = document.querySelector('[data-tl-track]').getBoundingClientRect();
    const wrap = document.querySelector('.lw-axis').getBoundingClientRect();
    if (!thumb || !tick || !label) return 'null';
    return JSON.stringify({
      thumbTick: +Math.abs(mid(thumb.getBoundingClientRect()) - mid(tick.getBoundingClientRect())).toFixed(2),
      tickLabel: +Math.abs(mid(tick.getBoundingClientRect()) - mid(label.getBoundingClientRect())).toFixed(2),
      allTickLabel: allTicks.map((t, i) => +Math.abs(t - mid(labels[i])).toFixed(2)),
      trackLeftGap: +Math.abs(track.left - allTicks[0]).toFixed(2),
      trackRightGap: +Math.abs(track.right - allTicks[allTicks.length - 1]).toFixed(2),
      labelsInside: labels.every((r) => r.left >= wrap.left - 0.5 && r.right <= wrap.right + 0.5),
    });
  })()`);
};

const nodeCount = await evaluate(page, `document.querySelectorAll('[data-tl-tick]').length`);
for (let i = 0; i < Number(nodeCount); i += 1) {
  const g = await axisGeometry(i);
  assert(g !== null && g.thumbTick <= 1.5, `[对抗2] 第 ${i + 1}/${nodeCount} 个节点：滑块圆心 ↔ 激活刻度同心`, g && g.thumbTick);
  assert(g !== null && g.tickLabel <= 1.5, `[对抗2] 第 ${i + 1}/${nodeCount} 个节点：刻度 ↔ 下方文字中心对齐`, g && g.tickLabel);
  assert(g !== null && g.allTickLabel.every((d) => d <= 1.5), `[对抗2] 第 ${i + 1}/${nodeCount} 个节点：全刻度与全文字一一对齐`, g && g.allTickLabel);
  assert(g !== null && g.trackLeftGap <= 2 && g.trackRightGap <= 2, `[对抗2] 第 ${i + 1}/${nodeCount} 个节点：轨道端点与首尾刻度闭合（无线头）`, g && { l: g.trackLeftGap, r: g.trackRightGap });
  assert(g !== null && g.labelsInside, `[对抗2] 第 ${i + 1}/${nodeCount} 个节点：首尾文字不越出轴容器`, g && g.labelsInside);
}

/* ══════════ 10. 对抗门禁：跨学科零硬编码（历史时间轴不得出现「情绪」） ══════════ */
const hist = await J(`(async () => {
  const r = await fetch('/docs/generated/semicolonial.json');
  if (!r.ok) return JSON.stringify({ ok: false });
  const w = await r.json();
  window.__LW_LIBRARY__.open(w);
  return JSON.stringify({ ok: true, label: w.data.curveLabel });
})()`);
await sleep(1200);
const histText = await evaluate(page, `document.body.innerText`);
assert(hist.ok, '[对抗3] 历史时间轴夹具可加载');
assert(!histText.includes('情绪'), '[对抗3] 非文学主题页面不残留「情绪」文案');
assert(histText.includes(hist.label || '半殖民地程度'), `[对抗3] 指标名动态绑定（${hist.label || '半殖民地程度'}）`);

/* ══════════ 11. 对抗门禁：全 6 引擎横向溢出扫描 ══════════ */
const OVERFLOW_SCAN = `(() => {
  const stage = document.querySelector('[data-stage-card]');
  if (!stage) return JSON.stringify({ err: 'no stage' });
  const bad = [];
  stage.querySelectorAll('*').forEach((el) => {
    if (el.closest('svg')) return;
    const t = (el.textContent || '').trim();
    if (!t || t.length > 160) return;
    if (el.childElementCount > 0) return;
    const over = el.scrollWidth - el.clientWidth;
    if (over > 1) bad.push({ t: t.slice(0, 24), over });
  });
  const aside = stage.querySelector('aside');
  const clipped = aside ? aside.scrollHeight - aside.clientHeight : 0;
  return JSON.stringify({ bad: bad.slice(0, 5), asideClip: clipped });
})()`;
const sixEngines = [
  { name: 'timeline', kind: 'preset', key: 'sushi' },
  { name: 'canvas', kind: 'preset', key: 'refraction' },
  { name: 'anatomy', kind: 'preset', key: 'cell' },
  { name: 'programmable', kind: 'file', key: 'flat' },
  { name: 'syntax', kind: 'file', key: 'syntax' },
  { name: 'flow', kind: 'file', key: 'heart' },
];
for (const eng of sixEngines) {
  if (eng.kind === 'preset') {
    await goto(page, `${BASE}?preset=${eng.key}`, 1200);
  } else {
    await goto(page, BASE, 1000);
    await J(`(async () => { const r = await fetch('/docs/generated/${eng.key}.json'); const w = await r.json(); window.__LW_LIBRARY__.open(w); return '1'; })()`);
    await sleep(1100);
  }
  const res = await J(OVERFLOW_SCAN);
  assert(!res.err && res.bad.length === 0, `[对抗4] ${eng.name} 零横向文字溢出`, res.bad);
  assert(res.asideClip <= 1, `[对抗4] ${eng.name} 右侧栏无裁切`, res.asideClip);
}

/* ══════════ 12. 对抗门禁：英文长词不被拦腰折断 ══════════ */
await goto(page, BASE, 1000);
await J(`(async () => { const r = await fetch('/docs/generated/encouragement.json'); const w = await r.json(); window.__LW_LIBRARY__.open(w); return '1'; })()`);
await sleep(1200);
const wordFit = await J(`(() => {
  const el = [...document.querySelectorAll('[data-tree-id] span')].find((s) => s.textContent.trim() === 'that early encouragement');
  if (!el) return 'null';
  const cs = getComputedStyle(el);
  const c = document.createElement('canvas').getContext('2d');
  c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
  const wordW = c.measureText('encouragement').width;
  return JSON.stringify({
    innerW: +el.clientWidth.toFixed(1),
    wordW: +wordW.toFixed(1),
    fits: el.clientWidth >= wordW - 1,
    wordBreak: cs.wordBreak,
    overflowWrap: cs.overflowWrap,
  });
})()`);
assert(wordFit !== null, '[对抗5] 长难句卡片可定位');
assert(wordFit && wordFit.fits, '「encouragement」整词可容纳（卡片内宽 ≥ 单词宽度）', wordFit && { innerW: wordFit.innerW, wordW: wordFit.wordW });
assert(wordFit && wordFit.wordBreak === 'normal', '[对抗5] 卡片未启用 break-all 类强制断词', wordFit && wordFit.wordBreak);

/* ══════════ 13. 对抗门禁：连续参数滑块手柄可见（作用域隔离） ══════════ */
await goto(page, `${BASE}?preset=refraction`, 1200);
const sliderProbe = await J(`(() => {
  const input = document.querySelector('.lw-slider input[type="range"]');
  const axis = document.querySelector('.lw-axis__input');
  const rules = [];
  for (const sheet of document.styleSheets) {
    let list = [];
    try { list = [...sheet.cssRules]; } catch (e) { continue; }
    for (const r of list) if (r.selectorText) rules.push({ sel: r.selectorText, style: r.style });
  }
  const find = (a, b) => rules.find((r) => r.sel.includes(a) && r.sel.includes(b));
  const thumbRule = find('.lw-slider', '::-webkit-slider-thumb');
  const axisRule = find('.lw-axis__input', '::-webkit-slider-thumb');
  const cs = input ? getComputedStyle(input) : null;
  return JSON.stringify({
    hasInput: !!input,
    thumbOpacity: thumbRule ? thumbRule.style.opacity : null,
    thumbBg: thumbRule ? (thumbRule.style.background || thumbRule.style.backgroundColor) : null,
    axisOpacity: axisRule ? axisRule.style.opacity : null,
    thumbR: cs ? cs.getPropertyValue('--thumb-r').trim() : null,
  });
})()`);
assert(sliderProbe.hasInput, '[对抗6] 连续参数滑块存在');
assert(sliderProbe.thumbOpacity !== '0', '[对抗6] 连续滑块原生手柄未被隐藏', sliderProbe.thumbOpacity);
assert(sliderProbe.thumbBg && !/transparent/.test(sliderProbe.thumbBg), '[对抗6] 手柄有可见底色', sliderProbe.thumbBg);
assert(parseFloat(sliderProbe.thumbR) >= 14, '[对抗6] 手柄直径 ≥ 14px', sliderProbe.thumbR);
assert(sliderProbe.axisOpacity === '0', '[对抗6] 仅离散时间轴隐藏原生手柄（隔离生效）', sliderProbe.axisOpacity);

/* ══════════ 14. 对抗门禁：全局 Toast 严格水平居中 ══════════ */
const toastCenter = async (label) => {
  await sleep(420);
  return J(`(() => {
    const el = document.querySelector('[data-toast]');
    const host = document.querySelector('[data-toast-host]');
    if (!el || !host) return 'null';
    const r = el.getBoundingClientRect();
    return JSON.stringify({
      center: (r.left + r.right) / 2,
      vw: window.innerWidth,
      drift: +Math.abs((r.left + r.right) / 2 - window.innerWidth / 2).toFixed(2),
      hostPosition: getComputedStyle(host).position,
    });
  })()`);
};
await goto(page, `${BASE}?preset=sushi`, 1200);
const clickReset = async () => {
  const pos = await J(`(() => {
    const b = document.querySelector('[data-testid="dock-reset"]');
    if (!b) return 'null';
    const r = b.getBoundingClientRect();
    return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
  })()`);
  if (pos) await click(page, pos.x, pos.y);
  return pos;
};
let toastTeach = null;
for (let attempt = 0; attempt < 2 && !toastTeach; attempt += 1) {
  await clickReset();
  toastTeach = await toastCenter('teach');
}
assert(toastTeach !== null, '[对抗7] 教具页 Toast 出现');
assert(toastTeach && toastTeach.drift <= 2, '[对抗7] 教具页 Toast 水平居中（≤2px）', toastTeach && toastTeach.drift);
assert(toastTeach && toastTeach.hostPosition === 'fixed', '[对抗7] Toast 使用 fixed 挂载容器', toastTeach && toastTeach.hostPosition);

await goto(page, BASE, 1200);
await evaluate(page, '(() => { const input = document.querySelector("[data-prompt-input=home]"); input && input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); })()');
const toastHome = await toastCenter('home');
assert(toastHome !== null, '[对抗7] 首页 Toast 出现');
assert(toastHome && toastHome.drift <= 2, '[对抗7] 首页 Toast 水平居中（≤2px）', toastHome && toastHome.drift);

/* ══════════ 15. 对抗门禁：弹层严格居中（rise 动画不得覆盖居中位移） ══════════ */
await goto(page, `${BASE}?preset=sushi&json=1`, 1200);
await sleep(520);
const sheetGeo = await J(`(() => {
  const ta = document.querySelector('textarea');
  const panel = ta && ta.closest('.rise');
  if (!panel) return 'null';
  const r = panel.getBoundingClientRect();
  return JSON.stringify({
    drift: +Math.abs((r.left + r.right) / 2 - window.innerWidth / 2).toFixed(2),
    left: Math.round(r.left),
    right: Math.round(r.right),
    vw: window.innerWidth,
  });
})()`);
assert(sheetGeo !== null, '[对抗8] JSON 抽屉可打开');
assert(sheetGeo && sheetGeo.drift <= 2, '[对抗8] JSON 抽屉水平居中（≤2px）', sheetGeo && sheetGeo.drift);
assert(sheetGeo && sheetGeo.left >= 0 && sheetGeo.right <= sheetGeo.vw, '[对抗8] 抽屉不越出视口', sheetGeo);

/* ══════════ 16. 对抗门禁：首页提示语与输入框同轴居中 ══════════ */
await goto(page, BASE, 1400);
const hintGeo = await J(`(() => {
  const bar = document.querySelector('[data-prompt-bar=home]');
  const hint = document.querySelector('[data-home-hint]');
  if (!bar || !hint) return 'null';
  const b = bar.getBoundingClientRect();
  const h = hint.getBoundingClientRect();
  return JSON.stringify({
    drift: +Math.abs((b.left + b.right) / 2 - (h.left + h.right) / 2).toFixed(2),
    barCenter: +((b.left + b.right) / 2).toFixed(1),
    hintCenter: +((h.left + h.right) / 2).toFixed(1),
  });
})()`);
assert(hintGeo !== null, '[对抗9] 首页输入框与提示语都存在');
assert(hintGeo && hintGeo.drift <= 2, '[对抗9] 提示语与输入框中心偏差 ≤2px', hintGeo);

/* ══════════ 17. 对抗门禁：小窗预览四边零留白 ══════════ */
await goto(page, `${BASE}?preset=sushi`, 1300);
await clickAt('[data-testid="dock-pip"]');
await sleep(900);
const pipGeo = await J(`(() => {
  const box = document.querySelector('[data-pip-preview]');
  const stage = document.querySelector('[data-pip-stage]');
  const dock = document.querySelector('[data-dock]');
  if (!box || !stage || !dock) return 'null';
  const b = box.getBoundingClientRect();
  const s = stage.getBoundingClientRect();
  return JSON.stringify({
    rightGap: +(b.right - s.right).toFixed(2),
    bottomGap: +(b.bottom - s.bottom).toFixed(2),
    widthDiff: +(b.width - s.width).toFixed(2),
    dockGap: Math.round(dock.getBoundingClientRect().top - b.bottom),
  });
})()`);
assert(pipGeo !== null, '[对抗10] 小窗预览容器与缩放舞台都存在');
assert(pipGeo && Math.abs(pipGeo.rightGap) <= 2, '[对抗10] 小窗右边缘零留白（≤2px）', pipGeo && pipGeo.rightGap);
assert(pipGeo && Math.abs(pipGeo.bottomGap) <= 2, '[对抗10] 小窗底边缘零留白（≤2px）', pipGeo && pipGeo.bottomGap);
assert(pipGeo && pipGeo.dockGap >= 16, '[对抗10] 小窗仍在底栏上方（间距 ≥16px）', pipGeo && pipGeo.dockGap);
await clickAt('[data-testid="dock-pip"]');
await sleep(400);

/* ══════════ 18. 对抗门禁：教具库缩略图真实加载 ══════════ */
await goto(page, `${BASE}?preset=refraction`, 1500);
await sleep(600);
const thumbShot = await J(`(async () => {
  if (typeof window.__LW_CAPTURE_THUMB__ !== 'function') return 'null';
  const t = await window.__LW_CAPTURE_THUMB__();
  return JSON.stringify({ has: !!t, prefix: t ? t.slice(0, 22) : null, len: t ? t.length : 0 });
})()`);
assert(thumbShot !== null, '[对抗11] 抓帧接口可用');
assert(thumbShot && thumbShot.has && /^data:image\//.test(thumbShot.prefix), '[对抗11] 抓到非空缩略图（base64 编码）', thumbShot && thumbShot.prefix);

const seededLib = await J(`(async () => {
  const t = await window.__LW_CAPTURE_THUMB__();
  const widget = {
    schemaVersion: '1.0',
    template: 'InteractiveCanvasStage',
    meta: { title: '缩略图门禁', subject: '物理', accent: 'indigo', grade: '初中' },
    pedagogy: { keyPoint: '抓帧自检', misconceptions: ['无'], variables: ['无'] },
    caption: { text: '抓帧自检', tone: 'insight' },
    data: { kind: 'canvas', controls: [], readouts: [] },
  };
  const res = await window.__LW_LIBRARY__.upsert(widget, { thumb: t });
  return JSON.stringify({ id: res && res.record && res.record.id, ok: !!t });
})()`);
assert(seededLib && seededLib.id, '[对抗11] 缩略图记录写入教具库');

await goto(page, BASE, 1100);
await clickAt('[data-nav="library"]');
await sleep(1300);
const libGeo = await J(`(() => {
  const cards = [...document.querySelectorAll('[data-library-item]')];
  const card = cards.find((el) => el.textContent.includes('缩略图门禁')) || cards[0];
  if (!card) return 'null';
  const img = card.querySelector('img');
  return JSON.stringify({
    found: !!card,
    hasImg: !!img,
    complete: img ? img.complete : null,
    naturalWidth: img ? img.naturalWidth : 0,
    src: img ? img.src.slice(0, 22) : null,
  });
})()`);
assert(libGeo !== null, '[对抗11] 教具库卡片存在');
assert(libGeo && libGeo.hasImg && libGeo.complete && libGeo.naturalWidth > 0, '[对抗11] 首张卡片缩略图真实加载（naturalWidth > 0）', libGeo);

// 清理测试记录，保持教具库干净
await J(`(async () => {
  const list = await window.__LW_LIBRARY__.list();
  const hit = (list || []).find((r) => r.title === '缩略图门禁');
  if (hit) await window.__LW_LIBRARY__.remove(hit.id);
  return '1';
})()`);

/* ══════════ 19. 对抗门禁：侧栏主题图标完整（8 向太阳 + 月亮）且不被裁切 ══════════ */
await goto(page, BASE, 1200);
const iconGeo = await J(`(() => {
  const sun = document.querySelector('[data-theme-set="paper"] svg');
  const moon = document.querySelector('[data-theme-set="board"] svg');
  if (!sun || !moon) return 'null';
  const strokeRays = [...sun.querySelectorAll('path')].filter((pa) => getComputedStyle(pa).stroke !== 'none' && pa.getAttribute('d'));
  const bottom = [...sun.querySelectorAll('path')].find((pa) => (pa.getAttribute('d') || '').startsWith('M12 22.5'));
  const sb = sun.getBoundingClientRect();
  const sp = sun.parentElement.getBoundingClientRect();
  const mb = moon.getBoundingClientRect();
  const mp = moon.parentElement.getBoundingClientRect();
  return JSON.stringify({
    sunRays: strokeRays.length,
    sunViewBox: sun.getAttribute('viewBox'),
    bottomRayStroke: bottom ? getComputedStyle(bottom).stroke : null,
    sunClipped: sb.top < sp.top - 0.5 || sb.bottom > sp.bottom + 0.5 || sb.left < sp.left - 0.5,
    moonPath: moon.querySelectorAll('path').length,
    moonStroke: getComputedStyle(moon.querySelector('path')).stroke,
    moonClipped: mb.top < mp.top - 0.5 || mb.bottom > mp.bottom + 0.5,
  });
})()`);
assert(iconGeo !== null, '[对抗12] 侧栏主题图标存在');
assert(iconGeo && iconGeo.sunRays === 8, '[对抗12] 太阳图标 8 向射线完整（无 fill 假线条）', iconGeo && iconGeo.sunRays);
assert(iconGeo && iconGeo.bottomRayStroke !== 'none', '[对抗12] 6 点钟射线是描边而非填充', iconGeo && iconGeo.bottomRayStroke);
assert(iconGeo && iconGeo.sunViewBox === '0 0 24 24', '[对抗12] 太阳 viewBox 正确', iconGeo && iconGeo.sunViewBox);
assert(iconGeo && !iconGeo.sunClipped && !iconGeo.moonClipped, '[对抗12] 太阳/月亮图标未被容器裁切', iconGeo);
assert(iconGeo && iconGeo.moonPath >= 1 && iconGeo.moonStroke !== 'none', '[对抗12] 月亮图标描边正常（随 currentColor）', iconGeo && iconGeo.moonStroke);

/* ══════════ 20. 对抗门禁：4 档分辨率全站布局（贴边 / 对称 / 不重叠） ══════════ */
const VIEWPORTS = [
  [1280, 800],
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
];
const setViewport = async (w, h) => {
  await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(220);
};
for (const [vw, vh] of VIEWPORTS) {
  await goto(page, BASE, 1100);
  await setViewport(vw, vh);
  await sleep(380);
  const home = await J(`(() => {
    const sb = document.querySelector('[data-sidebar]').getBoundingClientRect();
    const bar = document.querySelector('[data-prompt-bar=home]').getBoundingClientRect();
    const cards = [...document.querySelectorAll('[data-showcase]')].map((e) => e.getBoundingClientRect());
    return JSON.stringify({
      innerW: window.innerWidth,
      innerH: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      sbLeft: +sb.left.toFixed(2),
      sbTop: +sb.top.toFixed(2),
      sbBottom: +sb.bottom.toFixed(2),
      sym: +Math.abs((bar.left - sb.right) - (window.innerWidth - bar.right)).toFixed(2),
      barVsC0: cards[0] ? +Math.abs(bar.left - cards[0].left).toFixed(2) : null,
      barVsCn: cards.length ? +Math.abs(bar.right - cards[cards.length - 1].right).toFixed(2) : null,
      barInView: bar.left >= sb.right - 1 && bar.right <= window.innerWidth + 1,
    });
  })()`);
  assert(home.innerW === vw && home.innerH === vh, `[${vw}×${vh}] 视口覆盖已生效`, { w: home.innerW, h: home.innerH });
  assert(home.scrollW <= home.innerW, `[${vw}×${vh}] 无全局水平溢出`, { scrollW: home.scrollW, innerW: home.innerW });
  assert(home.sbLeft === 0, `[${vw}×${vh}] 侧边栏贴紧视口左边缘（left=0）`, home.sbLeft);
  assert(home.sbTop === 0 && Math.abs(home.sbBottom - home.innerH) <= 1, `[${vw}×${vh}] 侧边栏上下贴边`, { top: home.sbTop, bottom: home.sbBottom, vh: home.innerH });
  assert(home.sym <= 2, `[${vw}×${vh}] 首页输入框左右留白对称（≤2px）`, home.sym);
  assert(home.barVsC0 <= 2 && home.barVsCn <= 2, `[${vw}×${vh}] 输入框与卡片网格左右对齐（≤2px）`, { l: home.barVsC0, r: home.barVsCn });
  assert(home.barInView, `[${vw}×${vh}] 输入框在可视区内`, home.barInView);

  await goto(page, `${BASE}?preset=sushi`, 1300);
  await setViewport(vw, vh);
  await sleep(420);
  const teach = await J(`(() => {
    const vw = window.innerWidth, vh = window.innerHeight;
    const stage = document.querySelector('[data-stage-card]').getBoundingClientRect();
    const dock = document.querySelector('[data-dock]').getBoundingClientRect();
    const header = document.querySelector('[data-view=teach] header').getBoundingClientRect();
    const btns = [...document.querySelectorAll('[data-dock] button')].map((b) => b.getBoundingClientRect());
    const off = btns.filter((b) => b.width < 4 || b.left < -0.5 || b.right > vw + 0.5 || b.top < 0 || b.bottom > vh + 0.5);
    return JSON.stringify({
      scrollW: document.documentElement.scrollWidth,
      innerW: vw,
      dockGap: +(dock.top - stage.bottom).toFixed(1),
      headerDX: +Math.abs(header.left - stage.left).toFixed(2),
      headerDR: +Math.abs(header.right - stage.right).toFixed(2),
      offscreen: off.length,
      stageH: +stage.height.toFixed(1),
      dockBottom: +(vh - dock.bottom).toFixed(1),
    });
  })()`);
  assert(teach.innerW === vw, `[${vw}×${vh}] 教具页视口覆盖已生效`, teach.innerW);
  assert(teach.scrollW <= teach.innerW, `[${vw}×${vh}] 教具页无水平溢出`, teach.scrollW);
  assert(teach.dockGap >= 8, `[${vw}×${vh}] 底部操作坞与主舞台不重叠（≥8px）`, teach.dockGap);
  assert(teach.headerDX <= 2 && teach.headerDR <= 2, `[${vw}×${vh}] 顶栏与主舞台左右边缘对齐（≤2px）`, { l: teach.headerDX, r: teach.headerDR });
  assert(teach.offscreen === 0, `[${vw}×${vh}] 操作坞按钮全部在可视区内`, teach.offscreen);
  assert(teach.dockBottom >= 8, `[${vw}×${vh}] 操作坞贴底安全间距（≥8px）`, teach.dockBottom);
}
await setViewport(1920, 1080);
await goto(page, BASE, 900);

/* ══════════ 21. 对抗门禁：首页随屏伸展 + 底栏与画板同宽 + 来源返回文案 ══════════ */
for (const [vw, vh] of [[1280, 800], [1920, 1080], [2560, 1440]]) {
  await goto(page, BASE, 1000);
  await setViewport(vw, vh);
  await sleep(360);
  const stretch = await J(`(() => {
    const sb = document.querySelector('[data-sidebar]').getBoundingClientRect();
    const bar = document.querySelector('[data-prompt-bar=home]').getBoundingClientRect();
    const grid = document.querySelector('[data-home-grid]').getBoundingClientRect();
    return JSON.stringify({
      vw: window.innerWidth,
      padL: Math.round(bar.left - sb.right),
      padR: Math.round(window.innerWidth - bar.right),
      gridW: Math.round(grid.width),
      barVsGrid: +Math.max(Math.abs(bar.left - grid.left), Math.abs(bar.right - grid.right)).toFixed(2),
    });
  })()`);
  assert(stretch.vw === vw, `[${vw}×${vh}] 视口覆盖生效`, stretch.vw);
  assert(Math.abs(stretch.padL - stretch.padR) <= 2, `[${vw}×${vh}] 首页左右边距对称（≤2px）`, { l: stretch.padL, r: stretch.padR });
  assert(stretch.gridW >= vw - 240 - 2 * 70, `[${vw}×${vh}] 首页内容随屏伸展（无 max-width 空荡）`, { grid: stretch.gridW, vw });
  assert(stretch.barVsGrid <= 2, `[${vw}×${vh}] 输入框与卡片网格同宽（≤2px）`, stretch.barVsGrid);

  await goto(page, `${BASE}?preset=sushi`, 1100);
  await setViewport(vw, vh);
  await sleep(420);
  const dock = await J(`(() => {
    const stage = document.querySelector('[data-stage-card]').getBoundingClientRect();
    const row = document.querySelector('[data-dock-row]').getBoundingClientRect();
    return JSON.stringify({
      dL: +Math.abs(row.left - stage.left).toFixed(2),
      dR: +Math.abs(row.right - stage.right).toFixed(2),
      label: document.querySelector('[data-testid=dock-back]')?.getAttribute('aria-label'),
    });
  })()`);
  assert(dock.dL <= 2 && dock.dR <= 2, `[${vw}×${vh}] 底栏与主画板左右像素级对齐（≤2px）`, dock);
  assert(dock.label === '返回首页', `[${vw}×${vh}] 从首页进入时按钮为「返回首页」`, dock.label);
}

/* 从教具库进入：文案 + 实际返回 */
await goto(page, BASE, 1000);
await setViewport(1920, 1080);
await sleep(300);
const seededEntry = await J(`(async () => {
  const w = window.__LW_MODEL__ && window.__LW_MODEL__();
  if (!w) return 'null';
  const thumb = await window.__LW_CAPTURE_THUMB__();
  const res = await window.__LW_LIBRARY__.upsert(w, { thumb, thumbVersion: 2 });
  window.__LW_SEED_TITLE__ = w.meta.title;
  return JSON.stringify({ id: res?.record?.id || null, title: w.meta.title });
})()`);
assert(seededEntry && seededEntry.id, '[对抗14] 预置一条真实教具记录');

await goto(page, BASE, 900);
await setViewport(1920, 1080);
await clickAt('[data-nav="library"]');
await sleep(800);
await evaluate(page, `(() => {
  const title = (window.__LW_SEED_TITLE__ || '').trim();
  const cards = [...document.querySelectorAll('[data-library-item]')];
  const hit = cards.find((el) => title && el.textContent.includes(title)) || cards[0];
  const b = hit && hit.querySelector('button');
  if (b) b.click();
  return '1';
})()`);
await sleep(900);
const libEntry = await J(`(() => {
  const b = document.querySelector('[data-testid=dock-back]');
  return JSON.stringify({ view: document.querySelector('[data-view]')?.getAttribute('data-view'), label: b ? b.getAttribute('aria-label') : null });
})()`);
assert(libEntry.view === 'teach', '[对抗14] 从教具库可进入教具舞台', libEntry);
assert(libEntry.label === '返回教具库', '[对抗14] 教具库进入时按钮文案为「返回教具库」', libEntry.label);

await clickAt('[data-testid="dock-back"]');
await sleep(700);
const backView = await evaluate(page, "document.querySelector('[data-view]') && document.querySelector('[data-view]').getAttribute('data-view')");
assert(backView === 'library', '[对抗14] 点「返回教具库」回到教具库', backView);
const navOn = await J(`(() => { const b = document.querySelector('[data-nav=library]'); return JSON.stringify({ on: b ? b.getAttribute('data-on') : null }); })()`);
assert(navOn.on === 'true', '[对抗14] 侧边栏「我的教具库」高亮', navOn.on);

await J(`(async () => {
  const list = await window.__LW_LIBRARY__.list();
  const title = window.__LW_SEED_TITLE__ || '';
  const hit = (list || []).find((r) => r.title === title);
  if (hit) await window.__LW_LIBRARY__.remove(hit.id);
  delete window.__LW_SEED_TITLE__;
  return '1';
})()`);

/* 从广场进入：文案 */
await goto(page, BASE, 900);
await setViewport(1920, 1080);
await clickAt('[data-nav="plaza"]');
await sleep(700);
await evaluate(page, `(() => { const b = document.querySelector('[data-plaza-item] button'); if (b) b.click(); return '1'; })()`);
await sleep(900);
const plazaLabel = await evaluate(page, "document.querySelector('[data-testid=dock-back]')?.getAttribute('aria-label')");
assert(plazaLabel === '返回广场', '[对抗14] 广场进入时按钮文案为「返回广场」', plazaLabel);
await clickAt('[data-testid="dock-back"]');
await sleep(600);
const plazaBack = await evaluate(page, "document.querySelector('[data-view]') && document.querySelector('[data-view]').getAttribute('data-view')");
assert(plazaBack === 'plaza', '[对抗14] 点「返回广场」回到广场', plazaBack);

await setViewport(1920, 1080);
await goto(page, BASE, 800);

/* ══════════ 22. 对抗门禁：2K 大屏安全区 + 底部基线对齐 + 卡片阴影缓冲 ══════════ */
await goto(page, BASE, 1000);
await setViewport(2560, 1440);
await sleep(420);
const safe = await J(`(() => {
  const vh = window.innerHeight;
  const toggle = document.querySelector('[data-theme-toggle]').getBoundingClientRect();
  const hint = document.querySelector('[data-home-hint]').getBoundingClientRect();
  return JSON.stringify({
    vh,
    toggleBottomGap: Math.round(vh - toggle.bottom),
    hintBottomGap: Math.round(vh - hint.bottom),
    alignDelta: Math.round(Math.abs(hint.bottom - toggle.bottom)),
  });
})()`);
assert(safe.vh === 1440, '[对抗15] 2560×1440 视口生效', safe.vh);
assert(safe.toggleBottomGap >= 40 && safe.toggleBottomGap <= 80, '[对抗15] 侧栏主题条距底 40–80px（触控安全区）', safe.toggleBottomGap);
assert(safe.hintBottomGap >= 40 && safe.hintBottomGap <= 80, '[对抗15] 首页提示语距底 40–80px', safe.hintBottomGap);
assert(safe.alignDelta <= 8, '[对抗15] 提示语与侧栏主题条底部基线对齐（≤8px）', safe.alignDelta);

for (const [nav, attr, itemAttr] of [
  ['library', 'data-library-scroll', 'data-library-item'],
  ['plaza', 'data-plaza-scroll', 'data-plaza-item'],
]) {
  await goto(page, BASE, 900);
  await setViewport(2560, 1440);
  await sleep(320);
  await clickAt(`[data-nav="${nav}"]`);
  await sleep(900);
  const geo = await J(`(() => {
    const sc = document.querySelector('[${attr}]');
    const sb = document.querySelector('[data-sidebar]').getBoundingClientRect();
    if (!sc) return 'null';
    const grid = sc.querySelector('.lw-fluid-grid');
    if (!grid) return 'null';
    const g = grid.getBoundingClientRect();
    const s = sc.getBoundingClientRect();
    const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    return JSON.stringify({
      innerW: window.innerWidth,
      cols,
      gapSidebar: Math.round(g.left - sb.right),
      gapRight: Math.round(window.innerWidth - g.right),
      shadowBufL: Math.round(g.left - s.left),
      shadowBufT: Math.round(g.top - s.top),
      xOverflow: sc.scrollWidth > sc.clientWidth + 1,
    });
  })()`);
  assert(geo !== null, `[对抗15] ${nav} 网格存在`);
  assert(geo && geo.gapSidebar >= 32 && geo.gapSidebar <= 68, `[对抗15] ${nav} 网格左距侧栏 32–68px`, geo && geo.gapSidebar);
  assert(geo && geo.gapRight >= 32 && geo.gapRight <= 68, `[对抗15] ${nav} 网格右距视口 32–68px`, geo && geo.gapRight);
  assert(geo && geo.shadowBufL >= 20, `[对抗15] ${nav} 滚动容器左侧留足阴影缓冲（≥20px）`, geo && geo.shadowBufL);
  assert(geo && geo.shadowBufT >= 16 && geo.shadowBufT <= 24, `[对抗15] ${nav} 网格顶部阴影安全区 16–24px`, geo && geo.shadowBufT);
  assert(geo && geo.cols === 5, `[对抗15] ${nav} 2560 下 5 列流体分栏`, geo && geo.cols);
  assert(geo && !geo.xOverflow, `[对抗15] ${nav} 无横向溢出`, geo && geo.xOverflow);
}

await setViewport(1920, 1080);
await goto(page, BASE, 800);

/* ══════════ 23. 对抗门禁：教具页四层同一水平轨道（2560×1440） ══════════ */
await goto(page, `${BASE}?preset=sushi`, 1200);
await setViewport(2560, 1440);
await sleep(460);
const track = await J(`(() => {
  const card = document.querySelector('[data-stage-card]').getBoundingClientRect();
  const head = document.querySelector('[data-view=teach] header');
  const subj = head && head.querySelector('span');
  const sub = head && head.querySelector('p');
  const back = document.querySelector('[data-testid=dock-back]');
  const pipBtn = document.querySelector('[data-testid=dock-pip]');
  const tools = pipBtn && pipBtn.closest('.lw-dock-btn');
  const row = document.querySelector('[data-dock-row]');
  const prompt = document.querySelector('[data-prompt-bar=dock]');
  const controls = document.querySelector('[data-stage-card] + div');
  if (!subj || !sub || !back || !tools || !row || !prompt) return 'null';
  const r = (el) => el.getBoundingClientRect();
  return JSON.stringify({
    card: [Math.round(card.left), Math.round(card.right)],
    dSubj: +Math.abs(r(subj).left - card.left).toFixed(2),
    dSub: +Math.abs(r(sub).right - card.right).toFixed(2),
    dBack: +Math.abs(r(back).left - card.left).toFixed(2),
    dTools: +Math.abs(r(tools).right - card.right).toFixed(2),
    dRowL: +Math.abs(r(row).left - card.left).toFixed(2),
    dRowR: +Math.abs(r(row).right - card.right).toFixed(2),
    promptW: Math.round(r(prompt).width),
    rowW: Math.round(r(row).width),
    promptShare: +(r(prompt).width / r(row).width).toFixed(3),
    divider: controls ? getComputedStyle(controls).borderTopWidth : null,
    bottomGap: Math.round(window.innerHeight - r(row).bottom),
  });
})()`);
assert(track !== null, '[对抗16] 教具页关键元素齐全');
assert(track && track.dSubj <= 2, '[对抗16] 顶部左标题与画板左边缘对齐（≤2px）', track && track.dSubj);
assert(track && track.dSub <= 2, '[对抗16] 顶部右副标题与画板右边缘对齐（≤2px）', track && track.dSub);
assert(track && track.dBack <= 2, '[对抗16] 底部返回按钮与画板左边缘对齐（≤2px）', track && track.dBack);
assert(track && track.dTools <= 2, '[对抗16] 底部最右工具条与画板右边缘对齐（≤2px）', track && track.dTools);
assert(track && track.dRowL <= 2 && track.dRowR <= 2, '[对抗16] 操作坞整体与画板同宽（≤2px）', track && { l: track.dRowL, r: track.dRowR });
assert(track && track.promptShare >= 0.5, '[对抗16] PromptBar 真实填满中间空间（≥50% 行宽）', track && track.promptShare);
assert(track && track.divider === '0px', '[对抗16] 画板与控件区之间无水平分割线', track && track.divider);
assert(track && track.bottomGap >= 8, '[对抗16] 操作坞贴底安全间距（≥8px）', track && track.bottomGap);

await setViewport(1920, 1080);
await goto(page, BASE, 800);

/* ══════════ 24. 对抗门禁：底栏按钮不被挤压（1280 / 2560） ══════════ */
for (const [vw, vh] of [[1280, 800], [1920, 1080], [2560, 1440]]) {
  await goto(page, `${BASE}?preset=sushi`, 1100);
  await setViewport(vw, vh);
  await sleep(420);
  const bar = await J(`(() => {
    const row = document.querySelector('[data-dock-row]');
    const card = document.querySelector('[data-stage-card]').getBoundingClientRect();
    const back = document.querySelector('[data-testid=dock-back]');
    const tools = document.querySelector('[data-testid=dock-pip]').closest('.lw-dock-btn');
    const prompt = document.querySelector('[data-prompt-bar=dock]');
    const r = (el) => el.getBoundingClientRect();
    const btns = [...row.querySelectorAll('button')];
    const overflow = btns.filter((b) => b.scrollWidth > b.clientWidth + 1);
    const notNowrap = [back, document.querySelector('[data-testid=dock-annotate]'), document.querySelector('[data-testid=dock-reset]'), document.querySelector('[data-testid=dock-pip]')]
      .filter((b) => b && getComputedStyle(b).whiteSpace !== 'nowrap').length;
    return JSON.stringify({
      vw: window.innerWidth,
      overflow: overflow.length,
      notNowrap,
      gapLeft: Math.round(r(prompt).left - r(back).right),
      gapRight: Math.round(r(tools).left - r(prompt).right),
      backH: Math.round(r(back).height),
      promptH: Math.round(r(prompt).height),
      backLeft: Math.round(r(back).left - card.left),
      toolsRight: Math.round(r(tools).right - card.right),
      promptW: Math.round(r(prompt).width),
      rowW: Math.round(r(row).width),
      backPadL: parseFloat(getComputedStyle(back).paddingLeft),
      toolPadL: (() => {
        const b = document.querySelector('[data-testid=dock-pip]');
        return b ? parseFloat(getComputedStyle(b).paddingLeft) : 0;
      })(),
      dividerH: (() => {
        const wrap = document.querySelector('[data-testid=dock-pip]').closest('.lw-dock-btn');
        const d = [...wrap.querySelectorAll('span')].find((x) => Math.round(x.getBoundingClientRect().width) === 1);
        return d ? Math.round(d.getBoundingClientRect().height) : null;
      })(),
    });
  })()`);
  assert(bar.vw === vw, `[${vw}] 底栏视口生效`, bar.vw);
  assert(bar.overflow === 0, `[${vw}] 底栏按钮无文字溢出（scrollWidth ≤ clientWidth）`, bar.overflow);
  assert(bar.notNowrap === 0, `[${vw}] 底栏按钮全部 nowrap（不换行）`, bar.notNowrap);
  assert(bar.gapLeft >= 12 && bar.gapRight >= 12, `[${vw}] 返回/工具条与输入框间距 ≥12px`, { l: bar.gapLeft, r: bar.gapRight });
  assert(Math.abs(bar.backH - bar.promptH) <= 1, `[${vw}] 返回按钮与 PromptBar 等高`, { back: bar.backH, prompt: bar.promptH });
  assert(bar.backPadL >= 20 && bar.backPadL <= 28.5, `[${vw}] 返回按钮水平内边距 20–28px（大屏呼吸感）`, bar.backPadL);
  assert(bar.toolPadL >= 18 && bar.toolPadL <= 24.5, `[${vw}] 工具按钮水平内边距 18–24px`, bar.toolPadL);
  assert(bar.dividerH === 18, `[${vw}] 工具条分割线高 18px`, bar.dividerH);
  assert(bar.backLeft >= -1 && bar.backLeft <= 2, `[${vw}] 返回按钮贴齐画板左边缘`, bar.backLeft);
  assert(bar.toolsRight >= -2 && bar.toolsRight <= 1, `[${vw}] 工具条贴齐画板右边缘`, bar.toolsRight);
  assert(bar.promptW >= Math.round(bar.rowW * 0.55), `[${vw}] PromptBar 吸收剩余宽度（≥55% 行宽）`, { prompt: bar.promptW, row: bar.rowW });
}

/* ══════════ 25. 对抗门禁：双主题对比度（首页/库/广场/教具页 × 2 尺寸） ══════════ */
const CONTRAST = `(() => {
  const parse = (c) => { const m = c.match(/\\d+(\\.\\d+)?/g); return m ? m.slice(0, 3).map(Number) : null; };
  const lum = (rgb) => { const f = rgb.map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const bgOf = (el) => {
    let n = el;
    while (n) {
      const c = getComputedStyle(n).backgroundColor;
      const m = c && c.match(/rgba?\\(([^)]+)\\)/);
      if (m) { const p = m[1].split(',').map(Number); if (p.length < 4 || p[3] > 0.5) return c; }
      n = n.parentElement;
    }
    return 'rgb(255,255,255)';
  };
  const bad = [];
  document.querySelectorAll('[data-view] span, [data-view] p, [data-view] h1, [data-view] button').forEach((el) => {
    const txt = (el.textContent || '').trim();
    if (!txt || txt.length > 30 || !el.getClientRects().length) return;
    const fg = parse(getComputedStyle(el).color);
    const bg = parse(bgOf(el));
    if (!fg || !bg) return;
    const l1 = lum(fg), l2 = lum(bg);
    const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    if (ratio < 3) bad.push({ t: txt.slice(0, 12), r: +ratio.toFixed(2) });
  });
  return JSON.stringify({ theme: document.querySelector('[data-theme]')?.getAttribute('data-theme'), bad: bad.slice(0, 5) });
})()`;

for (const [vw, vh] of [[1280, 800], [2560, 1440]]) {
  await goto(page, `${BASE}?theme=board`, 1000);
  await setViewport(vw, vh);
  await sleep(300);
  const homeC = await J(CONTRAST);
  assert(homeC.theme === 'board' && homeC.bad.length === 0, `[${vw}] 黑板主题 · 首页无低对比文字`, homeC.bad);
  await clickAt('[data-nav="library"]');
  await sleep(700);
  const libC = await J(CONTRAST);
  assert(libC.bad.length === 0, `[${vw}] 黑板主题 · 教具库无低对比文字`, libC.bad);
  await clickAt('[data-nav="plaza"]');
  await sleep(700);
  const plazaC = await J(CONTRAST);
  assert(plazaC.bad.length === 0, `[${vw}] 黑板主题 · 广场无低对比文字`, plazaC.bad);

  await goto(page, `${BASE}?preset=sushi&theme=board`, 1100);
  await setViewport(vw, vh);
  await sleep(400);
  const teachC = await J(CONTRAST);
  assert(teachC.theme === 'board' && teachC.bad.length === 0, `[${vw}] 黑板主题 · 教具页无低对比文字`, teachC.bad);
}

/* ══════════ 26. 对抗门禁：浮层边界（1280 / 2560） ══════════ */
for (const [vw, vh] of [[1280, 800], [2560, 1440]]) {
  await goto(page, BASE, 1000);
  await setViewport(vw, vh);
  await sleep(320);
  await evaluate(page, `(() => { document.querySelector('[data-prompt-bar=home] button')?.click(); return '1'; })()`);
  await sleep(500);
  const dd = await J(`(() => {
    const el = [...document.querySelectorAll('[data-curriculum-popover],[role=listbox],[data-cc-pop]')].find((e) => e.getBoundingClientRect().height > 40);
    if (!el) return 'null';
    const r = el.getBoundingClientRect();
    return JSON.stringify({ ofR: r.right > window.innerWidth + 1, ofB: r.bottom > window.innerHeight + 1, ofL: r.left < -1 });
  })()`);
  assert(dd !== null, `[${vw}] 学科下拉可打开`);
  assert(dd && !dd.ofR && !dd.ofB && !dd.ofL, `[${vw}] 学科下拉不越出视口`, dd);
  await evaluate(page, `document.body.click()`);

  await goto(page, `${BASE}?preset=sushi`, 1100);
  await setViewport(vw, vh);
  await sleep(380);
  await clickAt('[data-testid="dock-annotate"]');
  await sleep(700);
  const ab = await J(`(() => {
    const el = document.querySelector('[data-annotation-toolbar]');
    if (!el) return 'null';
    const r = el.getBoundingClientRect();
    return JSON.stringify({ ofR: r.right > window.innerWidth + 1, ofB: r.bottom > window.innerHeight + 1 });
  })()`);
  assert(ab !== null && !ab.ofR && !ab.ofB, `[${vw}] 批注工具条不越出视口`, ab);
  await clickAt('[data-tool="done"]');
  await sleep(500);

  await clickAt('[data-testid="dock-pip"]');
  await sleep(700);
  const pip = await J(`(() => {
    const el = document.querySelector('[data-pip]');
    if (!el) return 'null';
    const r = el.getBoundingClientRect();
    const dock = document.querySelector('[data-dock]').getBoundingClientRect();
    return JSON.stringify({ ofR: r.right > window.innerWidth + 1, ofB: r.bottom > window.innerHeight + 1, gap: Math.round(dock.top - r.bottom) });
  })()`);
  assert(pip !== null && !pip.ofR && !pip.ofB, `[${vw}] 小窗不越出视口`, pip);
  assert(pip && pip.gap >= 8, `[${vw}] 小窗不遮挡底栏（≥8px）`, pip && pip.gap);
  await clickAt('[data-testid="dock-pip"]');
  await sleep(400);
}

await goto(page, BASE, 800);
await setViewport(1920, 1080);
await sleep(200);

/* ══════════ 27. 对抗门禁：v1.2 图片录入（上传 / 粘贴 / 预览 / 只传图发送） ══════════ */
await goto(page, BASE, 1200);
await setViewport(1920, 1080);
await sleep(300);

const imgUI = await J(`(() => {
  const bar = document.querySelector('[data-prompt-bar=home]');
  if (!bar) return 'null';
  const btn = bar.querySelector('[data-image-button]');
  const input = bar.querySelector('[data-image-input]');
  const r = btn ? btn.getBoundingClientRect() : null;
  return JSON.stringify({
    hasBtn: !!btn,
    hasInput: !!input,
    accept: input ? input.getAttribute('accept') : null,
    size: r ? [Math.round(r.width), Math.round(r.height)] : null,
  });
})()`);
assert(imgUI !== null, '[对抗20] 首页输入条存在');
assert(imgUI.hasBtn && imgUI.hasInput, '[对抗20] 图片按钮与隐藏文件输入都在', imgUI);
assert(imgUI.accept === 'image/*', '[对抗20] 文件输入只接受图片', imgUI.accept);
assert(imgUI.size && imgUI.size[0] >= 40 && imgUI.size[1] >= 40, '[对抗20] 图片按钮热区 ≥40px', imgUI.size);

/* 走真实链路：File → 压缩 → 预览 */
const attached = await J(`(async () => {
  const c = document.createElement('canvas');
  c.width = 1400; c.height = 900;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#111827'; ctx.font = '64px sans-serif'; ctx.fillText('已知 AB = 3, BC = 4, 求 AC', 60, 220);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const file = new File([blob], 'paper.png', { type: 'image/png' });
  const input = document.querySelector('[data-image-input]');
  const dt = new DataTransfer();
  dt.items.add(file);
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return '1';
})()`);
await sleep(1400);
const preview = await J(`(() => {
  const box = document.querySelector('[data-image-preview]');
  if (!box) return 'null';
  const img = box.querySelector('img');
  return JSON.stringify({
    src: img ? img.src.slice(0, 22) : null,
    natural: img ? [img.naturalWidth, img.naturalHeight] : null,
    hasRemove: !!box.querySelector('[data-image-remove]'),
    inView: (() => { const r = box.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && r.top >= 0; })(),
  });
})()`);
assert(preview !== null, '[对抗20] 选择图片后出现缩略图预览', attached);
assert(preview && preview.src === 'data:image/jpeg;base64', '[对抗20] 压缩输出 JPEG DataURL', preview && preview.src);
assert(preview && preview.natural && Math.max(preview.natural[0], preview.natural[1]) <= 1280, '[对抗20] 长边压缩到 ≤1280px', preview && preview.natural);
assert(preview && preview.hasRemove && preview.inView, '[对抗20] 预览有删除按钮且在可视区内', preview);

/* 只传图不写字 → 发送体必须带 imageBase64 与默认指令 */
const sent = await J(`(async () => {
  const w = await (await fetch('/docs/generated/semicolonial.json')).json();
  const orig = window.fetch;
  window.__LW_BODY__ = null;
  window.fetch = async (url, opts) => {
    if (String(url).includes('/api/generate')) {
      window.__LW_BODY__ = JSON.parse(opts.body || '{}');
      return new Response(JSON.stringify({ ok: true, widget: w, repairs: [], attempts: [] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return orig(url, opts);
  };
  return '1';
})()`);
await sleep(250);
await evaluate(page, `(() => { const b = document.querySelector('[aria-label="生成教具"]'); if (b) b.click(); return '1'; })()`);
await sleep(2200);
const payload = await J(`(() => {
  const b = window.__LW_BODY__;
  if (!b) return 'null';
  return JSON.stringify({
    prompt: b.prompt,
    hasImage: typeof b.imageBase64 === 'string' && b.imageBase64.startsWith('data:image/jpeg;base64,'),
    imgKB: b.imageBase64 ? Math.round(b.imageBase64.length / 1024) : 0,
    previewGone: !document.querySelector('[data-image-preview]'),
    view: document.querySelector('[data-view]')?.getAttribute('data-view'),
  });
})()`);
assert(payload !== null, '[对抗20] 发送时捕获到请求体', sent);
assert(payload && payload.hasImage, '[对抗20] 请求体携带 imageBase64', payload && payload.imgKB);
assert(payload && payload.prompt === '请识别图片中的题目，并生成适合大屏课堂讲解的交互式教学教具', '[对抗20] 只传图时自动补默认指令', payload && payload.prompt);
assert(payload && payload.view === 'teach', '[对抗20] 图片生成成功后进入教具页', payload && payload.view);
assert(payload && payload.previewGone, '[对抗20] 发送成功后清空缩略图', payload && payload.previewGone);

/* 删除按钮 */
await goto(page, BASE, 900);
await setViewport(1920, 1080);
await sleep(250);
await J(`(async () => {
  const c = document.createElement('canvas');
  c.width = 300; c.height = 200;
  c.getContext('2d').fillRect(0, 0, 300, 200);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  const input = document.querySelector('[data-image-input]');
  const dt = new DataTransfer();
  dt.items.add(new File([blob], 'x.png', { type: 'image/png' }));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
  return '1';
})()`);
await sleep(1200);
await clickAt('[data-image-remove]');
await sleep(400);
const removed = await evaluate(page, "!document.querySelector('[data-image-preview]')");
assert(removed === '1' || removed === true, '[对抗20] 点 × 可移除图片', removed);

/* 服务端纯函数：图片字段校验与 10MB 上限 */
const serverMod = await import('../server/livewidget.mjs');
const pngUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
assert(serverMod.normalizeImage(pngUrl) === pngUrl, '[对抗20] 合法图片 DataURL 原样通过');
assert(serverMod.normalizeImage('data:image/gif;base64,AAAA') === null, '[对抗20] 非 png/jpeg/webp 被拒绝');
assert(serverMod.normalizeImage('not-a-data-url') === null, '[对抗20] 非法字符串被拒绝');
assert(serverMod.normalizeImage('') === null && serverMod.normalizeImage(undefined) === null, '[对抗20] 空值安全');
assert(serverMod.MAX_BODY_BYTES === 10 * 1024 * 1024, '[对抗20] 请求体上限为 10MB', serverMod.MAX_BODY_BYTES);

await goto(page, BASE, 700);

/* ══════════ 7. 全局溢出与日志 ══════════ */
const sc = await globalScroll();
assert(sc.sh === 1080, '页面无纵向溢出（scrollHeight = 1080）', sc);
assert(sc.sw === 1920, '页面无横向溢出（scrollWidth = 1920）', sc);
assert(consoleIssues.length === 0, '控制台 0 error / 0 warning', consoleIssues.slice(0, 5));

/* 收尾：关掉本次自动化标签页，避免多次连跑时标签堆积导致渲染节流 */
try {
  await page.send("Target.closeTarget", { targetId: page.targetId });
} catch {
  /* ignore */
}

/* ══════════ 汇总 ══════════ */
for (const l of logs) console.log(`${l.ok ? 'PASS' : 'FAIL'}  ${l.msg}`);
console.log('');
if (failures.length) {
  console.error(`✗ ${failures.length} 项断言失败：`);
  for (const f of failures) console.error('  · ' + f);
  cdp.close();
  setTimeout(() => process.exit(1), 80);
} else {
  console.log(`✓ 全部通过（${logs.length} 项断言）· 截图已写入 docs/screenshots/`);
  cdp.close();
  setTimeout(() => process.exit(0), 80);
}
