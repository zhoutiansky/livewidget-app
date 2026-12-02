import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';
const cdp = await connect();
const p = await openPage(cdp, { width: 1920, height: 1080, dpr: 1 });
const J = async (e) => JSON.parse(await evaluate(p, e));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await goto(p, 'http://127.0.0.1:5180/', 1500);
await evaluate(p, `(() => {
  const el = document.querySelector('[data-prompt-bar=home] input');
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  set.call(el, '帮我写封辞职信');
  el.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await sleep(250);

const btn = await J(`(() => {
  const b = document.querySelector('[aria-label="生成教具"]');
  const r = b.getBoundingClientRect();
  return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
})()`);
await click(p, btn.x, btn.y);

let toast = null;
for (let i = 0; i < 30; i += 1) {
  await sleep(150);
  const t = await J(`(() => {
    const el = document.querySelector('[data-toast]');
    if (!el) return 'null';
    const r = el.getBoundingClientRect();
    return JSON.stringify({
      text: el.textContent,
      center: +((r.left + r.right) / 2).toFixed(2),
      vw: window.innerWidth,
      drift: +Math.abs((r.left + r.right) / 2 - window.innerWidth / 2).toFixed(2),
      opacity: +getComputedStyle(el).opacity,
      top: Math.round(r.top),
    });
  })()`);
  if (t) { toast = t; if (t.opacity > 0.9) break; }
}
console.log('TOAST', JSON.stringify(toast));
await sleep(150);
await screenshot(p, 'D:/agent工作区/livewidget-sandbox/docs/screenshots/p10-refuse-toast.png');
cdp.close(); setTimeout(() => process.exit(0), 50);
