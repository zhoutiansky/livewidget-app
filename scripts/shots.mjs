import { connect, openPage, goto, screenshot, evaluate } from './cdp.mjs';

const BASE = 'http://127.0.0.1:5180/';
const shots = [
  ['sushi-board', 'preset=sushi&theme=board', 1500],
  ['refraction', 'preset=refraction&angle=35', 1500],
  ['refraction-tir', 'preset=refraction&angle=68&mode=water2air', 2200],
  ['unitcircle', 'preset=unitcircle&angle=130', 1800],
  ['cell-animal', 'preset=cell&variant=animal&compare=0', 1600],
  ['cell-compare', 'preset=cell&compare=1', 1600],
];

const cdp = await connect();
const page = await openPage(cdp);

for (const [name, q, wait] of shots) {
  await goto(page, `${BASE}?${q}`, wait);
  const out = await screenshot(page, `D:/agent工作区/.shots/${name}.png`);
  const info = await evaluate(
    page,
    `JSON.stringify({
      scrollH: document.documentElement.scrollHeight,
      innerH: window.innerHeight,
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      title: document.title
    })`,
  );
  console.log(name, info, out.split('/').pop());
}
cdp.close();
process.exit(0);
