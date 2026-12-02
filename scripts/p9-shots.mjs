import { connect, openPage, goto, screenshot, evaluate } from './cdp.mjs';
const cdp = await connect();
const p = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(p, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const openJson = async (f) => { await J(`(async () => { const r = await fetch('/docs/generated/${f}'); const w = await r.json(); window.__LW_LIBRARY__.open(w); return '1'; })()`); await sleep(1300); };

await goto(p, 'http://127.0.0.1:5180/', 1400);
await openJson('semicolonial.json');

const geo = async (idx) => {
  await evaluate(p, `(() => { const el = document.querySelector('.lw-axis__input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; set.call(el,'${idx}'); el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  await sleep(220);
  return J(`(() => {
    const mid = (r) => r.left + r.width / 2;
    const th = document.querySelector('[data-tl-thumb]').getBoundingClientRect();
    const tk = document.querySelector('[data-tl-tick][data-on="true"]').getBoundingClientRect();
    const lb = document.querySelectorAll('[data-tl-label]')[${idx}].getBoundingClientRect();
    const track = document.querySelector('[data-tl-track]').getBoundingClientRect();
    const ticks = [...document.querySelectorAll('[data-tl-tick]')].map(e=>mid(e.getBoundingClientRect()));
    return JSON.stringify({
      thumbTick: +Math.abs(mid(th)-mid(tk)).toFixed(2),
      tickLabel: +Math.abs(mid(tk)-mid(lb)).toFixed(2),
      leftGap: +Math.abs(track.left-ticks[0]).toFixed(2),
      rightGap: +Math.abs(track.right-ticks[ticks.length-1]).toFixed(2),
      label: document.querySelectorAll('[data-tl-label]')[${idx}].textContent,
    });
  })()`);
};
console.log('首节点', JSON.stringify(await geo(0)));
console.log('中节点', JSON.stringify(await geo(2)));
console.log('尾节点', JSON.stringify(await geo(4)));
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p9-timeline.png');

await openJson('encouragement.json');
const syn = await J(`(() => {
  const el = [...document.querySelectorAll('[data-tree-id] span')].find(s => s.textContent.trim() === 'that early encouragement');
  const cs = getComputedStyle(el);
  const c = document.createElement('canvas').getContext('2d');
  c.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
  const ids = [...document.querySelectorAll('[data-tree-id]')].map(e=>e.getAttribute('data-tree-id'));
  return JSON.stringify({
    innerW: +el.clientWidth.toFixed(1),
    wordW: +c.measureText('encouragement').width.toFixed(1),
    lines: Math.round(el.getBoundingClientRect().height / parseFloat(cs.lineHeight)),
    cards: ids.length, duplicates: ids.length - new Set(ids).size,
  });
})()`);
console.log('长难句', JSON.stringify(syn));
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p9-syntax.png');
cdp.close(); setTimeout(()=>process.exit(0),50);
