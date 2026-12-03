import { connect, openPage, goto, evaluate } from './cdp.mjs';
import { mkdir, writeFile } from 'node:fs/promises';

const BASE = 'http://127.0.0.1:5180/';
const OUT = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';

const cdp = await connect();
const p = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(p, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const shotClip = async (clip, out, scale = 6) => {
  const { data } = await p.send('Page.captureScreenshot', {
    format: 'png',
    clip: { x: clip.x, y: clip.y, width: clip.width, height: clip.height, scale },
    captureBeyondViewport: false,
  });
  await mkdir(OUT, { recursive: true });
  await writeFile(out, Buffer.from(data, 'base64'));
};

await goto(p, BASE, 1600);

/* 侧栏图标几何：8 条射线全部有 stroke，且不越出 24 视口 */
const geo = await J(`(() => {
  const btn = document.querySelector('[data-theme-set="paper"]');
  const svg = btn && btn.querySelector('svg');
  if (!svg) return 'null';
  const paths = [...svg.querySelectorAll('path')];
  const rays = paths.filter((pa) => {
    const cs = getComputedStyle(pa);
    return cs.stroke !== 'none' && !!pa.getAttribute('d');
  });
  const d = [...svg.querySelectorAll('path, circle')].map((el) => el.getAttribute('d') || el.getAttribute('r'));
  const box = svg.getBoundingClientRect();
  const parent = svg.parentElement.getBoundingClientRect();
  return JSON.stringify({
    viewBox: svg.getAttribute('viewBox'),
    strokePaths: rays.length,
    totalShapes: paths.length,
    bottomRay: paths.some((pa) => (pa.getAttribute('d') || '').startsWith('M12 22.5')),
    bottomRayStroke: (() => { const el = paths.find((pa) => (pa.getAttribute('d') || '').startsWith('M12 22.5')); return el ? getComputedStyle(el).stroke : null; })(),
    iconBox: { w: +box.width.toFixed(1), h: +box.height.toFixed(1), top: +box.top.toFixed(1), bottom: +box.bottom.toFixed(1) },
    parentBox: { top: +parent.top.toFixed(1), bottom: +parent.bottom.toFixed(1) },
    clipped: box.bottom > parent.bottom + 0.5,
  });
})()`);
console.log('SUN', JSON.stringify(geo));

const r = await J(`(() => {
  const el = document.querySelector('[data-theme-toggle]').getBoundingClientRect();
  return JSON.stringify({ x: el.x, y: el.y, w: el.width, h: el.height });
})()`);
await shotClip({ x: r.x, y: r.y, width: r.w, height: r.h }, `${OUT}/p15-sun-paper.png`);
await evaluate(p, `(() => { document.querySelector('[data-theme-set="board"]').click(); return '1'; })()`);
await sleep(700);
await shotClip({ x: r.x, y: r.y, width: r.w, height: r.h }, `${OUT}/p15-sun-board.png`);
await evaluate(p, `(() => { document.querySelector('[data-theme-set="paper"]').click(); return '1'; })()`);
await sleep(400);

/* 顺带核对侧栏其它图标是否被容器裁切 */
const others = await J(`(() => {
  const out = [];
  document.querySelectorAll('aside svg, [data-theme-toggle] svg').forEach((svg) => {
    const b = svg.getBoundingClientRect();
    const pa = svg.parentElement.getBoundingClientRect();
    if (b.bottom > pa.bottom + 0.5 || b.right > pa.right + 0.5) out.push({ w: pa.width, h: pa.height, bottom: b.bottom - pa.bottom });
  });
  return JSON.stringify({ clipped: out.slice(0, 5), icons: document.querySelectorAll('aside svg').length });
})()`);
console.log('OTHERS', others);

cdp.close();
setTimeout(() => process.exit(0), 60);
