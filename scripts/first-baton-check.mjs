#!/usr/bin/env node
/**
 * 第一棒自检：首页 / 教具页 / 级联弹层 / 真题模式 四态截图 + 控制台体检。
 *   node scripts/first-baton-check.mjs [--shot=all]
 */
import { connect, openPage, goto, screenshot, evaluate } from './cdp.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const SHOTS = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';

const cdp = await connect();
const issues = [];
cdp.on('Runtime.exceptionThrown', (p) => issues.push('exception: ' + (p?.exceptionDetails?.exception?.description || p?.exceptionDetails?.text || '')));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') issues.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
});

const page = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (expr) => JSON.parse(await evaluate(page, expr));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const probe = async (tag) => {
  const info = await J(`(() => {
    const q = (s) => document.querySelector(s);
    const r = (s) => { const el = q(s); if (!el) return null; const b = el.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; };
    return JSON.stringify({
      url: location.search,
      view: q('[data-view]') ? q('[data-view]').getAttribute('data-view') : null,
      h1: q('h1') ? q('h1').textContent.trim() : null,
      sidebar: r('[data-sidebar]'),
      stage: r('[data-stage-card]'),
      dock: r('[data-dock]'),
      homePrompt: r('[data-prompt-bar="home"]'),
      dockPrompt: r('[data-prompt-bar="dock"]'),
      showcase: document.querySelectorAll('[data-showcase]').length,
      popover: r('[data-curriculum-popover]'),
      questionCard: r('[data-question-card]'),
      railFooter: r('[data-rail-footer]'),
      pip: r('[data-pip]'),
      scroll: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
    });
  })()`);
  console.log(tag, JSON.stringify(info));
  return info;
};

/* 1. 首页 */
await goto(page, BASE, 1600);
await probe('HOME');
await screenshot(page, `${SHOTS}/p1-home.png`);

/* 2. 首页级联弹层（向上弹出） */
await evaluate(page, `document.querySelector('[data-curriculum-trigger]').click()`);
await sleep(420);
await probe('HOME-POPOVER');
await screenshot(page, `${SHOTS}/p1-home-popover.png`);
await evaluate(page, `document.querySelector('[data-curriculum-trigger]').click()`);
await sleep(220);

/* 3. 点击第一张卡片进入教具页 */
await evaluate(page, `document.querySelector('[data-showcase="sushi"]').click()`);
await sleep(900);
await probe('TEACH');
await screenshot(page, `${SHOTS}/p1-teach.png`);

/* 4. 教具页级联弹层 */
await evaluate(page, `document.querySelector('[data-curriculum-trigger]').click()`);
await sleep(420);
await probe('TEACH-POPOVER');
await screenshot(page, `${SHOTS}/p1-teach-popover.png`);
await evaluate(page, `document.querySelector('[data-curriculum-trigger]').click()`);
await sleep(200);

/* 5. 小窗 */
await evaluate(page, `document.querySelector('[data-testid="dock-pip"]').click()`);
await sleep(600);
await probe('PIP');
await screenshot(page, `${SHOTS}/p1-pip.png`);
await evaluate(page, `document.querySelector('[data-testid="dock-pip"]').click()`);
await sleep(200);

console.log('\nconsole issues:', issues.length ? issues.slice(0, 8) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
