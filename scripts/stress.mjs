/**
 * 压力验收：常规修复复核 + 前瞻防御注入（10 节点 / 10 结构 / 10 概念卡 / θ=90°）。
 * 全程 Edge + CDP，1920×1080。
 */
import { readFileSync } from 'node:fs';
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const BASE = 'http://127.0.0.1:5180/';
const errors = [];
const cdp = await connect();
cdp.on('Runtime.exceptionThrown', (p) => errors.push('exception: ' + (p?.exceptionDetails?.text || '')));
cdp.on('Runtime.consoleAPICalled', (p) => {
  if (p.type === 'error' || p.type === 'warning') errors.push(p.type + ': ' + (p.args || []).map((a) => a.value ?? a.description ?? '').join(' '));
});
const page = await openPage(cdp);

const J = async (expr) => JSON.parse(await evaluate(page, expr));

const scrollInfo = () =>
  J(`JSON.stringify({ sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth, ih: innerHeight, iw: innerWidth })`);

/** 通过 JSON 抽屉注入一份教具 */
async function inject(model) {
  const btn = await J(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'JSON'); const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width/2, y: r.y + r.height/2 }); })()`);
  await click(page, btn.x, btn.y);
  await new Promise((r) => setTimeout(r, 450));
  await evaluate(
    page,
    `(() => { const ta = document.querySelector('textarea'); const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
      set.call(ta, ${JSON.stringify(JSON.stringify(model))}); ta.dispatchEvent(new Event('input',{bubbles:true})); return ta.value.length; })()`,
  );
  const apply = await J(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('校验并渲染')); const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x+r.width/2, y: r.y+r.height/2 }); })()`);
  await click(page, apply.x, apply.y);
  await new Promise((r) => setTimeout(r, 900));
  const err = await evaluate(page, `(() => { const box = [...document.querySelectorAll('div')].find(d => d.className.includes('text-\\\\[var(--warn)\\\\]')); return box ? box.textContent.slice(0,80) : null; })()`);
  return { title: await evaluate(page, `document.querySelector('h1').textContent.trim()`), err };
}

const out = {};

/* ══ A. 常规修复复核 ══ */

// A1 生物页对比模式：两细胞互不接触
await goto(page, `${BASE}?preset=cell&compare=1`, 1600);
out.compare = await J(`(() => {
  const a = document.querySelector('svg[aria-label="动物细胞"] > g');
  const b = document.querySelector('svg[aria-label="植物细胞"] > g');
  const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
  return JSON.stringify({
    animalRight: +ra.right.toFixed(1),
    plantLeft: +rb.left.toFixed(1),
    gap: +(rb.left - ra.right).toFixed(1),
    overlap: ra.right > rb.left,
    animalW: +ra.width.toFixed(1),
    plantW: +rb.width.toFixed(1)
  });
})()`);
out.compareScroll = await scrollInfo();
await screenshot(page, 'D:/agent工作区/.shots/s1-compare.png');

// A2 苏轼页：曲线节点/年份在容器内 + 实线虚线同源
await goto(page, `${BASE}?preset=sushi`, 1700);
out.sushi = await J(`(() => {
  const sc = document.querySelector('.lw-hscroll');
  const inner = sc.firstElementChild;
  const ib = inner.getBoundingClientRect();
  const labels = [...document.querySelectorAll('[data-year]')];
  const dots = [...document.querySelectorAll('svg[aria-label="情绪曲线"] circle')].filter(c => !c.classList.contains('lw-focus-ring'));
  const lb = labels.map(l => { const r = l.getBoundingClientRect(); return { year: l.textContent.trim(), left: +r.left.toFixed(1), right: +r.right.toFixed(1) }; });
  return JSON.stringify({
    contentW: +ib.width.toFixed(1),
    firstLeft: Math.min(...lb.map(l => l.left)) - ib.left,
    lastRight: ib.right - Math.max(...lb.map(l => l.right)),
    allLabelsInside: lb.every(l => l.left >= ib.left - 0.5 && l.right <= ib.right + 0.5),
    labels: lb.map(l => l.year),
    dotCount: dots.length,
    dotsInsideSvg: dots.every(d => { const r = d.getBoundingClientRect(); return r.left >= ib.left - 0.5 && r.right <= ib.right + 0.5; })
  });
})()`);
out.route = await J(`(() => {
  const paths = [...document.querySelectorAll('svg[aria-label*="行迹地图"] path')];
  const dashed = paths.find(p => p.getAttribute('stroke-dasharray'));
  const solid = paths.find(p => p.getAttribute('stroke-width') === '2.8');
  const dd = dashed.getAttribute('d'), sd = solid.getAttribute('d');
  return JSON.stringify({ solidIsPrefixOfDashed: dd.startsWith(sd), solidLen: sd.length, dashedLen: dd.length, head: sd.slice(0, 40) });
})()`);
await screenshot(page, 'D:/agent工作区/.shots/s1-sushi.png');

