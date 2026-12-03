import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';
const cdp = await connect();
const p = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(p, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const tap = async (sel) => {
  const c = await J(`(() => { const b=document.querySelector(${JSON.stringify(sel)}); if(!b) return 'null'; const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  if (c) await click(p, c.x, c.y);
};
const BASE = 'http://127.0.0.1:5180/';

await goto(p, BASE, 1500);
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p14-home.png');

await goto(p, `${BASE}?preset=sushi`, 1400);
await tap('[data-testid="dock-pip"]');
await sleep(900);
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p14-pip.png');
await tap('[data-testid="dock-pip"]');
await sleep(300);

await goto(p, `${BASE}?preset=refraction`, 1500);
await sleep(700);
await J(`(async () => {
  const t = await window.__LW_CAPTURE_THUMB__();
  const widget = {
    schemaVersion: '1.0', template: 'InteractiveCanvasStage',
    meta: { title: '阿基米德的支点人生', subject: '物理', accent: 'indigo', grade: '初中' },
    pedagogy: { keyPoint: '杠杆原理', misconceptions: ['无'], variables: ['无'] },
    caption: { text: '杠杆', tone: 'insight' },
    data: { kind: 'canvas', controls: [], readouts: [] },
  };
  await window.__LW_LIBRARY__.upsert(widget, { thumb: t });
  return '1';
})()`);
await goto(p, BASE, 1200);
await tap('[data-nav="library"]');
await sleep(1400);
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p14-library.png');
cdp.close();
setTimeout(() => process.exit(0), 60);
