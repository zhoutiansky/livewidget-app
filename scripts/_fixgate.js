const fs = require('node:fs');
const p = 'D:/agent工作区/livewidget-sandbox/scripts/p10-qa.mjs';
let s = fs.readFileSync(p, 'utf8');
const bad = "await evaluate(page, );\n";
const good = `await evaluate(
  page,
  "(() => { const el = document.querySelector('[data-prompt-input=\\\\"home\\\\"]'); el && el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()",
);
`;
if (!s.includes(bad)) {
  console.log('bad line not found');
  process.exit(1);
}
s = s.replace(bad, good);
fs.writeFileSync(p, s);
console.log('fixed');