/* ══ B. 压力注入 ══ */

// B1 10 节点时间轴 → 自动横向滚动
const sushi = JSON.parse(readFileSync('../livewidget-pedagogy-skill/fixtures/sushi-timeline.json', 'utf8'));
const ten = JSON.parse(JSON.stringify(sushi));
const extra = ['苏州', '常州', '润州', '虔州'];
ten.data.nodes = [
  ...ten.data.nodes,
  ...extra.map((place, i) => ({
    ...ten.data.nodes[2],
    id: 'x' + i,
    year: String(1105 + i * 5),
    place,
    x: 200 + i * 180,
    y: 150 + (i % 3) * 90,
    emotion: 40 + i * 10,
    title: '迁' + place.slice(0, 2),
    poem: { text: '此心安处是吾乡', source: '《定风波·南海归赠》' },
  })),
];
out.tenNodes = { inject: await inject(ten), scroll: await scrollInfo() };
out.tenNodes.curve = await J(`(() => {
  const sc = document.querySelector('.lw-hscroll');
  const inner = sc.firstElementChild;
  const ib = inner.getBoundingClientRect();
  const labels = [...document.querySelectorAll('[data-year]')];
  const boxes = labels.map(l => l.getBoundingClientRect()).map(r => ({ l: r.left, r: r.right }));
  const overlaps = boxes.filter((b, i) => i > 0 && b.l < boxes[i - 1].r - 0.5).length;
  return JSON.stringify({
    scrollable: sc.scrollWidth > sc.clientWidth + 1,
    scrollWidth: sc.scrollWidth, clientWidth: sc.clientWidth,
    count: labels.length,
    labelOverlaps: overlaps,
    allInside: boxes.every(b => b.l >= ib.left - 0.5 && b.r <= ib.right + 0.5),
    hint: document.body.textContent.includes('可左右滑动')
  });
})()`);
await screenshot(page, 'D:/agent工作区/.shots/s2-timeline-10.png');

// B1b 16 节点 → 间距跌破 110px，应自动切横向滚动
const sixteen = JSON.parse(JSON.stringify(sushi));
sixteen.meta.title = '十六节点压力测试';
sixteen.data.nodes = Array.from({ length: 16 }, (_, i) => ({
  id: 'z' + i,
  year: String(1000 + i * 7),
  place: '城' + String.fromCharCode(65 + i),
  title: '第' + (i + 1) + '站',
  x: 130 + (i % 6) * 120,
  y: 110 + (i % 4) * 70,
  emotion: 20 + ((i * 37) % 80),
  poem: { text: '行到水穷处', source: '《终南别业》' }
}));
out.sixteenNodes = { inject: await inject(sixteen) };
out.sixteenNodes.curve = await J(`(() => {
  const sc = document.querySelector('.lw-hscroll');
  const inner = sc.firstElementChild;
  const ib = inner.getBoundingClientRect();
  const labels = [...document.querySelectorAll('[data-year]')];
  const boxes = labels.map(l => l.getBoundingClientRect()).map(r => ({ l: r.left, r: r.right }));
  const gaps = boxes.slice(1).map((b, i) => b.l - boxes[i].r);
  return JSON.stringify({
    scrollable: sc.scrollWidth > sc.clientWidth + 1,
    scrollWidth: sc.scrollWidth, clientWidth: sc.clientWidth,
    count: labels.length,
    minLabelGap: +Math.min(...gaps).toFixed(1),
    labelOverlaps: gaps.filter(g => g < 0).length,
    allInside: boxes.every(b => b.l >= ib.left - 0.5 && b.r <= ib.right + 0.5),
    hint: document.body.textContent.includes('可左右滑动')
  });
})()`);
await screenshot(page, 'D:/agent工作区/.shots/s2b-timeline-16.png');

