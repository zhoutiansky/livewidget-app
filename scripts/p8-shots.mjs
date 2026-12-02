import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';
const cdp = await connect();
const p = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(p, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const openJson = async (f) => { await J(`(async () => { const r = await fetch('/docs/generated/${f}'); const w = await r.json(); window.__LW_LIBRARY__.open(w); return '1'; })()`); await sleep(1300); };

await goto(p, 'http://127.0.0.1:5180/', 1400);

/* ① 历史时间轴：滑块拉到中间，验证同心 */
await openJson('semicolonial.json');
await evaluate(p, `(() => { const el = document.querySelector('.lw-slider input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el,'2'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
await sleep(450);
const tl = await J(`(() => {
  const th = document.querySelector('[data-tl-thumb]').getBoundingClientRect();
  const tk = document.querySelector('[data-tl-tick][data-on="true"]').getBoundingClientRect();
  return JSON.stringify({ drift: +Math.abs((th.left+th.width/2)-(tk.left+tk.width/2)).toFixed(2), labels: [...document.querySelectorAll('[data-tl-label]')].map(e=>e.textContent) });
})()`);
console.log('TIMELINE', tl);
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p8-timeline.png');

/* ② 强调句长难句：点宾语从句，验证零重复 + 无溢出 */
await openJson('encouragement.json');
const chip = await J(`(() => { const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='宾语从句'); if(!b) return 'null'; const r=b.getBoundingClientRect(); return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2}); })()`);
if (chip && chip !== 'null') { await click(p, chip.x, chip.y); await sleep(900); }
const syn = await J(`(() => {
  const ids = [...document.querySelectorAll('[data-tree-id]')].map(e=>e.getAttribute('data-tree-id'));
  const dup = ids.length - new Set(ids).size;
  const over = [...document.querySelectorAll('[data-tree-id] button')].map(b=>b.scrollWidth-b.clientWidth).filter(v=>v>1);
  return JSON.stringify({ cards: ids.length, duplicates: dup, overflowCards: over, text: document.body.innerText.includes('that early encouragement') });
})()`);
console.log('SYNTAX', syn);
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p8-syntax.png');
cdp.close(); setTimeout(()=>process.exit(0),50);
