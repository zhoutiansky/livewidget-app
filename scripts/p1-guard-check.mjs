#!/usr/bin/env node
/**
 * 交互护栏自查：
 *   1) 首页输入 + 回车 → 无 Key 时自动落到同主题离线预设（而不是白屏/报错）
 *   2) 空输入 → 轻提示，不发起请求
 *   3) 深色主题外观
 */
import { connect, openPage, goto, screenshot, evaluate } from './cdp.mjs';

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

/* 1) 空输入 */
await goto(page, BASE, 1200);
await evaluate(page, `document.querySelector('[data-prompt-input="home"]').focus()`);
await evaluate(
  page,
  `document.querySelector('[data-prompt-input="home"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`,
);
await sleep(400);
const t1 = await J(`JSON.stringify({ toast: document.querySelector('[data-toast]')?.textContent.trim(), view: document.querySelector('[data-view]')?.getAttribute('data-view') })`);
console.log('empty submit →', JSON.stringify(t1));

/* 2) 有内容 + 回车（无 Key 环境） */
await sleep(1200);
await evaluate(page, `(() => { const el = document.querySelector('[data-prompt-input="home"]');
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;
  set.call(el, '讲一下光的折射和全反射'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
await evaluate(
  page,
  `document.querySelector('[data-prompt-input="home"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`,
);
await sleep(2600);
const t2 = await J(`JSON.stringify({
  toast: document.querySelector('[data-toast]')?.textContent.trim(),
  view: document.querySelector('[data-view]')?.getAttribute('data-view'),
  h1: document.querySelector('h1')?.textContent.trim(),
})`);
console.log('prompt submit →', JSON.stringify(t2));

/* 3) 深色主题 */
await evaluate(page, `document.querySelector('[data-testid="dock-back"]')?.click()`);
await sleep(400);
await evaluate(page, `document.querySelector('[data-theme-set="board"]').click()`);
await sleep(600);
await screenshot(page, `${SHOTS}/p1-home-dark.png`);
await evaluate(page, `document.querySelector('[data-theme-set="paper"]').click()`);
await sleep(300);

console.log('console issues:', issues.length ? issues.slice(0, 6) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
