/**
 * 本轮四项修复的实测验收（1920×1080，真实 Edge）。
 * 1) 情绪曲线年份标签：无截断、与父容器底部留白 ≥ 8px
 * 2) 轨迹压字：地图文字具备 paint-order 描边遮罩
 * 3) 解剖页：结构按钮全部位于屏幕下半区(top>=540)且热区 ≥56px；细胞膜整圈高亮
 * 4) 降级布局：conceptGrid 可经 JSON 抽屉渲染
 */
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const cdp = await connect();
const page = await openPage(cdp);
const out = {};

/* ── 1. 苏轼页：年份标签度量 ── */
await goto(page, 'http://127.0.0.1:5180/?preset=sushi', 1800);
out.years = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const labels = [...document.querySelectorAll('[data-year]')];
      const row = labels[0] ? labels[0].parentElement : null;
      const section = row ? row.closest('div[style*="border-top"]') : null;
      const rb = row.getBoundingClientRect();
      const sb = section ? section.getBoundingClientRect() : null;
      const rows = labels.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          year: el.textContent.trim(),
          bottom: +r.bottom.toFixed(1),
          height: +r.height.toFixed(1),
          gapToRow: +(rb.bottom - r.bottom).toFixed(1),
          gapToSection: sb ? +(sb.bottom - r.bottom).toFixed(1) : null,
          clipped: el.scrollHeight > el.clientHeight + 1
        };
      });
      return JSON.stringify({
        count: labels.length,
        rowBottom: +rb.bottom.toFixed(1),
        sectionBottom: sb ? +sb.bottom.toFixed(1) : null,
        minGapToRow: Math.min(...rows.map((r) => r.gapToRow)),
        minGapToSection: Math.min(...rows.map((r) => r.gapToSection)),
        anyClipped: rows.some((r) => r.clipped),
        rows
      });
    })()`,
  ),
);

/* 地图文字描边遮罩 */
out.halo = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const texts = [...document.querySelectorAll('svg[aria-label*="行迹地图"] text')];
      const ok = texts.filter((t) => getComputedStyle(t).paintOrder === 'stroke' && getComputedStyle(t).strokeWidth !== '0px');
      return JSON.stringify({ total: texts.length, withHalo: ok.length, sample: ok[0] ? { paintOrder: getComputedStyle(ok[0]).paintOrder, stroke: getComputedStyle(ok[0]).stroke, width: getComputedStyle(ok[0]).strokeWidth } : null });
    })()`,
  ),
);
await screenshot(page, 'D:/agent工作区/.shots/r3-sushi.png');

/* ── 2. 生物页：结构按钮位置/热区 + 细胞膜整圈高亮 ── */
await goto(page, 'http://127.0.0.1:5180/?preset=cell&variant=animal&compare=0', 1600);
out.anatomy = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const btns = [...document.querySelectorAll('aside button')];
      const rows = btns.map((b) => {
        const r = b.getBoundingClientRect();
        return { name: b.textContent.trim(), top: Math.round(r.top), h: Math.round(r.height) };
      });
      const svg = document.querySelector('svg[aria-label="细胞结构图"]');
      const membraneRing = [...svg.querySelectorAll('path')].filter((p) => p.getAttribute('stroke-width') === '3.8').length;
      const glow = [...svg.querySelectorAll('path')].filter((p) => p.getAttribute('stroke-width') === '16').length;
      return JSON.stringify({
        count: rows.length,
        minTop: Math.min(...rows.map((r) => r.top)),
        minH: Math.min(...rows.map((r) => r.h)),
        allBelow540: rows.every((r) => r.top >= 540),
        allAtLeast56: rows.every((r) => r.h >= 56),
        cols: getComputedStyle(btns[0].parentElement).gridTemplateColumns,
        selected: document.querySelector('aside .text-\\\\[30px\\\\]')?.textContent,
        membraneRing, glow,
        rows
      });
    })()`,
  ),
);
await screenshot(page, 'D:/agent工作区/.shots/r3-cell-membrane.png');

/* 植物细胞：细胞壁 vs 细胞膜 分别高亮 */
await goto(page, 'http://127.0.0.1:5180/?preset=cell&variant=plant&compare=0&selected=cellWall', 1400);
out.plantWall = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const svg = document.querySelector('svg[aria-label="细胞结构图"]');
      const wall = [...svg.querySelectorAll('rect')].filter((r) => r.getAttribute('stroke-width') === '7').length;
      const wallGlow = [...svg.querySelectorAll('rect')].filter((r) => r.getAttribute('stroke-width') === '18').length;
      return JSON.stringify({ wallAccent: wall, wallGlow });
    })()`,
  ),
);
await screenshot(page, 'D:/agent工作区/.shots/r3-plant-wall.png');

await goto(page, 'http://127.0.0.1:5180/?preset=cell&variant=plant&compare=0&selected=membrane', 1400);
out.plantMembrane = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const svg = document.querySelector('svg[aria-label="细胞结构图"]');
      const inner = [...svg.querySelectorAll('rect')].filter((r) => r.getAttribute('stroke-width') === '3.6').length;
      const innerGlow = [...svg.querySelectorAll('rect')].filter((r) => r.getAttribute('stroke-width') === '12').length;
      const wallGrey = [...svg.querySelectorAll('rect')].filter((r) => r.getAttribute('stroke-width') === '6').length;
      return JSON.stringify({ innerAccent: inner, innerGlow, wallGrey });
    })()`,
  ),
);
await screenshot(page, 'D:/agent工作区/.shots/r3-plant-membrane.png');

/* ── 3. conceptGrid 降级布局（走 JSON 抽屉） ── */
await goto(page, 'http://127.0.0.1:5180/?preset=cell', 1400);
const jsonBtn = JSON.parse(
  await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'JSON'); if(!b) return 'null'; const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`),
);
await click(page, jsonBtn.x, jsonBtn.y);
await new Promise((r) => setTimeout(r, 500));

const { readFileSync } = await import('node:fs');
const heart = JSON.stringify(JSON.parse(readFileSync('../livewidget-pedagogy-skill/fixtures/concept-grid-heart.json', 'utf8')), null, 2);
await evaluate(
  page,
  `(() => {
    const ta = document.querySelector('textarea');
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(ta, ${JSON.stringify(heart)});
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    return ta.value.length;
  })()`,
);
const applyBtn = JSON.parse(
  await evaluate(page, `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('校验并渲染')); const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`),
);
await click(page, applyBtn.x, applyBtn.y);
await new Promise((r) => setTimeout(r, 900));
out.conceptGrid = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const h1 = document.querySelector('h1').textContent.trim();
      const cards = [...document.querySelectorAll('button[aria-pressed]')].filter((b) => b.className.includes('min-h-[96px]'));
      return JSON.stringify({ title: h1, cards: cards.length, firstCard: cards[0] ? cards[0].textContent.trim().slice(0, 18) : null });
    })()`,
  ),
);
await screenshot(page, 'D:/agent工作区/.shots/r3-concept-grid.png');

console.log(JSON.stringify(out, null, 2));
cdp.close();
setTimeout(() => process.exit(0), 120);
