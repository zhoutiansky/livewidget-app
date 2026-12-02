#!/usr/bin/env node
/** 第三棒验收：彗星流光环（双主题）+ 教具库卡片投影安全区 */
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
const type = (t) =>
  evaluate(
    page,
    `(() => { const el=document.querySelector('[data-prompt-input="home"]'); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el, ${JSON.stringify(t)}); el.dispatchEvent(new Event('input',{bubbles:true})); })()`,
  );

const PROMPT = '讲一下合成氨与勒夏特列原理，能拖动温度和压强看平衡移动';

/* ① 浅色弹窗 */
await goto(page, BASE, 1500);
await type(PROMPT);
await tap('[aria-label="生成教具"]');
await sleep(3200);
const light = await J(`(() => {
  const g = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top) }; };
  const card = document.querySelector('[data-generation-overlay] > div');
  const cs = card ? getComputedStyle(card) : null;
  return JSON.stringify({
    theme: document.documentElement.getAttribute('data-theme'),
    comet: g('[data-comet]'),
    cardWidth: cs ? Math.round(parseFloat(cs.width)) : null,
    cardOverflow: cs ? cs.overflow : null,
    timer: document.querySelector('[data-generation-timer]')?.textContent,
    phase: document.querySelector('.lw-gen-phase-text')?.textContent,
    dots: [...document.querySelectorAll('[data-generation-steps] [data-step]')].map((e) => e.getAttribute('data-state')),
    promptLines: (() => { const el = document.querySelector('.lw-gen-prompt'); if (!el) return null; return { h: Math.round(el.getBoundingClientRect().height), overflow: getComputedStyle(el).textOverflow }; })(),
    hasEyebrow: !!document.querySelector('[data-generation-overlay]')?.textContent.includes('GENERATING'),
    hasPercent: !!document.querySelector('[data-generation-overlay]')?.textContent.includes('%'),
  });
})()`);
console.log('COMET-LIGHT', JSON.stringify(light, null, 1));
await screenshot(page, `${SHOTS}/p6-comet-light.png`);
await tap('[data-cancel-generation]');
await sleep(700);

/* ② 黑板弹窗 */
await tap('[data-theme-set="board"]');
await sleep(500);
await type(PROMPT);
await tap('[aria-label="生成教具"]');
await sleep(3200);
console.log('COMET-DARK', await evaluate(page, `document.documentElement.getAttribute('data-theme')`));
await screenshot(page, `${SHOTS}/p6-comet-dark.png`);
await tap('[data-cancel-generation]');
await sleep(800);

/* ③ 教具库 */
await tap('[data-nav="library"]');
await sleep(800);
const lib = await J(`(async () => {
  const mod = window.__LW_LIBRARY__;
  const scroll = document.querySelector('[data-library-scroll]');
  if (scroll && scroll.querySelector('.grid') === null) {
    const plaza = await import('/src/lib/plaza.js');
    for (const k of ['sushi','refraction','cell','syntax','profit','supply']) {
      if (plaza.PLAZA_BY_KEY[k]) await mod.upsert(plaza.PLAZA_BY_KEY[k].widget, { source: 'seed' });
    }
  }
  return JSON.stringify({ seeded: true });
})()`);
await sleep(700);
const geo = await J(`(() => {
  const box = document.querySelector('[data-library-scroll]');
  const first = box ? box.querySelector('[data-library-item]') : null;
  if (!box || !first) return JSON.stringify({ ok: false, count: document.querySelectorAll('[data-library-item]').length });
  const b = box.getBoundingClientRect();
  const f = first.getBoundingClientRect();
  const cs = getComputedStyle(box);
  return JSON.stringify({
    count: document.querySelectorAll('[data-library-item]').length,
    container: { left: Math.round(b.left), top: Math.round(b.top) },
    card: { left: Math.round(f.left), top: Math.round(f.top) },
    padding: cs.padding,
    shadowClearanceLeft: Math.round(f.left - b.left),
    shadowClearanceTop: Math.round(f.top - b.top),
    overflowX: cs.overflowX,
  });
})()`);
console.log('LIBRARY', lib, JSON.stringify(geo));
await screenshot(page, `${SHOTS}/p6-library.png`);

console.log('console issues:', issues.length ? issues.slice(0, 6) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
