#!/usr/bin/env node
/**
 * 真题模式验图：注入 profit2.json（含 questionMeta），确认原题条件卡
 * 已经落在主白卡右侧遥测栏底端，且与底部三胶囊 Dock 完全零重叠。
 *
 *   node scripts/p1-question-shot.mjs
 */
import { readFileSync } from 'node:fs';
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const SHOTS = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';
const widget = JSON.parse(readFileSync('D:/agent工作区/livewidget-sandbox/docs/generated/profit2.json', 'utf8'));

const cdp = await connect();
const issues = [];
cdp.on('Runtime.exceptionThrown', (p) => issues.push('exception: ' + (p?.exceptionDetails?.text || '')));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') issues.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
});

const page = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(page, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await goto(page, `${BASE}?preset=unitcircle&json=1`, 1400);
const pos = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='JSON'); if(!b) return 'null'; const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
if (pos) {
  await click(page, pos.x, pos.y);
  await sleep(400);
}
await evaluate(
  page,
  `(() => { const ta=document.querySelector('textarea'); const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
    set.call(ta, ${JSON.stringify(JSON.stringify(widget))}); ta.dispatchEvent(new Event('input',{bubbles:true})); })()`,
);
await sleep(200);
const ap = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('校验并渲染')); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
await click(page, ap.x, ap.y);
await sleep(1200);

const m = await J(`(() => {
  const g = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
  const card = g('[data-question-card]');
  const dock = g('[data-dock]');
  const stage = g('[data-stage-card]');
  const rail = g('[data-rail-footer]');
  const overlap = card && dock
    ? Math.max(0, Math.min(card.right, dock.right) - Math.max(card.left, dock.left)) * Math.max(0, Math.min(card.bottom, dock.bottom) - Math.max(card.top, dock.top))
    : null;
  return JSON.stringify({
    title: document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : null,
    card, rail, stage, dock,
    insideStage: card && stage ? card.left >= stage.left && card.right <= stage.right && card.top >= stage.top && card.bottom <= stage.bottom : false,
    overlapArea: overlap,
    railIsBeforeDock: card && dock ? card.bottom <= dock.top : null,
  });
})()`);

console.log(JSON.stringify(m, null, 2));
await screenshot(page, `${SHOTS}/p1-teach-question.png`);
console.log('console issues:', issues.length ? issues.slice(0, 6) : 'none');

cdp.close();
setTimeout(() => process.exit(0), 60);
