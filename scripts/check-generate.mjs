/** 前端生成态端到端检查：无 Key 时的错误提示 + 离线路由兜底 */
import { connect, openPage, goto, screenshot, evaluate, click } from './cdp.mjs';

const cdp = await connect();
const page = await openPage(cdp);
await goto(page, 'http://127.0.0.1:5180/?preset=sushi', 1500);

const pill = JSON.parse(
  await evaluate(
    page,
    `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('输入教学需求'));
      const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`,
  ),
);
await click(page, pill.x, pill.y);
await new Promise((r) => setTimeout(r, 500));

// 填入需求（React 受控输入要用原生 setter + input 事件）
await evaluate(
  page,
  `(() => {
    const ta = document.querySelector('textarea[placeholder]');
    const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    set.call(ta, '演示光的折射临界角');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    return ta.value;
  })()`,
);
await new Promise((r) => setTimeout(r, 300));

const gen = JSON.parse(
  await evaluate(
    page,
    `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('生成教具'));
      const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`,
  ),
);
await click(page, gen.x, gen.y);

// 等错误块出现
for (let i = 0; i < 30; i += 1) {
  const found = await evaluate(page, `!!document.body.textContent.includes('DEEPSEEK_API_KEY')`);
  if (found) break;
  await new Promise((r) => setTimeout(r, 300));
}

const state = await evaluate(
  page,
  `(() => {
    const box = [...document.querySelectorAll('div')].find((d) => d.textContent.includes('DEEPSEEK_API_KEY') && d.className.includes('rounded-2xl'));
    const offline = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('离线示例'));
    return JSON.stringify({
      hasErrorBox: !!box,
      errorText: box ? box.textContent.slice(0, 120) : null,
      hasOfflineButton: !!offline,
      stillOnSushi: document.querySelector('h1').textContent.trim()
    });
  })()`,
);
console.log('生成态:', state);

await screenshot(page, 'D:/agent工作区/.shots/fix-generate-error.png');

// 点「改用离线示例」，确认预设仍可用
const off = JSON.parse(
  await evaluate(
    page,
    `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('离线示例'));
      if (!b) return 'null'; const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()`,
  ),
);
if (off) {
  await click(page, off.x, off.y);
  await new Promise((r) => setTimeout(r, 800));
  const after = await evaluate(page, `document.querySelector('h1').textContent.trim()`);
  console.log('离线兜底后标题:', after);
  await screenshot(page, 'D:/agent工作区/.shots/fix-offline.png');
}

cdp.close();
setTimeout(() => process.exit(0), 120);
