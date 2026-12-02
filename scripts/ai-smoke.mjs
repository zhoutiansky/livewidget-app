/**
 * AI 真实生成冒烟：三道原题 → /api/generate → 注入沙盒 → 1920×1080 截图 + 交互断言
 *   node scripts/ai-smoke.mjs
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const SHOTS = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';
const GEN = 'D:/agent工作区/livewidget-sandbox/docs/generated';
mkdirSync(GEN, { recursive: true });

const failures = [];
const logs = [];
const consoleIssues = [];
const assert = (cond, msg, detail) => {
  logs.push({ ok: !!cond, msg, detail });
  if (!cond) failures.push(`${msg}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`);
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const CASES = [
  {
    slug: 'lens',
    prompt: '初二物理，给学生直观讲一下凸透镜成像规律',
    expect: (w) => w.template === 'InteractiveCanvasStage' && w.data.kind === 'programmable',
    expectMsg: '透镜题 → InteractiveCanvasStage / programmable',
  },
  {
    slug: 'syntax',
    prompt: '拆解英语长难句“The teacher who inspired me to love physics works in this school”，区分主谓宾与定语从句',
    expect: (w) => w.template === 'AnatomyBlockStage' && w.data.kind === 'syntax',
    expectMsg: '长难句 → AnatomyBlockStage / syntax',
  },
  {
    slug: 'heart',
    prompt: '拆解人类心脏的四个腔室以及体循环、肺循环的血液流向',
    expect: (w) => w.template === 'AnatomyBlockStage' && w.data.kind === 'flow',
    expectMsg: '心脏 → AnatomyBlockStage / flow',
  },
];

/* ── 1. 真实生成 ── */
const widgets = {};
const REUSE = process.env.LW_REUSE === '1';
for (const c of CASES) {
  if (REUSE && existsSync(`${GEN}/${c.slug}.json`)) {
    const w = JSON.parse(readFileSync(`${GEN}/${c.slug}.json`, 'utf8'));
    widgets[c.slug] = w;
    assert(c.expect(w), c.expectMsg, { template: w.template, kind: w.data.kind });
    log(`[${c.slug}] 复用已生成 JSON · ${w.template}/${w.data.kind} · ${w.meta.title}`, { reused: true });
    continue;
  }
  const t0 = Date.now();
  const res = await fetch(`${BASE}api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: c.prompt }),
    signal: AbortSignal.timeout(240000),
  });
  const ms = Date.now() - t0;
  const j = await res.json().catch(() => ({}));
  if (!j.ok) {
    assert(false, `[${c.slug}] 生成失败`, { status: res.status, code: j.code, message: j.message, attempts: j.attempts });
    continue;
  }
  widgets[c.slug] = j.widget;
  writeFileSync(`${GEN}/${c.slug}.json`, JSON.stringify(j.widget, null, 2));
  const w = j.widget;
  assert(c.expect(w), c.expectMsg, { template: w.template, kind: w.data.kind });
  log(`[${c.slug}] ${(ms / 1000).toFixed(1)}s · ${w.template}/${w.data.kind} · ${w.meta.title}`,
    { attempts: j.attempts?.length, repairs: (j.repairs || []).length, usage: j.usage?.total_tokens });
}

function log(msg, detail) {
  console.log('·', msg, detail ? JSON.stringify(detail) : '');
}

/* ── 2. 注入沙盒并截图 ── */
const cdp = await connect();
cdp.on('Runtime.exceptionThrown', (p) => consoleIssues.push(p?.exceptionDetails?.exception?.description || p?.exceptionDetails?.text));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') consoleIssues.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
});

const page = await openPage(cdp);
const J = async (expr) => JSON.parse(await evaluate(page, expr));

async function inject(widget) {
  await goto(page, `${BASE}?preset=sushi`, 1100);
  const pos = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='JSON'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  await click(page, pos.x, pos.y);
  await sleep(420);
  await evaluate(
    page,
    `(() => { const ta=document.querySelector('textarea'); const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
      set.call(ta, ${JSON.stringify(JSON.stringify(widget))}); ta.dispatchEvent(new Event('input',{bubbles:true})); return ta.value.length; })()`,
  );
  const ap = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('校验并渲染')); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  await click(page, ap.x, ap.y);
  await sleep(900);
  return evaluate(page, `document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : ''`);
}

/* ── 2a. 凸透镜：真实拖动滑块跨过焦距 ── */
if (widgets.lens) {
  const title = await inject(widgets.lens);
  assert(title === widgets.lens.meta.title, '[lens] 注入并渲染成功', title);

  const readT = () => J(`(() => {
    const cells=[...document.querySelectorAll('div')].filter(d=>d.className==='num mt-1 text-[30px] font-semibold leading-none'||d.className.includes('text-[30px] font-semibold'));
    return JSON.stringify({ values: cells.map(c=>c.textContent.trim()), warn: document.body.textContent.includes('临界状态') });
  })()`);

  const slider = await J(`(() => { const i=document.querySelector('.lw-slider input'); const r=i.getBoundingClientRect();
    return JSON.stringify({x:r.x,y:r.y,w:r.width,h:r.height,min:+i.min,max:+i.max}); })()`);
  const at = (val) => slider.x + ((val - slider.min) / (slider.max - slider.min)) * slider.w;

  const before = await readT();
  const banner = () => evaluate(page, `document.body.textContent.includes('绘制脚本异常')`);
  const inkNow = () => evaluate(page, `(() => { const c=document.querySelector('canvas[aria-label="可编程实验画布"]'); if(!c) return 0;
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=3;i<d.length;i+=4) if(d[i]>0) n++; return n; })()`);

  // 滑动扫描：覆盖小于/等于/大于焦距的各段，包括曾触发 setLineDash 异常的参数点
  const sweep = [8, 14, 20, 30, 50];
  const samples = [];
  for (const u of sweep) {
    await click(page, at(u), slider.y + slider.h / 2);
    await sleep(620);
    const err = await banner();
    const ink = await inkNow();
    samples.push({ u, err, ink });
    assert(!err, `[lens] u=${u}cm 时无绘制异常`, { err });
    assert(ink > 2000, `[lens] u=${u}cm 时画布有光路`, { ink });
    if (u === 8) await screenshot(page, `${SHOTS}/ai-lens-near.png`);
    if (u === 50) await screenshot(page, `${SHOTS}/ai-lens-u50.png`);
  }
  const far = await readT();
  assert(JSON.stringify(before) !== JSON.stringify(far), '[lens] 拖动滑块后读数实时变化', { before, far });
  log('[lens] 扫描样本', samples.map((x) => x.u + 'cm:' + x.ink));
  await screenshot(page, `${SHOTS}/ai-lens.png`);
}

/* ── 2b. 英语长难句：积木 + 连线 + 主干切换 ── */
if (widgets.syntax) {
  const title = await inject(widgets.syntax);
  assert(title === widgets.syntax.meta.title, '[syntax] 注入并渲染成功', title);

  const info = await J(`(() => {
    const chips=[...document.querySelectorAll('[data-block-id]')];
    const arcs=[...document.querySelectorAll('svg path[marker-end]')];
    return JSON.stringify({ blocks: chips.length, arcs: arcs.length, first: chips[0]?.textContent.trim(), hasToggle: [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='只看主干') });
  })()`);
  assert(info.blocks >= 5, '[syntax] 积木块渲染', info);
  assert(info.arcs >= 1, '[syntax] 修饰关系弧线渲染', info.arcs);
  assert(info.hasToggle, '[syntax] 提供主干切换');

  // 点击第二个块 → 右侧解析更新
  const second = await J(`(() => { const c=document.querySelectorAll('[data-block-id]')[1]; const r=c.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2,txt:c.textContent.trim()}); })()`);
  await click(page, second.x, second.y);
  await sleep(500);
  const rail = await evaluate(page, `document.querySelector('aside')?.textContent || ''`);
  assert(rail.includes('成分解析') || rail.includes(second.txt.slice(0, 6)), '[syntax] 点击词块后解析区联动');
  await screenshot(page, `${SHOTS}/ai-syntax.png`);

  // 只看主干
  const before = info.blocks;
  const toggle = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='只看主干'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  await click(page, toggle.x, toggle.y);
  await sleep(520);
  const after = await evaluate(page, `document.querySelectorAll('[data-block-id]').length`);
  assert(after < before, '[syntax] 切到「只看主干」后块数减少', { before, after });
}

/* ── 2c. 血液循环：节点 + 点击高亮 + 逐步推演 ── */
if (widgets.heart) {
  const title = await inject(widgets.heart);
  assert(title === widgets.heart.meta.title, '[flow] 注入并渲染成功', title);

  const info = await J(`(() => {
    const nodes=[...document.querySelectorAll('svg g.lw-node')];
    return JSON.stringify({ nodes: nodes.length, hasStep: [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='下一步') });
  })()`);
  assert(info.nodes >= 6, '[flow] 流程图节点渲染', info);
  assert(info.hasStep, '[flow] 提供逐步推演');

  const first = await J(`(() => { const g=document.querySelectorAll('svg g.lw-node')[0]; const r=g.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  await click(page, first.x, first.y);
  await sleep(560);
  const dimmed = await evaluate(page, `[...document.querySelectorAll('svg g.lw-node')].filter(g=>Number(g.getAttribute('opacity'))<1).length`);
  assert(dimmed > 0, '[flow] 点击节点后非路径节点被淡化', { dimmed });
  await screenshot(page, `${SHOTS}/ai-flow.png`);

  const stepBtn = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='下一步'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  const before = await evaluate(page, `document.querySelector('.num.text-\\\\[22px\\\\]')?.textContent || ''`);
  await click(page, stepBtn.x, stepBtn.y);
  await sleep(420);
  const after = await evaluate(page, `document.querySelector('.num.text-\\\\[22px\\\\]')?.textContent || ''`);
  assert(before !== after, '[flow] 逐步推演推进进度', { before, after });
  await screenshot(page, `${SHOTS}/ai-flow-step.png`);
}

assert(consoleIssues.length === 0, 'AI 生成页零控制台报错', consoleIssues.slice(0, 4));

for (const l of logs) console.log(`${l.ok ? 'PASS' : 'FAIL'}  ${l.msg}`);
console.log('');
if (failures.length) {
  console.error(`✗ ${failures.length} 项失败：`);
  for (const f of failures) console.error('  · ' + f);
  cdp.close();
  setTimeout(() => process.exit(1), 80);
} else {
  console.log(`✓ 全部通过（${logs.length} 项）`);
  cdp.close();
  setTimeout(() => process.exit(0), 80);
}
