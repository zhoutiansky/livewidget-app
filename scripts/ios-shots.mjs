/**
 * iPadOS 视觉验收：心脏流程 / 英语句式 / 凸透镜（真实 API）
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const BASE = process.env.LW_BASE || 'http://127.0.0.1:5180/';
const SHOTS = 'D:/agent工作区/livewidget-sandbox/docs/screenshots';
const GEN = 'D:/agent工作区/livewidget-sandbox/docs/generated';
mkdirSync(GEN, { recursive: true });

const failures = [];
const logs = [];
const assert = (cond, msg, detail) => {
  logs.push({ ok: !!cond, msg, detail });
  if (!cond) failures.push(`${msg}${detail !== undefined ? ` — ${JSON.stringify(detail)}` : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── 1. 真实生成透镜教具（验证 golden few-shot 是否被采纳） ── */
let gen;
let genMs = 0;
if (process.env.LW_REUSE === '1' && existsSync(`${GEN}/lens-ios.json`)) {
  gen = { ok: true, widget: JSON.parse(readFileSync(`${GEN}/lens-ios.json`, 'utf8')), attempts: [{}] };
  console.log('· 复用已生成的透镜 JSON');
} else {
  const t0 = Date.now();
  const res = await fetch(`${BASE}api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: '初二物理，给学生直观讲一下凸透镜成像规律' }),
    signal: AbortSignal.timeout(240000),
  });
  gen = await res.json();
  genMs = Date.now() - t0;
}
assert(gen.ok, '[lens] /api/generate 成功', { code: gen.code });
if (gen.ok) {
  writeFileSync(`${GEN}/lens-ios.json`, JSON.stringify(gen.widget, null, 2));
  console.log('· 生成耗时', (genMs / 1000).toFixed(1) + 's', '| attempts', gen.attempts?.length, '| kind', gen.widget.data.kind);
}

/* ── 2. 注入 + 截图 ── */
const cdp = await connect();
const consoleIssues = [];
cdp.on('Runtime.exceptionThrown', (p) => consoleIssues.push(p?.exceptionDetails?.exception?.description || p?.exceptionDetails?.text));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') consoleIssues.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
});
const page = await openPage(cdp);
const J = async (expr) => JSON.parse(await evaluate(page, expr));

async function inject(widget) {
  await goto(page, BASE, 1100);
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
  await sleep(950);
  return evaluate(page, `document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : ''`);
}

/* ── 2a. 心脏：点击「全身毛细血管」，验证底部步进同步 ── */
{
  const heart = JSON.parse(readFileSync(`${GEN}/heart.json`, 'utf8'));
  const title = await inject(heart);
  assert(title === heart.meta.title, '[heart] 渲染成功', title);

  const idx = heart.data.nodes.findIndex((n) => n.label.includes('全身'));
  const nodePos = await J(`(() => {
    const g=[...document.querySelectorAll('svg g.lw-node')].find(x=>x.getAttribute('aria-label')===${JSON.stringify(heart.data.nodes[idx].label)});
    if(!g) return 'null'; const r=g.getBoundingClientRect();
    return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2});
  })()`);
  assert(nodePos, '[heart] 找到目标节点');
  if (nodePos) {
    await click(page, nodePos.x, nodePos.y);
    await sleep(600);
  }
  const sync = await J(`(() => {
    const counts=[...document.querySelectorAll('.num.text-\\\\[22px\\\\]')].map(e=>e.textContent.trim());
    const progress=[...document.querySelectorAll('div')].filter(d=>d.style.width.endsWith('%')&&d.style.background.includes('accent')).map(d=>d.style.width);
    return JSON.stringify({ counts, expected: '${idx + 1} / ${heart.data.nodes.length}' });
  })()`);
  assert(sync.counts.every((c) => c === sync.expected), '[heart] 底部步进与画布选中同步', sync);

  const tracks = await J(`(() => {
    const paths=[...document.querySelectorAll('svg path')];
    const base=paths.filter(p=>p.getAttribute('stroke')==='#E5E5EA').length;
    const accents=paths.filter(p=>p.getAttribute('stroke')==='var(--accent)'&&p.getAttribute('stroke-width')==='3').length;
    const badges=[...document.querySelectorAll('svg circle[r="11"], svg circle[r="12"]')].length;
    const numbers=[...document.querySelectorAll('svg g.lw-node text')].filter(t=>/^\\d{2}$/.test(t.textContent.trim())).length;
    return JSON.stringify({ base, accents, badges, numbers });
  })()`);
  assert(tracks.base >= 1, '[heart] 连续主轨道存在', tracks);
  assert(tracks.badges === 0, '[heart] 已无任何方向徽章', tracks);
  assert(tracks.numbers === heart.data.nodes.length, '[heart] 每卡都有两位序号', tracks);
  await screenshot(page, `${SHOTS}/ai-heart-ios.png`);
}

/* ── 2b. 长难句 ── */
{
  const syntax = JSON.parse(readFileSync(`${GEN}/syntax.json`, 'utf8'));
  const title = await inject(syntax);
  assert(title === syntax.meta.title, '[syntax] 渲染成功', title);

  const probe = await J(`(() => {
    const chips=[...document.querySelectorAll('[data-block-id]')];
    const idle = chips.find((c) => c.getAttribute('aria-pressed') !== 'true') || chips[chips.length - 1];
    const cs=getComputedStyle(idle);
    return JSON.stringify({
      chips: chips.length,
      fontSize: cs.fontSize,
      borderWidth: cs.borderTopWidth,
      bg: cs.backgroundColor,
      suffixes: document.body.textContent.includes('↳'),
      ladder: [...document.querySelectorAll('[data-tree-id]')].length,
      arcs: [...document.querySelectorAll('svg path[stroke-width="1.5"]')].length,
      pills: [...document.querySelectorAll('svg rect[filter]')].length
    });
  })()`);
  assert(probe.chips >= 5, '[syntax] 词块渲染', probe);
  const fsPx = parseFloat(probe.fontSize);
  assert(fsPx >= 32 && fsPx <= 36, '[syntax] 大号排句 32–36px', probe.fontSize);
  assert(probe.borderWidth === '0px' && probe.bg === 'rgba(0, 0, 0, 0)', '[syntax] 默认无框', probe);
  assert(probe.suffixes === false, '[syntax] 已删除 ↳ 后缀', probe.suffixes);
  assert(probe.arcs === 0, '[syntax] 上方弧线已彻底移除', probe.arcs);
  assert(probe.ladder >= 5, '[syntax] 阶梯树节点渲染', probe.ladder);

  const clauseIdx = syntax.data.blocks.findIndex((b) => b.linkTo);
  if (clauseIdx >= 0) {
    const chipPos = await J(`(() => { const c=document.querySelectorAll('[data-block-id]')[${clauseIdx}]; const r=c.getBoundingClientRect();
      return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
    await click(page, chipPos.x, chipPos.y);
    await sleep(520);
    const sel = await J(`(() => {
      const c=document.querySelectorAll('[data-block-id]')[${clauseIdx}];
      const cs=getComputedStyle(c);
      const bar=c.querySelector('span[aria-hidden]');
      return JSON.stringify({ bg: cs.backgroundColor, bar: bar?getComputedStyle(bar).backgroundColor:null });
    })()`);
    assert(sel.bg !== 'rgba(0, 0, 0, 0)', '[syntax] 选中态淡彩胶囊', sel);
    assert(sel.bar && sel.bar !== 'rgba(0, 0, 0, 0)', '[syntax] 底部 3px 强调条', sel);
  }
  const segStyle = await J(`(() => {
    const seg=document.querySelector('.seg');
    if(!seg) return 'null';
    const cs=getComputedStyle(seg);
    const active=seg.querySelector('button[data-active="true"]');
    return JSON.stringify({ border: cs.borderTopWidth, bg: cs.backgroundColor, activeBg: active?getComputedStyle(active).backgroundColor:null });
  })()`);
  assert(segStyle && segStyle.border === '0px', '[seg] iOS 底槽无边框', segStyle);
  assert(segStyle && segStyle.activeBg === 'rgb(255, 255, 255)', '[seg] 激活滑块为纯白', segStyle);
  // 只看主干：修饰层折叠
  const treesBefore = await evaluate(page, `document.querySelectorAll('[data-tree-id]').length`);
  const togglePos = await J(`(() => { const b=[...document.querySelectorAll('.seg button')].find(x=>x.textContent.trim()==='只看主干'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  await click(page, togglePos.x, togglePos.y);
  await sleep(650);
  const treesAfter = await evaluate(page, `document.querySelectorAll('[data-tree-id]').length`);
  assert(treesAfter < treesBefore, '[syntax] 只看主干后修饰层折叠收起', { before: treesBefore, after: treesAfter });
  await screenshot(page, `${SHOTS}/ai-syntax-main.png`);
  const backPos = await J(`(() => { const b=[...document.querySelectorAll('.seg button')].find(x=>x.textContent.trim()==='完整句式'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
  await click(page, backPos.x, backPos.y);
  await sleep(650);
  const treesBack = await evaluate(page, `document.querySelectorAll('[data-tree-id]').length`);
  assert(treesBack === treesBefore, '[syntax] 切回完整句式后修饰层恢复', { before: treesBefore, back: treesBack });
  await screenshot(page, `${SHOTS}/ai-syntax-ios.png`);
}

/* ── 2c. 透镜（新生成的 iPadOS 版） ── */
if (gen.ok) {
  const lens = gen.widget;
  const title = await inject(lens);
  assert(title === lens.meta.title, '[lens] 渲染成功', title);

  const slider = await J(`(() => { const i=document.querySelector('.lw-slider input'); const r=i.getBoundingClientRect();
    return JSON.stringify({x:r.x,y:r.y,w:r.width,h:r.height,min:+i.min,max:+i.max}); })()`);
  const at = (v) => slider.x + ((v - slider.min) / (slider.max - slider.min)) * slider.w;
  await click(page, at(30), slider.y + slider.h / 2);
  await sleep(900);
  const ink = await evaluate(page, `(() => { const c=document.querySelector('canvas[aria-label="可编程实验画布"]'); if(!c) return 0;
    const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data; let n=0; for(let i=3;i<d.length;i+=4) if(d[i]>0) n++; return n; })()`);
  assert(ink > 2000, '[lens] 画布已绘制', { ink });
  assert(await evaluate(page, `!document.body.textContent.includes('绘制脚本异常')`), '[lens] 无脚本异常');
  await screenshot(page, `${SHOTS}/ai-lens-ios.png`);

}

assert(consoleIssues.length === 0, '零控制台报错', consoleIssues.slice(0, 3));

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
