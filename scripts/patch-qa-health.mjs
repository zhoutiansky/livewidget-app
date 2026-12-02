import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const p = join(ROOT, 'scripts/qa-regression.mjs');
let s = readFileSync(p, 'utf8');

/* 1. 引入体检模块与 fs */
if (!s.includes('layout-health')) {
  s = s.replace(
    "import { connect, openPage, goto, screenshot, evaluate, click, drag } from './cdp.mjs';",
    "import { readFileSync, existsSync } from 'node:fs';\nimport { connect, openPage, goto, screenshot, evaluate, click, drag } from './cdp.mjs';\nimport { HEALTH_EXPR, checkHealth } from './lib/layout-health.mjs';",
  );
}

/* 2. 每个预设跑一遍通用体检 */
s = s.replace(
  `  report.layout[p] = JSON.parse(`,
  `  report.layout[p] = JSON.parse(`,
);
const loopAnchor = `  report.layout[p] = JSON.parse(\n`;
if (!s.includes(loopAnchor)) throw new Error('preset loop anchor missing');

if (!s.includes('checkHealth(await evaluate(page, HEALTH_EXPR)')) {
  const insertAt = s.indexOf('/* ── 2. 折射');
  const healthCall = `  // 通用不变量体检（零重叠 / 零隐身 / 零截断 / 层级 / 弧线）
  checkHealth(await evaluate(page, HEALTH_EXPR), assert, p);
}
`;
  // 找到预设循环的结束大括号：在 report.layout 赋值之后
  const marker = '  );\n}\n\n';
  const idx = s.indexOf(marker, s.indexOf('report.layout[p] = JSON.parse('));
  if (idx < 0) throw new Error('preset loop end not found');
  s = s.slice(0, idx) + '  );\n' + healthCall + s.slice(idx + '  );\n}\n\n'.length);
}

/* 3. flow / syntax 注入 + 体检 */
if (!s.includes('通用 UI 体检（flow / syntax）')) {
  const before = '/* ══════════ 7. 全局溢出与日志 ══════════ */';
  const at = s.indexOf(before);
  if (at < 0) throw new Error('global section anchor missing');

  const block = `/* ══════════ 6b. 通用 UI 体检（flow / syntax） ══════════ */
const GEN = 'D:/agent工作区/livewidget-sandbox/docs/generated';

async function injectWidget(widget) {
  await goto(page, `${BASE}?preset=sushi`, 1000);
  const pos = await J(\`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='JSON'); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()\`);
  await click(page, pos.x, pos.y);
  await sleep(400);
  await evaluate(
    page,
    \`(() => { const ta=document.querySelector('textarea'); const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set;
      set.call(ta, \${JSON.stringify(JSON.stringify(widget))}); ta.dispatchEvent(new Event('input',{bubbles:true})); })()\`,
  );
  const ap = await J(\`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.includes('校验并渲染')); const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()\`);
  await click(page, ap.x, ap.y);
  await sleep(900);
  return evaluate(page, \`document.querySelector('h1') ? document.querySelector('h1').textContent.trim() : ''\`);
}

for (const key of ['heart', 'syntax']) {
  const file = \`\${GEN}/\${key}.json\`;
  if (!existsSync(file)) {
    assert(false, \`[\${key}] 缺少已生成的 JSON\`);
    continue;
  }
  const widget = JSON.parse(readFileSync(file, 'utf8'));
  const title = await injectWidget(widget);
  assert(title === widget.meta.title, \`[\${key}] 注入并渲染\`, title);
  await sleep(400);
  checkHealth(await evaluate(page, HEALTH_EXPR), assert, key);
  await screenshot(page, \`\${SHOTS}/qa-health-\${key}.png\`);
}

`;
  s = s.slice(0, at) + block + s.slice(at);
}

writeFileSync(p, s);
console.log('qa patched:', s.includes('layout-health'), s.includes('checkHealth(await evaluate(page, HEALTH_EXPR)'), s.includes('通用 UI 体检（flow / syntax）'));