// B2 12 结构 → 右侧清单滚动，顶部解析稳定
const cell = JSON.parse(readFileSync('../livewidget-pedagogy-skill/fixtures/cell-anatomy.json', 'utf8'));
const many = JSON.parse(JSON.stringify(cell));
const extraStructs = [
  { id: 'ribosome', name: '核糖体', blurb: '蛋白质装配车间，附着在内质网或游离', present: ['animal', 'plant'] },
  { id: 'lysosome', name: '溶酶体', blurb: '细胞内的消化车间，分解废物与异物', present: ['animal'] },
].map((s) => s);
many.data.structures = [...many.data.structures, ...extraStructs];
out.manyStructures = { inject: await inject(many), scroll: await scrollInfo() };
out.manyStructures.rail = await J(`(() => {
  const rail = document.querySelector('aside');
  const grid = rail.querySelector('.grid');
  const name = rail.querySelector('[data-structure-name]');
  const nb = name.getBoundingClientRect();
  return JSON.stringify({
    count: rail.querySelectorAll('button').length,
    gridScrolls: grid.scrollHeight > grid.clientHeight + 1,
    gridClientH: grid.clientHeight, gridScrollH: grid.scrollHeight,
    nameTop: Math.round(nb.top), nameInsideCard: nb.top > 130 && nb.bottom < 840
  });
})()`);
await screenshot(page, 'D:/agent工作区/.shots/s3-anatomy-12.png');

// B3 10 张概念积木（降级布局）
const heart = JSON.parse(readFileSync('../livewidget-pedagogy-skill/fixtures/concept-grid-heart.json', 'utf8'));
const tenCards = JSON.parse(JSON.stringify(heart));
tenCards.data.cards = [
  ...tenCards.data.cards,
  { id: 'c9', name: '冠状动脉', blurb: '给心肌本身供血的血管，堵塞即心梗', group: 'left' },
  { id: 'c10', name: '上腔静脉', blurb: '把上半身的静脉血送回右心房', group: 'right' },
];
out.tenCards = { inject: await inject(tenCards), scroll: await scrollInfo() };
out.tenCards.layout = await J(`(() => {
  const cards = [...document.querySelectorAll('button[aria-pressed]')].filter(b => b.className.includes('min-h-[92px]'));
  const rects = cards.map(c => c.getBoundingClientRect());
  return JSON.stringify({
    count: cards.length,
    maxBottom: Math.round(Math.max(...rects.map(r => r.bottom))),
    minTop: Math.round(Math.min(...rects.map(r => r.top))),
    insideCard: rects.every(r => r.bottom < 840 && r.top > 130),
    overflowY: document.documentElement.scrollHeight > innerHeight
  });
})()`);
await screenshot(page, 'D:/agent工作区/.shots/s4-concept-10.png');

// B4 数学边界：θ = 90°，tan 应为 ∞
await goto(page, `${BASE}?preset=unitcircle&angle=90`, 1600);
out.tan90 = await J(`(() => {
  const cells = [...document.querySelectorAll('.grid > div')].map(d => ({ label: d.children[0].textContent.trim(), value: d.children[1].textContent.trim() }));
  return JSON.stringify({ cells, hasNaN: document.body.innerText.includes('NaN'), hasInfinityGlyph: document.body.innerText.includes('∞') });
})()`);
await screenshot(page, 'D:/agent工作区/.shots/s5-tan90.png');

// B5 全站溢出守卫
out.overflowGuard = await scrollInfo();
out.console = errors;
console.log(JSON.stringify(out, null, 2));
cdp.close();
setTimeout(() => process.exit(0), 120);
