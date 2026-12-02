#!/usr/bin/env node
/** 深色走查：教具库 / 广场 / 真题模式（原题条件卡）三处黑板外观 */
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tap = async (sel) => {
  const p = JSON.parse(await evaluate(page, `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'null'; const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`));
  if (!p) throw new Error('找不到 ' + sel);
  await click(page, p.x, p.y);
};

await goto(page, `${BASE}?theme=board`, 1400);
await tap('[data-nav="library"]');
await sleep(700);
await screenshot(page, `${SHOTS}/p2-library-dark.png`);

await tap('[data-nav="plaza"]');
await sleep(700);
await screenshot(page, `${SHOTS}/p2-plaza-dark.png`);

await goto(page, `${BASE}?preset=profit&theme=board`, 1500);
await sleep(600);
const q = JSON.parse(await evaluate(page, `(() => {
  const g = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right) }; };
  const card = g('[data-question-card]'); const dock = g('[data-dock]'); const stage = g('[data-stage-card]');
  const overlap = card && dock ? Math.max(0, Math.min(card.right, dock.right) - Math.max(card.left, dock.left)) * Math.max(0, Math.min(card.bottom, dock.bottom) - Math.max(card.top, dock.top)) : null;
  return JSON.stringify({ theme: document.documentElement.getAttribute('data-theme'), title: document.querySelector('h1')?.textContent, card, stage, dock, overlap, insideStage: card && stage ? card.left >= stage.left && card.bottom <= stage.bottom : false });
})()`));
console.log('QUESTION-DARK', JSON.stringify(q));
await screenshot(page, `${SHOTS}/p2-teach-dark-question.png`);

console.log('console issues:', issues.length ? issues.slice(0, 6) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
