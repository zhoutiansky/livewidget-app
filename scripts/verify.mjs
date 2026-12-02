/**
 * 1920×1080 端到端验收：真实鼠标事件 + 控制台监听 + 布局度量。
 * 输出 JSON 报告与关键状态截图。
 */
import { connect, openPage, goto, screenshot, evaluate, drag, click } from './cdp.mjs';

const BASE = 'http://127.0.0.1:5180/';
const errors = [];
const cdp = await connect();
cdp.on('Runtime.exceptionThrown', (p) => errors.push('exception: ' + (p?.exceptionDetails?.text || '')));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') {
    errors.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? a.type).join(' '));
  }
});

const page = await openPage(cdp);
const report = {};

const centerOf = async (selector) =>
  JSON.parse(
    await evaluate(
      page,
      `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return 'null';
        const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, left: r.x, top: r.y }); })()`,
    ),
  );

const byText = async (text) =>
  JSON.parse(
    await evaluate(
      page,
      `(() => { const els = [...document.querySelectorAll('button')].filter((b) => b.textContent.trim() === ${JSON.stringify(text)});
        if (!els.length) return 'null'; const r = els[0].getBoundingClientRect();
        return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`,
    ),
  );

const readouts = async () =>
  JSON.parse(
    await evaluate(
      page,
      `JSON.stringify([...document.querySelectorAll('.grid > div')].map((d) => ({
        label: d.children[0].textContent.trim(),
        value: d.children[1].textContent.trim(),
        w: Math.round(d.children[1].getBoundingClientRect().width * 100) / 100
      })))`,
    ),
  );

/* ── 1. 全预设布局度量 ── */
const presets = ['sushi', 'refraction', 'cell', 'unitcircle'];
report.layout = {};
for (const p of presets) {
  await goto(page, `${BASE}?preset=${p}`, 1200);
  report.layout[p] = JSON.parse(
    await evaluate(
      page,
      `(() => {
        const card = document.querySelector('section.card');
        const ctrl = card.nextElementSibling;
        const hit = [...document.querySelectorAll('.seg > button, .lw-slider input, .pill')].map((e) => {
          const r = e.getBoundingClientRect();
          return { tag: e.tagName, label: (e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 12), h: Math.round(r.height), bottom: Math.round(r.bottom) };
        });
        const minFont = Math.min(...[...document.querySelectorAll('h1,p,span,button,div')]
          .filter((e) => e.childElementCount === 0 && e.textContent.trim().length > 0)
          .map((e) => parseFloat(getComputedStyle(e).fontSize)).filter((n) => n > 0));
        return JSON.stringify({
          scroll: { h: document.documentElement.scrollHeight, w: document.documentElement.scrollWidth, ih: innerHeight, iw: innerWidth },
          card: { h: Math.round(card.getBoundingClientRect().height), bottom: Math.round(card.getBoundingClientRect().bottom) },
          controlTop: ctrl ? Math.round(ctrl.getBoundingClientRect().top) : null,
          hits: hit,
          minFont
        });
      })()`,
    ),
  );
}

/* ── 2. 折射：切到水→空气，把角度拖过临界角 ── */
await goto(page, `${BASE}?preset=refraction&angle=20`, 1400);
const seg = await byText('水 → 空气');
await click(page, seg.x, seg.y);
await new Promise((r) => setTimeout(r, 500));

const slider = await centerOf('.lw-slider input');
const dragFrom = { x: slider.left + slider.w * (20 / 89), y: slider.y };
report.beforeDrag = await readouts();
await drag(page, dragFrom, { x: slider.left + slider.w * (72 / 89), y: slider.y }, 30);
await new Promise((r) => setTimeout(r, 900));
report.afterDrag = await readouts();
report.tirBanner = await evaluate(
  page,
  `!!document.body.textContent.includes('全反射 · 折射光消失')`,
);
await screenshot(page, 'D:/agent工作区/.shots/verify-tir.png');

/* ── 3. 时间轴：点击 1082 节点 ── */
await goto(page, `${BASE}?preset=sushi`, 1400);
const before = await evaluate(page, `document.querySelectorAll('aside')[0].textContent`);
const pts = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const g = document.querySelector('svg[aria-label*="行迹地图"] g.lw-node[aria-label^="1082"]');
      if (!g) return 'null';
      const c = g.querySelector('circle[fill="transparent"]') || g;
      const r = c.getBoundingClientRect();
      return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
    })()`,
  ),
);
if (pts) await click(page, pts.x, pts.y);
await new Promise((r) => setTimeout(r, 700));
const after = await evaluate(page, `document.querySelectorAll('aside')[0].textContent`);
report.timeline = { before: before.slice(0, 28), after: after.slice(0, 28), changed: before !== after };
await screenshot(page, 'D:/agent工作区/.shots/verify-timeline.png');

/* ── 4. 解剖：点选叶绿体（解析卡已迁至右栏上半区） ── */
await goto(page, `${BASE}?preset=cell&variant=plant&compare=0`, 1400);
const chloro = await byText('叶绿体');
await click(page, chloro.x, chloro.y);
await new Promise((r) => setTimeout(r, 600));
report.anatomy = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const rail = document.querySelector('aside');
      const name = rail ? rail.querySelector('[data-structure-name]') : null;
      const grid = rail ? rail.querySelector('.grid') : null;
      const btns = rail ? [...rail.querySelectorAll('button')] : [];
      return JSON.stringify({
        detail: name ? name.textContent.trim() : null,
        gridCols: grid ? getComputedStyle(grid).gridTemplateColumns : null,
        buttonTop: btns.length ? Math.round(Math.min(...btns.map((b) => b.getBoundingClientRect().top))) : null
      });
    })()`,
  ),
);
await screenshot(page, 'D:/agent工作区/.shots/verify-cell.png');

/* ── 5. 深色主题对比度检查 ── */
await goto(page, `${BASE}?preset=refraction&angle=68&mode=water2air&theme=board`, 1500);
report.dark = JSON.parse(
  await evaluate(
    page,
    `(() => { const cs = getComputedStyle(document.querySelector('[data-theme=board]'));
      const h1 = getComputedStyle(document.querySelector('h1'));
      return JSON.stringify({ canvas: cs.getPropertyValue('--canvas').trim(), surface: cs.getPropertyValue('--surface').trim(), ink: cs.getPropertyValue('--ink').trim(), h1Color: h1.color, h1Size: h1.fontSize }); })()`,
  ),
);
await screenshot(page, 'D:/agent工作区/.shots/verify-dark.png');

report.console = errors;
console.log(JSON.stringify(report, null, 2));
cdp.close();
setTimeout(() => process.exit(0), 120);
