import { connect, openPage, goto, evaluate } from './cdp.mjs';

const cdp = await connect();
const page = await openPage(cdp);
await goto(page, 'http://127.0.0.1:5180/?preset=cell&variant=animal&compare=0', 1200);

const r = await evaluate(
  page,
  `JSON.stringify((() => {
    const card = document.querySelector('section.card');
    const svg = card.querySelector('svg');
    const rail = card.querySelector('div.flex.h-full');
    const rows = [...card.querySelectorAll('button')].slice(0, 2).map((b) => Math.round(b.getBoundingClientRect().height));
    const cs = getComputedStyle(card);
    return {
      card: { h: Math.round(card.getBoundingClientRect().height), w: Math.round(card.getBoundingClientRect().width) },
      svg: { h: Math.round(svg.getBoundingClientRect().height), w: Math.round(svg.getBoundingClientRect().width), top: Math.round(svg.getBoundingClientRect().top) },
      rowH: rows,
      cardPad: cs.padding,
    };
  })())`,
);
console.log(r);
cdp.close();
setTimeout(() => process.exit(0), 100);
