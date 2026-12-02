#!/usr/bin/env node
/** 第七轮验收：SVG 弧环弹窗 / 历史时间轴 / 眼球近视画布 / 英语长难句积木 */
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
const openJson = async (file) => {
  await J(`(async () => { const r = await fetch(${JSON.stringify('/docs/generated/' + file)}); const w = await r.json(); window.__LW_LIBRARY__.open(w); return '1'; })()`);
  await sleep(1300);
};

/* ① 浅色弧环弹窗 */
await goto(page, BASE, 1500);
await evaluate(
  page,
  `(() => { const el=document.querySelector('[data-prompt-input="home"]'); const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el,'讲一下合成氨与勒夏特列原理'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`,
);
await tap('[aria-label="生成教具"]');
await sleep(3200);
console.log('ARC', await J(`JSON.stringify({
  arc: !!document.querySelector('.lw-arc'),
  svgPath: !!document.querySelector('.lw-arc-path'),
  blurLayers: document.querySelectorAll('.lw-arc .lw-comet-glow').length,
  timer: document.querySelector('[data-generation-timer]')?.textContent,
})`));
await screenshot(page, `${SHOTS}/p7-arc-light.png`);
await tap('[data-cancel-generation]');
await sleep(700);

/* ② 历史时间轴 */
await openJson('semicolonial.json');
const tl = await J(`(() => {
  const aside = document.querySelector('aside');
  const ticks = [...document.querySelectorAll('[data-tl-tick]')].map((el) => Math.round(el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2));
  const labels = [...document.querySelectorAll('[data-tl-label]')].map((el) => Math.round(el.getBoundingClientRect().left + el.getBoundingClientRect().width / 2));
  return JSON.stringify({
    curveTitle: document.querySelector('[data-curve] .label-xs')?.textContent,
    capsule: [...document.querySelectorAll('span.label-xs')].map((e) => e.textContent).filter((t) => t !== '时间轴').slice(-1)[0],
    ticks, labels,
    rail: aside ? { client: aside.clientHeight, scroll: aside.scrollHeight } : null,
    nativeScrollbarW: aside ? aside.offsetWidth - aside.clientWidth : null,
  });
})()`);
console.log('TIMELINE', JSON.stringify(tl));
await screenshot(page, `${SHOTS}/p7-timeline.png`);

/* ③ 眼球近视画布 */
await openJson('myopia.json');
await sleep(600);
await screenshot(page, `${SHOTS}/p7-myopia.png`);
const cv = await J(`JSON.stringify({
  canvas: !!document.querySelector('[data-stage-card] canvas'),
  warnCollapse: (() => { const c = document.querySelector('.lw-collapse'); return c ? { open: c.getAttribute('data-open'), rows: getComputedStyle(c).gridTemplateRows } : null; })(),
})`);
console.log('MYOPIA', cv);

/* ④ 英语长难句 */
await openJson('encouragement.json');
const before = await J(`(() => {
  const wrap = document.querySelector('[data-stage-card]');
  const ladder = document.querySelector('[data-ladder]');
  return JSON.stringify({
    overflowX: ladder ? ladder.scrollWidth - ladder.clientWidth : null,
    stageOverflow: wrap ? wrap.scrollWidth - wrap.clientWidth : null,
    rootOverflow: [...document.querySelectorAll('[data-tree-id] button')].map((b) => b.scrollWidth - b.clientWidth).filter((v) => v > 0),
  });
})()`);
console.log('SYNTAX-BEFORE', before);
const chip = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='宾语从句'); if(!b) return 'null'; const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
if (chip && chip !== 'null') {
  await click(page, chip.x, chip.y);
  await sleep(1100);
}
const after = await J(`(() => {
  const el = document.querySelector('[data-tree-id] [aria-pressed="true"]');
  const card = el ? el.closest('[data-tree-id]') : null;
  const r = card ? card.getBoundingClientRect() : null;
  const stage = document.querySelector('[data-stage-card]').getBoundingClientRect();
  return JSON.stringify({
    selectedRole: el ? el.querySelector('span')?.textContent : null,
    cardInView: r ? r.top >= stage.top - 2 && r.bottom <= stage.bottom + 2 : null,
    scrolled: (() => { const sc = document.querySelector('[data-stage-card] .overflow-auto'); return sc ? sc.scrollTop : null; })(),
  });
})()`);
console.log('SYNTAX-AFTER', after);
await screenshot(page, `${SHOTS}/p7-syntax.png`);

console.log('console issues:', issues.length ? issues.slice(0, 6) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
