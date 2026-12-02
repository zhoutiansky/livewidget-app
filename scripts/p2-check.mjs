#!/usr/bin/env node
/**
 * 第二棒验收截图 + 功能自查
 *   1) 首页（浅色，2x 真实封面 + 4 引擎）
 *   2) 首页（黑板）
 *   3) 全学科广场（筛选胶囊 + 秒开）
 *   4) 教具页（黑板 + 级联弹层展开）
 * 另附：我的教具库（种子 6 件后）
 */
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
const center = async (sel) => {
  const v = await J(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'null';
    const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`);
  return v === 'null' ? null : v;
};
const tap = async (sel) => {
  const p = await center(sel);
  if (!p) throw new Error(`找不到 ${sel}`);
  await click(page, p.x, p.y);
};

/* 0) 种子：把 6 件广场教具写进教具库（等价于用户生成过 6 次） */
await goto(page, BASE, 1400);
const seeded = await J(`(async () => {
  const res = await fetch('/src/lib/plaza.js');
  return JSON.stringify({ ok: !!window.__LW_LIBRARY__ });
})()`);
console.log('library hook', JSON.stringify(seeded));

/* 1) 首页浅色 */
await goto(page, BASE, 1500);
const home = await J(`(() => {
  const cards = [...document.querySelectorAll('[data-showcase]')];
  return JSON.stringify({
    view: document.querySelector('[data-view]')?.getAttribute('data-view'),
    cards: cards.length,
    covers: [...document.querySelectorAll('[data-showcase] img')].length,
    titles: cards.map((c) => c.textContent.replace(/\\s+/g, ' ').trim().slice(0, 40)),
    badge: document.querySelector('[data-library-badge]')?.textContent || null,
    overflow: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
  });
})()`);
console.log('HOME', JSON.stringify(home, null, 1));
await screenshot(page, `${SHOTS}/p2-home.png`);

/* 2) 首页黑板 */
await tap('[data-theme-set="board"]');
await sleep(700);
await screenshot(page, `${SHOTS}/p2-home-dark.png`);
await tap('[data-theme-set="paper"]');
await sleep(400);

/* 3) 全学科广场 */
await tap('[data-nav="plaza"]');
await sleep(700);
const plaza = await J(`JSON.stringify({
  view: document.querySelector('[data-view]')?.getAttribute('data-view'),
  chips: document.querySelectorAll('[data-plaza-chip]').length,
  cards: document.querySelectorAll('[data-plaza-item]').length,
})`);
console.log('PLAZA', JSON.stringify(plaza));
await screenshot(page, `${SHOTS}/p2-plaza.png`);

/* 3b) 广场筛选：物理 */
await tap('[data-plaza-chip="物理"]');
await sleep(500);
console.log('PLAZA-物理 cards', await evaluate(page, `document.querySelectorAll('[data-plaza-item]').length`));
await tap('[data-plaza-chip="全部"]');
await sleep(400);

/* 4) 我的教具库（先种子 6 件） */
const seed = await J(`(async () => {
  const mod = window.__LW_LIBRARY__;
  if (!mod) return JSON.stringify({ err: 'no hook' });
  const plaza = await import('/src/lib/plaza.js');
  const keys = ['sushi', 'refraction', 'cell', 'syntax', 'profit', 'supply'];
  const out = [];
  for (const k of keys) {
    const p = plaza.PLAZA_BY_KEY[k];
    if (!p) continue;
    const r = await mod.upsert(p.widget, { source: 'seed' });
    out.push(r.record.title);
  }
  return JSON.stringify({ saved: out });
})()`);
console.log('SEED', JSON.stringify(seed));

await tap('[data-nav="library"]');
await sleep(800);
const lib = await J(`JSON.stringify({
  view: document.querySelector('[data-view]')?.getAttribute('data-view'),
  items: document.querySelectorAll('[data-library-item]').length,
  badge: document.querySelector('[data-library-badge]')?.textContent || null,
  empty: !!document.querySelector('[data-library-empty]'),
})`);
console.log('LIBRARY', JSON.stringify(lib));
await screenshot(page, `${SHOTS}/p2-library.png`);

/* 5) 教具页 · 黑板 + 级联展开 */
await tap('[data-nav="home"]');
await sleep(500);
await tap('[data-theme-set="board"]');
await sleep(500);
await tap('[data-showcase="sushi"]');
await sleep(900);
await tap('[data-curriculum-trigger]');
await sleep(600);
const picker = await J(`(() => {
  const rows = [...document.querySelectorAll('[data-curriculum-popover] [data-state]')];
  return JSON.stringify({
    theme: document.documentElement.getAttribute('data-theme'),
    states: rows.map((r) => r.getAttribute('data-testid') + ':' + r.getAttribute('data-state')),
    activeCount: rows.filter((r) => r.getAttribute('data-state') === 'active').length,
  });
})()`);
console.log('PICKER', JSON.stringify(picker));
await screenshot(page, `${SHOTS}/p2-teach-dark-popover.png`);

await tap('[data-curriculum-trigger]');
await sleep(300);
await screenshot(page, `${SHOTS}/p2-teach-dark.png`);

console.log('\nconsole issues:', issues.length ? issues.slice(0, 8) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
