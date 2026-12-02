#!/usr/bin/env node
/** 封版验收：连续滑块 / 9 节点时间轴 / 小窗 / 教具库真实缩略图 */
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const SHOTS = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';

const cdp = await connect();
const issues = [];
cdp.on('Runtime.exceptionThrown', (p) => issues.push('exception: ' + (p?.exceptionDetails?.text || '')));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') issues.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
});

const page = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(page, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tap = async (sel) => {
  const c = await J(`(() => { const b=document.querySelector(${JSON.stringify(sel)}); if(!b) return 'null'; const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  if (!c) throw new Error(sel);
  await click(page, c.x, c.y);
};
const setRange = async (sel, v) =>
  evaluate(page, `(() => { const el = document.querySelector(${JSON.stringify(sel)}); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el, '${v}'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);

/* ① 物理教具页：连续滑块手柄 + 遥测字号稳定 */
await goto(page, BASE, 1400);
await J(`(async () => { const r = await fetch('/docs/plaza-gen/buoyancy.json'); const w = await r.json(); window.__LW_LIBRARY__.open(w); return '1'; })()`);
await sleep(1300);
await setRange('.lw-slider input[type=range]', 0);
await sleep(350);
const small = await J(`(() => {
  const el = document.querySelector('[data-telemetry-value]');
  return JSON.stringify({ text: el?.textContent, fs: el ? getComputedStyle(el).fontSize : null });
})()`);
await setRange('.lw-slider input[type=range]', 980);
await sleep(400);
const big = await J(`(() => {
  const el = document.querySelector('[data-telemetry-value]');
  return JSON.stringify({ text: el?.textContent, fs: el ? getComputedStyle(el).fontSize : null });
})()`);
console.log('TELEMETRY-FONT', JSON.stringify({ small, big }));
await screenshot(page, `${SHOTS}/p10-physics.png`);

/* ② 9 节点时间轴 */
await goto(page, BASE, 1200);
await J(`(async () => { const r = await fetch('/docs/generated/dynasties.json'); const w = await r.json(); window.__LW_LIBRARY__.open(w); return '1'; })()`);
await sleep(1500);
const dyn = await J(`(() => {
  const mid = (r) => r.left + r.width / 2;
  const ticks = [...document.querySelectorAll('[data-tl-tick]')].map(e => mid(e.getBoundingClientRect()));
  const labels = [...document.querySelectorAll('[data-tl-label]')].map(e => e.getBoundingClientRect());
  const overlaps = [];
  for (let i = 0; i < labels.length; i += 1) for (let j = i + 1; j < labels.length; j += 1) {
    const ox = Math.min(labels[i].right, labels[j].right) - Math.max(labels[i].left, labels[j].left);
    if (ox > 1) overlaps.push([i, j, +ox.toFixed(1)]);
  }
  return JSON.stringify({
    n: ticks.length,
    tickLabelDrift: ticks.map((t, i) => +Math.abs(t - mid(labels[i])).toFixed(2)),
    labelOverlaps: overlaps.slice(0, 3),
    mapLabels: [...document.querySelectorAll('[data-year]')].length,
  });
})()`);
console.log('DYNASTY', JSON.stringify(dyn));
await screenshot(page, `${SHOTS}/p10-dynasty.png`);

/* ③ 小窗：底栏上方安全区 */
await goto(page, `${BASE}?preset=sushi`, 1300);
await tap('[data-testid="dock-pip"]');
await sleep(700);
const pip = await J(`(() => {
  const g = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
  const p = g('[data-pip]');
  const dock = g('[data-dock]');
  return JSON.stringify({ pip: p, dock, gap: dock && p ? Math.round(dock.top - p.bottom) : null, bridge: !!(window.__LW_PIP__ && typeof window.__LW_PIP__.registerSurface === 'function') });
})()`);
console.log('PIP', JSON.stringify(pip));
await screenshot(page, `${SHOTS}/p10-pip.png`);
await tap('[data-testid="dock-pip"]');
await sleep(300);

/* ④ 教具库：走一次真实生成，验证自动缩略图 */
await goto(page, BASE, 1300);
await evaluate(page, `(() => { const el = document.querySelector('[data-prompt-bar=home] input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el, '讲一下浮力，能拖动排开体积看浮力变化'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
await sleep(200);
await tap('[aria-label="生成教具"]');
for (let i = 0; i < 40; i += 1) {
  await sleep(2000);
  const done = await evaluate(page, `!document.querySelector('[data-generation-overlay]') && document.querySelector('[data-view="teach"]') ? '1' : '0'`);
  if (done === '1') break;
}
await sleep(1200);
if (await evaluate(page, '!!document.querySelector("[data-dock]")')) {
  await tap('[data-testid="dock-back"]');
  await sleep(600);
}
await tap('[data-nav="library"]');
await sleep(900);
const lib = await J(`(() => {
  const items = [...document.querySelectorAll('[data-library-item]')];
  const withThumb = items.filter((el) => el.querySelector('img[src^="data:image"]')).length;
  const first = items[0];
  const img = first?.querySelector('img');
  return JSON.stringify({ total: items.length, withThumb, firstSrc: img ? img.src.slice(0, 32) : null });
})()`);
console.log('LIBRARY', JSON.stringify(lib));
await screenshot(page, `${SHOTS}/p10-library.png`);

console.log('console issues:', issues.length ? issues.slice(0, 6) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
