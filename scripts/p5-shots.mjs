#!/usr/bin/env node
/** 第五轮验收：光球浮层（双主题）/ 批注条原位变形 / 录音态 */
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
} catch {
  /* ignore */
}

const page = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(page, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tap = async (sel) => {
  const p = await J(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return 'null'; const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`);
  if (!p) throw new Error('找不到 ' + sel);
  await click(page, p.x, p.y);
};
const typePrompt = async (text) =>
  evaluate(
    page,
    `(() => { const el = document.querySelector('[data-prompt-input="home"]');
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      set.call(el, ${JSON.stringify(text)}); el.dispatchEvent(new Event('input', { bubbles: true })); })()`,
  );

const PROMPT = '讲一下合成氨与勒夏特列原理，能拖动温度和压强看平衡移动';

/* ① 浅色光球 */
await goto(page, BASE, 1500);
await typePrompt(PROMPT);
await tap('[aria-label="生成教具"]');
await sleep(3000);
console.log('ORB-LIGHT', await J(`JSON.stringify({
  orb: !!document.querySelector('[data-orb]'),
  steps: [...document.querySelectorAll('[data-generation-steps] [data-step]')].map((e) => e.getAttribute('data-state')),
  timer: document.querySelector('[data-generation-timer]')?.textContent,
})`));
await screenshot(page, `${SHOTS}/p5-orb-light.png`);
await tap('[data-cancel-generation]');
await sleep(700);

/* ② 黑板光球 */
await tap('[data-theme-set="board"]');
await sleep(500);
await typePrompt(PROMPT);
await tap('[aria-label="生成教具"]');
await sleep(3000);
await screenshot(page, `${SHOTS}/p5-orb-dark.png`);
await tap('[data-cancel-generation]');
await sleep(800);

/* ③ 教具页 · 批注条原位变形 */
await tap('[data-nav="home"]');
await sleep(500);
await tap('[data-showcase="sushi"]');
await sleep(900);
await tap('[data-testid="dock-annotate"]');
await sleep(700);
const bar = await J(`(() => {
  const g = (s) => { const el = document.querySelector(s); if (!el) return null; const b = el.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), left: Math.round(b.left), right: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; };
  const t = g('[data-annotation-toolbar]');
  const dockRow = g('[data-dock-row]');
  const dock = g('[data-dock]');
  const header = g('header');
  const overlap = t && header ? Math.max(0, Math.min(t.right, header.right) - Math.max(t.left, header.left)) * Math.max(0, Math.min(t.bottom, header.bottom) - Math.max(t.top, header.top)) : 0;
  return JSON.stringify({
    theme: document.documentElement.getAttribute('data-theme'),
    toolbar: t, dockRow, dock, header, overlapWithHeader: overlap,
    inks: document.querySelectorAll('[data-ink]').length,
    tools: [...document.querySelectorAll('[data-tool]')].map((e) => e.getAttribute('data-tool')),
    canvasVisible: !!document.querySelector('[data-annotation-canvas]'),
  });
})()`);
console.log('ANNOTATE', JSON.stringify(bar, null, 1));
await screenshot(page, `${SHOTS}/p5-annotate.png`);

/* 完成批注 → 恢复三胶囊 */
await tap('[data-tool="done"]');
await sleep(600);
console.log('AFTER-DONE', await J(`JSON.stringify({
  toolbar: !!document.querySelector('[data-annotation-toolbar]'),
  dockRowOpacity: getComputedStyle(document.querySelector('[data-dock-row]')).opacity,
})`));

/* ④ 首页录音态 */
await tap('[data-testid="dock-back"]');
await sleep(500);
await tap('[data-voice-toggle]');
await sleep(1800);
const voice = await J(`JSON.stringify({
  indicator: !!document.querySelector('[data-voice-indicator]'),
  timer: document.querySelector('[data-voice-timer]')?.textContent,
  stopIcon: !!document.querySelector('[data-voice-toggle] rect'),
  placeholder: document.querySelector('[data-prompt-input="home"]')?.placeholder,
})`);
console.log('VOICE', voice);
await screenshot(page, `${SHOTS}/p5-voice.png`);
await tap('[data-voice-toggle]');
await sleep(400);

console.log('console issues:', issues.length ? issues.slice(0, 8) : 'none');
cdp.close();
setTimeout(() => process.exit(0), 60);
