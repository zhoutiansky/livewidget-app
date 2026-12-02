/**
 * 复核：情绪曲线圆点是否为正圆、年份是否被竖向压扁、点击后是否有默认焦点方框。
 */
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const cdp = await connect();
const page = await openPage(cdp);
await goto(page, 'http://127.0.0.1:5180/?preset=sushi', 1600);

const geom = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const band = document.querySelector('svg[aria-label="情绪曲线"]');
      const circles = [...band.querySelectorAll('circle')].filter((c) => !c.classList.contains('lw-focus-ring'));
      const rects = circles.map((c) => { const r = c.getBoundingClientRect(); return { w: +r.width.toFixed(2), h: +r.height.toFixed(2) }; });
      const texts = [...band.querySelectorAll('text')].map((t) => { const r = t.getBoundingClientRect(); return { h: +r.height.toFixed(1), fontSize: getComputedStyle(t).fontSize }; });
      const vb = band.getAttribute('viewBox');
      const box = band.getBoundingClientRect();
      return JSON.stringify({
        viewBox: vb,
        box: { w: Math.round(box.width), h: Math.round(box.height) },
        circles: rects.slice(0, 3),
        allRound: rects.every((r) => Math.abs(r.w - r.h) < 0.6),
        textHeights: texts.slice(0, 3),
        textSizes: [...new Set(texts.map((t) => t.fontSize))]
      });
    })()`,
  ),
);
console.log('曲线度量:', JSON.stringify(geom));

// 点击第一个曲线节点，检查 focus 边框与选中态
const first = JSON.parse(
  await evaluate(
    page,
    `(() => { const g = document.querySelectorAll('svg[aria-label="情绪曲线"] g.lw-node')[0]; const r = g.getBoundingClientRect();
      return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height * 0.4 }); })()`,
  ),
);
await click(page, first.x, first.y);
await new Promise((r) => setTimeout(r, 400));

const focus = JSON.parse(
  await evaluate(
    page,
    `(() => {
      const active = document.activeElement;
      const cs = active ? getComputedStyle(active) : null;
      const ring = document.querySelector('svg[aria-label="情绪曲线"] g.lw-node:focus-visible .lw-focus-ring');
      const afterClick = !!document.querySelector('svg[aria-label="情绪曲线"] g.lw-node:focus-visible');
      return JSON.stringify({
        activeTag: active ? active.tagName : null,
        activeClass: active ? (active.getAttribute('class') || '') : '',
        outline: cs ? cs.outlineStyle + ' ' + cs.outlineWidth : null,
        focusVisibleAfterClick: afterClick,
        ringVisibleAfterClick: !!ring
      });
    })()`,
  ),
);
console.log('点击后焦点:', JSON.stringify(focus));

// 键盘 Tab 是否仍然出现软环（可访问性保留）
await evaluate(page, `document.querySelector('svg[aria-label="情绪曲线"] g.lw-node').focus()`);
await page.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
await new Promise((r) => setTimeout(r, 300));
const kb = await evaluate(
  page,
  `(() => { const el = document.querySelector('svg[aria-label="情绪曲线"] g.lw-node:focus-visible'); return el ? 'focus-visible ✓' : 'no focus-visible'; })()`,
);
console.log('键盘导航:', kb);

await screenshot(page, 'D:/agent工作区/.shots/fix-sushi.png');

// 放大曲线带做近距离核对
await evaluate(page, `document.querySelector('svg[aria-label="情绪曲线"]').scrollIntoView({block:'center'})`);
await screenshot(page, 'D:/agent工作区/.shots/fix-curve.png');

cdp.close();
setTimeout(() => process.exit(0), 120);
