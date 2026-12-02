/**
 * P4 验收：真实生成凸透镜教具，在 u = 22cm / f = 11cm（u = 2f）下检查
 *  - 无黑块（近黑像素计数）
 *  - 无绘制异常
 *  - 标签不重叠（宿主防重叠引擎生效：DOM 体检 + 画布内 pill 位置互斥）
 */
import { writeFileSync } from 'node:fs';
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';
import { HEALTH_EXPR, checkHealth } from './lib/layout-health.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const SHOTS = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';
const GEN = 'D:/agent工作区/livewidget-sandbox/docs/generated';

const failures = [];
const logs = [];
const assert = (c, m, d) => {
  logs.push({ ok: !!c, msg: m, detail: d });
  if (!c) failures.push(`${m}${d !== undefined ? ` — ${JSON.stringify(d)}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const t0 = Date.now();
const res = await fetch(`${BASE}api/generate`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ prompt: '初二物理，给学生直观讲一下凸透镜成像规律' }),
  signal: AbortSignal.timeout(240000),
});
const gen = await res.json();
assert(gen.ok, '[lens] 生成成功', { code: gen.code });
const widget = gen.widget;
writeFileSync(`${GEN}/lens-ios.json`, JSON.stringify(widget, null, 2));
console.log('·', (Date.now() - t0) / 1000 + 's', '| attempts', gen.attempts?.length, '| kind', widget.data?.kind);

const cdp = await connect();
const issues = [];
cdp.on('Runtime.exceptionThrown', (p) => issues.push(p?.exceptionDetails?.exception?.description || p?.exceptionDetails?.text));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') issues.push(p.type);
});
const page = await openPage(cdp);
const J = async (e) => JSON.parse(await evaluate(page, e));

await goto(page, `${BASE}?preset=refraction`, 1000);
const pos = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='JSON'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
await click(page, pos.x, pos.y);
await sleep(420);
await evaluate(
  page,
  `(() => { const ta=document.querySelector('textarea'); const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
    set.call(ta, ${JSON.stringify(JSON.stringify(widget))}); ta.dispatchEvent(new Event('input',{bubbles:true})); })()`,
);
const ap = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('校验并渲染')); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
await click(page, ap.x, ap.y);
await sleep(1000);

/* 把两个滑块设到 u=22 / f=11 */
const sliders = await J(`JSON.stringify([...document.querySelectorAll('.lw-slider input')].map((i)=>{const r=i.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,min:+i.min,max:+i.max,label:i.getAttribute('aria-label')}}))`);
const targets = { u: 22, f: 11 };
for (const s of sliders) {
  const key = Object.keys(targets).find((k) => (s.label || '').includes(k) || (s.label || '').includes(k === 'u' ? '物距' : '焦距'));
  if (!key) continue;
  const v = Math.min(s.max, Math.max(s.min, targets[key]));
  const x = s.x + ((v - s.min) / (s.max - s.min)) * s.w;
  await click(page, x, s.y + s.h / 2);
  await sleep(700);
}

const vals = await J(`JSON.stringify([...document.querySelectorAll('.num.text-\\\\[22px\\\\]')].map(e=>e.textContent.trim()))`);
const tele = await J(`(() => {
  const cells=[...document.querySelectorAll('div')].filter(d=>d.className.includes('num mt-1')&&d.className.includes('font-semibold'));
  return JSON.stringify(cells.map(c=>c.textContent.trim()));
})()`);
console.log('· 控件读数', JSON.stringify(vals), '| 遥测', JSON.stringify(tele));

const canvasProbe = await J(`(() => {
  const c=document.querySelector('canvas[aria-label="可编程实验画布"]');
  if(!c) return 'null';
  const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
  let black=0, ink=0;
  for(let i=0;i<d.length;i+=4){
    const a=d[i+3]; if(a<200) continue;
    ink++;
    if(d[i]<10 && d[i+1]<10 && d[i+2]<10) black++;
  }
  return JSON.stringify({ w:c.width, h:c.height, ink, black });
})()`);
assert(canvasProbe && canvasProbe.black < 40, '[lens] 无黑块（近黑像素极少）', canvasProbe);
assert(canvasProbe && canvasProbe.ink > 2000, '[lens] 画布已绘制内容', canvasProbe);
assert(await evaluate(page, `!document.body.textContent.includes('绘制脚本异常')`), '[lens] 无绘制异常');
assert(await evaluate(page, `!document.body.textContent.includes('脚本含受限标识符')`), '[lens] 脚本通过安全校验');

checkHealth(await evaluate(page, HEALTH_EXPR), assert, 'lens');
assert(issues.filter((i) => i !== 'warning').length === 0, '[lens] 零异常', issues.slice(0, 3));

await screenshot(page, `${SHOTS}/ai-lens-ios.png`);

for (const l of logs) console.log(`${l.ok ? 'PASS' : 'FAIL'}  ${l.msg}`);
if (failures.length) {
  console.error(`✗ ${failures.length} 项失败`);
  for (const f of failures) console.error('  · ' + f);
  cdp.close();
  setTimeout(() => process.exit(1), 80);
} else {
  console.log(`✓ 全部通过（${logs.length} 项）`);
  cdp.close();
  setTimeout(() => process.exit(0), 80);
}
