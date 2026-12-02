#!/usr/bin/env node
/** 第四轮验收：生成进度浮层（双主题）/ 录音声纹 / 合成氨对齐 */
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const SHOTS = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';

const cdp = await connect();
const issues = [];
cdp.on('Runtime.exceptionThrown', (p) => issues.push('exception: ' + (p?.exceptionDetails?.text || '')));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') issues.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
});

try {
  await cdp.send('Browser.grantPermissions', { origin: 'http://127.0.0.1:5180', permissions: ['audioCapture'] });
} catch (e) {
  console.log('grant failed', e.message);
}

const page = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(page, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tap = async (sel) => {
  const p = await J(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'null'; const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`);
  if (!p) throw new Error('找不到 ' + sel);
  await click(page, p.x, p.y);
};
const typePrompt = async (text) => {
  await evaluate(
    page,
    `(() => { const el = document.querySelector('[data-prompt-input="home"]');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(el, ${JSON.stringify(text)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`,
  );
};
const PROMPT = '讲一下合成氨与勒夏特列原理，能拖动温度和压强看平衡移动';

/* ① 浅色进度浮层 */
await goto(page, BASE, 1500);
await typePrompt(PROMPT);
await tap('[aria-label="生成教具"]');
await sleep(3200);
const light = await J(`JSON.stringify({
  overlay: !!document.querySelector('[data-generation-overlay]'),
  steps: [...document.querySelectorAll('[data-generation-steps] [data-step]')].map((e) => e.getAttribute('data-state')),
  timer: document.querySelector('[data-generation-timer]')?.textContent,
})`);
console.log('OVERLAY-LIGHT', light);
await screenshot(page, `${SHOTS}/p4-generating-light.png`);
await tap('[data-cancel-generation]');
await sleep(700);

/* ② 黑板进度浮层 */
await tap('[data-theme-set="board"]');
await sleep(500);
await typePrompt(PROMPT);
await tap('[aria-label="生成教具"]');
await sleep(3200);
console.log('OVERLAY-DARK', await evaluate(page, `document.documentElement.getAttribute('data-theme')`));
await screenshot(page, `${SHOTS}/p4-generating-dark.png`);
await tap('[data-cancel-generation]');
await sleep(800);

/* ③ 录音声纹（黑板下也拍一张） */
await tap('[data-voice-toggle]');
await sleep(2200);
const voice = await J(`JSON.stringify({
  indicator: !!document.querySelector('[data-voice-indicator]'),
  bars: document.querySelectorAll('[data-voice-indicator] span').length,
  label: document.querySelector('[data-voice-indicator]')?.textContent,
  listening: !!document.querySelector('[aria-label="停止语音输入"]'),
})`);
console.log('VOICE', voice);
await screenshot(page, `${SHOTS}/p4-voice-dark.png`);
await tap('[data-voice-toggle]');
await sleep(500);

/* ④ 合成氨：修复后渲染 */
await tap('[data-theme-set="paper"]');
await sleep(400);
const opened = await J(`(async () => {
  const r = await fetch('/docs/generated/ammonia.json');
  const w = await r.json();
  window.__LW_LIBRARY__.open(w);
  return JSON.stringify({ title: w.meta.title });
})()`);
await sleep(1200);
console.log('AMMONIA', opened, await evaluate(page, `document.querySelector('h1')?.textContent`));
await screenshot(page, `${SHOTS}/p4-ammonia.png`);

console.log('console issues:', issues.length ? issues.slice(0, 8) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
